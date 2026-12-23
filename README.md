# FASEG Entrepreneuriat

Portail de préinscription FASEG et espace administratif en React, TypeScript et Vite, avec une API Express et une base SQLite. Le navigateur communique uniquement avec l’API ; il n’accède jamais au fichier SQLite.

Application en ligne : https://faseg-formation-1.vercel.app/

## Déploiement Vercel et API

Le frontend est hébergé sur Vercel. Le fichier `vercel.json` transmet les requêtes `/api/*` au service Render `faseg-entrepreneuriat`, qui conserve la base SQLite sur son disque persistant, et renvoie les routes React vers `index.html`. Le Blueprint Render configure `APP_ORIGIN` avec le domaine Vercel afin d’autoriser les soumissions provenant du site public.

Déployez d’abord le Blueprint Render depuis ce dépôt, puis redéployez le projet Vercel. Vérifiez ensuite `https://faseg-formation-1.vercel.app/api/public/formations` : l’API doit répondre avec du JSON au lieu d’une page 404.

## Prérequis

- Node.js 22.12 ou plus récent
- npm

## Installation et démarrage

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

Le serveur API écoute sur `127.0.0.1:8787` et Vite sur `127.0.0.1:5173`. Le proxy Vite transmet les appels `/api` à Express. La base et le schéma SQLite sont initialisés automatiquement au premier démarrage. La série de formations informatiques FASEG est publiée automatiquement si elle n’existe pas encore.

## Préinscription des participants

La page publique `/` présente les sept modules (Word, Excel, PowerPoint, Algorithmique, Programmation web, VB.Net et Bases de données) et les modalités. La page `/inscription` est dédiée à la préinscription : le participant choisit un module et transmet ses coordonnées. La page `/equipe-dirigeante` présente le ministre et la vice-ministre de l’Entrepreneuriat de la Délégation facultaire de la FASEG. Le programme est proposé en présentiel à l’UNIKIN ; les frais annoncés sont de 5 000 CDF d’inscription et 5 000 CDF de formation. Le calendrier et la durée seront communiqués après la préinscription, sans date inventée.

La préinscription ne demande aucun paiement en ligne. Elle recueille le module choisi, le nom, l’adresse e-mail, le téléphone et le consentement au traitement des coordonnées. Les demandes sont enregistrées au statut « en attente » et gérées depuis « Formations » → « Inscriptions » par les rôles pédagogiques autorisés. Les doublons par adresse e-mail et formation sont refusés ; les soumissions publiques sont limitées en fréquence. Contact : 0821371765 · akelawastephane7@gmail.com.

## Créer le premier compte ministre

Après avoir configuré `.env`, lancez :

```powershell
npm run create-admin
```

Le script demande les coordonnées et le mot de passe dans le terminal, sans afficher le mot de passe saisi. Le compte initial reçoit le rôle ministre. Depuis « Accès & équipe », le ministre peut créer directement des comptes actifs, leur attribuer un rôle et choisir un mot de passe initial à transmettre par un canal sécurisé. Les demandes publiques sur `/register` restent en attente jusqu’à leur approbation.

## Rôles et périmètre d’accès

- **Ministre** — administration complète, création des comptes et attribution de tous les rôles.
- **Vice-ministre** — formations et inscriptions, sans comptes ni finances.
- **DirCab** — consultation du tableau de bord et de l’équipe, sans modification des accès.
- **Secrétaire** — suivi des inscriptions, sans création de comptes ni finances.
- **Chargé de formation** — gestion des formations et des inscriptions.
- **Formateur** — consultation pédagogique.
- **Communication** — accès au catalogue, sans données personnelles ou financières.
- **Trésorier** — accès financier.
- **Responsable pédagogique** et **responsable technique** — rôles spécialisés existants.

Les permissions sont vérifiées par l’API ; masquer une page dans l’interface ne remplace jamais le contrôle serveur. Les comptes créés par un ministre sont actifs immédiatement et peuvent se connecter avec leur e-mail et le mot de passe initial.

## Configuration

Les paramètres sont définis dans `.env` :

