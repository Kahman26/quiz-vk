# Сборка в несколько этапов: в итоговый образ не попадают ни исходники,
# ни devDependencies. Явный Dockerfile вместо автоопределения хостинга —
# у нас нестандартный запуск (свой server.ts вместо `next start`),
# и угадывание тут ошибается.

FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
# npm install, а не npm ci: lock-файл собран на Windows и не содержит
# Linux-специфичных двоичных зависимостей (@emnapi у Tailwind), из-за чего
# ci падает на рассинхроне. Версии всё равно берутся из lock — install
# отступает от него только там, где платформа требует другого пакета.
# postinstall вызывает prisma generate, поэтому схема нужна уже здесь.
RUN npm install --no-audit --no-fund

FROM node:24-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Сборке Next нужен доступ к переменным, но не к настоящей базе:
# все страницы приложения динамические, запросов на этапе сборки нет
RUN npm run build

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

# Не под root: процесс в контейнере не должен иметь прав больше необходимого
RUN addgroup -g 1001 -S nodejs && adduser -S nextjs -u 1001

COPY --from=builder /app/package.json /app/package-lock.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/prisma.config.ts ./
COPY --from=builder /app/next.config.ts ./
COPY --from=builder /app/tsconfig.json ./
COPY --from=builder /app/server.ts ./
COPY --from=builder /app/src ./src

USER nextjs

EXPOSE 3000
ENV PORT=3000
# HOSTNAME=0.0.0.0 обязателен: по умолчанию сервер слушает localhost,
# и снаружи контейнера в него не достучаться
ENV HOSTNAME=0.0.0.0

CMD ["npm", "run", "start"]
