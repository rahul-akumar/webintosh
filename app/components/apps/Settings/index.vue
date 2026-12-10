<template>
  <div class="settings-app">
    <!-- Left Sidebar -->
    <div class="settings-sidebar">
      <div class="sidebar-header">
        <input 
          v-model="searchQuery" 
          type="search"
          placeholder="Search"
          class="search-input"
        >
      </div>
      <nav class="sidebar-nav">
        <button
          v-for="item in filteredNavItems"
          :key="item.id"
          :class="['nav-item', { active: activePanel === item.id }]"
          @click="activePanel = item.id"
        >
          <span class="nav-icon">{{ item.icon }}</span>
          <span class="nav-label">{{ item.label }}</span>
        </button>
      </nav>
    </div>

    <!-- Main Content -->
    <div class="settings-content">
      <!-- Wallpaper Panel -->
      <div v-if="activePanel === 'wallpaper'" class="panel">
        <h1 class="panel-title">Wallpaper</h1>
        
        <div class="wallpaper-sections">
          <!-- Current Wallpaper Preview -->
          <div class="current-wallpaper">
            <h2 class="section-title">Current Wallpaper</h2>
            <div class="wallpaper-preview" :style="previewStyle">
              <!-- Video preview for video wallpapers -->
              <video 
                v-if="currentWallpaperType === 'video'"
                :src="currentWallpaperSrc"
                autoplay
                loop
                muted
                class="preview-video"
              />
              <!-- Image preview for GIF wallpapers -->
              <img 
                v-else-if="currentWallpaperType === 'gif'"
                :src="currentWallpaperSrc"
                class="preview-image"
              >
              <span v-else-if="!currentWallpaper" class="preview-placeholder">No wallpaper set</span>
            </div>
          </div>

          <!-- Wallpaper Options -->
          <div class="wallpaper-options">
            <!-- Static Wallpapers -->
            <div class="wallpaper-section">
              <h3 class="option-title">Static Wallpapers</h3>
              <div class="wallpaper-grid">
                <button
                  v-for="wallpaper in staticWallpapers"
                  :key="wallpaper.id"
                  class="wallpaper-item"
                  :style="{ backgroundImage: wallpaper.type === 'image' ? `url(${wallpaper.value})` : wallpaper.value }"
                  :title="wallpaper.name"
                  @click="setWallpaper(wallpaper)"
                >
                  <span class="wallpaper-name">{{ wallpaper.name }}</span>
                </button>
              </div>
            </div>

            <!-- Dynamic Wallpapers -->
            <div class="wallpaper-section">
              <h3 class="option-title">Dynamic Wallpapers</h3>
              <div class="wallpaper-grid">
                <button
                  v-for="wallpaper in dynamicWallpapers"
                  :key="wallpaper.id"
                  class="wallpaper-item dynamic"
                  :style="{ background: wallpaper.value }"
                  :title="wallpaper.name"
                  @click="setWallpaper(wallpaper)"
                >
                  <span class="wallpaper-icon">🌅</span>
                  <span class="wallpaper-name">{{ wallpaper.name }}</span>
                </button>
              </div>
            </div>

            <!-- Live Wallpapers -->
            <div class="wallpaper-section">
              <h3 class="option-title">Live Wallpapers</h3>
              <div class="wallpaper-grid">
                <button
                  v-for="wallpaper in liveWallpapers"
                  :key="wallpaper.id"
                  class="wallpaper-item live"
                  :title="wallpaper.name"
                  @click="setWallpaper(wallpaper)"
                >
                  <!-- Video thumbnail for video wallpapers -->
                  <video 
                    v-if="wallpaper.type === 'video'"
                    :src="wallpaper.value"
                    class="wallpaper-thumbnail-video"
                    muted
                    loop
                    @mouseenter="($event.target as HTMLVideoElement)?.play()"
                    @mouseleave="($event.target as HTMLVideoElement)?.pause()"
                  />
                  <!-- GIF thumbnail -->
                  <img 
                    v-else-if="wallpaper.type === 'gif'"
                    :src="wallpaper.value"
                    class="wallpaper-thumbnail-image"
                  >
                  <span v-else class="wallpaper-icon">🎬</span>
                  <span class="wallpaper-name">{{ wallpaper.name }}</span>
                </button>
              </div>
            </div>

            <!-- Solid Colors -->
            <div class="wallpaper-section">
              <h3 class="option-title">Solid Colors</h3>
              <div class="wallpaper-grid">
                <button
                  v-for="color in solidColors"
                  :key="color.id"
                  class="wallpaper-item color"
                  :style="{ background: color.value }"
                  :title="color.name"
                  @click="setWallpaper(color)"
                >
                  <span class="wallpaper-name">{{ color.name }}</span>
                </button>
              </div>
            </div>

            <!-- Gradients -->
            <div class="wallpaper-section">
              <h3 class="option-title">Gradients</h3>
              <div class="wallpaper-grid">
                <button
                  v-for="gradient in gradients"
                  :key="gradient.id"
                  class="wallpaper-item gradient"
                  :style="{ background: gradient.value }"
                  :title="gradient.name"
                  @click="setWallpaper(gradient)"
                >
                  <span class="wallpaper-name">{{ gradient.name }}</span>
                </button>
              </div>
            </div>

            <!-- Upload Custom -->
            <div class="wallpaper-section">
              <h3 class="option-title">Add custom wallpaper</h3>
              <div class="upload-section">
                <input
                  id="wallpaper-upload"
                  type="file"
                  accept="image/*"
                  class="file-input"
                  @change="handleFileUpload"
                >
                <label for="wallpaper-upload" class="upload-button">
                  <span class="upload-icon">📁</span>
                  <span>Upload</span>
                </label>
                <label class="upload-button" @click="handleUrlInput">
                  <span class="upload-icon">🔗</span>
                  <span>Add URL</span>
                </label>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Sound Panel -->
      <div v-else-if="activePanel === 'sound'" class="panel">
        <h1 class="panel-title">Sound</h1>
        <p class="placeholder-text">Sound settings will be available in a future update.</p>
      </div>

      <!-- Account Panel -->
      <div v-else-if="activePanel === 'account'" class="panel">
        <h1 class="panel-title">Account</h1>
        <p class="placeholder-text">Account settings will be available in a future update.</p>
      </div>

      <!-- Appearance Panel -->
      <div v-else-if="activePanel === 'appearance'" class="panel">
        <h1 class="panel-title">Appearance</h1>
        
        <div class="appearance-sections">
          <!-- Theme Selection -->
          <div class="appearance-section">
            <h2 class="section-title">Theme</h2>
            <p class="section-description">Choose between classic and modern styles with light and dark variants</p>
            
            <div class="theme-grid">
              <!-- Glassmorphic Light -->
              <button
                :class="['theme-option', { active: currentTheme === 'glassmorphic-light' }]"
                @click="setTheme('glassmorphic-light')"
              >
                <div class="theme-preview glassmorphic-light">
                  <div class="preview-menubar"/>
                  <div class="preview-window"/>
                  <div class="preview-dock"/>
                </div>
                <span class="theme-name">Glassmorphic Light</span>
                <span class="theme-description">Modern translucent design</span>
              </button>

              <!-- Glassmorphic Dark -->
              <button
                :class="['theme-option', { active: currentTheme === 'glassmorphic-dark' }]"
                @click="setTheme('glassmorphic-dark')"
              >
                <div class="theme-preview glassmorphic-dark">
                  <div class="preview-menubar"/>
                  <div class="preview-window"/>
                  <div class="preview-dock"/>
                </div>
                <span class="theme-name">Glassmorphic Dark</span>
                <span class="theme-description">Modern dark translucent</span>
              </button>

              <!-- Oldschool Light -->
              <button
                :class="['theme-option', { active: currentTheme === 'oldschool-light' }]"
                @click="setTheme('oldschool-light')"
              >
                <div class="theme-preview oldschool-light">
                  <div class="preview-menubar"/>
                  <div class="preview-window"/>
                  <div class="preview-dock"/>
                </div>
                <span class="theme-name">Classic Light</span>
                <span class="theme-description">Traditional solid design</span>
              </button>

              <!-- Oldschool Dark -->
              <button
                :class="['theme-option', { active: currentTheme === 'oldschool-dark' }]"
                @click="setTheme('oldschool-dark')"
              >
                <div class="theme-preview oldschool-dark">
                  <div class="preview-menubar"/>
                  <div class="preview-window"/>
                  <div class="preview-dock"/>
                </div>
                <span class="theme-name">Classic Dark</span>
                <span class="theme-description">Traditional dark solid</span>
              </button>

              <!-- Retro 95 -->
              <button
                :class="['theme-option', { active: currentTheme === 'retro-95' }]"
                @click="setTheme('retro-95')"
              >
                <div class="theme-preview retro-95">
                  <div class="preview-menubar"/>
                  <div class="preview-window"/>
                  <div class="preview-dock"/>
                </div>
                <span class="theme-name">Retro 95</span>
                <span class="theme-description">Beveled silver and teal</span>
              </button>
            </div>
          </div>

          <!-- Accent Color (Future) -->
          <div class="appearance-section">
            <h2 class="section-title">Accent Color</h2>
            <p class="section-description">Customize system accent colors (coming soon)</p>
            <div class="color-grid disabled">
              <div class="color-option" style="background: #007AFF"/>
              <div class="color-option" style="background: #AF52DE"/>
              <div class="color-option" style="background: #FF3B30"/>
              <div class="color-option" style="background: #FF9500"/>
              <div class="color-option" style="background: #34C759"/>
              <div class="color-option" style="background: #5AC8FA"/>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, inject } from 'vue'
