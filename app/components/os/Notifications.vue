<template>
  <Teleport to="body">
    <div class="notifications-container">
      <TransitionGroup name="notification" tag="div">
        <div
          v-for="notification in notifications"
          :key="notification.id"
          :class="['notification', `notification-${notification.type}`]"
          @click="handleNotificationClick(notification)"
        >
          <img 
            v-if="notification.icon" 
            :src="notification.icon" 
            class="notification-icon"
            alt=""
          >
          <div v-else class="notification-icon-default">
            <svg v-if="notification.type === 'success'" viewBox="0 0 24 24" fill="currentColor">
              <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z"/>
            </svg>
            <svg v-else-if="notification.type === 'error'" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/>
            </svg>
            <svg v-else-if="notification.type === 'warning'" viewBox="0 0 24 24" fill="currentColor">
              <path d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z"/>
            </svg>
            <svg v-else viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/>
            </svg>
          </div>
          
          <div class="notification-content">
            <div class="notification-title">{{ notification.title }}</div>
            <div class="notification-body">{{ notification.message }}</div>
            <div v-if="notification.actions" class="notification-actions">
              <button
                v-for="(action, index) in notification.actions"
                :key="index"
                class="notification-action"
                @click.stop="handleAction(notification, action)"
              >
                {{ action.label }}
              </button>
            </div>
          </div>
          
          <button 
            class="notification-close"
            aria-label="Close notification"
            @click.stop="dismissNotification(notification.id)"
          >
            <svg viewBox="0 0 24 24" fill="currentColor">
              <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
            </svg>
          </button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import type { DeepReadonly } from 'vue'
import { useNotifications, type Notification } from '../../composables/useNotifications'
import { useOSStore } from '../../stores/os'
import type { OSWindowModel } from '../../types/os'

const { notifications, dismissNotification } = useNotifications()
const osStore = useOSStore()

// Readonly notification type for template iteration
type ReadonlyNotification = DeepReadonly<Notification>

interface NotificationAction {
  label: string
  action: () => void
}

const handleNotificationClick = (notification: ReadonlyNotification) => {
  // If notification has an appId, focus that app
  if (notification.appId) {
    const window = osStore.windows.find((w: OSWindowModel) => w.appId === notification.appId)
    if (window) {
      osStore.bringToFront(window.id)
    }
    // Note: Opening apps that aren't already open would require useAppsStore
  }
}

const handleAction = (notification: ReadonlyNotification, action: Readonly<NotificationAction>) => {
  action.action()
  dismissNotification(notification.id)
}
</script>

<style scoped>
/* Styled like the menus (a small panel floating over the desktop), from
   theme tokens only. The accent per type comes from the shared status
   colours; --notif-accent is set on each card, so it works under scoped
   styles (a :root block here would be rewritten to :root[data-v-...] and
   never match). */
.notifications-container {
  position: fixed;
  top: 40px; /* Below menubar */
  right: 20px;
  z-index: var(--z-notification);
  pointer-events: none;
}

.notification {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 12px;
  min-width: 320px;
  max-width: 420px;
  margin-bottom: 10px;
  padding: 12px;
  background: var(--bg-system);
  backdrop-filter: blur(var(--blur-amount));
  border: var(--menu-border-width) solid var(--border-window);
  border-left: 4px solid var(--notif-accent);
  border-radius: var(--window-border-radius);
  box-shadow: var(--bevel-raised), var(--shadow-context-menu);
  color: var(--text-primary);
  pointer-events: auto;
  cursor: pointer;
  transition: all var(--transition-normal) ease;
}

.notification:hover {
  transform: translateX(-5px);
}

/* Type accents */
.notification-info {
  --notif-accent: var(--color-primary);
}

.notification-success {
  --notif-accent: var(--color-success);
}

.notification-warning {
  --notif-accent: var(--color-warning);
}

.notification-error {
  --notif-accent: var(--color-danger);
}

.notification-message {
  --notif-accent: var(--color-secondary);
}

.notification-icon {
  width: 32px;
  height: 32px;
  flex-shrink: 0;
  border-radius: var(--radius-sm);
}

.notification-icon-default {
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--notif-accent) 12%, transparent);
  color: var(--notif-accent);
}

.notification-icon-default svg {
  width: 20px;
  height: 20px;
}

.notification-content {
  flex: 1;
  min-width: 0;
}

.notification-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 4px;
  line-height: 1.2;
}

.notification-body {
  font-size: 13px;
  color: var(--text-secondary);
  line-height: 1.4;
  word-break: break-word;
}

.notification-actions {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}

.notification-action {
  padding: 4px 12px;
  font-size: 12px;
  font-weight: 500;
  color: var(--color-primary);
  background: color-mix(in srgb, var(--color-primary) 10%, transparent);
  border: 1px solid color-mix(in srgb, var(--color-primary) 20%, transparent);
  border-radius: var(--button-border-radius);
  cursor: pointer;
  transition: all var(--transition-fast);
}

.notification-action:hover {
  background: color-mix(in srgb, var(--color-primary) 20%, transparent);
  border-color: color-mix(in srgb, var(--color-primary) 30%, transparent);
}

.notification-close {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 20px;
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: none;
  cursor: pointer;
  opacity: 0.5;
  transition: opacity var(--transition-fast);
  padding: 0;
  color: var(--text-primary);
}

.notification-close:hover {
  opacity: 1;
}

.notification-close svg {
  width: 16px;
  height: 16px;
}

/* Animations */
.notification-enter-active {
  transition: all 0.3s ease-out;
}

.notification-leave-active {
  transition: all 0.2s ease-in;
}

.notification-enter-from {
  transform: translateX(100%);
  opacity: 0;
}

.notification-leave-to {
  transform: translateX(100%);
  opacity: 0;
}

/* Reduce motion: notifications fade in and out without sliding. */
@media (prefers-reduced-motion: reduce) {
  .notification:hover,
  .notification-enter-from,
  .notification-leave-to {
    transform: none;
  }
}
</style>
