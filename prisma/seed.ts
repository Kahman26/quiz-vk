/**
 * Наполнение базы демонстрационными данными.
 * Запуск: npm run db:seed
 *
 * Скрипт идемпотентен — повторный запуск не плодит дубликаты, а обновляет
 * существующие записи. Демо-квиз пересобирается целиком, чтобы правки здесь
 * гарантированно доезжали до базы.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { PrismaClient, QuestionType } from "../src/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;
if (!connectionString)
  throw new Error("DATABASE_URL не задан — проверьте .env");

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

const CATEGORIES = [
  { name: "История", slug: "history", icon: "landmark" },
  { name: "Наука", slug: "science", icon: "flask-conical" },
  { name: "География", slug: "geography", icon: "globe" },
  { name: "Кино и сериалы", slug: "cinema", icon: "clapperboard" },
  { name: "Музыка", slug: "music", icon: "music" },
  { name: "Спорт", slug: "sport", icon: "trophy" },
  { name: "Литература", slug: "literature", icon: "book-open" },
  { name: "Технологии", slug: "tech", icon: "cpu" },
];

/** Вопросы демо-квиза. Порядок в массиве задаёт поле order. */
const DEMO_QUESTIONS = [
  {
    type: QuestionType.SINGLE,
    text: "В каком году пала Западная Римская империя?",
    timeLimitSec: 20,
    options: [
      { text: "410 год", isCorrect: false },
      { text: "476 год", isCorrect: true },
      { text: "527 год", isCorrect: false },
      { text: "632 год", isCorrect: false },
    ],
  },
  {
    type: QuestionType.SINGLE,
    text: "Кто был первым императором Рима?",
    timeLimitSec: 20,
    options: [
      { text: "Юлий Цезарь", isCorrect: false },
      { text: "Октавиан Август", isCorrect: true },
      { text: "Нерон", isCorrect: false },
      { text: "Траян", isCorrect: false },
    ],
  },
  {
    type: QuestionType.MULTIPLE,
    text: "Выберите все города, входившие в состав Римской империи",
    timeLimitSec: 45,
    basePoints: 1500,
    options: [
      { text: "Александрия", isCorrect: true },
      { text: "Карфаген", isCorrect: true },
      { text: "Новгород", isCorrect: false },
      { text: "Лондиний", isCorrect: true },
    ],
  },
  {
    type: QuestionType.SINGLE,
    text: "Как называлась площадь, служившая центром общественной жизни Рима?",
    timeLimitSec: 20,
    options: [
      { text: "Форум", isCorrect: true },
      { text: "Агора", isCorrect: false },
      { text: "Акрополь", isCorrect: false },
      { text: "Термы", isCorrect: false },
    ],
  },
  {
    type: QuestionType.TEXT,
    text: "Назовите реку, на берегах которой был основан Рим",
    timeLimitSec: 30,
    // Для TEXT все варианты помечены как верные: это список допустимых написаний.
    // Регистр и лишние пробелы перечислять не нужно — сравнение идёт
    // по нормализованной строке, различаться должны сами формулировки.
    options: [
      { text: "Тибр", isCorrect: true },
      { text: "река Тибр", isCorrect: true },
    ],
  },
  {
    type: QuestionType.SINGLE,
    text: "Сколько холмов, по преданию, лежит в основе Рима?",
    timeLimitSec: 15,
    options: [
      { text: "Три", isCorrect: false },
      { text: "Пять", isCorrect: false },
      { text: "Семь", isCorrect: true },
      { text: "Девять", isCorrect: false },
    ],
  },
  {
    type: QuestionType.SINGLE,
    text: "Какое сооружение построили для гладиаторских боёв?",
    timeLimitSec: 20,
    options: [
      { text: "Пантеон", isCorrect: false },
      { text: "Колизей", isCorrect: true },
      { text: "Большой цирк", isCorrect: false },
      { text: "Мавзолей Адриана", isCorrect: false },
    ],
  },
  {
    type: QuestionType.SINGLE,
    text: "Кто написал «Записки о Галльской войне»?",
    timeLimitSec: 20,
    options: [
      { text: "Тацит", isCorrect: false },
      { text: "Цицерон", isCorrect: false },
      { text: "Юлий Цезарь", isCorrect: true },
      { text: "Тит Ливий", isCorrect: false },
    ],
  },
  {
    type: QuestionType.SINGLE,
    text: "Как назывался наёмный отряд, охранявший императора?",
    timeLimitSec: 25,
    options: [
      { text: "Преторианская гвардия", isCorrect: true },
      { text: "Легион", isCorrect: false },
      { text: "Когорта", isCorrect: false },
      { text: "Центурия", isCorrect: false },
    ],
  },
  {
    type: QuestionType.SINGLE,
    text: "При каком императоре Римская империя достигла наибольших размеров?",
    timeLimitSec: 25,
    options: [
      { text: "При Августе", isCorrect: false },
      { text: "При Траяне", isCorrect: true },
      { text: "При Константине", isCorrect: false },
      { text: "При Диоклетиане", isCorrect: false },
    ],
  },
];