| Variable | Rôle |
| --- | --- |
| `NODE_ENV` | Utilisez `production` pour un déploiement. |
| `PORT` | Port HTTP du serveur Express, `8787` par défaut. |
| `APP_ORIGIN` | Origine publique exacte du portail. Render fournit automatiquement `RENDER_EXTERNAL_URL`; définissez `APP_ORIGIN` si vous utilisez un domaine personnalisé. |
| `DATABASE_PATH` | Fichier SQLite, `./data/faseg.sqlite` par défaut. Sur Render, utilisez `/var/data/faseg.sqlite` avec le disque persistant configuré. |
| `SESSION_HOURS` | Durée maximale d’une session. |
| `PASSWORD_RESET_MINUTES` | Durée de validité d’un lien de réinitialisation. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Configuration SMTP requise pour envoyer les liens de récupération. |

Gardez `.env` et le fichier de base de données hors du contrôle de version. En production, utilisez HTTPS et configurez le SMTP pour activer les courriels de récupération. Définissez `APP_ORIGIN` sur l’URL publique, sauf sur Render où `RENDER_EXTERNAL_URL` est fourni automatiquement. L’API sert le build React après compilation.

## Vérification et production

```powershell
npm run typecheck
npm run build
npm start
```

`npm start` démarre l’API et sert `dist` si le build existe. Les sessions sont conservées côté serveur sous forme de jetons hachés ; les cookies sont `HttpOnly`, et les requêtes de modification vérifient l’origine et le jeton CSRF. Les rôles sont contrôlés par l’API, indépendamment de la navigation du client.

## Déploiement sur Render

Le fichier `render.yaml` configure le service Node, la compilation, le contrôle de disponibilité, la région de Francfort et un disque persistant de 1 Go monté sous `/var/data`. Le fichier `.node-version` fixe Node.js à 22.12.0. SQLite exige ce disque et une seule instance ; le plan Render « starter » et le stockage persistant sont payants. Ne retirez pas le disque et ne passez pas à un plan sans disque : le système de fichiers éphémère ne conserverait pas les inscriptions et les comptes.

1. Publiez le projet dans un dépôt Git privé relié à GitHub ou GitLab. `.gitignore` exclut déjà `.env`, `data/` et la base SQLite locale : aucune donnée locale n’est envoyée avec le code.
2. Dans le tableau de bord Render, créez un **Blueprint** à partir de ce dépôt et appliquez `render.yaml`. Render déploie ensuite le service et fournit son URL `onrender.com`; `RENDER_EXTERNAL_URL` est utilisée automatiquement pour sécuriser les requêtes et les cookies.
3. Si vous ajoutez un domaine personnalisé, configurez `APP_ORIGIN` avec son origine HTTPS exacte, par exemple `https://formations.example.org`.
4. Après le premier déploiement, ouvrez le **Shell** du service Render et lancez `npm run create-admin` pour créer le premier compte ministre dans la base persistante.
5. Pour activer la récupération de mot de passe, configurez les variables SMTP du tableau « Configuration » dans l’environnement Render. Sans fournisseur SMTP, le reste du portail fonctionne, mais aucun courriel de récupération n’est envoyé.

Le premier démarrage crée automatiquement une base neuve et y publie le programme FASEG. La base locale `data/faseg.sqlite` reste sur cet ordinateur ; ses inscriptions et comptes ne sont pas transférés.

## Parcours

- `/` — présentation publique du programme et de l’équipe.
- `/inscription` — choix du module et préinscription aux formations.
- `/equipe-dirigeante` — présentation du ministre et de la vice-ministre de l’Entrepreneuriat.
- `/login` — connexion à l’espace administratif.
- `/register` — demande d’accès en attente d’approbation.
- `/forgot-password` et `/reset-password` — récupération par e-mail avec SMTP.
- `/dashboard` — synthèse opérationnelle.
- `/admin/access`, `/admin/formations`, `/admin/finances`, `/admin/reports`, `/admin/settings` — gestion selon les rôles attribués.

## Installation de l’application

Le portail fournit un manifeste PWA, des icônes adaptées aux lanceurs mobiles et un service worker qui met en cache l’interface et les ressources statiques consultées. Les appels `/api` ne sont jamais mis en cache : les données et la connexion demandent toujours un accès réseau. Sur les navigateurs compatibles, utilisez « Installer l’application » ; sur iPhone/iPad, ouvrez le portail dans Safari puis choisissez « Partager » → « Sur l’écran d’accueil ».

L’installation sur un téléphone nécessite que le portail soit accessible via une origine HTTPS publique. `localhost` et `127.0.0.1` sont des exceptions sécurisées pour le développement sur l’ordinateur, mais ne rendent pas le serveur local accessible aux téléphones.

Les emblèmes institutionnels sont servis depuis `public/assets/images/`.
