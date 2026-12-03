# Fabio : le projet vu par un agent IA

Document de référence **commun aux quatre dépôts**. Les `AGENTS.md` de chaque dépôt ne contiennent que ce qui lui est propre et renvoient ici. Lis ce fichier en premier, puis celui du dépôt sur lequel tu travailles. Le mode d'emploi pour s'organiser est dans [TRAVAIL.md](TRAVAIL.md).

## Le projet en cinq lignes

Fabio est le compagnon d'un fablab. Les **makers** voient l'état des machines, réservent et sont prévenus. Le **fabmanager** surveille la sécurité, pilote les prises, gère membres, machines, règles et matières. Des capteurs Zigbee (prises qui mesurent la puissance, radar de présence, air, température) remontent leurs mesures. Deux règles de sécurité **sans IA** tournent sur place. L'IA ne sert qu'à transformer une phrase en règle de notification et à rédiger le résumé du soir.

Contexte : SAÉ « fil rouge IoT connecté » (BUT MMI 3, IUT Clermont Auvergne), projet **solo**. Barème : terminal IoT 20, API / back-office 20, appli Expo 20, landing 10, qualité 15, gestion de projet 5, soutenance et démo 10. Une fonction non démontrée vaut 0.

## Les dépôts

| Dépôt (GitHub, privé) | Dossier local | Rôle | Stack | Mise en ligne |
|---|---|---|---|---|
| `makolodz/fabio-backoffice` | `backoffice/` | API + écrans du fabmanager, base de données, IA, push | Next.js 16, Prisma 7, PostgreSQL | **Manuelle** : bouton Deploy dans Coolify, https://fabioffice.maxiko.fr. Les migrations s'appliquent au démarrage du conteneur |
| `makolodz/fabio-mobile` | `mobile/` | Appli des makers (et fabmanager) | Expo SDK 58, React Native, Expo Router | Build EAS (APK), package `fr.maxiko.fabio` |
| `makolodz/fabio-worker` | `worker/` | Terminal IoT sur le Raspberry Pi : lit les capteurs, applique les règles de sécurité, exécute les ordres | Node 22, TypeScript, MQTT | Service systemd `fabio-worker` sur le Pi |
| `makolodz/landing` | `landing/` | Site vitrine | Astro | Cloudflare, automatique à chaque push sur `main` |

Le dossier `docs/` à la racine du projet (cadrage, exigences, sécurité, MQTT, IA, planning, présentation, questions du jury) n'est pas sous git.

## La chaîne de données

```
Capteurs Zigbee -> Zigbee2MQTT -> Mosquitto -> worker -> API (HTTPS, Bearer WORKER_API_TOKEN)
                                                            |
                              SSE /api/stream <- back-office -> appli mobile + écrans web
```

- Sans matériel, l'émulateur du worker (broker aedes + appareils factices) joue les capteurs. Tout ce qui est simulé est marqué **simulé** à l'écran.
- Les ordres vont dans l'autre sens : le fabmanager demande (appli ou back-office), la commande est stockée en base, le worker la relève toutes les 3 s, l'exécute sur la prise, puis rapporte l'**état réel** renvoyé par la prise. Une commande non exécutée expire après 5 min.
- Le worker garde en cache la configuration, la fermeture planifiée et une file de mesures : sans Internet, la sécurité et la fermeture continuent.

## Invariants de sécurité (à ne jamais casser)

