import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import logoDiginFactory from '../../assets/logo_diginfactory.png'
import { activateAccount } from './authApi'
import './LoginPage.css'

export default function AccountActivationPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSuccess('')
    if (!token) {
      setError('Le lien d’activation est incomplet. Demandez une nouvelle invitation à l’administrateur.')
      return
    }
    if (password !== confirmation) {
      setError('Les deux mots de passe ne correspondent pas.')
      return
    }

    setIsSubmitting(true)
    try {
      await activateAccount(token, password)
      setSuccess('Votre compte est activé. Vous pouvez maintenant vous connecter.')
      setPassword('')
      setConfirmation('')
    } catch (activationError) {
      setError(activationError.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="login-page">
      <section className="login-brand-panel" aria-label="Digin Factory">
        <div className="login-brand-lockup">
          <img className="login-brand-logo" src={logoDiginFactory} alt="DIGIN FACTORY" />
        </div>
        <div className="login-brand-message">
          <p className="login-brand-eyebrow">Première connexion</p>
          <h2>Activez votre espace sécurisé.</h2>
          <p>Choisissez un mot de passe personnel pour terminer l’activation de votre compte.</p>
        </div>
        <p className="login-brand-footer">Gestion interne <span aria-hidden="true">·</span> Digin Factory</p>
      </section>
      <section className="login-content" aria-labelledby="activation-title">
        <form className="login-card" onSubmit={handleSubmit}>
          <div className="login-heading">
            <p className="eyebrow">Activation du compte</p>
            <h1 id="activation-title">Créer mon mot de passe</h1>
            <p className="login-description">Le lien d’activation est personnel et n’est utilisable qu’une fois.</p>
          </div>
          {error && <p className="login-error" role="alert">{error}</p>}
          {success && <p className="login-success" role="status">{success}</p>}
          <label className="login-field">
            <span>Nouveau mot de passe (12 caractères minimum)</span>
            <input
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </label>
          <label className="login-field">
            <span>Confirmer le mot de passe</span>
            <input
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              onChange={(event) => setConfirmation(event.target.value)}
              required
              type="password"
              value={confirmation}
            />
          </label>
          <button className="login-submit" type="submit" disabled={isSubmitting || Boolean(success)}>
            {isSubmitting ? 'Activation…' : 'Activer mon compte'}
          </button>
          {success && <Link className="login-bold-link" to="/connexion">Aller à la connexion</Link>}
        </form>
      </section>
    </main>
  )
}
