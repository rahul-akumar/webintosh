<template>
  <div class="finder-app">
    <!-- Sidebar -->
    <div class="finder-sidebar">
      <div class="sidebar-section">
        <div class="sidebar-title">Folders</div>
        <button
          v-for="folder in folders"
          :key="folder.id"
          :class="['sidebar-item', { active: selectedFolder === folder.id }]"
          @click="selectedFolder = folder.id"
        >
          <span class="sidebar-icon">{{ folder.icon }}</span>
          <span class="sidebar-label">{{ folder.name }}</span>
        </button>
      </div>
    </div>
    
    <!-- Main Content -->
    <div class="finder-content">
      <!-- Toolbar -->
      <div class="finder-toolbar">
        <div class="toolbar-section">
          <button class="toolbar-button" title="Back">
            <span class="toolbar-icon">←</span>
          </button>
          <button class="toolbar-button" title="Forward">
            <span class="toolbar-icon">→</span>
          </button>
        </div>
        
        <div class="toolbar-section">
          <div class="toolbar-title">{{ currentFolderName }}</div>
        </div>
        
        <div class="toolbar-section">
          <button class="toolbar-button" title="View">
            <span class="toolbar-icon">⊞</span>
          </button>
          <button class="toolbar-button" title="Settings">
            <span class="toolbar-icon">⚙</span>
          </button>
        </div>
      </div>
      
      <!-- Trash: what is in it, and a way to empty it -->
      <div v-if="selectedFolder === 'trash'" class="finder-bar">
        <span>{{ trashSummary }}</span>
        <button class="finder-bar-button" :disabled="!documents.inTrash.length" @click="confirmEmptyTrash">Empty</button>
      </div>

      <!-- File Grid -->
      <div
        class="finder-files"
        tabindex="0"
        @click.self="selectedFile = null"
        @contextmenu.self.prevent="onBackgroundContext"
        @keydown="onFilesKeydown"
      >
        <p v-if="emptyText" class="finder-empty">{{ emptyText }}</p>
        <div
          v-for="file in files"
          :key="file.id"
          :class="['file-item', { selected: selectedFile === file.id }]"
          :data-file="file.name"
          @click="selectedFile = file.id"
          @dblclick="openFile(file)"
          @contextmenu.prevent="onFileContext(file, $event)"
        >
          <div class="file-icon">
            <img 
              v-if="file.iconPath" 
              :src="file.iconPath" 
              :alt="file.name"
              class="file-icon-img"
            >
            <span v-else class="file-icon-emoji">{{ file.iconEmoji || '📄' }}</span>
          </div>
          <div class="file-name">{{ file.name }}</div>
        </div>
      </div>
    </div>

    <OsSheet
      v-if="confirming === 'delete' && confirmTarget"
      :title="`Delete “${confirmTarget.name}” permanently?`"
      :actions="[
        { label: 'Cancel', run: closeConfirm },
        { label: 'Delete', run: () => void deleteConfirmed(), primary: true },
      ]"
      @cancel="closeConfirm"
    >
      <p>You can't undo this action.</p>
    </OsSheet>

    <OsSheet
      v-else-if="confirming === 'empty'"
      title="Are you sure you want to permanently erase the items in the Trash?"
      :actions="[
        { label: 'Cancel', run: closeConfirm },
        { label: 'Empty Trash', run: () => void emptyConfirmed(), primary: true },
      ]"
      @cancel="closeConfirm"
    >
      <p>You can't undo this action.</p>
    </OsSheet>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useAppsStore } from '../../../stores/apps'
import { useOSStore } from '../../../stores/os'
import { useDocumentsStore, type DocumentInfo } from '../../../stores/documents'
import { registerForWindow } from '../../../utils/menuCommands'
import { isMacPlatform, isOsShortcutModifier } from '../../../utils/shortcuts'
import { Menu, type MenuTemplate } from '../../../types/menu'
import { getArg } from '../../../types/commands'
import OsSheet from '../../os/Sheet.vue'

defineOptions({ name: 'FinderApp' })

const props = defineProps<{
  windowId: number
}>()