import { useOSStore } from '../../../stores/os'
import { useAssetUrl } from '../../../composables/useAssetUrl'
import { wallpaperDataUrl } from '../../../utils/wallpaperImage'
import type { OSWindowModel } from '../../../types/os'

defineOptions({ name: 'SettingsApp' })

// Inject the window model if available
const winModel = inject<OSWindowModel | null>('window', null)

const osStore = useOSStore()
const searchQuery = ref('')
const activePanel = ref('wallpaper')
interface WallpaperConfig {
  type: string
  value: string | undefined
}
const currentWallpaper = ref<WallpaperConfig | null>(null)
const currentTheme = ref('glassmorphic-light')

// Navigation items
const navItems = [
  { id: 'wallpaper', label: 'Wallpaper', icon: '🖼️' },
  { id: 'sound', label: 'Sound', icon: '🔊' },
  { id: 'account', label: 'Account', icon: '👤' },
  { id: 'appearance', label: 'Appearance', icon: '🎨' }
]

// Filter navigation items based on search
const filteredNavItems = computed(() => {
  if (!searchQuery.value) return navItems
  const query = searchQuery.value.toLowerCase()
  return navItems.filter(item => 
    item.label.toLowerCase().includes(query)
  )
})

// Computed properties for wallpaper type detection
const currentWallpaperType = computed(() => {
  if (!currentWallpaper.value) return null
  if (typeof currentWallpaper.value === 'object' && currentWallpaper.value.type) {
    return currentWallpaper.value.type
  }
  // Legacy string format detection
  const val = String(currentWallpaper.value)
  if (val.includes('.mp4') || val.includes('.webm')) return 'video'
  if (val.includes('.gif')) return 'gif'
  if (val.startsWith('url(')) return 'image'
  if (val.includes('gradient')) return 'gradient'
  return 'color'
})

