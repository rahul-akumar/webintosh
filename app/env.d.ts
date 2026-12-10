/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Google Analytics property id. Empty string disables GA for a build. */
  readonly VITE_GTAG_ID?: string
}

/** True only in builds made by Vercel (see vite.config.ts). */
declare const __VERCEL__: boolean

interface ImportMeta {
  readonly env: ImportMetaEnv
}
