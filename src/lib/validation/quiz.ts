import { z } from "zod";

export const MAX_OPTIONS = 6;
export const MIN_OPTIONS = 2;

export const quizMetaSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Название не короче трёх символов")
    .max(120, "Название не длиннее 120 символов"),
  description: z
    .string()
    .trim()
    .max(500, "Описание не длиннее 500 символов")
    .optional(),
  categoryId: z.string().nullable().optional(),
  isPublic: z.boolean().optional(),
});

export const quizSettingsSchema = z.object({
  defaultTimeLimitSec: z
    .number()
    .int()
    .min(5, "Минимум 5 секунд")
    .max(300, "Максимум 5 минут"),
  shuffleQuestions: z.boolean(),
  shuffleOptions: z.boolean(),
  allowGuests: z.boolean(),
  showLeaderboardBetweenQuestions: z.boolean(),
  pointsMode: z.enum(["STANDARD", "NO_TIME_BONUS"], {
    error: () => "Выберите режим начисления баллов",
  }),
});

export const optionSchema = z.object({
  id: z.string().optional(),
  text: z
    .string()
    .trim()
    .min(1, "Вариант не может быть пустым")
    .max(200, "Не длиннее 200 символов"),
  imageUrl: z.string().nullable().optional(),
  isCorrect: z.boolean(),
});

export const questionSchema = z.object({
  type: z.enum(["SINGLE", "MULTIPLE", "TEXT"]),
  text: z
    .string()
    .trim()
    .min(3, "Вопрос не короче трёх символов")
    .max(500, "Вопрос не длиннее 500 символов"),
  imageUrl: z.string().nullable().optional(),
  timeLimitSec: z
    .number()
    .int()
    .min(5, "Минимум 5 секунд")
    .max(300, "Максимум 5 минут"),
  basePoints: z
    .number()
    .int()
    .min(100, "Минимум 100")
    .max(5000, "Максимум 5000"),
  options: z.array(optionSchema).min(MIN_OPTIONS).max(MAX_OPTIONS),
});

export type QuestionInput = z.infer<typeof questionSchema>;
export type OptionInput = z.infer<typeof optionSchema>;