const currentWallpaperSrc = computed(() => {
  if (!currentWallpaper.value) return ''
  if (typeof currentWallpaper.value === 'object' && currentWallpaper.value.value) {
    return currentWallpaper.value.value
  }
  // Extract URL from legacy format
  const val = String(currentWallpaper.value)
  const match = val.match(/url\("?([^"]+)"?\)/)
  return match ? match[1] : ''
})

// Wallpaper preview style
const previewStyle = computed(() => {
  if (!currentWallpaper.value) return {}
  const type = currentWallpaperType.value
  
  // Video and GIF are handled by elements, not CSS
  if (type === 'video' || type === 'gif') return {}
  
  // currentWallpaper is always an object now, no need for legacy string handling
  
  // Handle new object format
  if (currentWallpaper.value.type === 'image') {
    return { backgroundImage: `url(${currentWallpaper.value.value})` }
  }
  if (currentWallpaper.value.type === 'gradient' || currentWallpaper.value.type === 'color') {
    return { background: currentWallpaper.value.value }
  }
  
  return {}
})

// Wallpaper options data with proper structure
const staticWallpapers = [
  { id: 'mac', name: 'mac', type: 'image', value: useAssetUrl('wallpapers/mac.jpg') },
  { id: 'windows', name: 'windows', type: 'image', value: useAssetUrl('wallpapers/windows.jpg') },
  { id: 'old-signal', name: 'old signal', type: 'image', value: useAssetUrl('wallpapers/old-signal.jpg') },
]

