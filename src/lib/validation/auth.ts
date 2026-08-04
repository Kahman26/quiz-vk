import { z } from "zod";

export const roleSchema = z.enum(["ORGANIZER", "PARTICIPANT"], {
  // Роль приходит из радиокнопок, но собственное сообщение нужно:
  // иначе при подделке запроса наружу утечёт англоязычный текст zod
  error: () => "Выберите, как будете пользоваться сервисом",
});

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Имя должно быть не короче двух символов")
    .max(60, "Имя не длиннее 60 символов"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Проверьте адрес почты — похоже, в нём опечатка"),
  password: z
    .string()
    .min(8, "Пароль должен быть не короче восьми символов")
    .max(200, "Пароль слишком длинный"),
  role: roleSchema,
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Проверьте адрес почты"),
  password: z.string().min(1, "Введите пароль"),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

/** Приводит ошибки zod к виду «поле → первое сообщение» для отрисовки под инпутом. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const result: Record<string, string> = {};

  for (const issue of error.issues) {
    const field = issue.path[0];
    if (typeof field === "string" && !result[field]) {
      result[field] = issue.message;
    }
  }

  return result;
}
