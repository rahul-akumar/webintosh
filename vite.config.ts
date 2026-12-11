import { createHash } from 'node:crypto'
import { defineConfig, type HtmlTagDescriptor, type Plugin } from 'vite'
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

// Tells a long-open tab that a newer build is live (app/platform/updateCheck.ts).
// The build id is a hash of the built file names, so a rebuild of unchanged
// code keeps it. It goes into index.html as <meta name="webintosh-build"> and
// into version.json, which the page fetches to compare. It stays out of the
// JS bundle: a value there would rename every chunk on every build.
const BUILD_META = 'webintosh-build'

function buildMeta(build: string): HtmlTagDescriptor {
  return { tag: 'meta', attrs: { name: BUILD_META, content: build }, injectTo: 'head' }
}

function versionFile(): Plugin {
  const DEV_BUILD = 'dev'
  return {
    name: 'webintosh:version-file',
    // After vite:build-html has added index.html to the bundle.
    enforce: 'post',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.split('?')[0] !== `${server.config.base}version.json`) return next()
        res.setHeader('Content-Type', 'application/json')
        res.setHeader('Cache-Control', 'no-store')
        res.end(JSON.stringify({ build: DEV_BUILD }))
      })
    },
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        return ctx.server ? [buildMeta(DEV_BUILD)] : []
      },
    },
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle).filter((name) => name !== 'index.html').sort()
      const build = createHash('sha256').update(files.join('\n')).digest('hex').slice(0, 12)

      const html = bundle['index.html']
      if (html?.type !== 'asset') this.error('index.html is missing from the bundle')
      const tag = `<meta name="${BUILD_META}" content="${build}">`
      html.source = String(html.source).replace('</head>', `  ${tag}\n  </head>`)

      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build }) })
    },
  }
}

export default defineConfig({
  base: resolveBase(),
  plugins: [vue(), tailwindcss(), versionFile()],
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