const dynamicWallpapers = [
  { id: 'day-night', name: 'Day & Night', type: 'gradient', value: 'linear-gradient(to bottom, #87CEEB 0%, #1e3c72 100%)' },
  { id: 'seasons', name: 'Seasons', type: 'gradient', value: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' }
]

const liveWallpapers = [
  { id: 'ocean-waves', name: 'Ocean Waves', type: 'video', value: useAssetUrl('wallpapers/end-of-daylight.mp4') },
  { id: 'ROG', name: 'ROG', type: 'gif', value: useAssetUrl('wallpapers/ROG.gif') },
]

const solidColors = [
  { id: 'blue', name: 'Blue', type: 'color', value: '#007AFF' },
  { id: 'purple', name: 'Purple', type: 'color', value: '#AF52DE' },
  { id: 'pink', name: 'Pink', type: 'color', value: '#FF2D55' },
  { id: 'orange', name: 'Orange', type: 'color', value: '#FF9500' },
  { id: 'green', name: 'Green', type: 'color', value: '#34C759' },
  { id: 'gray', name: 'Gray', type: 'color', value: '#8E8E93' },
  { id: 'black', name: 'Black', type: 'color', value: '#000000' },
  { id: 'white', name: 'White', type: 'color', value: '#FFFFFF' }
]

const gradients = [
  { id: 'sunset', name: 'Sunset', type: 'gradient', value: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' },
  { id: 'ocean', name: 'Ocean', type: 'gradient', value: 'linear-gradient(to right, #4facfe 0%, #00f2fe 100%)' },
  { id: 'forest', name: 'Forest', type: 'gradient', value: 'linear-gradient(to top, #0ba360 0%, #3cba92 100%)' },
  { id: 'fire', name: 'Fire', type: 'gradient', value: 'linear-gradient(45deg, #ff0844 0%, #ffb199 100%)' },
  { id: 'night', name: 'Night Sky', type: 'gradient', value: 'linear-gradient(to bottom, #1e3c72 0%, #2a5298 100%)' },
  { id: 'aurora', name: 'Aurora', type: 'gradient', value: 'linear-gradient(to right, #00d2ff 0%, #3a7bd5 100%)' }
]

// Initialize
onMounted(() => {
  // Check window metadata for initial panel
  if (winModel?.metadata?.initialPanel) {
    const panel = winModel.metadata.initialPanel as string
    if (navItems.some(item => item.id === panel)) {
      activePanel.value = panel
    }
  }
  
  // Load current wallpaper
  const storedWallpaper = osStore.wallpaper
  if (storedWallpaper) {
    currentWallpaper.value = storedWallpaper
  }
  
  // Load current theme
  currentTheme.value = osStore.theme || 'glassmorphic-light'
})

// Set wallpaper with proper structure
const setWallpaper = (wallpaperConfig: WallpaperConfig) => {
  // Skip if value is undefined
  if (!wallpaperConfig.value) return
  
  // Create structured wallpaper object
  const wallpaperObject = {
    type: wallpaperConfig.type,
    value: wallpaperConfig.value
  }
  
  currentWallpaper.value = wallpaperObject
  osStore.setWallpaper(wallpaperObject)
}

// Handle file upload
const handleFileUpload = async (event: Event) => {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  // Let choosing the same file again fire another change event.
  target.value = ''

  if (file && file.type.startsWith('image/')) {
    try {
      setWallpaper({ type: 'image', value: await wallpaperDataUrl(file) })
    } catch (err) {
      console.error('[Settings] could not read the chosen image:', err)
    }
  }
}

// Handle URL input
const handleUrlInput = () => {
  const url = prompt('Enter image URL:')
  if (url && url.trim()) {
    // Validate it's a proper URL
    try {
      new URL(url)
      setWallpaper({ type: 'image', value: url })
    } catch {
      alert('Please enter a valid URL')
    }
  }
}

// Set theme
const setTheme = (theme: string) => {
  currentTheme.value = theme
  osStore.setTheme(theme)
}
</script>

<style scoped>
.settings-app {
  display: flex;
  height: 100%;
  background: transparent;
  color: var(--text-primary);
  user-select: none;
}

/* Sidebar */
.settings-sidebar {
  width: 240px;
  border-right: 1px solid var(--border-window);
  display: flex;
  flex-direction: column;
  overflow-y: auto;
}

.sidebar-header {
  padding: 12px;
  border-bottom: 1px solid var(--border-window);
}

.search-input {
  width: 100%;
  padding: 6px 10px;
  border: 1px solid var(--border-input);
  border-radius: var(--button-border-radius);
  box-shadow: var(--bevel-sunken);
  background: var(--bg-input);
  color: var(--text-primary);
  font-size: 13px;
  outline: none;
}

.search-input:focus {
  border-color: var(--color-primary);
}

.sidebar-nav {
  flex: 1;
  padding: 8px;
  overflow-y: auto;
}

.nav-item {
  width: 100%;
  padding: 8px 12px;
  background: transparent;
  border: none;
  border-radius: var(--button-border-radius);
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  color: var(--text-primary);
  cursor: pointer;
  transition: all var(--transition-fast);
  text-align: left;
}

.nav-item:hover {
  background: var(--bg-button-hover);
}

.nav-item.active {
  background: var(--bg-selection);
  color: var(--text-selection);
}

.nav-icon {
  font-size: 16px;
}

/* Content Area */
.settings-content {
  flex: 1;
  overflow-y: auto;
  padding: 24px;
  background: var(--bg-window);
}

.panel {
  max-width: 980px;
  margin: 0 auto;
}

.panel-title {
  font-size: 28px;
  font-weight: 600;
  margin-bottom: 24px;
  color: var(--text-primary);
}

/* Wallpaper Panel */
.wallpaper-sections {
  display: flex;
  flex-direction: column;
  gap: 32px;
}

.current-wallpaper {
  background: var(--bg-window);
  border: 1px solid var(--border-window);
  border-radius: var(--window-border-radius);
  padding: 20px;
  box-shadow: var(--bevel-raised), var(--shadow-button);
}

.section-title {
  font-size: 16px;
  font-weight: 600;
  margin-bottom: 16px;
  color: var(--text-primary);
}

.wallpaper-preview {
  width: 100%;
  height: 180px;
  border-radius: var(--button-border-radius);
  box-shadow: var(--bevel-sunken);
  background-size: cover;
  background-position: center;
  background-color: var(--bg-input);
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--border-window);
}

.preview-placeholder {
  color: var(--text-tertiary);
  font-size: 14px;
}

.wallpaper-options {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.wallpaper-section {
  background: var(--bg-window);
  border: 1px solid var(--border-window);
  border-radius: var(--window-border-radius);
  padding: 20px;
  box-shadow: var(--bevel-raised), var(--shadow-button);
}

.option-title {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 12px;
  color: var(--text-primary);
}

.wallpaper-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  gap: 12px;
}

.wallpaper-item {
  aspect-ratio: 16/10;
  border-radius: var(--button-border-radius);
  border: 2px solid transparent;
  cursor: pointer;
  transition: all var(--transition-fast);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background-size: cover;
  background-position: center;
  position: relative;
  overflow: hidden;
}

.wallpaper-item:hover {
  border-color: var(--color-primary);
  transform: scale(1.05);
}

.wallpaper-item.dynamic,
.wallpaper-item.live {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
}

.wallpaper-icon {
  font-size: 24px;
  margin-bottom: 4px;
}

.wallpaper-name {
  font-size: 11px;
  color: white;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.5);
  background: rgba(0, 0, 0, 0.5);
  padding: 2px 6px;
  border-radius: 4px;
}

