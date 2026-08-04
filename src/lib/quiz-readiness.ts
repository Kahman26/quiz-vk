import type { QuestionType } from "@/generated/prisma/enums";
import { MIN_OPTIONS } from "@/lib/validation/quiz";

/**
 * Готовность квиза к запуску. Одни и те же правила нужны в двух местах:
 * конструктор подсвечивает проблемы по ходу редактирования, а запуск игры
 * проверяет их ещё раз на сервере — полагаться на клиентскую проверку нельзя.
 */

export interface ReadinessQuestion {
  id: string;
  order: number;
  type: QuestionType;
  text: string;
  options: { text: string; isCorrect: boolean }[];
}

export interface Problem {
  questionId: string | null;
  questionOrder: number | null;
  message: string;
}

export function findProblems(questions: ReadinessQuestion[]): Problem[] {
  const problems: Problem[] = [];

  if (questions.length === 0) {
    problems.push({
      questionId: null,
      questionOrder: null,
      message: "В квизе нет ни одного вопроса",
    });
    return problems;
  }

  for (const question of questions) {
    const add = (message: string) =>
      problems.push({
        questionId: question.id,
        questionOrder: question.order,
        message,
      });

    const correct = question.options.filter((option) => option.isCorrect);
    const filled = question.options.filter(
      (option) => option.text.trim() !== "",
    );

    if (question.text.trim() === "") add("не заполнен текст вопроса");

    if (question.type === "TEXT") {
      // У текстового вопроса «варианты» — это список допустимых написаний
      if (correct.length === 0) add("не задано ни одного допустимого ответа");
    } else {
      if (filled.length < MIN_OPTIONS)
        add(`нужно минимум ${MIN_OPTIONS} варианта ответа`);
      if (correct.length === 0) add("не отмечен правильный ответ");
      if (question.type === "SINGLE" && correct.length > 1)
        add("у вопроса с одиночным выбором больше одного правильного ответа");
      if (
        question.type === "MULTIPLE" &&
        correct.length === question.options.length
      )
        add("правильными отмечены все варианты — вопрос теряет смысл");
    }

    const texts = filled.map((option) => option.text.trim().toLowerCase());
    if (new Set(texts).size !== texts.length)
      add("есть повторяющиеся варианты ответа");
  }

  return problems;
}

export function isReady(questions: ReadinessQuestion[]): boolean {
  return findProblems(questions).length === 0;
}
