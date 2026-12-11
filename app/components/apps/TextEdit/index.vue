<template>
  <div class="textedit-app">
    <!-- Formatting Toolbar -->
    <div v-if="showToolbar" class="toolbar">
      <!-- Text Formatting -->
      <div class="toolbar-group">
        <button 
          :class="{ active: isFormatActive('bold') }" 
          title="Bold (Cmd+B)"
          @click="handleBold"
        >
          <strong>B</strong>
        </button>
        <button 
          :class="{ active: isFormatActive('italic') }" 
          title="Italic (Cmd+I)"
          @click="handleItalic"
        >
          <em>I</em>
        </button>
        <button 
          :class="{ active: isFormatActive('underline') }" 
          title="Underline (Cmd+U)"
          @click="handleUnderline"
        >
          <u>U</u>
        </button>
        <button 
          :class="{ active: isFormatActive('strikeThrough') }" 
          title="Strikethrough"
          @click="handleStrikethrough"
        >
          <s>S</s>
        </button>
      </div>

      <div class="toolbar-divider"/>

      <!-- Text Alignment -->
      <div class="toolbar-group">
        <button 
          :class="{ active: isFormatActive('justifyLeft') }" 
          title="Align Left"
          @click="handleAlignLeft"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
            <path d="M2 3h12v1H2zM2 6h8v1H2zM2 9h12v1H2zM2 12h8v1H2z"/>
          </svg>
        </button>
        <button 
          :class="{ active: isFormatActive('justifyCenter') }" 
          title="Align Center"
          @click="handleAlignCenter"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
            <path d="M4 3h8v1H4zM2 6h12v1H2zM4 9h8v1H4zM2 12h12v1H2z"/>
          </svg>
        </button>
        <button 
          :class="{ active: isFormatActive('justifyRight') }" 
          title="Align Right"
          @click="handleAlignRight"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
            <path d="M2 3h12v1H2zM6 6h8v1H6zM2 9h12v1H2zM6 12h8v1H6z"/>
          </svg>
        </button>
        <button 
          :class="{ active: isFormatActive('justifyFull') }" 
          title="Justify"
          @click="handleJustify"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
            <path d="M2 3h12v1H2zM2 6h12v1H2zM2 9h12v1H2zM2 12h12v1H2z"/>
          </svg>
        </button>
      </div>

      <div class="toolbar-divider"/>

      <!-- Lists -->
      <div class="toolbar-group">
        <button 
          :class="{ active: isFormatActive('insertUnorderedList') }" 
          title="Bullet List"
          @click="handleBulletList"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
            <circle cx="3" cy="4" r="1"/>
            <circle cx="3" cy="8" r="1"/>
            <circle cx="3" cy="12" r="1"/>
            <path d="M6 3.5h8v1H6zM6 7.5h8v1H6zM6 11.5h8v1H6z"/>
          </svg>
        </button>
        <button 
          :class="{ active: isFormatActive('insertOrderedList') }" 
          title="Numbered List"
          @click="handleNumberedList"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
            <text x="2" y="5" font-size="5" font-family="Arial">1</text>
            <text x="2" y="9" font-size="5" font-family="Arial">2</text>
            <text x="2" y="13" font-size="5" font-family="Arial">3</text>
            <path d="M6 3.5h8v1H6zM6 7.5h8v1H6zM6 11.5h8v1H6z"/>
          </svg>
        </button>
      </div>

      <div class="toolbar-divider"/>

      <!-- Font Controls -->
      <div class="toolbar-group">
        <select 
          v-model="selectedFont" 
          class="font-selector"
          @change="changeFont"
        >
          <option value="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif">System</option>
          <option value="'Helvetica Neue', Helvetica, Arial, sans-serif">Helvetica</option>
          <option value="'Times New Roman', Times, serif">Times</option>
          <option value="Georgia, serif">Georgia</option>
          <option value="'Courier New', Courier, monospace">Courier</option>
          <option value="'Monaco', 'Courier New', monospace">Monaco</option>
          <option value="'Arial', sans-serif">Arial</option>
          <option value="'Verdana', sans-serif">Verdana</option>
          <option value="'Comic Sans MS', cursive">Comic Sans</option>
        </select>

        <select 
          v-model="selectedSize" 
          class="size-selector"
          @change="changeFontSize"
        >
          <option value="1">8pt</option>
          <option value="2">10pt</option>
          <option value="3">12pt</option>
          <option value="4">14pt</option>
          <option value="5">18pt</option>
          <option value="6">24pt</option>
          <option value="7">36pt</option>
        </select>
      </div>

      <div class="toolbar-divider"/>

      <!-- Additional Actions -->
      <div class="toolbar-group">
        <button 
          title="Clear Formatting" 
          @click="handleClearFormatting"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
            <path d="M8.5 2L3 7.5 4.5 9l2-2v7h2V7l2 2L12 7.5 8.5 2zM2 14h12v1H2z"/>
          </svg>
        </button>
      </div>
    </div>

    <!-- Rich Text Editor -->
    <div 
      ref="editor"
      class="editor"
      contenteditable="true"
      spellcheck="true"
      data-placeholder="Start typing..."
      :style="{ zoom: `${currentZoom}%` }"
      @input="onInput"
      @keydown="handleKeyDown"
      @paste="handlePasteEvent"
      @dragstart="handleDragStart"
      @dragend="handleDragEnd"
      @drop="handleDrop"
    />

    <!-- Save Modal -->
    <div v-if="showSaveModal" class="modal-overlay" @click.self="closeSaveModal">
      <div class="modal">
        <div class="modal-header">
          <h3>Save File</h3>
          <button class="modal-close" @click="closeSaveModal">×</button>
        </div>
        <div class="modal-body">
          <label for="filename">Save as:</label>
          <div class="filename-input-wrapper">
            <input 
              id="filename"
              ref="saveInput"
              v-model="saveFilename"
              type="text"
              placeholder="Untitled"
              @keyup.enter="saveDocument"
              @keyup.escape="closeSaveModal"
            >
            <span class="filename-extension">.md</span>
          </div>
        </div>
        <div class="modal-footer">
          <button class="modal-button cancel" @click="closeSaveModal">Cancel</button>
          <button class="modal-button save" @click="saveDocument">Save</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, reactive, watch, nextTick } from 'vue'
