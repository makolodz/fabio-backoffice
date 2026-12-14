# Fabio : back-office

Back-office Next.js du compagnon de fablab Fabio : API (applis mobile et landing, worker) et écrans du fabmanager. PostgreSQL via Prisma. Le cadrage commun aux quatre dépôts est dans [docs/PROJET.md](docs/PROJET.md).

> **Étape du parcours :** BUT MMI, 3e année (semestre 5, novembre-décembre 2026), en parallèle de mon alternance. SAÉ « IoT connecté » de l'IUT Clermont Auvergne, réalisée en solo en trois semaines.

Les autres dépôts du projet : [fabio-mobile](https://github.com/makolodz/fabio-mobile) (appli Expo), [fabio-worker](https://github.com/makolodz/fabio-worker) (terminal IoT sur le Raspberry Pi) et [landing](https://github.com/makolodz/landing) (site vitrine, en ligne sur [fabio.maxiko.fr](https://fabio.maxiko.fr)).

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

Variables (voir `.env.example`) : `DATABASE_URL`, `WORKER_API_TOKEN` (jeton partagé avec le worker), `GROQ_API_KEY` (**serveur uniquement**), `GROQ_MODEL` (défaut `openai/gpt-oss-120b`), `STALE_AFTER_SECONDS` (délai avant l'état « inconnu », défaut 120, à mesurer).

Tests de la validation IA : `pnpm tsx scripts/test-rule-schema.ts`.
Simulateur de worker (données marquées simulées) : `pnpm tsx scripts/simulate-worker.ts machine|measure …` (voir l'en-tête du script).

## Authentification

Jeton de session opaque (haché en base). Web : cookie `httpOnly`. Mobile : en-tête `Authorization: Bearer <token>` (le jeton est renvoyé par `POST /api/auth/login`). Une inscription (`/api/auth/register`) crée un compte `pending` que le fabmanager valide. Le worker utilise `WORKER_API_TOKEN`.

## API

| Route | Qui | Rôle |
|---|---|---|
| `POST /api/auth/register`, `/login`, `/logout`, `GET /api/me` | tous | Compte et session |
| `GET/POST /api/members`, `PATCH/DELETE /api/members/[id]` | fabmanager | CRUD des membres : créer, valider / désactiver, nom, e-mail, rôle, mot de passe, suppression avec ses données (RGPD) |
| `GET /api/machines` | connecté | Machines, état (« inconnu » si plus de mesure récente), modèle (groupe), état réel de la prise |
| `POST /api/machines`, `PATCH/DELETE /api/machines/[id]`, `POST /api/machines/import` | fabmanager | CRUD des machines (nom, type, modèle partagé), import CSV (`public/exemples/machines-generiques.csv`) |
| `POST /api/machines/[id]/plug` | fabmanager | Allumer / éteindre la prise (ordre pour le terminal, retour d'état par `machine_state.plugOn`) |
| `GET /api/machines/[id]/history?range=24h\|7d` | connecté | Historique moyenné des capteurs de la machine (graphiques de l'appli) |
| `GET/PUT /api/settings/closure` | lecture : connecté, réglage : fabmanager | Fermeture planifiée des prises (économies d'énergie) |
| `POST /api/pairing`, `GET /api/devices`, `GET /api/terminal` | fabmanager | Appairage Zigbee, appareils détectés avec leurs capacités, état du terminal |
| `GET/POST /api/admin/rules`, `PATCH/DELETE /api/admin/rules/[id]` | fabmanager | Moteur de règles « si … alors notifier » : créer, modifier, supprimer (toutes les règles) |
| `POST /api/push-tokens` | connecté | Jeton Expo Push du téléphone |
| `GET /api/stream` | connecté | Flux SSE : `machine_state`, `reservation_changed`, `command_changed`, `notification` (au seul destinataire), `alert_created` (fabmanager) |
| `GET/POST /api/reservations`, `DELETE /api/reservations/[id]` | connecté | Réservations (pas de chevauchement : contrainte en base). `model` au lieu de `machineId` : une unité libre du modèle est attribuée. Le fabmanager peut réserver pour un membre (`memberId`) |
| `PATCH /api/reservations/[id]` | fabmanager | Déplacer une réservation (machine, horaires) |
| `GET /api/notifications` | connecté | Notifications du membre |
| `GET/POST /api/rules`, `POST /api/rules/dictate`, `POST /api/rules/[id]/confirm`, `DELETE /api/rules/[id]` | connecté | Règles dictées (IA, schéma strict, notification seule) |
| `GET/POST /api/sensors`, `PATCH/DELETE /api/sensors/[id]`, `/api/thresholds`, `PATCH/DELETE /api/thresholds/[id]` | fabmanager | CRUD des capteurs et des seuils d'alerte |
| `GET /api/alerts`, `POST /api/alerts/[id]/ack`, `GET /api/history` | fabmanager | Alertes et historique |
| `GET /api/stock-items` | connecté | Inventaire des matières premières (catégorie, unité), en lecture pour les makers |
| `POST /api/stock-items`, `PATCH/DELETE /api/stock-items/[id]` | fabmanager | Saisie de l'inventaire |
| `GET/POST /api/summaries` | fabmanager | Résumé du soir (IA) |
| `POST /api/ingest/machine-state`, `/measurement`, `/alert`, `/relay-event` | worker | Le worker enregistre ce qu'il constate ou fait |
| `GET /api/worker/thresholds`, `/rules`; `POST /api/worker/evening-summary` | worker | Configuration à mettre en cache côté worker; déclencheur du résumé du soir |
| `GET /api/worker/commands`, `POST /api/worker/commands/[id]` | worker | Ordres en attente (prise, appairage) et compte rendu; un ordre de plus de 5 min est abandonné |
| `POST /api/worker/heartbeat` | worker | Battement toutes les 30 s (terminal en ligne, file d'attente, appareils détectés); renvoie la fermeture planifiée |

## Sécurité

- **Aucun lancement de machine à distance.** Seul le fabmanager peut allumer ou couper une **prise** (alimentation), jamais démarrer une impression ou une découpe. Les ordres passent par le terminal, qui rapporte l'état réel.
- Automatiquement, le terminal ne fait que **couper** : coupure de sécurité (température) et fermeture planifiée (une machine en marche n'est coupée qu'à son arrêt).
- Une règle (dictée ou créée dans le back-office) ne fait que **notifier**. L'IA ne commande jamais un actionneur.
- Les règles de sécurité (R1 et R3) vivent dans le worker, sans IA. Un échec de l'IA ne les affecte pas.
- Secrets uniquement dans `.env` (ignoré par git); la clé Groq n'est lue que côté serveur (`src/lib/ai/client.ts`).
- Données simulées signalées (`simulated`) dans la base et à l'écran.

## Écrans (fabmanager)

`/login`, puis : Machines (temps réel), Membres, Réservations, Seuils & alertes, Historique, Stocks, Résumé du soir.

## Notifications push (Expo Push)

Le serveur envoie les notifications des règles et des alertes de sécurité au service Expo Push
(`src/lib/push.ts`), avec les jetons enregistrés par l'appli. **Android exige Firebase (FCM)** :

1. Créer un projet sur console.firebase.google.com, y ajouter une appli Android `fr.maxiko.fabio`.
2. Télécharger `google-services.json` dans `mobile/` et ajouter `"googleServicesFile": "./google-services.json"` sous `android` dans `mobile/app.json`.
3. Firebase > Paramètres > Comptes de service > « Générer une clé privée » (JSON), puis `eas credentials` > Android > Google Service Account > FCM V1 : téléverser ce fichier. **Ne jamais le committer.**
4. Rebuild de l'APK (`eas build -p android --profile preview`).

Sans Firebase, l'appli garde des notifications locales (appli ouverte) et les rappels datés.

Guide pas à pas : `../docs/firebase-push.md`. Test : back-office > Terminal & capteurs > « Envoyer une notification de test » (`POST /api/push-tokens/test`).

## Données personnelles (RGPD)

La présence dans l'atelier peut révéler les habitudes des personnes : on ne stocke qu'un booléen
« quelqu'un est là » (radar, pas de caméra), jamais une identité. Durées de conservation
(`src/lib/retention.ts`, purge quotidienne) : présence 30 jours, autres mesures 90 jours,
notifications 90 jours, ordres au terminal 30 jours. Les comptes ne contiennent que nom, e-mail
et mot de passe haché (scrypt).

## Tests

`pnpm test` : validation stricte des règles (dictées ou non). Côté worker : `pnpm test`
(normalisation générique, seuils, R1, fermeture planifiée).

## Usage de l'IA

- **Dans le produit** : Groq (`openai/gpt-oss-120b`, API compatible OpenAI), appelé uniquement par
  le serveur, pour les règles dictées (sortie JSON validée par un schéma strict, relue par l'utilisateur
  avant activation) et le résumé du soir. Si l'IA ne répond pas, le reste fonctionne.
- **Pour développer** : Claude (Claude Code) a servi d'assistant de code, de rédaction et de relecture
  sur toutes les briques (back-office, worker, appli, landing, documentation). Les choix de sujet,
  de périmètre, de sécurité et les tests de bout en bout sont les miens.
