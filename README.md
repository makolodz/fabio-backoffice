# Fabio — back-office

Back-office Next.js du compagnon de fablab Fabio : API (applis mobile et landing, worker) et écrans du fabmanager. PostgreSQL via Prisma. Voir `../docs/` pour le cadrage.

## Démarrer en local

```bash
eval "$(fnm env --shell bash)" && fnm use 22.23.4
pnpm install
cp .env.example .env            # puis remplir (le fichier .env est ignoré par git)
POSTGRES_PASSWORD=... docker compose up -d     # PostgreSQL de développement
pnpm prisma migrate dev          # schéma + contraintes SQL
pnpm prisma db seed              # fabmanager (SEED_FABMANAGER_*) + 2 machines
pnpm dev                         # http://localhost:3000
```

Variables (voir `.env.example`) : `DATABASE_URL`, `WORKER_API_TOKEN` (jeton partagé avec le worker), `ANTHROPIC_API_KEY` (**serveur uniquement**), `ANTHROPIC_MODEL` (défaut `claude-opus-5-5`), `STALE_AFTER_SECONDS` (délai avant l'état « inconnu », défaut 120, à mesurer).

Tests de la validation IA : `pnpm tsx scripts/test-rule-schema.ts`.
Simulateur de worker (données marquées simulées) : `pnpm tsx scripts/simulate-worker.ts machine|print|measure …` (voir l'en-tête du script).

## Authentification

Jeton de session opaque (haché en base). Web : cookie `httpOnly`. Mobile : en-tête `Authorization: Bearer <token>` (le jeton est renvoyé par `POST /api/auth/login`). Une inscription (`/api/auth/register`) crée un compte `pending` que le fabmanager valide. Le worker utilise `WORKER_API_TOKEN`.

## API

| Route | Qui | Rôle |
|---|---|---|
| `POST /api/auth/register`, `/login`, `/logout`, `GET /api/me` | tous | Compte et session |
| `GET /api/members`, `PATCH /api/members/[id]` | fabmanager | Valider / désactiver un membre |
| `GET /api/machines` | connecté | Machines et état (« inconnu » si plus de mesure récente) |
| `GET /api/stream` | connecté | Flux SSE : `machine_state`, `reservation_changed`, `print_job` (propriétaire + fabmanager), `alert_created` (fabmanager) |
| `GET/POST /api/reservations`, `DELETE /api/reservations/[id]` | connecté | Réservations (pas de chevauchement : contrainte en base) |
| `GET/POST /api/print-jobs`, `DELETE /api/print-jobs/[id]` | connecté | Demande de lancement à distance : imprimante 3D uniquement, libre, réservation en cours |
| `GET /api/notifications` | connecté | Notifications du membre |
| `GET/POST /api/rules`, `POST /api/rules/dictate`, `POST /api/rules/[id]/confirm`, `DELETE /api/rules/[id]` | connecté | Règles dictées (IA, schéma strict, notification seule) |
| `GET/POST /api/sensors`, `/api/thresholds`, `PATCH/DELETE /api/thresholds/[id]` | fabmanager | Capteurs et seuils d'alerte |
| `GET /api/alerts`, `POST /api/alerts/[id]/ack`, `GET /api/history` | fabmanager | Alertes et historique |
| `GET/POST /api/stock-items`, `PATCH/DELETE /api/stock-items/[id]` | fabmanager | Stocks saisis à la main |
| `GET/POST /api/summaries` | fabmanager | Résumé du soir (IA) |
| `POST /api/ingest/machine-state`, `/measurement`, `/alert`, `/relay-event`, `/print-job` | worker | Le worker enregistre ce qu'il constate ou fait |
| `GET /api/worker/thresholds`, `/rules`, `/print-jobs`; `POST /api/worker/evening-summary` | worker | Configuration à mettre en cache côté worker; déclencheur du résumé du soir |

## Sécurité

- **Aucune route ne commande une machine.** Le lancement d'impression crée une demande que le worker exécute; laser et CNC sont refusés dans le code et par une contrainte SQL (`remote_start_allowed`).
- Les règles de sécurité (R1 à R4) vivent dans le worker, sans IA. Un échec de l'IA ne les affecte pas.
- Secrets uniquement dans `.env` (ignoré par git); la clé Claude n'est lue que côté serveur (`src/lib/ai/client.ts`).
- Données simulées signalées (`simulated`) dans la base et à l'écran.

## Écrans (fabmanager)

`/login`, puis : Machines (temps réel), Membres, Réservations, Seuils & alertes, Historique, Stocks, Résumé du soir.
