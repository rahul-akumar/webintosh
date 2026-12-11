<template>
  <!-- Covers the window's content (the nearest positioned ancestor), so the
       window can't be used behind it, and drops the dialog from its top. -->
  <div class="os-sheet-backdrop" @mousedown.self.prevent>
    <form
      ref="panel"
      class="os-sheet"
      tabindex="-1"
      role="dialog"
      aria-modal="true"
      :aria-label="title"
      @submit.prevent="submit"
      @keydown.esc.stop.prevent="emit('cancel')"
    >
      <h2 class="os-sheet-title">{{ title }}</h2>
      <div class="os-sheet-body">
        <slot />
      </div>
      <div class="os-sheet-actions">
        <button
          v-for="action in actions"
          :key="action.label"
          :type="action.primary ? 'submit' : 'button'"
          :class="['os-sheet-button', { primary: action.primary, apart: action.apart }]"
          :disabled="action.disabled"
          @click="action.primary ? undefined : action.run()"
        >
          {{ action.label }}
        </button>
      </div>
    </form>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'

export interface SheetAction {
  label: string
  run: () => void
  /** The default button: Enter runs it. One per sheet, listed last. */
  primary?: boolean
  disabled?: boolean
  /** Set apart at the start of the row: the choice that loses work (Don't Save). */
  apart?: boolean
}

defineOptions({ name: 'OsSheet' })

const { title, actions } = defineProps<{
  title: string
  actions: SheetAction[]
}>()

const emit = defineEmits<{ (e: 'cancel'): void }>()

const panel = ref<HTMLFormElement>()

function submit() {
  const primary = actions.find((a) => a.primary)
  if (primary && !primary.disabled) primary.run()
}

onMounted(() => {
  // The first field, else the default button, else the sheet itself, so
  // its keys (Escape) never reach the window behind.
  const first = panel.value?.querySelector<HTMLElement>('input, select, textarea, [tabindex="0"]')
    ?? panel.value?.querySelector<HTMLElement>('.os-sheet-button.primary:not(:disabled)')
    ?? panel.value
  first?.focus()
  if (first instanceof HTMLInputElement) first.select()
})
</script>

<style scoped>
.os-sheet-backdrop {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: flex;
  justify-content: center;
  align-items: flex-start;
}

.os-sheet {
  width: min(380px, calc(100% - 32px));
  max-height: calc(100% - 16px);
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  background: var(--bg-context-menu);
  backdrop-filter: blur(var(--blur-amount));
  color: var(--text-primary);
  border: var(--menu-border-width) solid var(--border-context-menu);
  border-top: none;
  border-radius: 0 0 var(--window-border-radius) var(--window-border-radius);
  box-shadow: var(--bevel-raised), var(--shadow-window);
  font-size: 13px;
}

.os-sheet:focus {
  outline: none;
}

.os-sheet-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
}

.os-sheet-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
  overflow: auto;
}

.os-sheet-body :slotted(p) {
  margin: 0;
  color: var(--text-secondary);
  line-height: 1.4;
}

.os-sheet-body :slotted(label) {
  display: flex;
  align-items: center;
  gap: 8px;
}

.os-sheet-body :slotted(input) {
  flex: 1;
  min-width: 0;
  padding: 5px 8px;
  font: inherit;
  color: var(--text-primary);
  background: var(--bg-input);
  border: 1px solid var(--border-input);
  border-radius: var(--radius-sm);
  box-shadow: var(--bevel-sunken-thin);
}

.os-sheet-body :slotted(input:focus) {
  outline: 2px solid var(--accent-color);
  outline-offset: -1px;
}

.os-sheet-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.os-sheet-button {
  min-width: 72px;
  padding: 5px 14px;
  font: inherit;
  background: var(--bg-button);
  color: var(--text-primary);
  border: 1px solid var(--border-button);
  border-radius: var(--button-border-radius);
  box-shadow: var(--bevel-raised-thin);
  cursor: pointer;
  transition: background var(--transition-fast);
}

.os-sheet-button.apart {
  margin-inline-end: auto;
}

.os-sheet-button:hover {
  background: var(--bg-button-hover);
}

.os-sheet-button:active {
  background: var(--bg-button-active);
}

.os-sheet-button.primary {
  background: var(--bg-accent-button);
  color: var(--text-accent-button);
  border-color: transparent;
  box-shadow: var(--bevel-raised);
}

/* Accent buttons dim on hover, as in Settings. */
.os-sheet-button.primary:hover {
  opacity: 0.9;
}

.os-sheet-button:disabled {
  opacity: var(--opacity-disabled);
  cursor: default;
}
</style>
