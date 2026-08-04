import bcrypt from "bcryptjs";

const ROUNDS = 12;

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, ROUNDS);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/**
 * Сравнение с фиктивным хешем, когда пользователь не найден. Без него время
 * ответа при несуществующей почте заметно меньше, чем при существующей,
 * и по этой разнице можно перебирать зарегистрированные адреса.
 */
const DUMMY_HASH =
  "$2b$12$C6UzMDM.H6dfI/f/IKcEe.eS6cS0z3Xk7YvhqZ9J8xN5xQq3kZ2Iu";

export async function burnTime(plain: string): Promise<void> {
  await bcrypt.compare(plain, DUMMY_HASH);
}
