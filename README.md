# FASEG Entrepreneuriat

Portail de préinscription FASEG et espace administratif en React, TypeScript et Vite, avec une API Express, PostgreSQL hébergé sur Supabase et Supabase Auth. Le navigateur communique uniquement avec l’API pour accéder aux données administratives.

Application en ligne : https://faseg-formation-1.vercel.app/

## Déploiement Vercel et API

Le frontend est hébergé sur Vercel. Le fichier `vercel.json` transmet les requêtes `/api/*` au service Render `faseg-entrepreneuriat`, qui se connecte à Supabase, et renvoie les routes React vers `index.html`. Le Blueprint Render configure `APP_ORIGIN` avec le domaine Vercel afin d’autoriser les soumissions provenant du site public.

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

Le serveur API écoute sur `127.0.0.1:8787` et Vite sur `127.0.0.1:5173`. Le proxy Vite transmet les appels `/api` à Express. Configurez d’abord les variables Supabase dans `.env`. Au démarrage, l’API vérifie la connexion PostgreSQL et publie la série de formations informatiques FASEG si elle n’existe pas encore.

## Préinscription des participants

La page publique `/` présente les sept modules (Word, Excel, PowerPoint, Algorithmique, Programmation web, VB.Net et Bases de données) et les modalités. La page `/inscription` est dédiée à la préinscription : le participant choisit un module et transmet ses coordonnées. La page `/equipe-dirigeante` présente le ministre et la vice-ministre de l’Entrepreneuriat de la Délégation facultaire de la FASEG. Le programme est proposé en présentiel à l’UNIKIN ; les frais annoncés sont de 5 000 CDF d’inscription et 5 000 CDF de formation. Le calendrier et la durée seront communiqués après la préinscription, sans date inventée.

La préinscription ne demande aucun paiement en ligne. Elle recueille le module choisi, le nom, l’adresse e-mail, le téléphone et le consentement au traitement des coordonnées. Une autorisation WhatsApp distincte, facultative et décochée par défaut, est demandée avant toute transmission des coordonnées au compte de l’équipe. Les demandes sont enregistrées au statut « en attente » et gérées depuis « Formations » → « Inscriptions » par les rôles pédagogiques autorisés. Les doublons par adresse e-mail et formation sont refusés ; les soumissions publiques sont limitées en fréquence. Contact : 0821371765 · akelawastephane7@gmail.com.

Après l’envoi, le participant reçoit un accusé de réception PDF personnalisé avec sa référence, le parcours choisi, des conseils d’orientation, les modalités connues, les trois logos institutionnels et des emplacements de signature manuscrite. Le document précise qu’il ne vaut ni admission définitive, ni réservation de place, ni preuve de paiement ; les emplacements ne sont pas signés électroniquement. Le téléchargement démarre automatiquement et reste disponible sur la page de confirmation.

### Notification WhatsApp Business

Pour activer l’alerte automatique au compte `+243 821 371 765`, configurez WhatsApp Business Cloud API dans Meta et ajoutez dans l’environnement du serveur :

### Où trouver les quatre valeurs Meta

- `WHATSAPP_ACCESS_TOKEN` : dans **Meta for Developers → My Apps → votre application → WhatsApp → API Setup**, utilisez le jeton temporaire pour un test. Pour une utilisation permanente, créez un **System User** dans **Meta Business Settings → Users → System Users**, attribuez les permissions WhatsApp nécessaires, puis générez un jeton permanent.
- `WHATSAPP_PHONE_NUMBER_ID` : dans **Meta for Developers → My Apps → WhatsApp → API Setup**, sélectionnez le numéro connecté et copiez la valeur **Phone number ID**. Ce n’est pas le numéro téléphone affiché.
- `WHATSAPP_TEMPLATE_NAME` : dans **WhatsApp Manager → Message templates**, ouvrez le modèle approuvé et copiez son nom exact, sans espaces ni majuscules différentes.
- `WHATSAPP_GRAPH_API_VERSION` : dans **Meta for Developers → WhatsApp → API Setup**, utilisez la version Graph affichée dans l’exemple d’appel, au format `vNN.0`, par exemple `v22.0`.

