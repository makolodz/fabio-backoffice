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

# CLI Prisma pour les migrations au démarrage, à la version de package.json.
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

FROM node:25-alpine AS run
WORKDIR /app
# Version exposée par /health, fournie par le pipeline (SHA du commit).
ARG APP_VERSION=dev
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 APP_VERSION=$APP_VERSION
# Serveur Next autonome (inclut seulement les dépendances utilisées).
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
# Migrations (CLI Prisma) et seed (fichier compilé) : dossier séparé de /app.
COPY --from=tools /tools/node_modules /tools/node_modules
COPY --from=build /app/prisma /tools/prisma
COPY --from=build /app/prisma.config.ts /tools/prisma.config.ts
COPY --from=build /app/seed.mjs /tools/seed.mjs
ENV PATH=/tools/node_modules/.bin:$PATH
EXPOSE 3000
# Migrations (idempotentes) puis seed (fabmanager + machines, idempotent) puis serveur.
CMD ["sh", "-c", "cd /tools && prisma migrate deploy && node seed.mjs && cd /app && node server.js"]
