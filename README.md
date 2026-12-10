# Webintosh

A retro-inspired web desktop built with Vue 3, Vite, Pinia, and TypeScript.
It is a static single-page app: everything runs in the browser, so any static
host can serve the `dist/` folder.

## Setup

Install dependencies:

```bash
bun install
```

## Development

Start the dev server at http://localhost:5173:

```bash
bun run dev
```

## Checks

```bash
bun run typecheck   # vue-tsc over the app and the Node-side tooling
bun run lint        # ESLint
bun run test:unit   # Vitest
bun run test:e2e    # Playwright, against a Vite dev server on port 4319
```

## Production

Build to `dist/`:

```bash
bun run build
```

Preview the production build locally:

```bash
bun run preview
```

The app is served from `/` by default. For a sub-path, such as a GitHub Pages
project site, build with `GITHUB_PAGES=true` (serves from `/webintosh/`) or set
`APP_BASE_URL` to any path.

## Analytics

Production builds load Google Analytics and Vercel Web Analytics; development
builds load neither. `VITE_GTAG_ID` overrides the Google Analytics property,
and an empty value turns Google Analytics off for that build. See
`.env.example`.

## CI

The CI workflow runs on pull requests: typecheck, lint, unit tests, and a
production build.

## License

MIT
