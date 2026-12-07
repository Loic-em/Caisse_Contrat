import { useState } from 'react'
import { requestPasswordReset } from './authApi'
import './LoginPage.css'

function ForgotPasswordPage({ onBackToLogin }) {
  // Mémoire de l'e-mail saisi et des messages
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Quand on clique sur "Envoyer la demande"
  async function handleSubmit(event) {
    event.preventDefault() // Empêche le rechargement de la page
    setError('')
    setSuccessMessage('')
    setIsSubmitting(true)

    try {
      // Envoie l'e-mail au serveur
      await requestPasswordReset(email.trim())
      // Affiche la confirmation en vert et vide le champ
      setSuccessMessage(
        'Si un compte correspond à cette adresse e-mail, les instructions de réinitialisation ont été envoyées (ou transmises à l’administrateur).'
      )
      setEmail('')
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
            src="https://diginfactory.com"
            alt="DIGIN FACTORY"
          />
        </div>

        <div className="login-brand-message">
          <p className="login-brand-eyebrow">Sécurité du compte</p>
          <h2>Récupérez l’accès à votre espace.</h2>
          <p>Saisissez votre adresse e-mail professionnelle pour réinitialiser votre mot de passe.</p>
        </div>

        <p className="login-brand-footer">Gestion interne <span aria-hidden="true">·</span> Digin Factory</p>
      </section>

      {/* Formulaire à droite */}
      <section className="login-content" aria-labelledby="forgot-title">
        <form className="login-card" onSubmit={handleSubmit}>
          <div className="login-heading">
            <p className="eyebrow">Assistance connexion</p>
            <h1 id="forgot-title">Mot de passe oublié</h1>
            <p className="login-description">
              Entrez l’adresse e-mail associée à votre compte Digin Factory.
            </p>
          </div>

          {/* Boîte rouge (erreur) ou verte (succès) */}
          {error && <p className="login-error" role="alert">{error}</p>}
          {successMessage && <p className="login-success" role="status">{successMessage}</p>}

          {/* Champ E-mail */}
          <label className="login-field">
            <span>Adresse e-mail</span>
            <input
              autoComplete="email"
              autoFocus
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nom@diginfactory.com"
              required
              type="email"
              value={email}
            />
          </label>

          {/* Bouton d'envoi */}
          <button className="login-submit" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Envoi en cours…' : 'Envoyer la demande'}
          </button>

          {/* Bouton retour */}
          <div className="login-register-block">
            <button
              className="login-bold-link"
              onClick={onBackToLogin}
              type="button"
            >
              ← Retour à la connexion
            </button>
          </div>
        </form>
      </section>
    </main>
  )
}

export default ForgotPasswordPage
