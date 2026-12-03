# Mode d'emploi : s'organiser pour travailler sur Fabio

Pour l'étudiant et pour un agent IA qui l'assiste. Lire d'abord [PROJET.md](PROJET.md).

## 1. Qui fait quoi

| L'étudiant décide et fait | L'agent IA propose et exécute |
|---|---|
| Les choix de produit, les priorités, ce qui est « fini » | Le code, les tests, la documentation, les vérifications |
| Les connexions et mots de passe (`eas login`, Coolify, GitHub) | Jamais de mot de passe saisi par l'agent |
| Le bouton **Deploy** de Coolify, les builds EAS payants | Préparer le déploiement et dire quoi vérifier après |
| Le branchement du matériel (dongle, capteurs) | Installer et configurer le logiciel du Pi par SSH |
| Les secrets (clé Groq, jeton du worker, clé Firebase) | Ne jamais les afficher, les committer ni les envoyer à un service externe |
| La déclaration d'usage de l'IA | Dire honnêtement ce qui a été généré |

Règle de base : l'agent ne pousse, ne déploie et ne supprime rien d'irréversible sans accord explicite de l'étudiant.

## 2. La boucle de travail

1. **Choisir une tâche** dans la liste du moment (section 5). Une seule à la fois.
2. **Lire** `PROJET.md`, puis le `AGENTS.md` du dépôt concerné.
3. **Cadrer** : une phrase qui dit ce qui doit marcher à la fin, et comment on le verra à l'écran. Si un choix de produit manque, poser la question avant de coder.
4. **Coder petit.** Un changement = un sujet. Ne pas mélanger correction, nouvelle fonction et refonte.
5. **Vérifier** (voir la définition de « fini » plus bas) avant d'annoncer que c'est terminé.
6. **Committer** avec un message clair, **pousser** seulement après accord.
7. **Déployer** si besoin (back-office : Deploy dans Coolify), puis **revérifier en prod**.
8. **Noter** dans le journal ce qui a été fait, décidé ou reporté.

### Travailler en parallèle (plusieurs sessions d'agent)

- Une tâche indépendante par session, avec un brief qui nomme les fichiers concernés et le résultat attendu.
- **Deux sessions qui écrivent ne touchent jamais les mêmes fichiers.** Sinon, une seule écrit à la fois, ou chacune a sa branche.
- Vérifier, relire et tester ce qui a été fait restent dans la même session que le code : on ne délègue pas la vérification.

## 3. Définition de « fini »

Une tâche n'est finie que si, pour le dépôt touché :

| Dépôt | Commandes qui doivent passer | Preuve à voir |
|---|---|---|
| `backoffice` | `pnpm lint`, `pnpm test`, `pnpm build` | La page ou la route fonctionne en local (et en prod après Deploy) |
| `mobile` | `npx tsc --noEmit`, `npx expo lint` | L'écran s'affiche dans l'émulateur ou sur le téléphone |
| `worker` | `pnpm typecheck`, `pnpm test` | Le scénario passe avec l'émulateur (`pnpm cmd ...`) |
| `landing` | `pnpm build` | La page s'affiche, Lighthouse relevé si le design change |

**CI** : chaque dépôt a un workflow GitHub Actions (`.github/workflows/ci.yml`) qui relance ces commandes à chaque push et chaque pull request, plus une recherche de secrets (gitleaks) sur tout l'historique. Une CI rouge se corrige avant de continuer. La clé cliente Firebase de `mobile/google-services.json` est volontairement exclue du scan (`mobile/.gitleaks.toml`).

Et dans tous les cas :
- Les invariants de sécurité de `PROJET.md` sont toujours vrais.
- Aucun secret dans le diff.
- Ce qui n'a **pas** pu être vérifié (matériel réel, push sur un vrai téléphone) est écrit tel quel, jamais présenté comme fait.
- La doc touchée (README, `docs/`) est à jour.

