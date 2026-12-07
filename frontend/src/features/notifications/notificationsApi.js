import { apiRequest } from '../api/http'

// Les appels passent par apiRequest : cookies de session et jeton CSRF sont gérés au même endroit que le reste de l'application.
export function getNotifications() {
  return apiRequest('/api/notifications')
}

export function getUnreadNotificationCount() {
  return apiRequest('/api/notifications/unread-count')
}

export async function markNotificationRead(id) {
  await apiRequest(`/api/notifications/${id}/read`, { method: 'POST' })
}

export async function markAllNotificationsRead() {
  await apiRequest('/api/notifications/read-all', { method: 'POST' })
}
