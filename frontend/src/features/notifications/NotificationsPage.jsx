import { useEffect, useState } from 'react'
import { getNotifications, markAllNotificationsRead, markNotificationRead } from './notificationsApi'
import './NotificationsPage.css'

const dateTimeFormatter = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })

export default function NotificationsPage({ currentUser, onNavigate }) {
  const [notifications, setNotifications] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!currentUser?.email) return undefined
    let isMounted = true
    getNotifications()
      .then((items) => { if (isMounted) setNotifications(items) })
      .catch((e) => { if (isMounted) setError(e.message) })
      .finally(() => { if (isMounted) setIsLoading(false) })
    return () => { isMounted = false }
  }, [currentUser?.email])

  async function handleRead(id) {
    setError('')
    try {
      await markNotificationRead(id)
      setNotifications((current) => current.map((item) => item.id === id ? { ...item, readFlag: true } : item))
    } catch (e) {
      setError(e.message)
    }
  }

  async function handleReadAll() {
    setError('')
    try {
      await markAllNotificationsRead()
      setNotifications((current) => current.map((item) => ({ ...item, readFlag: true })))
    } catch (e) {
      setError(e.message)
    }
  }

  const unreadCount = notifications.filter((item) => !item.readFlag).length

  return (
    <section className="content-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">MON ESPACE</p>
          <h1>Notifications</h1>
          <p className="page-description">Consulter vos notifications</p>
          {unreadCount > 0 && (
            <p>
              {unreadCount} non lue{unreadCount > 1 ? 's' : ''}{' '}
              <button type="button" onClick={handleReadAll}>Tout marquer comme lu</button>
            </p>
          )}
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {isLoading ? (
        <p role="status">Chargement des notifications…</p>
      ) : notifications.length === 0 ? (
        <p>Aucune notification pour le moment.</p>
      ) : (
        <ul>
          {notifications.map((notification) => (
            <li key={notification.id}>
              <strong>{notification.title}</strong>
              {!notification.readFlag && <em> · Nouveau</em>}
              <p>{notification.message}</p>
              {notification.createdAt && <small>{dateTimeFormatter.format(new Date(notification.createdAt))}</small>}
              {notification.relatedRequestId && (
                <button type="button" onClick={() => onNavigate?.('demandes', { requestId: notification.relatedRequestId })}>
                  Consulter la demande
                </button>
              )}
              {!notification.readFlag && (
                <button type="button" onClick={() => handleRead(notification.id)}>Marquer comme lu</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}