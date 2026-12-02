# Tests

## 1. Tests automatisés de l'API

**Outil :** lanceur de tests intégré à Node.js (`node:test`, `assert`) et `fetch` natif, sans dépendance supplémentaire.

**Type :** tests d'intégration. L'API est démarrée dans le processus de test, sur un port libre, et interroge la vraie base MySQL du conteneur Docker. Chaque exécution crée ses propres données (2 utilisateurs, 1 livre) puis les supprime : les données de démonstration ne sont pas modifiées.

**Lancer les tests** (la base doit être démarrée avec `docker compose up -d`) :
```shell
npm test
```

**Résultat : 22 tests, 22 réussis.**

| Domaine | Ce qui est vérifié |
|---|---|
| Authentification et sécurité (7) | L'inscription ignore le rôle envoyé (pas d'auto-promotion admin) et hache le mot de passe avec bcrypt · email en double refusé (409) et mot de passe trop court refusé (400) · même message d'erreur pour un email inconnu et un mauvais mot de passe · jeton JWT dans un cookie `httpOnly`, jamais dans le corps de la réponse · ajout de livre réservé à l'admin (401 / 403) · profil d'un autre utilisateur inaccessible, hash jamais renvoyé · impossible de se donner le rôle admin |
| Emprunt (6) | Connexion obligatoire (401) · dates invalides refusées : `demain`, `2026-02-31`, hier, J+31 (400) · livre inexistant (404) · emprunt valide (201) enregistré au nom de l'utilisateur du jeton, même si un autre `id_utilisateur` est envoyé · livre déjà emprunté refusé (409) · historique avec statut « en cours » et date de retour prévue |
| Retour (4) | Impossible de signaler le retour de l'emprunt d'un autre (403) · retour enregistré à la date du jour, livre de nouveau disponible · double retour refusé (409) · l'historique conserve l'emprunt rendu |
| Concurrence (1) | 5 demandes d'emprunt simultanées du même livre : 1 acceptée, 4 refusées, un seul emprunt en base |
| Retards et rappels (3) | Un emprunt dont la date prévue est dépassée apparaît dans les retards avec le nombre de jours · pas d'alerte pour un utilisateur sans retard · rappels et liste complète réservés à l'admin |
| Bruteforce (1) | Connexion bloquée (429) après 10 tentatives |

