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
          class="size-selector"
          aria-label="Font size"
          @change="handleSizeChosen"
        >
          <option
            v-for="size in sizeChoices"
            :key="size"
            :value="size"
            :selected="size === selectedSize"
          >{{ size }}</option>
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
      :contenteditable="!loading"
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

    <!-- Save: name a new document, or confirm replacing one -->
    <OsSheet
      v-if="sheet === 'save'"
      title="Save"
      :actions="[
        { label: 'Cancel', run: closeSheet },
        { label: 'Save', run: () => void saveAs(saveName), primary: true },
      ]"
      @cancel="closeSheet"
    >
      <label>
        Save As:
        <input v-model="saveName" type="text" placeholder="Untitled" :maxlength="MAX_NAME_LENGTH" spellcheck="false">
      </label>
    </OsSheet>

    <OsSheet
      v-else-if="sheet === 'replace' && replaceTarget"
      :title="`“${replaceTarget.name}” already exists. Do you want to replace it?`"
      :actions="[
        { label: 'Cancel', run: () => (sheet = 'save') },
        { label: 'Replace', run: () => void replace(), primary: true },
      ]"
      @cancel="sheet = 'save'"
    >
      <p>A document with the same name is already in Documents. Replacing it overwrites its contents.</p>
    </OsSheet>

    <OsSheet
      v-else-if="sheet === 'inUse' && replaceTarget"
      :title="`“${replaceTarget.name}” is open in another window.`"
      :actions="[{ label: 'OK', run: () => (sheet = 'save'), primary: true }]"
      @cancel="sheet = 'save'"
    >
      <p>Choose another name, or close that window first.</p>
    </OsSheet>

    <!-- Closing a document that was never saved -->
    <OsSheet
      v-else-if="sheet === 'close'"
      :title="`Do you want to save the changes made to the document “${documentTitle}”?`"
      :actions="[
        { label: 'Don’t Save', run: discardAndClose, apart: true },
        { label: 'Cancel', run: closeSheet },
        { label: 'Save…', run: () => void saveAndClose(), primary: true },
      ]"
      @cancel="closeSheet"
    >
      <p>Your changes will be lost if you don’t save them.</p>
    </OsSheet>

    <!-- Open: the documents in Documents, most recent first -->
    <OsSheet
      v-else-if="sheet === 'open'"
      title="Open"
      :actions="[
        { label: 'Cancel', run: closeSheet },
        { label: 'Open', run: () => openSelected(), primary: true, disabled: !openSelection },
      ]"
      @cancel="closeSheet"
    >
      <ul v-if="documents.recent.length" class="open-list" role="listbox" aria-label="Documents">
        <li
          v-for="doc in documents.recent"
          :key="doc.id"
          role="option"
          :aria-selected="openSelection === doc.id"
          :tabindex="openSelection === doc.id ? 0 : -1"
          :class="['open-item', { selected: openSelection === doc.id }]"
          @click="openSelection = doc.id"
          @dblclick="openSelection = doc.id; openSelected()"
          @keydown.down.prevent="moveOpenSelection(1)"
          @keydown.up.prevent="moveOpenSelection(-1)"
        >
          <span class="open-item-name">{{ doc.name }}</span>
          <span class="open-item-date">{{ formatDate(doc.modifiedAt) }}</span>
        </li>
      </ul>
      <p v-else>No documents yet. Documents you save appear here and in Finder.</p>
    </OsSheet>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, onUnmounted, reactive, watch, nextTick } from 'vue'
import { useOSStore, setCloseGuard } from '../../../stores/os'
import { useDocumentsStore, cleanName, MAX_NAME_LENGTH, type DocumentInfo } from '../../../stores/documents'
import { registerForWindow } from '../../../utils/menuCommands'
import { sanitizeHtml } from '../../../utils/sanitizeHtml'
import { debounce } from '../../../utils/debounce'
import { fontSizeChoices, markerFontSize, roundFontSize, stepFontSize } from '../../../utils/fontSizes'
import OsSheet from '../../os/Sheet.vue'

defineOptions({ name: 'TextEditApp' })