import { useOSStore } from '../../../stores/os'
import { registerForWindow } from '../../../utils/menuCommands'
import { sanitizeHtml } from '../../../utils/sanitizeHtml'

defineOptions({ name: 'TextEditApp' })

const editor = ref<HTMLElement>()
const selectedFont = ref("-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif")
const selectedSize = ref("3")
const showToolbar = ref(true)
const currentZoom = ref(100)

// Reactive state for tracking active formats
const activeFormats = reactive({
  bold: false,
  italic: false,
  underline: false,
  strikeThrough: false,
  justifyLeft: false,
  justifyCenter: false,
  justifyRight: false,
  justifyFull: false,
  insertUnorderedList: false,
  insertOrderedList: false
})

const props = defineProps<{
  windowId: number
}>()

const osStore = useOSStore()
const ownWindow = () => osStore.windows.find(w => w.id === props.windowId)

// The window title is the document's name, saved with the window, so a
// restored document gets its name back from it.
const documentTitle = ref(ownWindow()?.title || 'Untitled')
const showSaveModal = ref(false)
const saveFilename = ref('')
const saveInput = ref<HTMLInputElement>()

// Update window title when document title changes
watch(documentTitle, (newTitle) => {
  const window = ownWindow()
  if (window) {
    window.title = newTitle
    osStore.saveSession()
  }
})

// The document's text is kept with its window (OSWindowModel.appState), so
// it survives a reload and goes when the window is closed.
const keepDocument = () => {
  if (!editor.value) return
  osStore.setAppState(props.windowId, { html: editor.value.innerHTML })
}

// Storage is untrusted (it can be edited, or written by an older version),
// so restored text is cleaned like pasted text.
const restoreDocument = () => {
  const html = ownWindow()?.appState?.html
  if (editor.value && typeof html === 'string') editor.value.innerHTML = sanitizeHtml(html)
}

