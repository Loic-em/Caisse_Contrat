import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import AppLayout from './components/layout/AppLayout'
import './App.css'
import OverviewPage from './features/dashboard/pages/OverviewPage'
import CashRequestsPage from './features/requests/pages/CashRequestsPage'
import SupportingDocumentsPage from './features/requests/pages/SupportingDocumentsPage'
import ContractsPage from './features/contracts/ContractsPage'
import PlaceholderPage from './features/workspace/pages/PlaceholderPage'
import AccountsPage from './features/accounts/AccountsPage'
import NotificationsPage from './features/notifications/NotificationsPage'
import DashboardsPage from './features/reporting/DashboardsPage'
import ValidationsPage from './features/validations/ValidationsPage'
import JournalPage from './features/journal/JournalPage'
import { recordPageVisit } from './features/journal/journalApi'
import SignaturePage from './features/signature/SignaturePage'

// Écrans d'authentification
import LoginPage from './features/auth/LoginPage'
import ForgotPasswordPage from './features/auth/ForgotPasswordPage'
import AccountActivationPage from './features/auth/AccountActivationPage'

import { getCurrentUser, logout, saveActiveProfile, selectActiveProfile } from './features/auth/authApi'
import {
  canAccessPage,
  getPageByPath,
  getPagePath,
  navigationItems,
  overviewPage,
} from './app/navigation'
import { setFrenchValidationMessages } from './utils/validation'
import { useTheme } from './app/useTheme'

// Liste des pages accessibles sans être connecté
const PUBLIC_AUTH_PATHS = [
  '/connexion',
  '/connexion-validateur',
  '/mot-de-passe-oublie',
  '/activation',
]

// Délai maximum d'attente de la déconnexion au démarrage
const STARTUP_LOGOUT_TIMEOUT_MS = 4000

// Abandonne une requête qui ne répond pas, pour ne jamais bloquer l'écran
function withTimeout(promise, delayMs) {
  return new Promise((resolve, reject) => {
    const timeoutId = setTimeout(() => reject(new Error('timeout')), delayMs)
    promise.then(
      (value) => { clearTimeout(timeoutId); resolve(value) },
      (error) => { clearTimeout(timeoutId); reject(error) },
    )
  })
}

// Affiche le contenu qui correspond à une page du menu.
function PageContent({
  page,
  user,
  navigateToPage,
  supportingDocumentsFocusId,
  pendingRegularizationRequestId,
  clearPendingRegularizationRequest,
  openRegularizationFromDocuments,
}) {
  if (page.id === overviewPage.id) {
    return <OverviewPage currentUser={user} onNavigate={navigateToPage} />
  }

  if (page.id === 'validations') {
    return <ValidationsPage currentUser={user} onNavigate={navigateToPage} />
  }

  if (page.id === 'dashboard') {
    return <DashboardsPage currentUser={user} />
  }

  if (page.id === 'signature') {
    return <SignaturePage currentUser={user} />
  }

  if (page.id === 'demandes' || page.id === 'bons_caisse') {
    return (
      <CashRequestsPage
        currentUser={user}
        onNavigate={navigateToPage}
        view={page.id === 'bons_caisse' ? 'vouchers' : undefined}
        initialRegularizationRequestId={pendingRegularizationRequestId}
        onRegularizationOpened={clearPendingRegularizationRequest}
      />
    )
  }

  if (page.id === 'justificatifs') {
    return (
      <SupportingDocumentsPage
        currentUser={user}
        focusRequestId={supportingDocumentsFocusId}
        onNavigate={navigateToPage}
        onOpenRegularization={openRegularizationFromDocuments}
      />
    )
  }

  if (page.id === 'contracts') {
    return <ContractsPage currentUser={user} onNavigate={navigateToPage} />
  }

  if (page.id === 'team') {
    return <AccountsPage currentUser={user} onNavigate={navigateToPage} />
  }

  if (page.id === 'notifications') {
    return <NotificationsPage currentUser={user} onNavigate={navigateToPage} />
  }

  if (page.id === 'journal') {
    return <JournalPage />
  }

  return <PlaceholderPage page={page} onNavigate={navigateToPage} />
}