const editor = ref<HTMLElement>()
const selectedFont = ref("-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif")
// The size of the text at the caret, in CSS pixels. Read from the editor once
// it is mounted, so the stylesheet is the one place the default size lives.
const selectedSize = ref(14)
const sizeChoices = computed(() => fontSizeChoices(selectedSize.value))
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
const documents = useDocumentsStore()

// The saved document this window shows, if it has been saved. Kept in the
// window's appState, so a reload reopens the same document.
const savedFileId = ownWindow()?.appState?.fileId
const fileId = ref<string | undefined>(typeof savedFileId === 'string' ? savedFileId : undefined)
// A saved document's text is read from storage after mounting; the editor
// stays read-only until then, so nothing typed is overwritten.
const loading = ref(fileId.value !== undefined)

const sheet = ref<null | 'save' | 'replace' | 'inUse' | 'open' | 'close'>(null)
// Saving was chosen while closing: the window closes once saved.
const closeAfterSave = ref(false)
const saveName = ref('')
const replaceTarget = ref<DocumentInfo | null>(null)
const openSelection = ref<string | null>(null)

// Update window title when document title changes
watch(documentTitle, (newTitle) => {
  const window = ownWindow()
  if (window) {
    window.title = newTitle
    osStore.saveSession()
  }
})

const currentHtml = () => editor.value?.innerHTML ?? ''

// A saved document is saved again as it changes, as on a Mac.
const autosave = debounce(() => void writeFile(), 400)

/**
 * Write the text to the saved document; if it was deleted, keep it unsaved
 * instead. The text is read when called, before any waiting: by then the
 * window may be closing.
 */
const writeFile = async (html = currentHtml()) => {
  const id = fileId.value
  if (!id) return
  await documents.load()
  if (await documents.write(id, html)) return
  // Deleted (emptied from the Trash) while open: keep the text with the
  // window, unsaved, so Save asks for a name again.
  if (!documents.get(id) && fileId.value === id) unlink()
}

/** This window's text is now the saved document id. */
const link = (doc: DocumentInfo) => {
  fileId.value = doc.id
  documentTitle.value = doc.name
  osStore.setAppState(props.windowId, { fileId: doc.id })
}

const unlink = () => {
  fileId.value = undefined
  keepUnsaved()
}

// An unsaved document's text is kept with its window
// (OSWindowModel.appState), so it survives a reload and goes when the
// window is closed.
const keepUnsaved = () => {
  osStore.setAppState(props.windowId, { html: currentHtml() })
}

const keepDocument = () => {
  if (fileId.value) autosave()
  else keepUnsaved()
}

// Storage is untrusted (it can be edited, or written by an older version),
// so restored text is cleaned like pasted text.
const show = (html: string) => {
  if (!editor.value) return
  editor.value.innerHTML = sanitizeHtml(html)
  marked = null
  settleFontSizes()
}

const restoreDocument = async () => {
  if (fileId.value) {
    const html = await documents.read(fileId.value)
    if (html !== null) show(html)
    else unlink() // Deleted since: an empty, unsaved document of the same name.
    loading.value = false
    return
  }
  const html = ownWindow()?.appState?.html
  if (typeof html === 'string') show(html)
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
  applyFontSize(stepFontSize(selectedSize.value, -1))
}