Le modèle approuvé doit contenir six paramètres de corps dans cet ordre : référence, nom, formation, module, adresse e-mail et téléphone. Exemple de contenu :

```text
Nouvelle préinscription FASEG
Référence : {{1}}
Nom : {{2}}
Formation : {{3}}
Module : {{4}}
E-mail : {{5}}
Téléphone : {{6}}
```

| Variable | Rôle |
| --- | --- |
| `WHATSAPP_ACCESS_TOKEN` | Jeton d’accès Cloud API ; gardez-le secret et configurez-le uniquement dans l’environnement Vercel. |
| `WHATSAPP_PHONE_NUMBER_ID` | Identifiant du numéro expéditeur fourni par Meta. |
| `WHATSAPP_ADMIN_PHONE` | Destinataire au format international sans `+` ; valeur prévue : `243821371765`. |
| `WHATSAPP_TEMPLATE_NAME` | Nom d’un modèle Meta approuvé pour les messages initiés par l’entreprise. |
| `WHATSAPP_TEMPLATE_LANGUAGE` | Langue approuvée du modèle, par exemple `fr` ou `fr_CD`. |
| `WHATSAPP_GRAPH_API_VERSION` | Version Graph API actuellement prise en charge par votre application Meta, au format `vNN.0`. |

Le modèle doit comporter six paramètres de corps, dans cet ordre : référence, nom, formation, module, adresse e-mail et téléphone. L’envoi au compte administrateur est automatique dès qu’une préinscription est enregistrée. Les préinscriptions restent enregistrées si la configuration est absente ou si Meta rejette l’envoi ; la page de confirmation signale alors explicitement que l’alerte n’a pas abouti. Un statut « accepté » signifie que l’API Meta a accepté le message, pas qu’il a été livré ou lu. Les secrets ne doivent jamais être ajoutés au dépôt ; renseignez-les dans les paramètres d’environnement Vercel.

## Créer le premier compte ministre

Après avoir configuré `.env`, lancez :

```powershell
npm run create-admin
```

Le script demande les coordonnées et le mot de passe dans le terminal, sans afficher le mot de passe saisi. Le compte initial reçoit le rôle ministre. Depuis « Accès & équipe », le ministre peut créer directement des comptes actifs, leur attribuer un rôle et choisir un mot de passe initial à transmettre par un canal sécurisé. Les demandes publiques sur `/register` restent en attente jusqu’à leur approbation.

## Rôles et périmètre d’accès

- **Ministre** — administration complète, création des comptes et validation des activités, programmes, projets et partenariats.
- **Vice-ministre** — formations, inscriptions et validation des activités, projets et partenariats, sans comptes ni finances.
- **DirCab** — consultation du tableau de bord et de l’équipe ; préparation des dossiers de coordination et accès au registre partenaires.
- **Secrétaire** — suivi des inscriptions, préparation des activités et projets, et consultation des candidatures, sans création de comptes ni finances.
- **Chargé de formation** — gestion des formations, des inscriptions et des initiatives.
- **Formateur** — consultation pédagogique et lecture des calendriers et initiatives.
- **Communication** — préparation des activités et initiatives, gestion des appels et consultation de leur seul nombre de candidatures, accès au catalogue et suivi des contacts partenaires.
- **Trésorier** — accès financier et lecture des activités et initiatives.
- **Responsable pédagogique** et **responsable technique** — rôles spécialisés ; préparation des activités et initiatives selon les responsabilités attribuées.

Les permissions sont vérifiées par l’API ; masquer une page dans l’interface ne remplace jamais le contrôle serveur. Les comptes créés par un ministre sont actifs immédiatement et peuvent se connecter avec leur e-mail et le mot de passe initial.

## Gestion des activités

La page `/admin/activities` centralise les conférences, ateliers, formations, concours, campagnes, visites et réunions. Les activités sont privées à l’espace administratif dans cette première version ; aucune fiche ni donnée interne n’est publiée automatiquement sur le site public.

