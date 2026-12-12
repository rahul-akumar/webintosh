# Project agent memory

This file is the project's committed home for project-intrinsic agent knowledge: build, test, release, architecture, and sharp-edge notes that should travel with the code.

## Stack

A client-only Vue 3 + Vite single-page app; there is no server rendering, so
browser APIs are safe anywhere. Every component and composable is imported
explicitly (no auto-imports). Check commands are the `package.json` scripts.

## CSS

Write standard properties only (`backdrop-filter`, not also
`-webkit-backdrop-filter`). Lightning CSS adds vendor prefixes in dev and in the
build. A hand-written prefixed copy after the standard property makes the
minifier drop the standard one, which silently removed the backdrop blur in
Chrome.

## Theming

`app/assets/css/themes.css` is the whole theme system and the only place colours
belong. `:root` holds shared tokens plus documented defaults for every chrome
knob; each `[data-theme="<id>"]` block redefines the same set. `app/stores/session.ts`
owns persistence and `applyTheme()`. The defaults are declared on `[data-theme]`
as well as `:root`, so a theme id on any element makes that subtree a complete
instance of the theme (Settings draws its theme swatches this way).

Two rules that the themes depend on:

- Components must consume tokens, never hardcode a colour, radius or shadow.
  A hardcoded value is invisible until a theme needs a different one.
  `tests/unit/themeColours.spec.ts` enforces this for colours and lists the
  components not yet cleaned.
- A new knob must have a `:root` default that reproduces what the existing
  themes already rendered, so adding it changes nothing until a theme opts in.
  Verify by replaying the same scripted session against every theme before and
  after and diffing the frames. Frames with open windows jitter by a few dozen
  pixels between identical runs, so diff a build against itself first to know
  the noise floor.

## Maintaining this file

Keep this file for knowledge useful to almost every future agent session in this project.
Do not repeat what the codebase already shows; point to the authoritative file or command instead.
Prefer rewriting or pruning existing entries over appending new ones.
When updating this file, preserve this bar for all agents and keep entries concise.
