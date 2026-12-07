import { useState } from 'react'
import { EyeInvisibleOutlined, EyeOutlined } from '@ant-design/icons'
import { login, saveActiveProfile, selectActiveProfile } from './authApi'
import './LoginPage.css'
import logoDiginFactory from '../../assets/logo_diginfactory.png'


// Noms des rôles affichés à l'écran
const roleLabels = {
  ADMINISTRATEUR: 'Administrateur',
  DIRECTEUR_GENERAL: 'Direction générale',
  COMPTABLE: 'Comptable',
  ADJOINT_COMPTABLE: 'Adjoint comptable',
  N1: 'Validateur N+1',
  N2: 'Validateur N+2',
  MANAGER_N1: 'Validateur N+1',
  MANAGER_N2: 'Validateur N+2',
}

// Rôles qui possèdent à la fois un compte Employé et un compte Validateur
const DUAL_PROFILE_ROLES = ['N1', 'N2', 'MANAGER_N1', 'MANAGER_N2']

function LoginPage({
  onLogin, // Fonction appelée quand la connexion réussit
  onNavigateToForgot, // Ouvre la page mot de passe oublié
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isPasswordVisible, setIsPasswordVisible] = useState(false)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Utilisateur authentifié en attente du choix de profil (Employé ou Validateur)
  const [pendingUser, setPendingUser] = useState(null)

  // Vérifie si l'utilisateur est N+1 ou N+2 (double accès)
  function handleAuthenticatedUser(authenticatedUser) {
    const isDualProfile =
      DUAL_PROFILE_ROLES.includes(authenticatedUser.role) ||
      authenticatedUser.hasDualProfile === true

    if (isDualProfile) {
      setPendingUser(authenticatedUser)
    } else {
      saveActiveProfile(null)
      onLogin(authenticatedUser)
    }
  }

  // Finalise la connexion une fois que le N+1 ou N+2 a choisi son profil
  async function handleSelectProfile(chosenProfile) {
    if (!pendingUser || isSubmitting) return
    setError('')
    setIsSubmitting(true)
    try {
      await selectActiveProfile(chosenProfile)
      onLogin({ ...pendingUser, activeProfile: chosenProfile })
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)

    try {
      const authenticatedUser = await login({ email, password })
      handleAuthenticatedUser(authenticatedUser)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="login-page">
      {/* Partie bleue à gauche */}
      <section className="login-brand-panel" aria-label="Digin Factory">
        <div className="login-brand-lockup">
          <img
            className="login-brand-logo"
            src={logoDiginFactory}
            alt="DIGIN FACTORY"
          />
        </div>

        <div className="login-brand-message">
          <p className="login-brand-eyebrow">
            {pendingUser ? 'Sélection d’espace' : 'Votre espace de gestion'}
          </p>
          <h2>
            {pendingUser
              ? 'Choisissez votre profil.'
              : 'Vos opérations, réunies au même endroit.'}
          </h2>
          <p>
            {pendingUser
              ? 'Votre compte dispose d’un accès employé et de droits de validation.'
              : 'Suivez vos demandes, vos contrats et votre activité en toute simplicité.'}
          </p>
        </div>

        <p className="login-brand-footer">
          Gestion interne <span aria-hidden="true">·</span> Digin Factory
        </p>
      </section>

      {/* Formulaire blanc à droite */}
      <section className="login-content" aria-labelledby="login-title">
        {pendingUser ? (
          /* ÉCRAN DE CHOIX DU PROFIL (N+1 et N+2 uniquement) */
          <div className="login-card">
            <div className="login-heading">
              <p className="eyebrow">Profil double accès</p>
              <h1 id="login-title">Choisir un profil</h1>
              <p className="login-description">
                Bonjour <strong>{pendingUser.firstName} {pendingUser.lastName}</strong>, sous quel profil souhaitez-vous vous connecter ?
              </p>
            </div>

            {error && <p className="login-error" role="alert">{error}</p>}
            <div className="profile-choice-list">
              <button
                className="profile-choice-card"
                onClick={() => handleSelectProfile('employee')}
                type="button"
                disabled={isSubmitting}
              >
                <span className="profile-choice-icon" aria-hidden="true">👤</span>
                <span className="demo-account-details">
                  <strong>Profil Employé</strong>
                  <span>Créer et suivre mes propres demandes</span>
                </span>
                <span className="demo-account-arrow" aria-hidden="true">›</span>
              </button>

              <button
                className="profile-choice-card"
                onClick={() => handleSelectProfile('validator')}
                type="button"
                disabled={isSubmitting}
              >
                <span className="profile-choice-icon" aria-hidden="true">✓</span>
                <span className="demo-account-details">
                  <strong>Profil Validateur ({roleLabels[pendingUser.role] || 'Responsable'})</strong>
                  <span>Examiner et traiter les demandes de caisse de mon équipe</span>
                </span>
                <span className="demo-account-arrow" aria-hidden="true">›</span>
              </button>
            </div>


          </div>
        ) : (
          /* FORMULAIRE DE CONNEXION UNIFIÉ */
          <form className="login-card" onSubmit={handleSubmit}>
            <div className="login-heading">
              <p className="eyebrow">Accès au compte</p>
              <h1 id="login-title">Connexion</h1>
              <p className="login-description">
                Connectez-vous avec votre adresse e-mail et votre mot de passe.
              </p>
            </div>

            {error && <p className="login-error" role="alert">{error}</p>}

            <label className="login-field">
              <span>Adresse e-mail</span>
              <input
                autoComplete="username"
                autoFocus
                onChange={(event) => setEmail(event.target.value)}
                required
                type="email"
                value={email}
              />
            </label>

            <label className="login-field login-password-field">
              <span>Mot de passe</span>
              <span className="login-password-input">
                <input
                  autoComplete="current-password"
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  type={isPasswordVisible ? 'text' : 'password'}
                  value={password}
                />
                <button
                  aria-label={isPasswordVisible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  aria-pressed={isPasswordVisible}
                  className="login-password-toggle"
                  onClick={() => setIsPasswordVisible((visible) => !visible)}
                  type="button"
                >
                  {isPasswordVisible
                    ? <EyeInvisibleOutlined aria-hidden="true" />
                    : <EyeOutlined aria-hidden="true" />}
                </button>
              </span>
            </label>

            <div className="login-forgot-row">
              <button
                className="login-text-link"
                onClick={onNavigateToForgot}
                type="button"
              >
                Mot de passe oublié ?
              </button>
            </div>

            <button className="login-submit" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Connexion…' : 'Se connecter'}
            </button>
          </form>
        )}
      </section>
    </main>
  )
}

export default LoginPage