Les rôles de gestion peuvent créer et modifier des brouillons, puis les soumettre. Le Ministre ou la Vice-ministre valide les propositions et peut les renvoyer en brouillon. Une activité validée peut être démarrée, clôturée ou annulée ; le leadership peut ensuite l’archiver. Chaque création, modification et changement de statut est inscrit au journal d’audit. Les dates sont contrôlées par l’API et les activités restent enregistrées dans Supabase.

## Suivi des programmes et projets

La page `/admin/initiatives` rassemble le portefeuille des programmes et projets par domaine, objectif, responsable et échéance. Le suivi comprend un état d’avancement de 0 à 100 %, ainsi que les états brouillon, à valider, validé, en cours, en pause, terminé, annulé et archivé. Le Ministre et la Vice-ministre valident les dossiers ; les rôles de gestion peuvent préparer les brouillons, actualiser l’avancement et suivre leur exécution.

Les informations restent réservées à l’espace administratif. Cette première version ne publie pas les initiatives et ne collecte ni budgets ni données financières ; chaque création, modification et transition est auditée.

## Gestion des partenaires

La page `/admin/partners` suit les prospects, les discussions, les accords en préparation et les partenariats actifs, avec leurs prochaines relances. Seuls le Ministre, la Vice-ministre, le DirCab et la Communication peuvent accéder aux coordonnées professionnelles et gérer ces dossiers. L’activation d’un partenariat et l’archivage sont réservés au Ministre et à la Vice-ministre.

Le registre est privé et ne publie aucune information. Il ne demande que les coordonnées professionnelles utiles ; les valeurs de contact ne sont pas copiées dans le journal d’audit.

## Actualités institutionnelles

La page `/admin/news` permet de préparer des communiqués, décisions, événements, initiatives, partenariats et informations de formation. Une publication passe par brouillon, validation du contenu et publication réservée au Ministre ou à la Vice-ministre. Les actualités publiées sont accessibles sur `/actualites` et sur leur page détaillée publique.

Les publications peuvent joindre jusqu’à 10 photos ou vidéos. Les formats acceptés sont JPG, PNG, WebP, GIF, MP4, WebM et MOV, avec une taille maximale de 100 Mo par fichier. Les médias sont envoyés directement vers le stockage Supabase sécurisé, puis affichés dans une galerie professionnelle sur le portail public. Les annonces peuvent être mises à la une depuis l’interface administrative ; les actualités archivées restent dans l’historique interne et quittent automatiquement la diffusion publique.

## Bokola Business

La sous-plateforme `/bokola-business` recense les étudiants de la faculté qui exercent une activité commerciale. Le formulaire collecte l’identité académique, les coordonnées nécessaires, le commerce, la catégorie, les produits ou services, le lieu, les horaires et l’année de début. Une matricule ne peut être enregistrée qu’une seule fois.

Les rôles du Ministre, de la Vice-ministre et du Directeur de cabinet peuvent vérifier ou archiver les fiches depuis `/admin/bokola-business`. Le Responsable technique dispose d’un accès en lecture. Les données restent privées à l’administration et sont protégées par le consentement explicite du participant.

## Documents officiels

La page `/admin/documents` centralise les lois, décrets, arrêtés, décisions, rapports, guides et communiqués de presse. Les documents passent par brouillon, validation et publication réservée au Ministre ou à la Vice-ministre. Le portail public `/documents` propose la recherche, le filtrage par type et une page détaillée pour chaque texte publié.

Cette première version conserve le texte officiel dans la base institutionnelle. Elle ne téléverse aucun fichier externe : titre, résumé, autorité émettrice, numéro, date d’entrée en vigueur et contenu sont contrôlés avant publication.

## Services & démarches

La page `/admin/services` centralise les services publics du Ministère : démarches administratives, entrepreneuriat, formations, partenariats, procédures juridiques et autres services. Chaque fiche indique la procédure, les pièces à fournir, le délai, les frais et les coordonnées de contact.

Les services passent par brouillon, validation et publication réservée au Ministre ou à la Vice-ministre. Le portail public `/services` propose la recherche, le filtrage par catégorie et une fiche détaillée pour chaque service publié.

