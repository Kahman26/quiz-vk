# Модель данных QuizVK

Источник правды — `prisma/schema.prisma`. Здесь схема в виде диаграммы и объяснение
решений, которые из кода не очевидны.

---

## ER-диаграмма

```mermaid
erDiagram
    User ||--o{ Quiz : "создаёт"
    User ||--o{ GameSession : "проводит"
    User ||--o{ Participant : "участвует"
    Category ||--o{ Quiz : "классифицирует"

    Quiz ||--|| QuizSettings : "настройки"
    Quiz ||--o{ Question : "содержит"
    Quiz ||--o{ GameSession : "проводится в"
    Question ||--o{ AnswerOption : "варианты"

    GameSession ||--o{ Participant : "игроки"
    Participant ||--o{ Answer : "отвечает"
    Question ||--o{ Answer : "получает"
    Answer ||--o{ AnswerSelection : "выбранные варианты"
    AnswerOption ||--o{ AnswerSelection : "выбран в"

    User {
        string id PK
        string email UK
        string passwordHash
        string name
        string avatarUrl
        enum   role "ORGANIZER | PARTICIPANT"
    }

    Category {
        string id PK
        string name
        string slug UK
        string icon
    }

    Quiz {
        string   id PK
        string   title
        string   description
        string   coverImage
        boolean  isPublic
        string   ownerId FK
        string   categoryId FK
        datetime archivedAt
    }

    QuizSettings {
        string  quizId PK-FK
        int     defaultTimeLimitSec
        boolean shuffleQuestions
        boolean shuffleOptions
        boolean allowGuests
        boolean showLeaderboardBetweenQuestions
        enum    pointsMode "STANDARD | NO_TIME_BONUS"
    }

    Question {
        string id PK
        string quizId FK
        int    order UK "уникален в пределах квиза"
        enum   type "SINGLE | MULTIPLE | TEXT"
        string text
        string imageUrl
        int    timeLimitSec
        int    basePoints
    }

    AnswerOption {
        string  id PK
        string  questionId FK
        int     order UK "уникален в пределах вопроса"
        string  text
        string  imageUrl
        boolean isCorrect
    }

    GameSession {
        string   id PK
        string   quizId FK
        string   hostId FK
        string   code UK "6 цифр"
        enum     status "LOBBY | QUESTION | REVEAL | LEADERBOARD | FINISHED"
        int      currentQuestionIndex
        datetime questionStartedAt
        json     quizSnapshot
        datetime startedAt
        datetime endedAt
    }

    Participant {
        string  id PK
        string  sessionId FK
        string  userId FK "null у гостей"
        string  nickname UK "уникален в пределах сессии"
        int     score
        boolean isConnected
    }

    Answer {
        string   id PK
        string   participantId FK
        string   questionId FK
        string   textAnswer
        boolean  isCorrect
        int      pointsAwarded
        int      responseTimeMs
        datetime answeredAt
    }

    AnswerSelection {
        string answerId PK-FK
        string optionId PK-FK
    }
```

---

## Решения, требующие объяснения

### Почему выбранные варианты — отдельная таблица, а не массив

В черновике плана `Answer` хранил `selectedOptionIds String[]`. От массива отказались
в пользу `AnswerSelection`: экран результатов вопроса и отчёт по игре показывают
распределение ответов по вариантам, а это группировка с подсчётом. По массиву её
пришлось бы делать в приложении, вычитывая все ответы. Плюс массив не даёт внешнего
ключа — можно было бы сохранить id несуществующего варианта.

### Почему история защищена от правок

`GameSession → Quiz` и `Answer → Question` объявлены с `onDelete: Restrict`.
Удалить квиз или вопрос, по которым уже играли, нельзя — иначе отчёт о проведённой
игре потеряет данные, а ТЗ прямо требует историю проведённых квизов.
Для «удаления» у квиза есть `archivedAt`: он пропадает из списка, но остаётся в базе.

Правки формулировок таким образом не блокируются, поэтому у сессии есть ещё
`quizSnapshot` — копия вопросов и вариантов на момент запуска. Отчёт строится по ней,
и переписанный после игры вопрос не меняет историю задним числом.

### Почему код комнаты уникален глобально

Логично было бы требовать уникальность только среди активных сессий, но частичные
уникальные индексы Prisma не поддерживает. Шесть цифр дают 900 000 комбинаций —
для проекта такого масштаба переиспользование кодов не нужно, а глобальный
уникальный индекс проще и надёжнее ручной проверки в приложении.

### Защита от двойного начисления баллов

`@@unique([participantId, questionId])` на `Answer`. Если участник при плохой связи
нажмёт дважды или клиент повторит отправку, второй ответ не создастся и баллы
не удвоятся. Это ограничение на уровне БД, а не только проверка в коде: полагаться
на проверку в приложении при гонке запросов нельзя.

### Уникальность никнейма в комнате

`@@unique([sessionId, nickname])`. Два «Ивана» в одной игре сделали бы лидерборд
нечитаемым. При совпадении приложение добавляет цифру, а не отказывает во входе.

### Вопросы со свободным вводом

Для `TEXT` отдельной таблицы допустимых ответов нет: варианты пишутся в `AnswerOption`
с `isCorrect = true`, каждый — допустимое написание. Сравнение идёт по нормализованной
строке (нижний регистр, схлопнутые пробелы). Так все типы вопросов используют одну
структуру, и конструктор не требует отдельной ветки для текстовых вопросов.

### Гостевой вход

`Participant.userId` необязателен. Гость играет по никнейму, участвует в лидерборде,
но в личной истории игра не появится — для этого нужен аккаунт. Связь помечена
`onDelete: SetNull`: удаление пользователя не должно стирать результаты прошедших игр.

---

## Демонстрационные данные

`npm run db:seed` — идемпотентно, повторный запуск не плодит дубликаты.

- 8 категорий: история, наука, география, кино, музыка, спорт, литература, технологии
- 4 пользователя, пароль у всех `demo1234`
  - `organizer@quizvk.demo` — организатор Анна Соколова
  - `petr@`, `maria@`, `sergey@quizvk.demo` — участники
- Квиз «Древний Рим»: 10 вопросов, ~4 минуты
  - 8 с одиночным выбором, 1 с множественным, 1 со свободным вводом

Если по демо-квизу уже проводились игры, сид не пересоздаёт его: вопросы защищены
от удаления внешними ключами, и это ожидаемое поведение, а не ошибка.

---

## Где живёт база

**Разработка — локальный PostgreSQL 16 в Docker.** Так работа не зависит от сети:
на этапе 6 связь с Neon пропала посреди отладки и заблокировала проверку.
Схема и код при этом не меняются — провайдер тот же `postgresql`.

```bash
docker compose up -d
```

**Прод — Neon.** Перед деплоем переменные окружения задаются на хостинге,
миграции применяются командой `npx prisma migrate deploy`.

Порт локальной базы — 5433, а не 5432: на машине разработчика может быть
установлен собственный PostgreSQL, и конфликт портов выглядел бы как
необъяснимая ошибка авторизации.

---

## Команды

```bash
docker compose up -d
```

```bash
npm run db:migrate
```

```bash
npm run db:seed
```

```bash
npm run db:studio
```