const handleFontSizeLarger = () => {
  applyFontSize(stepFontSize(selectedSize.value, 1))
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

const handleOpen = async () => {
  await documents.load()
  openSelection.value = documents.recent[0]?.id ?? null
  sheet.value = 'open'
}

const moveOpenSelection = (step: number) => {
  const list = documents.recent
  const at = list.findIndex((d) => d.id === openSelection.value)
  const next = list[Math.min(list.length - 1, Math.max(0, at + step))]
  if (!next) return
  openSelection.value = next.id
  nextTick(() => editor.value?.parentElement?.querySelector<HTMLElement>('.open-item.selected')?.focus())
}

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const formatDate = (ms: number) => dateFormat.format(ms)

/**
 * Open the chosen document: here, when this window is an empty untitled
 * one, as on a Mac; otherwise in its own window.
 */
const openSelected = () => {
  const doc = openSelection.value ? documents.get(openSelection.value) : undefined
  closeSheet()
  if (!doc) return
  const alreadyOpen = osStore.windows.some((w) => w.appId === 'textedit' && w.appState?.fileId === doc.id)
  const blank = !fileId.value && documentTitle.value === 'Untitled' && !editor.value?.textContent?.trim()
  if (alreadyOpen || !blank) {
    documents.openInTextEdit(doc.id)
    return
  }
  link(doc)
  loading.value = true
  void restoreDocument()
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
  
  // The size menu shows the size the text is drawn at. Other windows' text
  // is not this menu's business, so it keeps its value while the selection
  // is elsewhere.
  const range = ownRange()
  if (range) {
    const typed = typingSizeAt(range)
    if (typed === null) typingSize = null
    const size = typed ?? sizesIn(range)[0] ?? sizeOfText(range.startContainer)
    if (size > 0) selectedSize.value = size
  }
}

const changeFont = () => {
  format('fontName', selectedFont.value)
}

/** The size a node's text is drawn at, in CSS pixels. Zooming the page does not change it. */
const sizeOfText = (node: Node): number => {
  const element = node instanceof Element ? node : node.parentElement
  return element ? roundFontSize(parseFloat(getComputedStyle(element).fontSize)) : NaN
}

/** This document's selection, or null while the selection is somewhere else. */
const ownRange = (): Range | null => {
  const selection = document.getSelection()
  if (!editor.value || !selection?.rangeCount) return null
  const range = selection.getRangeAt(0)
  return editor.value.contains(range.commonAncestorContainer) ? range : null
}

/** The sizes of the text a range covers, in document order: for a caret, of the text it is in. */
const sizesIn = (range: Range): number[] => {
  const root = range.commonAncestorContainer
  if (range.collapsed || root instanceof Text) return [sizeOfText(range.startContainer)]
  const sizes: number[] = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    if (!node.length || !range.intersectsNode(node)) continue
    // A range often starts at the very end of the text before it, or ends at
    // the very start of the text after: neither is selected.
    if (node === range.startContainer && range.startOffset >= node.length) continue
    if (node === range.endContainer && range.endOffset === 0) continue
    sizes.push(sizeOfText(node))
  }
  return sizes
}

// The browser's size command only writes HTML's seven legacy sizes, as
// <font size="1"> to "7". So one of them is used as a marker: the command
// writes it, and settleFontSizes() rewrites it as the size that was asked for.
// The browser still does the hard part - splitting the selection across
// elements and paragraphs, in one step that Undo takes back.
let marked: { size: string; px: number } | null = null

// A size chosen with nothing selected is for what is typed next. The browser
// holds it until then, and drops it if the caret moves first; this mirrors
// that, so the menu can show it meanwhile.
let typingSize: { node: Node; offset: number; px: number } | null = null

const typingSizeAt = (range: Range): number | null =>
  typingSize && range.collapsed && range.startContainer === typingSize.node && range.startOffset === typingSize.offset
    ? typingSize.px
    : null

/**
 * Rewrites every legacy size in the document as a style: the marker as the
 * size it stands for, any other (pasted, or saved by an older version) as the
 * size it is drawn at, which changes nothing on screen. The elements stay, so
 * Undo still finds what it put there.
 */
const settleFontSizes = () => {
  const fonts = editor.value?.querySelectorAll<HTMLElement>('font[size]') ?? []
  for (const font of fonts) {
    const isMarker = marked !== null && font.getAttribute('size') === marked.size
    font.style.fontSize = isMarker ? `${marked!.px}px` : getComputedStyle(font).fontSize
    font.removeAttribute('size')
  }
}

const applyFontSize = (px: number) => {
  const el = editor.value
  if (!el) return
  if (!ownRange()) refocusEditor()
  const range = ownRange()
  if (!range) return

  // The command skips text already drawn at the size it is given, so the
  // marker is a size none of this text has.
  marked = { size: markerFontSize(sizesIn(range)), px }
  // For a selection this fires `input`, which settles and saves the document.
  document.execCommand('fontSize', false, marked.size)
  settleFontSizes()

  const after = ownRange()
  typingSize = after?.collapsed ? { node: after.startContainer, offset: after.startOffset, px } : null
  el.focus()
  updateActiveFormats()
}

