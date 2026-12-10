// @ts-check
import js from '@eslint/js'
import pluginVue from 'eslint-plugin-vue'
import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript'
import globals from 'globals'

// Formatting is not lint's job: turn off every rule eslint-plugin-vue itself
// classifies as layout-only (attribute wrapping, indentation, spacing).
// Same policy as the @nuxt/eslint config this replaced.
const vueLayoutRulesOff = Object.fromEntries(
  Object.entries(pluginVue.rules)
    .filter(([, rule]) => rule.meta?.type === 'layout')
    .map(([name]) => [`vue/${name}`, 'off']),
)

export default defineConfigWithVueTs(
  {
    ignores: [
      'dist/**',
      'test-results/**',
      'playwright-report/**',
      // Local tool state and worktree checkouts (full project copies).
      '.herdr/**',
      '.claude/**',
      'wt/**',
    ],
  },

  js.configs.recommended,
  pluginVue.configs['flat/recommended'],
  vueTsConfigs.recommended,

  { languageOptions: { globals: globals.browser } },
  { files: ['public/sw.js'], languageOptions: { globals: globals.serviceworker } },
  {
    files: ['*.config.{ts,mjs}', 'tests/e2e/**/*.ts'],
    languageOptions: { globals: globals.node },
  },

  {
    rules: {
      // Warn on console usage (except warn/error)
      'no-console': ['warn', { allow: ['warn', 'error'] }],

      // Discourage use of 'any' type
      '@typescript-eslint/no-explicit-any': 'warn',

      // Require explicit return types on exported functions
      '@typescript-eslint/explicit-module-boundary-types': 'off',

      // Allow unused vars prefixed with _
      '@typescript-eslint/no-unused-vars': ['warn', {
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
      }],

      // Vue-specific rules
      'vue/multi-word-component-names': 'off',
      'vue/require-default-prop': 'off',
      ...vueLayoutRulesOff,
    },
  },
)