const appsStore = useAppsStore()
const osStore = useOSStore()
const documents = useDocumentsStore()

const selectedFolder = ref('documents')
const selectedFile = ref<string | null>(null)

// Simplified folder structure - only essential folders
const folders = [
  { id: 'applications', name: 'Applications', icon: '🚀' },
  { id: 'documents', name: 'Documents', icon: '📄' },
  { id: 'images', name: 'Images', icon: '🖼️' },
  { id: 'music', name: 'Music', icon: '🎵' },
  { id: 'videos', name: 'Videos', icon: '🎬' },
  { id: 'trash', name: 'Trash', icon: '🗑️' },
]

// Get real applications from the apps store
const getApplicationFiles = () => {
  return Object.values(appsStore.registry).map(app => ({
    id: `app-${app.id}`,
    name: app.title,
    iconPath: app.icon, // Use the actual SVG/PNG path
    iconEmoji: app.emoji || '📱', // Keep emoji as fallback
    type: 'app',
    appId: app.id // Store the actual app ID for launching
  }))
}

interface FileItem {
  id: string
  name: string
  iconPath?: string
  iconEmoji?: string
  type: string
  appId?: string
}

// Saved documents, from TextEdit.
const documentItem = (doc: DocumentInfo): FileItem => ({ id: doc.id, name: doc.name, iconEmoji: '📝', type: 'document' })

// Sample files: these folders hold nothing real yet.
const filesData: Record<string, FileItem[]> = {
  images: [
    { id: 'img-1', name: 'Screenshot.png', iconEmoji: '🖼️', type: 'file' },
    { id: 'img-2', name: 'Wallpaper.jpg', iconEmoji: '🖼️', type: 'file' },
  ],
  music: [
    { id: 'music-1', name: 'Playlist.m3u', iconEmoji: '🎵', type: 'file' },
  ],
  videos: [
    { id: 'vid-1', name: 'Demo.mp4', iconEmoji: '🎬', type: 'file' },
  ],
}

const currentFolderName = computed(() => {
  const folder = folders.find(item => item.id === selectedFolder.value)
  return folder?.name || 'Finder'
})

const files = computed((): FileItem[] => {
  // For applications folder, get fresh list each time to reflect any new apps
  if (selectedFolder.value === 'applications') {
    return getApplicationFiles()
  }
  if (selectedFolder.value === 'documents') return documents.inDocuments.map(documentItem)
  if (selectedFolder.value === 'trash') return documents.inTrash.map(documentItem)
  return filesData[selectedFolder.value] || []
})

const emptyText = computed(() => {
  if (files.value.length || !documents.loaded) return ''
  if (selectedFolder.value === 'documents') return 'Documents you save in TextEdit appear here.'
  if (selectedFolder.value === 'trash') return 'The Trash is empty.'
  return ''
})

const trashSummary = computed(() => {
  const n = documents.inTrash.length
  return n === 1 ? '1 item' : `${n} items`
})

const openFile = (file: FileItem) => {
  // If it's an app, launch it using the apps store
  if (file.type === 'app' && file.appId) {
    appsStore.launchOrFocus(file.appId)
  } else if (file.type === 'document') {
    documents.openInTextEdit(file.id)
  }
}

/** The selected saved document, in the folder on show. */
const selectedDocument = (): DocumentInfo | undefined => {
  const doc = selectedFile.value ? documents.get(selectedFile.value) : undefined
  if (!doc) return undefined
  const inTrash = selectedFolder.value === 'trash'
  const inDocuments = selectedFolder.value === 'documents'
  return (doc.trashed && inTrash) || (!doc.trashed && inDocuments) ? doc : undefined
}

const moveSelectedToTrash = () => {
  const doc = selectedDocument()
  if (doc && !doc.trashed) void documents.moveToTrash(doc.id)
}

const putBackSelected = () => {
  const doc = selectedDocument()
  if (doc?.trashed) void documents.putBack(doc.id)
}

// Deleting for good asks first, as on a Mac.
const confirming = ref<null | 'delete' | 'empty'>(null)
const confirmTarget = ref<DocumentInfo | null>(null)