.wallpaper-item.color .wallpaper-name {
  position: absolute;
  bottom: 4px;
  left: 50%;
  transform: translateX(-50%);
}

/* Upload Section */
.upload-section {
  display: flex;
  align-items: center;
  gap: 12px;
}

.file-input {
  display: none;
}

.upload-button {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  background: var(--bg-accent-button);
  color: var(--text-accent-button);
  border-radius: var(--button-border-radius);
  box-shadow: var(--bevel-raised);
  cursor: pointer;
  font-size: 13px;
  transition: background var(--transition-fast);
}

.upload-button:hover {
  opacity: 0.9;
}

.upload-icon {
  font-size: 16px;
}

/* Placeholder */
.placeholder-text {
  color: var(--text-tertiary);
  font-size: 14px;
  text-align: center;
  padding: 40px;
}

/* Appearance Panel */
.appearance-sections {
  display: flex;
  flex-direction: column;
  gap: 32px;
}

.appearance-section {
  background: var(--bg-window);
  border: 1px solid var(--border-window);
  border-radius: var(--window-border-radius);
  padding: 20px;
  box-shadow: var(--bevel-raised), var(--shadow-button);
}

.section-description {
  color: var(--text-tertiary);
  font-size: 13px;
  margin-top: 4px;
  margin-bottom: 16px;
}

