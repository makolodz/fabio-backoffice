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
# Seed compilé en un seul fichier JS (client Prisma, adapter et pg inclus) : pas besoin de tsx au runtime.
RUN pnpm exec esbuild prisma/seed.ts --bundle --platform=node --format=esm --banner:js="import{createRequire}from'node:module';const require=createRequire(import.meta.url);" --outfile=/app/seed.mjs

# CLI Prisma pour l'image de migration, à la version de package.json.
FROM node:25-alpine AS tools
WORKDIR /tools
COPY package.json ./app-package.json
RUN node -e ' \
  const p = require("./app-package.json"); \
  const all = { ...p.dependencies, ...p.devDependencies }; \
  const keep = ["prisma", "dotenv"]; \
  const deps = Object.fromEntries(keep.map((k) => [k, all[k]])); \
  require("fs").writeFileSync("package.json", JSON.stringify({ name: "tools", private: true, dependencies: deps })); \
' && npm install --omit=dev --no-audit --no-fund && npm cache clean --force

# Image de migration : à lancer AVANT chaque déploiement qui change le schéma
# (docker run --rm -e DATABASE_URL=... -e SEED_FABMANAGER_EMAIL=... -e SEED_FABMANAGER_PASSWORD=... <image>:migrate)
FROM node:25-alpine AS migrate
WORKDIR /tools
COPY --from=tools /tools/node_modules ./node_modules
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/prisma.config.ts ./prisma.config.ts
COPY --from=build /app/seed.mjs ./seed.mjs
ENV PATH=/tools/node_modules/.bin:$PATH
# Migrations (idempotentes) puis seed (fabmanager + machines, idempotent).
CMD ["sh", "-c", "prisma migrate deploy && node seed.mjs"]

# Image de l'application (dernière étape = cible par défaut). Ne migre pas la base.
FROM node:25-alpine AS run
WORKDIR /app
# Version exposée par /health, fournie par le pipeline (SHA du commit).
ARG APP_VERSION=dev
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 APP_VERSION=$APP_VERSION
# Serveur Next autonome (inclut seulement les dépendances utilisées).
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
EXPOSE 3000
CMD ["node", "server.js"]