function App() {
  // Outils de navigation pour lire l'URL actuelle et changer de page
  const location = useLocation()
  const navigate = useNavigate()

  const [user, setUser] = useState(null)
  const [theme, setTheme] = useTheme()
  const [isCheckingSession, setIsCheckingSession] = useState(true)
  const [sessionError, setSessionError] = useState('')
  const [supportingDocumentsFocusId, setSupportingDocumentsFocusId] = useState('')
  const [pendingRegularizationRequestId, setPendingRegularizationRequestId] = useState('')
  const startupLogoutStarted = useRef(false)

  // L'adresse URL détermine maintenant la page affichée.
  const page = getPageByPath(location.pathname)
  const homePageId = user?.role === 'ADMINISTRATEUR' ? 'team' : overviewPage.id
  const homePath = getPagePath(homePageId)

  useEffect(() => {
    if (!user || !page) return undefined

    let active = true
    recordPageVisit(page.id).catch((error) => {
      if (active) console.error('Impossible d’enregistrer la consultation de page dans le journal.', error)
    })
    return () => { active = false }
  }, [user?.id, page?.id])

  useEffect(() => {
    document.documentElement.lang = 'fr'
  }, [])

  useEffect(() => {
    setFrenchValidationMessages()
    const observer = new MutationObserver(() => setFrenchValidationMessages())
    observer.observe(document.body, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [])

  // Conserve les anciens appels du menu et des boutons internes, mais change l'URL.
  function navigateToPage(pageId, options = {}) {
    const hasAccess = canAccessPage(user?.role, pageId, user?.activeProfile)
    const destination = hasAccess ? pageId : homePageId

    setSupportingDocumentsFocusId(
      destination === 'justificatifs' ? options.requestId || '' : '',
    )

    navigate(getPagePath(destination))
  }

  function openRegularizationFromDocuments(requestId) {
    setSupportingDocumentsFocusId('')
    setPendingRegularizationRequestId(requestId)
    navigate(getPagePath(user?.role === 'ADMINISTRATEUR' ? 'team' : 'bons_caisse'))
  }

  const clearPendingRegularizationRequest = useCallback(() => {
    setPendingRegularizationRequestId('')
  }, [])

  // Appelé juste après une connexion réussie (standard ou validateur)
  function setAuthenticatedUser(authenticatedUser) {
    setUser(authenticatedUser)
    const destination = authenticatedUser.role === 'ADMINISTRATEUR'
      ? 'team'
      : authenticatedUser.activeProfile === 'validator'
        ? 'validations'
        : 'overview'
    navigate(getPagePath(destination), { replace: true })
  }

  useEffect(() => {
    if (startupLogoutStarted.current) return
    startupLogoutStarted.current = true

    // Au rechargement (F5), on vérifie si une session valide existe toujours
    withTimeout(getCurrentUser(), STARTUP_LOGOUT_TIMEOUT_MS)
      .then((currentUser) => {
        if (currentUser) {
          setUser(currentUser)
        } else {
          setUser(null)
        }
      })
      .catch(() => {
        // Si aucune session n'est active ou si le serveur renvoie 401, on reste déconnecté
        setUser(null)
      })
      .finally(() => {
        setIsCheckingSession(false)
      })
  }, [])

  async function handleSwitchProfile(profile) {
    try {
      await selectActiveProfile(profile)
      saveActiveProfile(profile)
      setUser((current) => current ? { ...current, activeProfile: profile } : current)
      navigate(getPagePath(profile === 'employee' ? overviewPage.id : 'validations'))
    } catch (error) {
      setSessionError(error.message)
    }
  }

  async function handleLogout() {
    try {
      await logout()
    } catch {
      // Même si le serveur ne répond pas, on ferme la session côté écran.
    }
    setUser(null)
    setSupportingDocumentsFocusId('')
    setPendingRegularizationRequestId('')
    navigate('/connexion', { replace: true })
  }

  if (isCheckingSession) {
    return <main className="session-loading">Vérification de la session…</main>
  }

  if (sessionError) {
    return <main className="session-loading" role="alert">{sessionError}</main>
  }

  // =========================================================================
  // 1. VISITEUR NON CONNECTÉ : affiche les pages publiques de connexion et de récupération du mot de passe
  // =========================================================================
  if (!user) {
    return (
      <Routes>
        <Route path="/activation" element={<AccountActivationPage />} />
        {/* Page de connexion classique */}
        <Route
          path="/connexion"
          element={
            <LoginPage
              mode="standard"
              onLogin={setAuthenticatedUser}
              onNavigateToForgot={() => navigate('/mot-de-passe-oublie')}
              onNavigateToValidator={() => navigate('/connexion-validateur')}
            />
          }
        />

        {/* Page de connexion dédiée aux validateurs (réutilise LoginPage avec mode="validator") */}
        <Route
          path="/connexion-validateur"
          element={
            <LoginPage
              mode="validator"
              onLogin={setAuthenticatedUser}
              onNavigateToForgot={() => navigate('/mot-de-passe-oublie')}
              onBackToStandardLogin={() => navigate('/connexion')}
            />
          }
        />

        {/* Page de demande de réinitialisation de mot de passe */}
        <Route
          path="/mot-de-passe-oublie"
          element={<ForgotPasswordPage onBackToLogin={() => navigate('/connexion')} />}
        />

        {/* Si le visiteur tape une autre URL, on le renvoie vers /connexion */}
        <Route path="*" element={<Navigate to="/connexion" replace />} />
      </Routes>
    )
  }

  // =========================================================================
  // 2. UTILISATEUR CONNECTÉ : empêche de retourner sur les écrans de connexion
  // =========================================================================
  if (PUBLIC_AUTH_PATHS.includes(location.pathname)) {
    return <Navigate to={homePath} replace />
  }

  // Si la page n'existe pas ou est interdite à son rôle, retour à l'accueil
  if (!page || (!canAccessPage(user.role, page.id, user.activeProfile) && location.pathname !== homePath)) {
    return <Navigate to={homePath} replace />
  }

  // Affichage normal de l'application avec le menu latéral
  return (
    <AppLayout
      activePage={page.id}
      pageTitle={page.label}
      onNavigate={navigateToPage}
      user={user}
      theme={theme}
      onThemeChange={setTheme}
      onSwitchProfile={handleSwitchProfile}
      onLogout={handleLogout}
    >
      <Routes>
        {navigationItems.map((routePage) => (
          <Route
            key={routePage.id}
            path={routePage.path}
            element={
              <PageContent
                page={routePage}
                user={user}
                navigateToPage={navigateToPage}
                supportingDocumentsFocusId={supportingDocumentsFocusId}
                pendingRegularizationRequestId={pendingRegularizationRequestId}
                clearPendingRegularizationRequest={clearPendingRegularizationRequest}
                openRegularizationFromDocuments={openRegularizationFromDocuments}
              />
            }
          />
        ))}
        <Route path="*" element={<Navigate to={homePath} replace />} />
      </Routes>
    </AppLayout>
  )
}

export default App