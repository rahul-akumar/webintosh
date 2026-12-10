import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

// Base path the app is served from. Vercel and local dev serve from '/';
// GitHub Pages serves the repo under '/webintosh/'. APP_BASE_URL overrides
// both, e.g. for PR previews under '/webintosh/pr-12/'.
function resolveBase(): string {
  if (process.env.APP_BASE_URL) return process.env.APP_BASE_URL
  if (process.env.GITHUB_PAGES === 'true') return '/webintosh/'
  return '/'
}

export default defineConfig({
  base: resolveBase(),
  plugins: [vue(), tailwindcss()],
  define: {
    // Vercel sets VERCEL=1 during its builds. Its analytics script only
    // exists on Vercel deployments, so other hosts would just log a 404.
    __VERCEL__: JSON.stringify(process.env.VERCEL === '1'),
  },
  server: {
    // Vite forwards browser console errors to the dev server automatically
    // when it detects a coding agent (e.g. Claude Code). Playwright's web
    // server sets E2E=1 so the suite runs the same for people, CI and
    // agents: forwarding adds its own console errors while a test is offline.
    forwardConsole: process.env.E2E === '1' ? false : undefined,
  },
  css: {
    // Lightning CSS adds vendor prefixes (e.g. -webkit-backdrop-filter for
    // Safari) in dev as well as in the build, so write standard properties
    // only. A hand-written prefixed copy placed after the standard one makes
    // the minifier drop the standard property, leaving Chrome and Firefox
    // without it.
    transformer: 'lightningcss',
  },
})