const confirmDeleteSelected = () => {
  const doc = selectedDocument()
  if (!doc?.trashed) return
  confirmTarget.value = doc
  confirming.value = 'delete'
}

const confirmEmptyTrash = () => {
  if (documents.inTrash.length) confirming.value = 'empty'
}

const closeConfirm = () => {
  confirming.value = null
  confirmTarget.value = null
}

const deleteConfirmed = async () => {
  const doc = confirmTarget.value
  closeConfirm()
  if (doc) await documents.remove(doc.id)
}

const emptyConfirmed = async () => {
  closeConfirm()
  await documents.emptyTrash()
}

const contextMenuFor = (file: FileItem): MenuTemplate | null => {
  if (file.type === 'app') {
    return Menu.template('finder-file', '', [
      Menu.section('file', '', [Menu.item('ctx.open', 'Open', { command: 'finder.open' })]),
    ])
  }
  if (file.type !== 'document') return null
  const entries = selectedFolder.value === 'trash'
    ? [
        Menu.item('ctx.putBack', 'Put Back', { command: 'finder.putBack' }),
        Menu.sep('ctx.sep1'),
        Menu.item('ctx.delete', 'Delete Immediately…', { command: 'finder.deleteImmediately' }),
      ]
    : [
        Menu.item('ctx.open', 'Open', { command: 'finder.open' }),
        Menu.sep('ctx.sep1'),
        Menu.item('ctx.trash', 'Move to Trash', { command: 'finder.moveToTrash' }),
      ]
  return Menu.template('finder-file', '', [Menu.section('file', '', entries)])
}

const onFileContext = (file: FileItem, e: MouseEvent) => {
  selectedFile.value = file.id
  const template = contextMenuFor(file)
  if (template) osStore.openContext(e.clientX, e.clientY, template)
}

const onBackgroundContext = (e: MouseEvent) => {
  selectedFile.value = null
  if (selectedFolder.value !== 'trash') return
  osStore.openContext(e.clientX, e.clientY, Menu.template('finder-trash', '', [
    Menu.section('trash', '', [
      Menu.item('ctx.emptyTrash', 'Empty Trash…', { command: 'finder.emptyTrash', enabled: documents.inTrash.length > 0 }),
    ]),
  ]))
}

// Keyboard, as on a Mac: Return opens, the OS modifier with Delete moves
// to the Trash (deletes for good in the Trash, after asking).
const onFilesKeydown = (e: KeyboardEvent) => {
  if (e.key === 'Enter') {
    const file = files.value.find((f) => f.id === selectedFile.value)
    if (file) openFile(file)
    return
  }
  if ((e.key === 'Backspace' || e.key === 'Delete') && isOsShortcutModifier(e, isMacPlatform())) {
    e.preventDefault()
    if (selectedFolder.value === 'trash') confirmDeleteSelected()
    else moveSelectedToTrash()
  }
}

// Menu commands act on the focused Finder window (see registerForWindow).
let unregisterCommands: (() => void) | null = null

onMounted(() => {
  void documents.load()
  unregisterCommands = registerForWindow(props.windowId, {
    'finder.open': () => {
      const file = files.value.find((f) => f.id === selectedFile.value)
      if (file) openFile(file)
    },
    'finder.moveToTrash': moveSelectedToTrash,
    'finder.putBack': putBackSelected,
    'finder.deleteImmediately': confirmDeleteSelected,
    'finder.emptyTrash': confirmEmptyTrash,
    'finder.goTo': (args) => {
      const folder = getArg<string>(args, 'folder')
      if (folders.some((f) => f.id === folder)) selectedFolder.value = folder!
    },
  })
})

onUnmounted(() => unregisterCommands?.())
</script>

<style scoped>
.finder-app {
  position: relative; /* Holds its sheets (OsSheet). */
  display: flex;
  height: 100%;
  background: transparent;
  color: var(--text-primary);
}

/* Sidebar */
.finder-sidebar {
  width: 200px;
  background: transparent;
  border-right: 1px solid var(--border-window);
  display: flex;
  flex-direction: column;
  padding: 8px 0;
  overflow-y: auto;
}

