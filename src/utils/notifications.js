/*
 * Системные уведомления о конце сессии.
 * Показываем их, только когда вкладка скрыта — на открытой странице и так видно кольцо и слышен сигнал.
 */

export function notificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported'
  return Notification.permission // 'default' | 'granted' | 'denied'
}

/** Спрашивает разрешение — вызывать только из обработчика клика */
export async function requestNotifications() {
  if (notificationPermission() === 'unsupported') return 'unsupported'
  try {
    return await Notification.requestPermission()
  } catch {
    return 'denied'
  }
}

export function notifyEnd(title, body) {
  if (notificationPermission() !== 'granted' || !document.hidden) return
  try {
    new Notification(title, { body, tag: 'squadhub-timer' })
  } catch {
    /* уведомления не критичны */
  }
}