**Contrôle de l'efficacité des tests :** en réintroduisant volontairement la faille d'origine (rôle pris depuis le formulaire d'inscription), le test correspondant échoue, ainsi que 6 autres qui en dépendent. Les tests détectent donc bien cette régression.

## 2. Tests automatisés du front

**Outils :** Vitest 5 (compatible avec Vite 8, déjà utilisé pour le build), React Testing Library, jsdom (navigateur simulé).

**Type :** tests de composants. Chaque composant est affiché dans un navigateur simulé, et l'API est remplacée par une fausse API (`mockFetch` dans `client/src/tests/setup.js`) qui renvoie des réponses choisies. Ces tests ne dépendent donc ni du serveur ni de la base. On vérifie ce que voit l'utilisateur (textes, boutons, liens) et les appels envoyés à l'API.

**Lancer les tests :**
```shell
cd client
npm test
```

**Résultat : 20 tests, 20 réussis.**

| Composant | Ce qui est vérifié |
|---|---|
| Fiche livre, `BookDetails` (9) | Visiteur non connecté : lien « Connectez-vous », pas de formulaire · utilisateur connecté : formulaire avec une date limitée de aujourd'hui à J+30, J+14 par défaut · livre emprunté : message, pas de bouton · emprunt : envoi du livre et de la date choisie, confirmation, statut mis à jour · message d'erreur de l'API affiché · suppression : bouton réservé à l'admin, confirmation obligatoire puis retour à la liste, rien n'est supprimé si l'admin annule, refus de l'API affiché (livre lié à des emprunts) |
| Mes emprunts, `MesEmprunts` (5) | Statuts « En retard (10 j) », « En cours », « Rendu » et dates au format français · ligne en retard surlignée · bouton de retour uniquement pour les livres non rendus · confirmation puis appel `PUT /api/emprunts/:id/retour` · aucun appel si l'utilisateur annule · visiteur non connecté invité à se connecter |
| Message de retard, `AlerteRetards` (4) | Rien d'affiché sans retard, ou si l'utilisateur n'est pas connecté · retards listés avec la date et les jours de retard, lien vers « Mes emprunts » · le message disparaît après le retour du livre |
| Dates, `utils/dates` (2) | Calcul en heure locale, y compris à 23 h 30 et lors d'un changement de mois ou d'année · format français |

**Contrôle de l'efficacité des tests :** en autorisant volontairement 31 jours dans le calendrier, puis en désactivant le rafraîchissement du message de retard, les 2 tests correspondants échouent.

## 3. Recette manuelle du front

| # | Scénario | Résultat attendu |
|---|---|---|
| 1 | Connexion avec `marc@lord.com` | Bandeau rouge « 1 emprunt en retard » sur toutes les pages |
| 2 | Mes emprunts → « Signaler le retour » → confirmer | Ligne passée à « Rendu », bandeau disparu |
| 3 | Fiche d'un livre disponible → choisir une date → « Emprunter » | Message de confirmation, statut « emprunté » |
| 4 | Le calendrier de la date de retour | Dates passées et au-delà de 30 jours non sélectionnables |
| 5 | Fiche d'un livre emprunté | « Ce livre est actuellement emprunté », pas de formulaire |
| 6 | Fiche d'un livre sans être connecté | Lien « Connectez-vous pour emprunter » |
| 7 | Connexion admin → Gestion des emprunts → « Envoyer les rappels » | Nombre de rappels envoyés, rappels visibles dans la console du serveur |
| 8 | Utilisateur simple qui ouvre `/admin/emprunts` | « Accès réservé aux administrateurs » |

Pour remettre l'emprunt de démonstration de Marc en retard :
```shell
docker exec library_mysql mysql -uroot -proot library -e "UPDATE emprunts SET date_retour_effective=NULL WHERE id_emprunt=1; UPDATE livres SET statut='emprunté' WHERE id=1;"
```

## 4. Problèmes rencontrés et solutions

| Problème | Cause | Solution |
|---|---|---|
| Le serveur ne démarrait pas | `baseUrl` et `path` non définis dans `app.js` | Variables définies, `BASE_URL` lue depuis `.env` |
| Front bloqué par le navigateur | CORS limité au domaine de production | Ajout de `http://localhost:5173` |
| La déconnexion faisait planter le serveur | `req.session.destroy()` sans gestion de session | Suppression du cookie avec `res.clearCookie` |
| Les boutons admin n'apparaissaient jamais | La route `/user-role` était déclarée après `/:id`, qui l'interceptait | Ordre des routes corrigé |
| Dates affichées avec un jour de décalage | Conversion des dates MySQL en objets `Date` en UTC | Option `dateStrings` de mysql2 |
| Une erreur SQL faisait tomber le serveur | `throw err` dans les callbacks | Gestionnaire d'erreurs central (500 sans détail technique) |
| Emprunt daté de la veille entre minuit et 1 h | MySQL tournait en UTC | `TZ: Europe/Paris` dans `docker-compose.yml` |
| Connexion à MySQL refusée après recréation du conteneur | Authentification `caching_sha2_password` sans TLS | Option `DB_ALLOW_PUBLIC_KEY_RETRIEVAL` (local uniquement) |
| Risque de double emprunt du même livre | Deux requêtes simultanées pouvaient voir le livre disponible | Transaction avec verrouillage de la ligne (`SELECT … FOR UPDATE`), validée par le test de concurrence |
| Boutons invisibles (blancs sur fond blanc) | La feuille de style du modèle Vite écrasait la charte | Règles retirées de `index.css` |
| `npm run lint` en échec (39 problèmes) | Imports `React` inutiles depuis le JSX transform, apostrophes non échappées, dépendances de hooks, `process` inconnu dans `vite.config.js`, et un vrai bug dans `App.jsx` : la condition `base === "/" \|\| "http://localhost:3000/"` était toujours vraie | Code corrigé, condition du `basename` réécrite, règle `prop-types` désactivée (non utilisée dans le projet) |
| Vite 5.4.21 signalé vulnérable par l'IDE (CVE critiques, dont une exécution de code à distance) | La branche 5 de Vite n'a plus de correctif | Passage à Vite 8, `@vitejs/plugin-react` 6 et Vitest 5. Build, tests et lint vérifiés après la mise à jour |
| `npm audit` : `react-router` (élevée) côté client, `tar` (critique) et `minimatch` (modérée) côté serveur | `react-router` 6 sans correctif · `tar` embarqué par `bcrypt` 5 à l'installation · `minimatch` 10 imposé par `nodemon`, sans version 10 corrigée | Passage à `react-router-dom` 7 et `bcrypt` 6 (hash existants toujours valides), `minimatch` 11 forcé sous `nodemon` via `overrides`. `npm audit` : 0 vulnérabilité côté client et côté serveur |