## Fil communautaire

La page `/communauté` présente les activités, annonces, moments forts et événements publiés par le Ministère. Les visiteurs peuvent aimer une publication depuis un navigateur et déposer un commentaire nominatif après consentement.

Les commentaires sont soumis à modération avant affichage public. Ils sont limités en fréquence, protégés par le contrôle CSRF et par un honeypot côté formulaire. L’adresse e-mail reste privée ; seules le nom et le texte approuvés sont affichés. Le Ministre, la Vice-ministre, le DirCab, le Secrétariat et la Communication peuvent modérer les commentaires selon leurs rôles.

## Appels à participation

La page `/admin/calls` permet de préparer des appels à participation, candidatures, concours, bourses et autres opportunités. Les brouillons sont soumis à validation ; seuls le Ministre et la Vice-ministre peuvent publier ou archiver un appel. Les appels publiés sont visibles sur `/appels` et leur formulaire est ouvert uniquement pendant la période définie.

Le formulaire public ne demande aucun fichier. Il recueille les coordonnées nécessaires, une motivation et un consentement explicite au traitement de la candidature. Les candidatures sont privées : seuls le Ministre, la Vice-ministre, le DirCab et le Secrétariat peuvent consulter les dossiers nominatifs ; la Communication n’accède qu’au nombre de candidatures. Les doublons par appel et adresse e-mail sont refusés, les soumissions publiques sont limitées en fréquence et les journaux d’audit n’enregistrent pas les données personnelles des candidats. La confirmation présente une référence à conserver ; aucun courriel de confirmation n’est envoyé.

## Configuration

Les paramètres sont définis dans `.env` :

| Variable | Rôle |
| --- | --- |
| `NODE_ENV` | Utilisez `production` pour un déploiement. |
| `PORT` | Port HTTP du serveur Express, `8787` par défaut. |
| `APP_ORIGIN` | Origine publique exacte du portail. Render fournit automatiquement `RENDER_EXTERNAL_URL`; définissez `APP_ORIGIN` si vous utilisez un domaine personnalisé. |
| `DATABASE_URL` | Chaîne de connexion PostgreSQL du projet Supabase (secret). |
| `SUPABASE_URL` | URL du projet Supabase. |
| `SUPABASE_ANON_KEY` | Clé publique du projet, utilisée uniquement par le serveur pour les opérations Auth publiques. |
| `SUPABASE_SERVICE_ROLE_KEY` | Clé de service Supabase (secret, exclusivement côté serveur). |
| `DATABASE_POOL_SIZE` | Taille maximale du pool PostgreSQL, `10` par défaut. |
| `SESSION_HOURS` | Durée maximale des cookies de session gérés par Supabase Auth. |
| `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ADMIN_PHONE`, `WHATSAPP_TEMPLATE_NAME`, `WHATSAPP_TEMPLATE_LANGUAGE`, `WHATSAPP_GRAPH_API_VERSION` | Configuration facultative de l’alerte WhatsApp Business (voir la section dédiée). |

Les connexions PostgreSQL vérifient strictement le certificat TLS et utilisent le certificat racine Supabase fourni dans `server/certs/supabase-prod-ca-2021.crt`. Ne désactivez pas la vérification TLS.

Gardez `.env`, `DATABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` hors du contrôle de version et ne placez aucune clé secrète dans le frontend. En production, configurez l’URL publique du site et les URL de redirection ainsi que le fournisseur d’e-mail dans les paramètres **Authentication** de Supabase. L’API sert le build React après compilation.

## Vérification et production

```powershell
npm run typecheck
npm run build
npm start
```

`npm start` démarre l’API et sert `dist` si le build existe. L’authentification et les comptes sont gérés par Supabase Auth ; les jetons de session sont placés dans des cookies `HttpOnly`. Les requêtes de modification vérifient l’origine et le jeton CSRF. Les rôles sont contrôlés par l’API, indépendamment de la navigation du client.

## Déploiement sur Render

