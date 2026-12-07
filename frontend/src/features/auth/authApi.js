import { apiRequest } from '../api/http'

const ACTIVE_PROFILE_STORAGE_KEY = 'digin_active_profile'

// Sauvegarde le profil choisi (employé ou validateur) pour les N+1 et N+2
export function saveActiveProfile(profile) {
  if (profile) {
    sessionStorage.setItem(ACTIVE_PROFILE_STORAGE_KEY, profile)
  } else {
    sessionStorage.removeItem(ACTIVE_PROFILE_STORAGE_KEY)
  }
}

// Récupère le profil mémorisé dans le navigateur
export function getSavedActiveProfile() {
  return sessionStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY)
}

// Demande au serveur qui est actuellement connecté et rattache son profil actif
export async function getCurrentUser() {
  // Le profil actif provient désormais de la session serveur, jamais du seul stockage navigateur.
  const user = await apiRequest('/api/auth/me')
  if (user?.activeProfile) saveActiveProfile(user.activeProfile)
  else saveActiveProfile(null)
  return user
}

// Enregistre le profil actif dans la session sécurisée du serveur.
export async function selectActiveProfile(profile) {
  const result = await apiRequest('/api/auth/profile', {
    method: 'POST',
    body: JSON.stringify({ profile }),
  })
  saveActiveProfile(result.activeProfile)
  return result.activeProfile
}

// Récupère la liste des comptes de test (pour le développement)
export function getDemoAccounts() {
  return apiRequest('/api/auth/demo-accounts')
}

// Envoie l'e-mail et le mot de passe pour se connecter
export function login(credentials) {
  return apiRequest('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(credentials),
  })
}

export function activateAccount(token, password) {
  return apiRequest('/api/auth/activate', {
    method: 'POST',
    body: JSON.stringify({ token, password }),
  })
}

// Envoie l'e-mail pour demander un nouveau mot de passe
export function requestPasswordReset(email) {
  return apiRequest('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  })
}

// Déconnecte l'utilisateur et efface le profil mémorisé
export function logout() {
  saveActiveProfile(null)
  return apiRequest('/api/auth/logout', { method: 'POST' })
}

// Redemande le mot de passe avant une action sensible
export function reauthenticate(password) {
  return apiRequest('/api/auth/reauthenticate', {
    method: 'POST',
    body: JSON.stringify({ password }),
  })
}

// Récupère la signature enregistrée de l'utilisateur
export function getOwnSignature() {
  return apiRequest('/api/auth/signature')
}

// Enregistre une nouvelle signature
export function saveOwnSignature(dataUrl) {
  return apiRequest('/api/auth/signature', {
    method: 'PUT',
    body: JSON.stringify({ dataUrl }),
  })
}