async function main() {
  console.log("Наполнение базы…");

  // ── Категории ──
  for (const category of CATEGORIES) {
    await prisma.category.upsert({
      where: { slug: category.slug },
      update: { name: category.name, icon: category.icon },
      create: category,
    });
  }
  console.log(`  категорий: ${CATEGORIES.length}`);

  // ── Пользователи ──
  // Пароль общий и заведомо слабый: данные исключительно демонстрационные
  const passwordHash = await bcrypt.hash("demo1234", 10);

  const organizer = await prisma.user.upsert({
    where: { email: "organizer@quizvk.demo" },
    update: {},
    create: {
      email: "organizer@quizvk.demo",
      name: "Анна Соколова",
      role: "ORGANIZER",
      passwordHash,
    },
  });

  const participants = await Promise.all(
    [
      { email: "petr@quizvk.demo", name: "Пётр Ковалёв" },
      { email: "maria@quizvk.demo", name: "Мария Летова" },
      { email: "sergey@quizvk.demo", name: "Сергей Волков" },
    ].map((user) =>
      prisma.user.upsert({
        where: { email: user.email },
        update: {},
        create: { ...user, role: "PARTICIPANT", passwordHash },
      }),
    ),
  );
  console.log(`  пользователей: ${participants.length + 1}`);

  // ── Демо-квиз ──
  const history = await prisma.category.findUniqueOrThrow({
    where: { slug: "history" },
  });

  const existing = await prisma.quiz.findFirst({
    where: { ownerId: organizer.id, title: "Древний Рим" },
    include: { sessions: { select: { id: true } } },
  });

  // Если по квизу уже играли, вопросы трогать нельзя: на них ссылаются ответы
  // (onDelete: Restrict). В этом случае оставляем демо-квиз как есть.
  if (existing && existing.sessions.length > 0) {
    console.log(
      "  демо-квиз уже использовался в играх — оставлен без изменений",
    );
  } else {
    if (existing) {
      await prisma.quiz.delete({ where: { id: existing.id } });
    }

    const quiz = await prisma.quiz.create({
      data: {
        title: "Древний Рим",
        description:
          "Демонстрационный квиз: десять вопросов о республике и империи.",
        ownerId: organizer.id,
        categoryId: history.id,
        isPublic: true,
        settings: {
          create: {
            defaultTimeLimitSec: 20,
            shuffleOptions: true,
            allowGuests: true,
          },
        },
        questions: {
          create: DEMO_QUESTIONS.map((question, index) => ({
            order: index + 1,
            type: question.type,
            text: question.text,
            timeLimitSec: question.timeLimitSec,
            basePoints: question.basePoints ?? 1000,
            options: {
              create: question.options.map((option, optionIndex) => ({
                order: optionIndex + 1,
                text: option.text,
                isCorrect: option.isCorrect,
              })),
            },
          })),
        },
      },
      include: { questions: true },
    });

    console.log(
      `  демо-квиз «${quiz.title}»: ${quiz.questions.length} вопросов`,
    );
  }

  console.log("Готово.");
}

main()
  .catch((error) => {
    console.error("Не удалось наполнить базу:", error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