1. **L'IA ne commande jamais un actionneur.** Les règles dictées par l'IA et les règles créées dans le back-office ne font que **notifier**. La sortie de l'IA est validée par un schéma zod strict ; une action non autorisée est refusée.
2. **Les règles de sécurité vivent dans le worker, sans IA** : R1 (une machine tourne et l'atelier est vide depuis un délai : alerte) et la règle température (au-dessus du seuil : alerte et coupure de la prise). Le code et le README du worker la nomment R3, la présentation la nomme R2 : c'est la même règle.
3. **Le worker ne fait que couper tout seul.** Il ne rallume une prise que sur ordre explicite du fabmanager. Allumer une prise ne lance aucune machine.
4. **Fermeture planifiée** : à l'heure choisie, tout est coupé, **sauf** une machine en marche, coupée seulement à la fin de son travail. Elle tourne une fois par jour et fonctionne hors ligne.
5. **Capteur muet = « inconnu »**, jamais « libre » ni « personne ». Même logique pour la présence.
6. **Réservations** : la contrainte `EXCLUDE USING gist` de PostgreSQL est le seul juge des chevauchements (HTTP 409). Ne jamais la contourner par un contrôle côté code.
7. **Secrets** : ne jamais committer `.env`, `GROQ_API_KEY`, `WORKER_API_TOKEN`, ni la clé de compte de service Firebase (`*firebase-adminsdk*.json`). L'IA est appelée **côté serveur uniquement**. Toute variable `EXPO_PUBLIC_*` est publique : aucun secret dedans.
8. **RGPD** : durées de conservation appliquées par la purge (`src/lib/retention.ts`) : présence 30 jours, mesures 90 jours, notifications 90 jours, commandes 30 jours. Supprimer un membre supprime ses données.
9. **Rôles** : `maker` ou `fabmanager`. Chaque route vérifie qui appelle. Un nouveau compte est « en attente » jusqu'à validation. Le worker s'authentifie avec son propre jeton.

## Conventions

- Langue : textes d'interface, commentaires, commits et docs en **français**. Identifiants de code en anglais ou en français selon le fichier existant : suis l'existant.
- TypeScript partout. Validation des entrées de l'API avec **zod**. Réponses d'erreur par `jsonError(status, message)`.
- Après toute modification de schéma : `pnpm prisma migrate dev --name ...` puis redémarrer le serveur de dev (le client Prisma est généré dans `src/generated`, ignoré par git).
- Légende de la doc `docs/` : **Décidé** (on n'y revient pas), **Proposition**, **À valider**, **À vérifier** (jamais de chiffre ni de référence inventés).
- Gestionnaire de paquets : **pnpm**. Node 22 (installé avec fnm sur le poste de dev).
- Message de commit : une phrase courte au présent ou nominale, en français, qui dit ce que le changement apporte (voir `git log`).

## Pièges connus

- **Next.js 16 et Expo SDK 58 sont plus récents que ta mémoire.** Lis la doc de la version installée avant d'écrire du code (voir les `AGENTS.md`).
- Le back-office n'est **pas** redéployé par un push : il faut cliquer Deploy dans Coolify, sinon la prod garde l'ancien code.
- Les routes du worker sont sous `/api/worker/*` et `/api/ingest/*`, protégées par le jeton du worker, pas par une session.
- `mobile/.env` peut contenir une adresse IP locale périmée : vérifier `EXPO_PUBLIC_API_URL` avant de tester sur téléphone (émulateur Android : `http://10.0.2.2:3000`).
- Notifications push : Android exige Firebase (FCM V1). Le guide est dans `docs/firebase-push.md` du dossier racine.
- Il n'y a pas de limite de tentatives sur la connexion : c'est une limite connue du projet, à ne pas cacher.
- Un test de la prod avec de faux capteurs laisse des données « réelles » : nettoyer ensuite (supprimer le capteur de test dans le back-office).

## Où trouver quoi

| Besoin | Endroit |
|---|---|
| Liste des routes de l'API | `README.md` de ce dépôt, section API |
| Règles de sécurité et analyse de risques | `docs/securite.md` (racine du projet) |
| Topics MQTT et tables | `docs/donnees-mqtt.md` (racine) |
| Conception de l'IA | `docs/ia.md` (racine) et `src/lib/ai/` |
| Fonctionnement du moteur de règles | `src/lib/rules/engine.ts` |
| Modèle de données | `prisma/schema.prisma` |
| Préparer l'oral | `docs/fabio-presentation-notes.md` et `docs/fabio-questions-jury.md` (racine) |
