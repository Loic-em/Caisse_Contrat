import { useEffect, useRef, useState } from 'react'
import { DesktopOutlined, MoonOutlined, SunOutlined } from '@ant-design/icons'
import {
  getNotifications,
  getUnreadNotificationCount,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../features/notifications/notificationsApi'
import './Topbar.css'

const DUAL_PROFILE_ROLES = ['N1', 'N2', 'MANAGER_N1', 'MANAGER_N2']
const dateTimeFormatter = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' })

function formatNotificationDate(value) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : dateTimeFormatter.format(date)
}

function Topbar({ pageTitle, user, theme, onThemeChange, onSwitchProfile, onNavigate }) {
  const [unreadCount, setUnreadCount] = useState(0)
  const [isNotificationOpen, setIsNotificationOpen] = useState(false)
  const [notifications, setNotifications] = useState([])
  const [notificationsLoading, setNotificationsLoading] = useState(false)
  const [notificationError, setNotificationError] = useState('')
  const notificationRef = useRef(null)

  useEffect(() => {
    if (!user?.email) return undefined
    let mounted = true
    const refresh = () => getUnreadNotificationCount()
      .then((count) => { if (mounted) setUnreadCount(Number(count) || 0) })
      .catch(() => {})
    refresh()
    const intervalId = window.setInterval(refresh, 30000)
    return () => { mounted = false; window.clearInterval(intervalId) }
  }, [user?.email])

  useEffect(() => {
    if (!isNotificationOpen) return undefined
    let mounted = true
    setNotificationsLoading(true)
    setNotificationError('')
    getNotifications()
      .then((items) => {
        if (!mounted) return
        const list = Array.isArray(items) ? items : []
        setNotifications(list)
        setUnreadCount(list.filter((item) => !item.readFlag).length)
      })
      .catch((error) => { if (mounted) setNotificationError(error.message || 'Impossible de charger les notifications.') })
      .finally(() => { if (mounted) setNotificationsLoading(false) })
    return () => { mounted = false }
  }, [isNotificationOpen])

  useEffect(() => {
    if (!isNotificationOpen) return undefined
    function handleOutsideClick(event) {
      if (!notificationRef.current?.contains(event.target)) setIsNotificationOpen(false)
    }
    function handleEscape(event) {
      if (event.key === 'Escape') setIsNotificationOpen(false)
    }
    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [isNotificationOpen])

  const baseRole = user.originalRole || user.role
  const hasDualProfile = user.hasDualProfile === true || DUAL_PROFILE_ROLES.includes(baseRole)
  const currentProfile = user.activeProfile || (user.role === null ? 'employee' : 'validator')

  // Changement de profil via la liste déroulante
  function handleProfileSelect(event) {
    const selectedProfile = event.target.value
    if (!onSwitchProfile || selectedProfile === currentProfile) return
    onSwitchProfile(selectedProfile)
  }

  async function handleMarkRead(notification) {
    if (notification.readFlag) return
    try {
      await markNotificationRead(notification.id)
      setNotifications((current) => current.map((item) => item.id === notification.id ? { ...item, readFlag: true } : item))
      setUnreadCount((count) => Math.max(0, count - 1))
    } catch (error) {
      setNotificationError(error.message || 'Impossible de mettre à jour cette notification.')
    }
  }

  async function handleMarkAllRead() {
    try {
      await markAllNotificationsRead()
      setNotifications((current) => current.map((item) => ({ ...item, readFlag: true })))
      setUnreadCount(0)
    } catch (error) {
      setNotificationError(error.message || 'Impossible de mettre à jour les notifications.')
    }
  }

  async function handleNotificationClick(notification) {
    await handleMarkRead(notification)
    setIsNotificationOpen(false)
    if (notification.relatedRequestId) {
      onNavigate?.('demandes', { requestId: notification.relatedRequestId })
    } else {
      onNavigate?.('notifications')
    }
  }

  return (
    <header className="topbar">
      <div className="breadcrumbs"><h3>{pageTitle}</h3></div>
      <div className="topbar-actions">
        <label className="theme-control">
          <span className="theme-control-icon" aria-hidden="true">
            {theme === 'dark'
              ? <MoonOutlined />
              : theme === 'system'
                ? <DesktopOutlined />
                : <SunOutlined />}
          </span>
          <span className="sr-only">Thème de l’application</span>
          <select
            className="theme-select"
            value={theme}
            onChange={(event) => onThemeChange?.(event.target.value)}
            aria-label="Thème de l’application"
            title="Choisir le thème clair, sombre ou système"
          >
            <option value="light">Clair</option>
            <option value="dark">Sombre</option>
            <option value="system">Système</option>
          </select>
        </label>

        {/* Liste déroulante pour les doubles profils */}
        {hasDualProfile && onSwitchProfile && (
          <select
            className="profile-switch-select"
            value={currentProfile}
            onChange={handleProfileSelect}
            aria-label="Choisir l'espace actif"
            title="Basculer entre votre espace Employé et votre espace Validateur"
          >
            <option value="employee">Espace Employé</option>
            <option value="validator">Espace Validateur</option>
          </select>
        )}

        <div className="notification-menu" ref={notificationRef}>
          <button
            className="notification-icon-button"
            type="button"
            onClick={() => setIsNotificationOpen((open) => !open)}
            aria-label={`Notifications : ${unreadCount} non lue(s)`}
            aria-expanded={isNotificationOpen}
            aria-controls="topbar-notification-panel"
            title="Notifications"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
            </svg>
            {unreadCount > 0 && <span className="notification-count">{unreadCount > 99 ? '99+' : unreadCount}</span>}
          </button>

          {isNotificationOpen && (
            <section className="notification-popover" id="topbar-notification-panel" aria-label="Notifications récentes">
              <div className="notification-popover-header">
                <div>
                  <strong>Notifications</strong>
                  <span>{unreadCount} non lue{unreadCount > 1 ? 's' : ''}</span>
                </div>
                {unreadCount > 0 && (
                  <button type="button" className="notification-text-action" onClick={handleMarkAllRead}>
                    Tout marquer comme lu
                  </button>
                )}
              </div>
              {notificationError && <p className="notification-popover-error" role="alert">{notificationError}</p>}
              {notificationsLoading ? (
                <p className="notification-popover-state" role="status">Chargement…</p>
              ) : notifications.length === 0 ? (
                <p className="notification-popover-state">Aucune notification pour le moment.</p>
              ) : (
                <ul className="notification-popover-list">
                  {notifications.slice(0, 8).map((notification) => (
                    <li key={notification.id} className={notification.readFlag ? '' : 'is-unread'}>
                      <button type="button" className="notification-item" onClick={() => handleNotificationClick(notification)}>
                        <span className="notification-item-indicator" aria-hidden="true" />
                        <span className="notification-item-content">
                          <strong>{notification.title}</strong>
                          <span>{notification.message}</span>
                          {notification.createdAt && <time>{formatNotificationDate(notification.createdAt)}</time>}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <button
                type="button"
                className="notification-all-link"
                onClick={() => { setIsNotificationOpen(false); onNavigate?.('notifications') }}
              >
                Voir toutes les notifications
              </button>
            </section>
          )}
        </div>

        <span className="profile-button">
          <span className="profile-avatar">{(user.firstName || '?').slice(0, 1)}</span>
          <span>{user.firstName} {user.lastName}</span>
        </span>
      </div>
    </header>
  )
}

export default Topbar