const handleSizeChosen = (event: Event) => {
  const menu = event.target as HTMLSelectElement
  const px = Number(menu.value)
  if (px > 0) applyFontSize(px)
  // The menu shows the text's size, not the choice: put it back if they differ.
  void nextTick(() => {
    menu.value = String(selectedSize.value)
  })
}

const onInput = () => {
  // Typing after a size was chosen, a paste and the size command itself can
  // all leave a legacy size behind: rewrite it before the document is saved.
  settleFontSizes()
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
// Where the caret last was in this document, to put it back after a sheet
// (focusing the editor alone would put it at the start).
let lastRange: Range | null = null

const rememberCaret = () => {
  const selection = document.getSelection()
  if (selection?.rangeCount && editor.value?.contains(selection.anchorNode)) {
    lastRange = selection.getRangeAt(0).cloneRange()
  }
}

const handleSelectionChange = () => {
  updateActiveFormats()
  rememberCaret()
}

// selectionchange arrives after the key that moved the caret: typing then
// pressing Ctrl+S at once opens the sheet before it does. So the caret is
// also read as a sheet opens, before the sheet takes the focus.
watch(sheet, (now, before) => {
  if (now && !before) rememberCaret()
}, { flush: 'sync' })

const refocusEditor = () => {
  const el = editor.value
  if (!el) return
  el.focus()
  const selection = document.getSelection()
  if (!selection) return
  if (lastRange && el.contains(lastRange.startContainer)) {
    selection.removeAllRanges()
    selection.addRange(lastRange)
  } else {
    selection.selectAllChildren(el)
    selection.collapseToEnd()
  }
}

// Save: a saved document is written now; a new one asks for a name.
const handleSaveCommand = () => {
  if (fileId.value) {
    autosave.cancel()
    void writeFile()
    return
  }
  openSaveSheet()
}

// Save As: always asks, and saves a new document under the name given.
const handleSaveAs = () => {
  openSaveSheet()
}

const openSaveSheet = async () => {
  await documents.load()
  saveName.value = documentTitle.value === 'Untitled' && !fileId.value ? '' : documentTitle.value
  sheet.value = 'save'
}

const closeSheet = () => {
  sheet.value = null
  replaceTarget.value = null
  closeAfterSave.value = false
  refocusEditor()
}

// The document is saved: close the window if that is what saving was for.
const saved = () => {
  if (closeAfterSave.value) osStore.closeWindow(props.windowId)
  else closeSheet()
}

// A saved document is kept as it changes, so only text that was never
// saved is lost by closing.
const hasUnsavedText = () => !fileId.value && (editor.value?.textContent ?? '').trim() !== ''

/** Closing the window: asks first when its text would be lost. */
const askBeforeClosing = (): boolean => {
  if (!hasUnsavedText()) return false
  if (ownWindow()?.displayState === 'minimized') osStore.restoreWindow(props.windowId)
  else osStore.bringToFront(props.windowId)
  replaceTarget.value = null
  closeAfterSave.value = false
  sheet.value = 'close'
  return true
}

const discardAndClose = () => {
  osStore.closeWindow(props.windowId, { force: true })
}

const saveAndClose = async () => {
  await openSaveSheet()
  closeAfterSave.value = true
}

const saveAs = async (name: string) => {
  const clean = cleanName(name)
  const existing = documents.named(clean)
  if (existing && existing.id === fileId.value) {
    // The name it already has.
    autosave.cancel()
    await writeFile()
    saved()
    return
  }
  if (existing) {
    replaceTarget.value = existing
    const openElsewhere = osStore.windows.some((w) => w.id !== props.windowId && w.appState?.fileId === existing.id)
    sheet.value = openElsewhere ? 'inUse' : 'replace'
    return
  }
  autosave.cancel()
  const id = await documents.create(clean, currentHtml())
  const doc = id ? documents.get(id) : undefined
  if (!doc) return // Not saved: the store has told the user.
  link(doc)
  saved()
}

const replace = async () => {
  const target = replaceTarget.value
  if (!target) return
  autosave.cancel()
  if (!(await documents.write(target.id, currentHtml()))) return
  link(target)
  saved()
}

const flushOnHide = () => autosave.flush()

// Menu commands act on the focused TextEdit window (see registerForWindow).
let unregisterCommands: (() => void) | null = null
const stopAskingBeforeClosing = setCloseGuard(props.windowId, askBeforeClosing)

onMounted(() => {
  void restoreDocument()
  window.addEventListener('pagehide', flushOnHide)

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
  
  if (editor.value) selectedSize.value = sizeOfText(editor.value)

  // Set initial alignment state
  updateActiveFormats()
})

// Closing the window keeps the last edits of a saved document: written
// while the editor, and so its text, is still there.
onBeforeUnmount(() => autosave.flush())

onUnmounted(() => {
  // Clean up event listeners
  document.removeEventListener('selectionchange', handleSelectionChange)
  window.removeEventListener('pagehide', flushOnHide)
  unregisterCommands?.()
  stopAskingBeforeClosing()
})
</script>

<style scoped>
.textedit-app {
  height: 100%;
  display: flex;
  flex-direction: column;
  position: relative; /* Make this the containing block for absolute positioned modal */
}

.toolbar {
  display: flex;
  align-items: center;
  padding: 8px 12px;
  background: var(--bg-toolbar);
  border-bottom: 1px solid var(--border-window-header);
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
  /* Drawn from the text colour, so it shows on any theme's toolbar: the
     glass themes' border tokens are white, which vanishes on a light one. */
  background: color-mix(in srgb, var(--text-primary) 20%, transparent);
}

.toolbar button {
  width: 32px;
  height: 28px;
  border: 1px solid transparent;
  background: transparent;
  border-radius: var(--button-border-radius);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  color: var(--text-primary);
  transition: all 0.2s;
}

.toolbar button:hover {
  background: var(--bg-button-hover);
  border-color: var(--border-button);
}

.toolbar button:active {
  background: var(--bg-button-active);
}

/* A format that is switched on: tinted with the accent, and pressed in where
   the theme bevels. */
.toolbar button.active {
  background: color-mix(in srgb, var(--color-primary) 15%, transparent);
  border-color: color-mix(in srgb, var(--color-primary) 30%, transparent);
  box-shadow: var(--bevel-sunken-thin);
  color: var(--color-primary);
}

.font-selector,
.size-selector {
  padding: 4px 8px;
  border: 1px solid var(--border-input);
  border-radius: var(--button-border-radius);
  background: var(--bg-input);
  box-shadow: var(--bevel-sunken-thin);
  font-size: 12px;
  color: var(--text-primary);
  cursor: pointer;
  outline: none;
}

.font-selector:focus,
.size-selector:focus {
  border-color: var(--color-primary);
  box-shadow:
    var(--bevel-sunken-thin),
    0 0 0 3px color-mix(in srgb, var(--color-primary) 10%, transparent);
}

/* Where the browser draws the open list itself (Windows, Linux) it takes these
   colours. The field's own background can be translucent, which would leave
   the list pale under a dark theme's light text. */
.font-selector option,
.size-selector option {
  background: var(--bg-context-menu);
  color: var(--text-primary);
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
  background: var(--bg-document);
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
  border-left: 3px solid var(--border-input);
  color: var(--text-secondary);
}

/* Placeholder styling */
.editor:empty:before {
  content: attr(data-placeholder);
  color: var(--text-tertiary);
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

/* Open sheet */
.open-list {
  margin: 0;
  padding: 4px;
  list-style: none;
  max-height: 220px;
  overflow-y: auto;
  background: var(--bg-input);
  border: 1px solid var(--border-input);
  border-radius: var(--radius-sm);
  box-shadow: var(--bevel-sunken-thin);
}

.open-item {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 4px 8px;
  border-radius: var(--radius-sm);
  cursor: default;
}

.open-item:focus {
  outline: none;
}

.open-item.selected {
  background: var(--bg-selection);
  color: var(--text-selection);
}

.open-item-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.open-item-date {
  flex-shrink: 0;
  color: var(--text-secondary);
}

.open-item.selected .open-item-date {
  color: inherit;
  opacity: 0.8;
}
</style>