// Command handlers for menu items
const handleBold = () => format('bold')
const handleItalic = () => format('italic')
const handleUnderline = () => format('underline')
const handleStrikethrough = () => format('strikeThrough')

const handleAlignLeft = () => format('justifyLeft')
const handleAlignCenter = () => format('justifyCenter')
const handleAlignRight = () => format('justifyRight')
const handleJustify = () => format('justifyFull')

const handleBulletList = () => format('insertUnorderedList')
const handleNumberedList = () => format('insertOrderedList')

const handleIncreaseIndent = () => format('indent')
const handleDecreaseIndent = () => format('outdent')

const handleClearFormatting = () => format('removeFormat')

const handleUndo = () => {
  document.execCommand('undo')
  editor.value?.focus()
}

const handleRedo = () => {
  document.execCommand('redo')
  editor.value?.focus()
}

const handleCut = () => {
  document.execCommand('cut')
  editor.value?.focus()
}

const handleCopy = () => {
  document.execCommand('copy')
  editor.value?.focus()
}

const handlePaste = () => {
  document.execCommand('paste')
  editor.value?.focus()
}

const handlePasteAndMatchStyle = () => {
  // Get plain text from clipboard
  navigator.clipboard.readText().then(text => {
    document.execCommand('insertText', false, text)
    editor.value?.focus()
  })
}

const handleSelectAll = () => {
  document.execCommand('selectAll')
  editor.value?.focus()
}

const handleFontSizeSmaller = () => {
  const currentSizeIndex = parseInt(selectedSize.value)
  if (currentSizeIndex > 1) {
    selectedSize.value = String(currentSizeIndex - 1)
    changeFontSize()
  }
}

const handleFontSizeLarger = () => {
  const currentSizeIndex = parseInt(selectedSize.value)
  if (currentSizeIndex < 7) {
    selectedSize.value = String(currentSizeIndex + 1)
    changeFontSize()
  }
}

const handleZoomIn = () => {
  if (currentZoom.value < 200) {
    currentZoom.value += 10
    if (editor.value) {
      editor.value.style.zoom = `${currentZoom.value}%`
    }
  }
}

const handleZoomOut = () => {
  if (currentZoom.value > 50) {
    currentZoom.value -= 10
    if (editor.value) {
      editor.value.style.zoom = `${currentZoom.value}%`
    }
  }
}

const handleZoomReset = () => {
  currentZoom.value = 100
  if (editor.value) {
    editor.value.style.zoom = '100%'
  }
}

const handleToggleToolbar = () => {
  showToolbar.value = !showToolbar.value
}

const handlePrint = () => {
  window.print()
}

const handleOpen = () => {
  // TODO: Implement file open functionality
}

const format = (command: string, value?: string) => {
  document.execCommand(command, false, value)
  editor.value?.focus()
  // Update active states after formatting
  updateActiveFormats()
}

const isFormatActive = (command: string) => {
  return activeFormats[command as keyof typeof activeFormats] || false
}

