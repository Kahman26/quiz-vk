/**
 * Ограничение частоты запросов. Счётчики в памяти процесса: приложение
 * работает одной инстанцией, а поднимать Redis ради этого несоразмерно.
 * При переходе на несколько инстанций сюда встанет общее хранилище,
 * интерфейс останется прежним.
 *
 * Алгоритм — скользящее окно по меткам времени: простой счётчик со сбросом
 * позволял бы удвоенный всплеск на стыке окон.
 */

interface Bucket {
  hits: number[];
}

const buckets = new Map<string, Bucket>();

export interface RateLimitResult {
  allowed: boolean;
  /** Сколько ждать до следующей попытки, в секундах */
  retryAfterSec: number;
}

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
): RateLimitResult {
  const now = Date.now();
  const bucket = buckets.get(key) ?? { hits: [] };

  bucket.hits = bucket.hits.filter((time) => now - time < windowMs);

  if (bucket.hits.length >= limit) {
    buckets.set(key, bucket);
    const oldest = bucket.hits[0];
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000)),
    };
  }

  bucket.hits.push(now);
  buckets.set(key, bucket);
  return { allowed: true, retryAfterSec: 0 };
}

/** Сбрасывает счётчик — например, после удачного входа */
export function resetRateLimit(key: string): void {
  buckets.delete(key);
}

/**
 * IP запроса. За прокси Railway настоящий адрес приходит в x-forwarded-for,
 * причём списком: первый элемент — клиент, остальные промежуточные узлы.
 */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "unknown";
}

// Периодическая уборка: без неё карта растёт на каждый новый ключ
const cleanup = setInterval(
  () => {
    const now = Date.now();
    for (const [key, bucket] of buckets) {
      // Час без обращений — счётчик точно не нужен ни одному окну
      if (bucket.hits.every((time) => now - time > 60 * 60 * 1000)) {
        buckets.delete(key);
      }
    }
  },
  10 * 60 * 1000,
);

cleanup.unref?.();
