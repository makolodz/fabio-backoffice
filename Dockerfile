# Back-office Fabio (Next.js + Prisma) pour Coolify.
FROM node:25-alpine AS base
# Node 24+ n'embarque plus corepack : on l'installe (il lit packageManager dans package.json).
RUN npm install -g --force corepack && corepack enable
WORKDIR /app

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm prisma generate
# DATABASE_URL factice : le build ne doit pas dépendre de la base.
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build pnpm build

FROM base AS run
# Version exposée par /health, fournie par le pipeline (SHA du commit).
ARG APP_VERSION=dev
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 APP_VERSION=$APP_VERSION
COPY --from=build /app /app
EXPOSE 3000
# Migrations (idempotentes) puis seed (fabmanager + machines, idempotent) puis serveur.
CMD ["sh", "-c", "pnpm prisma migrate deploy && pnpm prisma db seed && pnpm start"]