.sidebar-section {
  padding: 0 8px;
  margin-bottom: 16px;
}

.sidebar-title {
  font-size: 11px;
  font-weight: 600;
  color: var(--text-tertiary);
  text-transform: uppercase;
  padding: 4px 8px;
  margin-bottom: 4px;
  letter-spacing: 0.5px;
}

.sidebar-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 8px;
  background: transparent;
  border: none;
  border-radius: 6px;
  font-size: 13px;
  color: var(--text-primary);
  cursor: pointer;
  transition: all var(--transition-fast);
  text-align: left;
}

.sidebar-item:hover {
  background: var(--bg-button-hover);
}

.sidebar-item.active {
  background: var(--bg-selection);
  color: var(--text-selection);
}

.sidebar-icon {
  font-size: 16px;
  width: 20px;
  display: inline-flex;
  justify-content: center;
}

.sidebar-label {
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Main Content */
.finder-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--bg-window);
}

/* Toolbar */
.finder-toolbar {
  height: 44px;
  background: var(--bg-toolbar);
  backdrop-filter: blur(var(--blur-amount));
  border-bottom: 1px solid var(--border-window-header);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 12px;
}

.toolbar-section {
  display: flex;
  align-items: center;
  gap: 8px;
}

.toolbar-button {
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-button);
  border: 1px solid var(--border-button);
  border-radius: var(--button-border-radius);
  box-shadow: var(--bevel-raised-thin);
  color: var(--text-primary);
  cursor: pointer;
  transition: all var(--transition-fast);
}

.toolbar-button:hover {
  background: var(--bg-button-hover);
}

.toolbar-button:active {
  background: var(--bg-button-active);
}

.toolbar-icon {
  font-size: 14px;
}

.toolbar-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
}

/* Trash bar */
.finder-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 12px;
  font-size: 12px;
  color: var(--text-secondary);
  border-bottom: 1px solid var(--border-window-header);
}

.finder-bar-button {
  padding: 3px 12px;
  font: inherit;
  color: var(--text-primary);
  background: var(--bg-button);
  border: 1px solid var(--border-button);
  border-radius: var(--button-border-radius);
  box-shadow: var(--bevel-raised-thin);
  cursor: pointer;
}

.finder-bar-button:hover:not(:disabled) {
  background: var(--bg-button-hover);
}

.finder-bar-button:disabled {
  opacity: var(--opacity-disabled);
  cursor: default;
}

.finder-empty {
  grid-column: 1 / -1;
  margin: 24px 0 0;
  text-align: center;
  font-size: 13px;
  color: var(--text-tertiary);
}

/* File Grid */
.finder-files {
  flex: 1;
  padding: 16px;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
  gap: 16px;
  align-content: start;
  overflow-y: auto;
}

.finder-files:focus {
  outline: none;
}

.file-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 12px 8px;
  border-radius: 8px;
  cursor: pointer;
  transition: all var(--transition-fast);
  user-select: none;
}

.file-item:hover {
  background: var(--bg-button-hover);
}

.file-item.selected {
  background: var(--bg-selection);
}

.file-item.selected .file-name {
  color: var(--text-selection);
}

.file-icon {
  font-size: 48px;
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.file-icon-img {
  width: 48px;
  height: 48px;
  object-fit: contain;
}

.file-name {
  font-size: 12px;
  color: var(--text-primary);
  text-align: center;
  word-break: break-word;
  line-height: 1.3;
  max-width: 100%;
}

/* Scrollbar styling */
.finder-sidebar::-webkit-scrollbar,
.finder-files::-webkit-scrollbar {
  width: 8px;
}

.finder-sidebar::-webkit-scrollbar-track,
.finder-files::-webkit-scrollbar-track {
  background: transparent;
}

.finder-sidebar::-webkit-scrollbar-thumb,
.finder-files::-webkit-scrollbar-thumb {
  background: var(--text-tertiary);
  border-radius: 4px;
  border: 2px solid var(--bg-window);
}

.finder-sidebar::-webkit-scrollbar-thumb:hover,
.finder-files::-webkit-scrollbar-thumb:hover {
  background: var(--text-secondary);
}
</style>