.theme-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 16px;
}

.theme-option {
  background: var(--bg-window);
  border: 2px solid var(--border-window);
  border-radius: var(--window-border-radius);
  box-shadow: var(--bevel-raised);
  padding: 12px;
  cursor: pointer;
  transition: all var(--transition-fast);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.theme-option:hover {
  border-color: var(--color-primary);
  transform: translateY(-2px);
  box-shadow: var(--bevel-raised), var(--shadow-button);
}

.theme-option.active {
  border-color: var(--color-primary);
  background: var(--bg-selection);
}

.theme-option.active .theme-name,
.theme-option.active .theme-description {
  color: var(--text-selection);
}

/* Theme swatches.
   The frame is chrome, so it follows the *active* theme; everything
   inside it is a picture of the theme on offer and is therefore
   hardcoded to that theme's own palette. */
.theme-preview {
  position: relative;
  aspect-ratio: 16 / 10;
  width: 100%;
  overflow: hidden;
  border: 1px solid var(--border-window);
  border-radius: var(--button-border-radius);
}

.preview-menubar {
  position: absolute;
  inset: 0 0 auto 0;
  height: 13%;
}

.preview-window {
  position: absolute;
  left: 16%;
  top: 28%;
  width: 62%;
  height: 46%;
  overflow: hidden;
}

/* Titlebar strip inside the miniature window */
.preview-window::before {
  content: '';
  display: block;
  height: 26%;
}

.preview-dock {
  position: absolute;
  left: 50%;
  bottom: 6%;
  transform: translateX(-50%);
  width: 58%;
  height: 13%;
}

/* Glassmorphic Light */
.theme-preview.glassmorphic-light {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
}
.theme-preview.glassmorphic-light .preview-menubar {
  background: rgba(255, 255, 255, 0.6);
}
.theme-preview.glassmorphic-light .preview-window {
  background: rgba(255, 255, 255, 0.6);
  border: 1px solid rgba(255, 255, 255, 0.5);
  border-radius: 4px;
}
.theme-preview.glassmorphic-light .preview-window::before {
  background: rgba(255, 255, 255, 0.5);
}
.theme-preview.glassmorphic-light .preview-dock {
  background: rgba(255, 255, 255, 0.4);
  border-radius: 999px;
}

/* Glassmorphic Dark */
.theme-preview.glassmorphic-dark {
  background: linear-gradient(135deg, #1e3c72 0%, #2a5298 100%);
}
.theme-preview.glassmorphic-dark .preview-menubar {
  background: rgba(18, 18, 18, 0.6);
}
.theme-preview.glassmorphic-dark .preview-window {
  background: rgba(0, 0, 0, 0.8);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 4px;
}
.theme-preview.glassmorphic-dark .preview-window::before {
  background: rgba(28, 28, 28, 0.8);
}
.theme-preview.glassmorphic-dark .preview-dock {
  background: rgba(18, 18, 18, 0.4);
  border-radius: 999px;
}

/* Classic Light */
.theme-preview.oldschool-light {
  background: #5B7C99;
}
.theme-preview.oldschool-light .preview-menubar {
  background: linear-gradient(180deg, #FFFFFF 0%, #E3E3E3 100%);
}
.theme-preview.oldschool-light .preview-window {
  background: #ECECEC;
  border: 1px solid #B3B3B3;
  border-radius: 3px;
}
.theme-preview.oldschool-light .preview-window::before {
  background: linear-gradient(180deg, #FFFFFF 0%, #D8D8D8 100%);
}
.theme-preview.oldschool-light .preview-dock {
  background: rgba(245, 245, 245, 0.95);
  border-radius: 4px;
}

/* Classic Dark */
.theme-preview.oldschool-dark {
  background: #1E1E1E;
}
.theme-preview.oldschool-dark .preview-menubar {
  background: linear-gradient(180deg, #2D2D30 0%, #252526 100%);
}
.theme-preview.oldschool-dark .preview-window {
  background: #2D2D30;
  border: 1px solid #464647;
  border-radius: 3px;
}
.theme-preview.oldschool-dark .preview-window::before {
  background: linear-gradient(180deg, #3C3C3C 0%, #2D2D30 100%);
}
.theme-preview.oldschool-dark .preview-dock {
  background: rgba(45, 45, 48, 0.95);
  border-radius: 4px;
}

/* Retro 95 - teal field, silver chrome, navy titlebar, everything square */
.theme-preview.retro-95 {
  background: #008080;
}
.theme-preview.retro-95 .preview-menubar {
  background: #C0C0C0;
  box-shadow: inset 0 1px 0 0 #FFFFFF, inset 0 -1px 0 0 #808080;
}
.theme-preview.retro-95 .preview-window {
  background: #C0C0C0;
  border-radius: 0;
  padding: 2px;
  box-shadow:
    inset 1px 1px 0 0 #DFDFDF,
    inset -1px -1px 0 0 #000000,
    inset 2px 2px 0 0 #FFFFFF,
    inset -2px -2px 0 0 #808080;
}
.theme-preview.retro-95 .preview-window::before {
  background: linear-gradient(90deg, #000080 0%, #1084D0 100%);
  height: 30%;
}
.theme-preview.retro-95 .preview-dock {
  background: #C0C0C0;
  border-radius: 0;
  box-shadow: inset 1px 1px 0 0 #FFFFFF, inset -1px -1px 0 0 #808080;
}

.theme-name {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
}

.theme-description {
  font-size: 12px;
  color: var(--text-tertiary);
}

.color-grid {
  display: flex;
  gap: 8px;
}

.color-grid.disabled {
  opacity: var(--opacity-disabled);
  pointer-events: none;
}

.color-option {
  width: 32px;
  height: 32px;
  border-radius: var(--radius-control);
  border: 2px solid transparent;
  cursor: pointer;
  transition: all var(--transition-fast);
}

.color-option:hover {
  border-color: currentColor;
  transform: scale(1.1);
}

/* Video and image previews */
.preview-video,
.preview-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: var(--button-border-radius);
}

.wallpaper-thumbnail-video,
.wallpaper-thumbnail-image {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: var(--button-border-radius);
}

.wallpaper-item.live {
  position: relative;
  background: #1a1a1a;
}

.wallpaper-item.live .wallpaper-name {
  position: absolute;
  bottom: 4px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 2;
}

.wallpaper-item.live .wallpaper-icon {
  position: relative;
  z-index: 1;
}
</style>