## 4. Git et déploiement

- Branche `main` (`master` pour le worker). Pour un changement risqué, travailler sur une branche courte, puis fusionner.
- Un commit par sujet, message en français qui dit l'effet du changement.
- Avant de pousser : relire `git diff` et vérifier qu'aucun `.env`, jeton ou clé n'est dedans.
- **Back-office** : push, puis Deploy dans Coolify, puis ouvrir la prod et tester la chose modifiée.
- **Mobile** : `eas build -p android --profile preview` produit l'APK ; désinstaller l'ancienne version si le package change.
- **Worker** : copier sur le Pi, redémarrer le service (`sudo systemctl restart fabio-worker`), lire `journalctl -u fabio-worker`.
- **Landing** : un push sur `main` redéploie automatiquement.

## 5. Gestion de projet (critère F)

Garder trois traces, courtes et datées :

1. **Le planning** (`docs/planning.md`, racine du projet) : jalons et cases à cocher, mis à jour à chaque fin de session.
2. **Le journal de bord** : une entrée par session de travail, sur ce modèle :

   ```
   ## 2026-12-02
   - Fait : …
   - Décidé : … (pourquoi)
   - Bloqué / reporté : …
   - Prochaine étape : …
   ```

3. **Les décisions** : une ligne par choix important, avec la légende **Décidé / Proposition / À valider / À vérifier**.

Une liste « reste à faire » priorisée vaut mieux qu'un planning parfait : en tête, ce qui est **noté et démontrable** (démo en direct, matériel, déploiement), ensuite le bonus.

## 6. Usage de l'IA : l'honnêteté d'abord

- L'IA a participé au code, aux tests et à la documentation de ce projet. C'est **déclaré** dans le README du back-office, section « Usage de l'IA », et doit y rester vrai.
- L'étudiant doit pouvoir **expliquer chaque partie** devant le jury : architecture, règles de sécurité, schéma de données, choix technologiques. Si une partie n'est pas comprise, la relire avec l'agent avant l'oral.
- Pas de chiffre, de mesure ni de résultat inventés : ce qui est simulé est dit simulé.

## 7. Préparer le rendu et la soutenance

| Livrable | Où | État à vérifier |
|---|---|---|
| Terminal IoT (A) | Pi : Mosquitto, worker, capteurs ; sinon émulateur, annoncé comme tel | Chaîne capteur → écran vue en vrai |
| API et back-office (B) | Prod + README (routes, sécurité, RGPD) | Tout fonctionne après le dernier Deploy ; jeu de données de démo en place |
| Appli Expo (C) | APK du dernier build | Installé, connecté, notification de test reçue |
| Landing (D) | Site publié | Lien valide, rapport Lighthouse |
| Qualité (E) | Tests, lint, README, secrets propres | `pnpm test` verts, historique git propre |
| Gestion de projet (F) | Planning, journal, décisions | À jour et daté |
| Soutenance (G) | PDF de présentation, notes, questions du jury | Démo répétée de bout en bout, avec un plan B par étape |

**Scénario de démo type (5 min, en direct)** : réserver une machine → créer une règle et voir la notification → allumer / éteindre une prise à distance → déclencher l'alerte de sécurité → ouvrir l'historique. Pour chaque étape, prévoir ce qu'on fait si ça échoue (émulateur, capture, vidéo).

## 8. Demandes types à un agent

- « Lis `docs/PROJET.md` et le `AGENTS.md` du dépôt, puis dis-moi en trois lignes ce que tu vas changer avant de le faire. »
- « Ajoute X. Vérifie avec lint, tests et build, et dis-moi ce que tu n'as pas pu vérifier. »
- « Relis ton diff : y a-t-il un secret, un invariant de sécurité cassé, une doc à mettre à jour ? »
- « Prépare le déploiement : qu'est-ce que je dois faire à la main, et comment je vérifie que ça marche en prod ? »