Le fichier `render.yaml` configure le service Node, la compilation et le contrôle de disponibilité. Le fichier `.node-version` fixe Node.js à 22.12.0. PostgreSQL est hébergé sur Supabase ; le service Render n’a pas besoin de disque persistant.

1. Publiez le projet dans un dépôt Git privé relié à GitHub ou GitLab. `.gitignore` exclut `.env` et les données locales.
2. Dans le tableau de bord Render, créez ou mettez à jour le **Blueprint** à partir de ce dépôt. Ajoutez les secrets `DATABASE_URL`, `SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY` dans l’environnement Render. Render fournit son URL `onrender.com`; `RENDER_EXTERNAL_URL` est utilisée automatiquement si `APP_ORIGIN` n’est pas défini.
3. Si vous ajoutez un domaine personnalisé, configurez `APP_ORIGIN` avec son origine HTTPS exacte, par exemple `https://formations.example.org`.
4. Configurez dans Supabase Auth l’URL du site et autorisez l’URL de redirection `https://faseg-formation-1.vercel.app/reset-password`. Configurez également un fournisseur d’e-mail pour les confirmations et les récupérations de mot de passe.
5. Vérifiez `https://faseg-formation-1.vercel.app/api/health`. Après confirmation de la connexion, ouvrez le **Shell** Render et lancez `npm run create-admin` pour créer le premier compte ministre.

Les migrations SQL du dossier `supabase/migrations/` doivent être appliquées dans l’ordre au projet Supabase avant le premier démarrage. La migration `20261224_000004_profile_avatars.sql` ajoute le champ de photo et crée le bucket privé `faseg-profile-avatars`. Les photos sont servies uniquement par l’API aux comptes connectés. Les anciennes données ne sont pas importées.

## Parcours

- `/` — présentation publique du programme et de l’équipe.
- `/inscription` — choix du module et préinscription aux formations.
- `/equipe-dirigeante` — présentation du ministre et de la vice-ministre de l’Entrepreneuriat.
- `/bokola-business` — sous-plateforme de recensement des commerces étudiants.
- `/appels` et `/appels/:reference` — appels publics validés et formulaire de candidature.
- `/actualites` et `/actualites/:slug` — actualités institutionnelles validées.
- `/documents` et `/documents/:slug` — documents officiels validés.
- `/services` et `/services/:slug` — services publics et démarches validés.
- `/communauté` — fil officiel avec réactions et commentaires modérés.
- `/login` — connexion à l’espace administratif.
- `/register` — demande d’accès en attente d’approbation.
- `/forgot-password` et `/reset-password` — récupération par e-mail via Supabase Auth.
- `/dashboard` — synthèse opérationnelle.
- `/admin/profile` — informations personnelles, changement de mot de passe et photo de profil pour chaque compte actif.
- `/admin/activities`, `/admin/initiatives`, `/admin/partners`, `/admin/calls`, `/admin/news`, `/admin/documents`, `/admin/services`, `/admin/community`, `/admin/access`, `/admin/formations`, `/admin/finances`, `/admin/reports`, `/admin/settings` — gestion selon les rôles attribués.

## Installation de l’application

Le portail fournit un manifeste PWA, des icônes adaptées aux lanceurs mobiles et un service worker qui met en cache l’interface et les ressources statiques consultées. Sur téléphone et tablette, une barre de navigation fixe donne accès à l’accueil, au programme, à l’équipe, aux actualités, aux documents officiels, aux services, à la communauté, aux appels, à la préinscription et à l’espace administratif ; une barre adaptée au rôle est disponible après connexion. Les appels `/api` ne sont jamais mis en cache : les données et la connexion demandent toujours un accès réseau. Sur les navigateurs compatibles, utilisez « Installer l’application » ; sur iPhone/iPad, ouvrez le portail dans Safari puis choisissez « Partager » → « Sur l’écran d’accueil ».

L’installation sur un téléphone nécessite que le portail soit accessible via une origine HTTPS publique. `localhost` et `127.0.0.1` sont des exceptions sécurisées pour le développement sur l’ordinateur, mais ne rendent pas le serveur local accessible aux téléphones.

Les emblèmes institutionnels sont servis depuis `public/assets/images/`.
