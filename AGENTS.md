# Back-office : guide pour agent IA

> Contexte commun aux quatre dépôts Fabio, invariants de sécurité et conventions : [PROJET.md](https://github.com/makolodz/fabio-backoffice/blob/main/docs/PROJET.md). Organisation du travail : [TRAVAIL.md](https://github.com/makolodz/fabio-backoffice/blob/main/docs/TRAVAIL.md). Lis-les d'abord ; ce fichier ne couvre que ce dépôt.

## Ce dépôt

API et écrans du fabmanager (Next.js 16 App Router), base PostgreSQL via Prisma 7, IA Groq côté serveur, notifications Expo Push. C'est le **centre** du projet : l'appli mobile, le worker et la landing parlent tous à cette API.

## Commandes

```bash
pnpm install
cp .env.example .env                              # puis remplir ; .env est ignoré par git
POSTGRES_PASSWORD=... docker compose up -d        # PostgreSQL de dev
pnpm prisma migrate dev                           # applique les migrations (à relancer après un changement de schéma)
pnpm prisma db seed                               # fabmanager initial + 2 machines
pnpm dev                                          # http://localhost:3000
pnpm lint && pnpm test && pnpm build              # à faire passer avant de dire « fini »
pnpm tsx scripts/seed-sensors.ts                  # capteurs de démo (topics Zigbee2MQTT)
pnpm tsx scripts/simulate-worker.ts ...           # simule un worker (données marquées simulées)
```

Après un changement de `prisma/schema.prisma` : `pnpm prisma migrate dev --name <nom>`, puis **redémarrer** `pnpm dev` (client Prisma régénéré dans `src/generated`, ignoré par git).

## Carte du code

| Chemin | Contenu |
|---|---|
| `src/app/api/**/route.ts` | Les routes de l'API (liste détaillée dans `README.md`, section API) |
| `src/app/(admin)/*` | Écrans du fabmanager : machines, membres, réservations, règles, stocks, terminal et capteurs, seuils, historique, résumé |
| `src/components/ui.tsx` | Composants et classes de style partagés (`btn`, `Card`, `Badge`…) : les réutiliser |
| `src/lib/auth.ts` | `requireAuth`, `jsonError`, rôles |
| `src/lib/worker-auth.ts` | Authentification par jeton pour `/api/worker/*` et `/api/ingest/*` |
| `src/lib/events.ts` | `publish(...)` : événements SSE vers `/api/stream` |
| `src/lib/rules/engine.ts` | Moteur de règles : déclencheurs, délai de 10 min entre deux notifications, notification, push |
| `src/lib/ai/` | Dictée de règle, schéma zod strict, résumé du soir |
| `src/lib/push.ts`, `retention.ts`, `settings.ts` | Push Expo, purge RGPD, réglages (fermeture planifiée) |
| `prisma/schema.prisma`, `prisma/migrations/`, `prisma/seed.ts` | Modèle de données, migrations SQL (dont la contrainte anti-chevauchement), seed |

## Règles propres à ce dépôt

- Toute route commence par `requireAuth` (rôle vérifié) ou, pour le worker, par la vérification de son jeton. Valider le corps avec **zod**.
- Une réservation passe par la base : en cas de conflit, répondre **409**, ne pas ajouter de contrôle concurrent côté code.
- Publier un événement SSE (`publish`) quand l'état visible par les écrans change (machine, réservation, notification).
- L'IA : sortie toujours validée par `rule-schema.ts` ; une règle dictée ne peut que notifier. Ne jamais appeler Groq depuis le navigateur.
- Les migrations ne tournent **plus au démarrage** de l’application : le pipeline publie une image `maximekolodz/fabio-backoffice:migrate` (`prisma migrate deploy` puis seed) à lancer **avant chaque déploiement** qui change le schéma, depuis une machine qui atteint la base (VPN) : `docker run --rm -e DATABASE_URL=... -e SEED_FABMANAGER_EMAIL=... -e SEED_FABMANAGER_PASSWORD=... maximekolodz/fabio-backoffice:migrate`. Toute migration doit être sûre à rejouer sur la prod et ne pas supprimer de données sans accord.
- **Déploiement manuel** : après un push, cliquer Deploy dans Coolify (https://fabioffice.maxiko.fr), puis tester la modification en prod.
- Tests : `pnpm test` (validation du schéma de règles IA). Ajouter un test quand une logique pure est ajoutée.

---

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
