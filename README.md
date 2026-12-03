# template-cloudflare-svelte

Template GitHub pour applications SvelteKit déployées sur Cloudflare Workers avec base de données D1, Better Auth, Effect, Tailwind CSS 4 et Paraglide.

## Stack technique

- **Framework :** [SvelteKit 5](https://svelte.dev/) avec runes et adaptateur Cloudflare Workers (`@sveltejs/adapter-cloudflare`)
- **Plateforme :** [Cloudflare Workers](https://workers.cloudflare.com/) + [Cloudflare D1](https://developers.cloudflare.com/d1/)
- **Authentification :** [Better Auth](https://www.better-auth.com/) avec plugin D1 (`better-auth-cloudflare`)
- **Architecture serveur :** [Effect](https://effect.website/) pour la gestion des services contextuels de requête
- **Style & Icônes :** [Tailwind CSS v4](https://tailwindcss.com/) (`@tailwindcss/vite`) + [Lucide Icons](https://lucide.dev/guide/svelte/) (`@lucide/svelte`)
- **Internationalisation :** [Paraglide JS](https://inlang.com/m/gerre34r/library-inlang-paraglideJs)
- **Qualité de code :** [Oxlint](https://oxc.rs/docs/guide/usage/linter.html) & [Oxfmt](https://oxc.rs/)
- **Tests :** [Vitest](https://vitest.dev/) (unitaires & composants navigateur) + [Playwright](https://playwright.dev/) (e2e)
- **Package Manager :** [Bun](https://bun.sh/)

## Installation

Installez les dépendances avec Bun :

```sh
bun install
```

## Personnalisation rapide du projet avec une IA

Ce template inclut un protocole d'onboarding complet pour les agents IA dans [SETUP.md](./SETUP.md).

Pour configurer automatiquement l'ensemble de votre projet (nom, identité de marque, couleurs, typographies, langues, authentification), copiez-collez simplement ce prompt dans votre assistant IA (ChatGPT, Claude, Cursor, Copilot, Hermes) :

```text
Lis SETUP.md et aide-moi à configurer ce projet en me posant toutes les questions de personnalisation nécessaires, puis applique les changements.
```

## Configuration locale et base de données

Copiez `.dev.vars.example` vers `.dev.vars` et renseignez les valeurs de développement :

```sh
cp .dev.vars.example .dev.vars
```

- `BETTER_AUTH_SECRET` : chaîne aléatoire sécurisée d'au moins 32 caractères. Vous pouvez en générer une avec OpenSSL :

  ```sh
  openssl rand -base64 32
  ```

- `BETTER_AUTH_URL` : URL locale (`http://localhost:5173`).

Appliquez les migrations initiales Better Auth sur la base D1 locale :

```sh
bunx wrangler d1 migrations apply template-cloudflare-svelte --local
```

## Développement

Lancer le serveur de développement avec HMR et émulation des bindings Cloudflare (Wrangler / D1) :

```sh
bun run dev
```

Pour tester le bundle de production généré sous le runtime Worker local (`workerd`) :

```sh
bun run preview
```

## Vérification et tests

Oxlint utilise le preset [`@cloudflare/oxlint-config`](https://github.com/cloudflare/oxlint-config)
avec analyse des types via `tsrs`, complété par les règles Svelte dans
`oxlint.config.ts`. Node.js 22.18+ (branche 22) ou 24+ est requis.
Les commandes `lint` et `lint:fix` génèrent les types Cloudflare et les modules
Paraglide avant l’analyse. Les exceptions locales documentées couvrent les runes
Svelte, les imports Paraglide et les logs d’erreurs aux frontières HTTP.

Les types des bindings Cloudflare sont générés localement par Wrangler et ne
sont pas versionnés. Après un nouveau clone ou une modification de
`wrangler.jsonc`, générez-les avant les vérifications TypeScript :

```sh
bun run gen
```

```sh
bun run lint
bun run format:check
bun run build
bun run check
bun run test:unit -- --run
bun run test:e2e:install
bun run test:e2e
```

Les tests Playwright vérifient les pages, les métadonnées SEO, `robots.txt` et
le sitemap. Ils ne valident pas l’authentification : aucun parcours utilisateur
de connexion ou d’inscription n’est encore fourni par ce template. Ils utilisent
les variables locales `.dev.vars` et la base D1 migrée décrites dans la section
de configuration ; la CI les prépare pour ses tests isolés.

## Premier provisionnement et déploiement Cloudflare

Lors de la création d'un nouveau projet à partir de ce template, suivez ces étapes pour configurer et déployer votre environnement distant sur Cloudflare :

### 1. Renommer le projet et créer la base D1 distante

1. Modifiez le champ `"name"` dans `package.json` et `wrangler.jsonc` avec le nom de votre projet.
2. Créez votre base de données D1 sur votre compte Cloudflare :

   ```sh
   bunx wrangler d1 create <nom-de-votre-base>
   ```

3. Notez le `database_id` retourné par la commande et reportez-le dans `wrangler.jsonc` :

   ```jsonc
   "d1_databases": [
     {
       "binding": "DATABASE",
       "database_name": "<nom-de-votre-base>",
       "database_id": "<database_id_retourné_par_wrangler>",
       "migrations_dir": "migrations"
     }
   ]
   ```

### 2. Configurer les secrets de production

1. Générez un secret fort pour Better Auth en production :

   ```sh
   openssl rand -base64 32
   ```

2. Enregistrez-le comme secret de Worker sur Cloudflare :

   ```sh
   bunx wrangler secret put BETTER_AUTH_SECRET
   ```

3. Configurez l'URL finale de votre domaine de production dans le Worker :

   ```sh
   bunx wrangler secret put BETTER_AUTH_URL
   # ou ajoutez-le dans la section "vars" de wrangler.jsonc si l'URL est publique
   ```

### 3. Appliquer les migrations sur la base distante

Exécutez les migrations D1 sur l'instance distante Cloudflare :

```sh
bunx wrangler d1 migrations apply <nom-de-votre-base> --remote
```

### 4. Déployer le Worker

Compilez l'application puis déployez sur Cloudflare Workers :

```sh
bun run build
bunx wrangler deploy
```

## Architecture serveur & Effect

Les traitements côté serveur utilisent [Effect](https://effect.website/) comme cœur applicatif. Déclarez les dépendances liées à une requête comme services Effect dans `src/lib/server/effect.ts`, composez les traitements sous forme d'Effects et exécutez-les avec `runWithCloudflareEnv`. Les liaisons Cloudflare sont fournies à chaque requête : ne conservez pas de runtime global qui capture l'environnement du Worker.

Le hook de session renvoie une réponse HTTP 503 si la configuration Cloudflare est absente ou incomplète, ou si la lecture de session échoue. Cette politique s'applique également aux pages publiques : une panne d'authentification n'est pas assimilée à une session anonyme. Une session effectivement absente reste anonyme. Les détails de l'erreur sont consignés côté serveur et ne sont pas inclus dans la réponse.