const updateActiveFormats = () => {
  // Update text formatting states
  activeFormats.bold = document.queryCommandState('bold')
  activeFormats.italic = document.queryCommandState('italic')
  activeFormats.underline = document.queryCommandState('underline')
  activeFormats.strikeThrough = document.queryCommandState('strikeThrough')
  
  // Update alignment states
  activeFormats.justifyLeft = document.queryCommandState('justifyLeft')
  activeFormats.justifyCenter = document.queryCommandState('justifyCenter')
  activeFormats.justifyRight = document.queryCommandState('justifyRight')
  activeFormats.justifyFull = document.queryCommandState('justifyFull')
  
  // Update list states
  activeFormats.insertUnorderedList = document.queryCommandState('insertUnorderedList')
  activeFormats.insertOrderedList = document.queryCommandState('insertOrderedList')
  
  // Update font selectors with current values
  const fontName = document.queryCommandValue('fontName')
  if (fontName) {
    // Remove quotes from font name for comparison
    const cleanFontName = fontName.replace(/['"]/g, '')
    const matchingOption = Array.from(document.querySelectorAll('.font-selector option')).find(
      option => option.getAttribute('value')?.includes(cleanFontName)
    )
    if (matchingOption) {
      selectedFont.value = matchingOption.getAttribute('value') || selectedFont.value
    }
  }
  
  const fontSize = document.queryCommandValue('fontSize')
  if (fontSize) {
    selectedSize.value = fontSize
  }
}

const changeFont = () => {
  format('fontName', selectedFont.value)
}

const changeFontSize = () => {
  format('fontSize', selectedSize.value)
}

const onInput = () => {
  // Update active formats on input
  updateActiveFormats()
  keepDocument()
}

const handleKeyDown = (e: KeyboardEvent) => {
  // Add keyboard shortcuts
  if (e.metaKey || e.ctrlKey) {
    switch(e.key) {
      case 'b':
        e.preventDefault()
        format('bold')
        break
      case 'i':
        e.preventDefault()
        format('italic')
        break
      case 'u':
        e.preventDefault()
        format('underline')
        break
    }
  }
}

// Inserts clipboard or dropped data at the caret. Rich text keeps its
// formatting but is cleaned first: it comes from whatever page the user
// copied it from. Plain text goes in as text, so `a <b> c` stays literal.
const insertTransfer = (data: DataTransfer | null) => {
  const html = data?.getData('text/html')
  const clean = html ? sanitizeHtml(html) : ''
  if (clean) {
    document.execCommand('insertHTML', false, clean)
    return
  }
  const text = data?.getData('text/plain')
  if (text) document.execCommand('insertText', false, text)
}

const handlePasteEvent = (e: ClipboardEvent) => {
  e.preventDefault()
  insertTransfer(e.clipboardData)
}

// A drag that starts inside the editor is a move of its own text: the browser
// handles that. Anything dragged in from elsewhere goes through the cleaner.
let draggingWithinEditor = false
const handleDragStart = () => {
  draggingWithinEditor = true
}
const handleDragEnd = () => {
  draggingWithinEditor = false
}

const caretRangeAt = (x: number, y: number): Range | null => {
  if (document.caretPositionFromPoint) {
    const pos = document.caretPositionFromPoint(x, y)
    if (!pos) return null
    const range = document.createRange()
    range.setStart(pos.offsetNode, pos.offset)
    return range
  }
  return document.caretRangeFromPoint?.(x, y) ?? null
}

const handleDrop = (e: DragEvent) => {
  if (draggingWithinEditor || !e.dataTransfer) return
  const types = Array.from(e.dataTransfer.types)
  if (!types.includes('text/html') && !types.includes('text/plain')) return
  e.preventDefault()
  const range = caretRangeAt(e.clientX, e.clientY)
  if (range && editor.value?.contains(range.startContainer)) {
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
  }
  editor.value?.focus()
  insertTransfer(e.dataTransfer)
}

// Handle selection changes
const handleSelectionChange = () => {
  updateActiveFormats()
}

const handleSaveCommand = () => {
  openSaveModal()
}

const handleSaveAs = () => {
  openSaveModal()
}

const openSaveModal = () => {
  showSaveModal.value = true
  saveFilename.value = documentTitle.value === 'Untitled' ? '' : documentTitle.value
  nextTick(() => {
    saveInput.value?.focus()
    saveInput.value?.select()
  })
}

const closeSaveModal = () => {
  showSaveModal.value = false
  saveFilename.value = ''
}

const saveDocument = () => {
  const filename = saveFilename.value.trim() || 'Untitled'
  const fullFilename = filename.endsWith('.md') ? filename : `${filename}.md`
  
  // Remove extension for title display
  const titleWithoutExt = fullFilename.replace(/\.(md|txt|rtf|html)$/i, '')
  documentTitle.value = titleWithoutExt
  
  // TODO: Implement actual save logic when filesystem is available
  
  closeSaveModal()
}

// Menu commands act on the focused TextEdit window (see registerForWindow).
let unregisterCommands: (() => void) | null = null

onMounted(() => {
  restoreDocument()

  unregisterCommands = registerForWindow(props.windowId, {
    'textedit.save': handleSaveCommand,
    'textedit.saveAs': handleSaveAs,
    'textedit.open': handleOpen,
    'textedit.print': handlePrint,
    'textedit.undo': handleUndo,
    'textedit.redo': handleRedo,
    'textedit.cut': handleCut,
    'textedit.copy': handleCopy,
    'textedit.paste': handlePaste,
    'textedit.pasteAndMatchStyle': handlePasteAndMatchStyle,
    'textedit.selectAll': handleSelectAll,
    'textedit.bold': handleBold,
    'textedit.italic': handleItalic,
    'textedit.underline': handleUnderline,
    'textedit.strikethrough': handleStrikethrough,
    'textedit.alignLeft': handleAlignLeft,
    'textedit.alignCenter': handleAlignCenter,
    'textedit.alignRight': handleAlignRight,
    'textedit.justify': handleJustify,
    'textedit.bulletList': handleBulletList,
    'textedit.numberedList': handleNumberedList,
    'textedit.increaseIndent': handleIncreaseIndent,
    'textedit.decreaseIndent': handleDecreaseIndent,
    'textedit.clearFormatting': handleClearFormatting,
    'textedit.fontSizeSmaller': handleFontSizeSmaller,
    'textedit.fontSizeLarger': handleFontSizeLarger,
    'textedit.zoomIn': handleZoomIn,
    'textedit.zoomOut': handleZoomOut,
    'textedit.zoomReset': handleZoomReset,
    'textedit.toggleToolbar': handleToggleToolbar,
  })

  // Add selection change listener to update toolbar states
  document.addEventListener('selectionchange', handleSelectionChange)
  
  // Add click listener to editor to update states
  editor.value?.addEventListener('click', updateActiveFormats)
  editor.value?.addEventListener('keyup', updateActiveFormats)
  
  // Set initial alignment state
  updateActiveFormats()
})

onUnmounted(() => {
  // Clean up event listeners
  document.removeEventListener('selectionchange', handleSelectionChange)
  unregisterCommands?.()
})
</script>

<style scoped>
.textedit-app {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: white;
  position: relative; /* Make this the containing block for absolute positioned modal */
}

.toolbar {
  display: flex;
  align-items: center;
  padding: 8px 12px;
  background: linear-gradient(to bottom, #f6f6f6, #e8e8e8);
  border-bottom: 1px solid #d1d1d1;
  gap: 8px;
  flex-wrap: wrap;
}

.toolbar-group {
  display: flex;
  gap: 4px;
  align-items: center;
}

.toolbar-divider {
  width: 1px;
  height: 24px;
  background: #c8c8c8;
}

.toolbar button {
  width: 32px;
  height: 28px;
  border: 1px solid transparent;
  background: transparent;
  border-radius: 4px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  color: #333;
  transition: all 0.2s;
}

.toolbar button:hover {
  background: rgba(0, 0, 0, 0.05);
  border-color: rgba(0, 0, 0, 0.1);
}

.toolbar button:active {
  background: rgba(0, 0, 0, 0.1);
}

.toolbar button.active {
  background: rgba(0, 122, 255, 0.15);
  border-color: rgba(0, 122, 255, 0.3);
  color: #007AFF;
}

.font-selector,
.size-selector {
  padding: 4px 8px;
  border: 1px solid #c8c8c8;
  border-radius: 4px;
  background: white;
  font-size: 12px;
  color: #333;
  cursor: pointer;
  outline: none;
}

.font-selector:hover,
.size-selector:hover {
  border-color: #999;
}

.font-selector:focus,
.size-selector:focus {
  border-color: #007AFF;
  box-shadow: 0 0 0 3px rgba(0, 122, 255, 0.1);
}

.font-selector {
  min-width: 120px;
}

.size-selector {
  min-width: 60px;
}

.editor {
  flex: 1;
  padding: 20px;
  outline: none;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  font-size: 14px;
  line-height: 1.6;
  background: white;
  overflow-y: auto;
  word-wrap: break-word;
  position: relative;
}

.editor:focus {
  outline: none;
}

/* The document's content is written by contenteditable and paste, so it never
   carries this component's scope attribute: these rules need :deep() to reach
   it. They also put back what the Tailwind base reset strips (list markers,
   heading sizes). */
.editor :deep(p) {
  margin: 0 0 1em 0;
}

.editor :deep(p:last-child) {
  margin-bottom: 0;
}

.editor :deep(ul),
.editor :deep(ol) {
  margin: 0 0 1em 0;
  padding-left: 2em;
}

.editor :deep(ul) {
  list-style: disc;
}

.editor :deep(ol) {
  list-style: decimal;
}

.editor :deep(li) {
  margin-bottom: 0.25em;
}

.editor :deep(h1),
.editor :deep(h2),
.editor :deep(h3),
.editor :deep(h4),
.editor :deep(h5),
.editor :deep(h6) {
  margin: 0 0 0.5em 0;
  font-weight: bold;
  line-height: 1.25;
}

.editor :deep(h1) { font-size: 2em; }
.editor :deep(h2) { font-size: 1.5em; }
.editor :deep(h3) { font-size: 1.17em; }
.editor :deep(h5) { font-size: 0.83em; }
.editor :deep(h6) { font-size: 0.67em; }

.editor :deep(a) {
  color: var(--color-primary);
  text-decoration: underline;
}

.editor :deep(pre) {
  margin: 0 0 1em 0;
  white-space: pre-wrap;
}

.editor :deep(blockquote) {
  margin: 0 0 1em 0;
  padding-left: 1em;
  border-left: 3px solid #ddd;
  color: #666;
}

/* Placeholder styling */
.editor:empty:before {
  content: attr(data-placeholder);
  color: #999;
  pointer-events: none;
  position: absolute;
}

/* Print styles */
@media print {
  .toolbar {
    display: none;
  }
  
  .editor {
    border: none;
    padding: 0;
  }
}

/* Modal Styles */
.modal-overlay {
  position: absolute; /* Changed from fixed to absolute */
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000; /* Reduced from 10000 since it's now within the window */
}

.modal {
  background: white;
  border-radius: 8px;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.3);
  width: 400px;
  max-width: 90%; /* Changed from 90vw to 90% to be relative to container */
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  border-bottom: 1px solid #e5e5e5;
}

.modal-header h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.modal-close {
  background: none;
  border: none;
  font-size: 24px;
  cursor: pointer;
  color: #666;
  padding: 0;
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.modal-close:hover {
  color: #333;
}

.modal-body {
  padding: 20px;
}

.modal-body label {
  display: block;
  margin-bottom: 8px;
  font-size: 14px;
  color: #333;
}

.modal-body input {
  width: 100%;
  padding: 8px 12px;
  border: 1px solid #d1d1d1;
  border-radius: 4px;
  font-size: 14px;
  outline: none;
}

.modal-body input:focus {
  border-color: #007AFF;
  box-shadow: 0 0 0 3px rgba(0, 122, 255, 0.1);
}

.filename-input-wrapper {
  display: flex;
  align-items: center;
  border: 1px solid #d1d1d1;
  border-radius: 4px;
  padding: 8px 12px;
  background: white;
}

.filename-input-wrapper input {
  border: none;
  padding: 0;
  margin: 0;
  width: 100%;
  font-size: 14px;
}

.filename-input-wrapper input:focus {
  outline: none;
}

.filename-extension {
  margin-left: 8px;
  font-size: 14px;
  color: #666;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 16px 20px;
  border-top: 1px solid #e5e5e5;
}

.modal-button {
  padding: 6px 16px;
  border-radius: 4px;
  font-size: 14px;
  cursor: pointer;
  border: 1px solid #d1d1d1;
  background: white;
  color: #333;
}

.modal-button:hover {
  background: #f5f5f5;
}

.modal-button.save {
  background: #007AFF;
  color: white;
  border-color: #007AFF;
}

.modal-button.save:hover {
  background: #0051D5;
}

.modal-button.cancel {
  background: #f5f5f5;
}
</style>
