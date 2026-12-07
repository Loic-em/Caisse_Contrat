import { useEffect, useState } from 'react'
import Icon from '../../components/icons/Icon'
import { getCashRequests } from '../requests/api/cashRequestsApi'
import './WorkPages.css'

const amountFormatter = new Intl.NumberFormat('fr-FR')
const dateFormatter = new Intl.DateTimeFormat('fr-FR')

// Détermine, pour la demande, l'action attendue de l'utilisateur connecté (ou null).
function pendingAction(request, user) {
  if (request.requesterId === user.id) return null // personne ne valide sa propre demande
  if (request.status === 'SOUMISE' && request.validatorN1Id === user.id) return 'Validation N+1'
  if (request.status === 'VALIDEE_N1' && request.validatorN2Id === user.id) return 'Validation N+2'
  const isAccountingTurn = request.status === 'VALIDEE' || request.status === 'MONTANT_ARRETE'
  if (isAccountingTurn && user.role === 'COMPTABLE' && request.requesterRole !== 'COMPTABLE') return 'Contrôle comptable'
  if (isAccountingTurn && user.role === 'ADJOINT_COMPTABLE') return 'Contrôle comptable'
  if (request.status === 'BON_EMIS' && (user.role === 'COMPTABLE' || user.role === 'ADJOINT_COMPTABLE')) return 'Visas et décaissement'
  if (request.status === 'EN_REGULARISATION' && (user.role === 'COMPTABLE' || user.role === 'ADJOINT_COMPTABLE')) return 'Contrôle des justificatifs'
  return null
}

function ValidationsPage({ currentUser, onNavigate }) {
  const [requests, setRequests] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    getCashRequests({ signal: controller.signal })
      .then(setRequests)
      .catch((e) => { if (e.name !== 'AbortError') setError(e.message) })
    return () => controller.abort()
  }, [])

  const todo = (requests ?? [])
    .map((request) => ({ request, action: pendingAction(request, currentUser) }))
    .filter((entry) => entry.action)

  return (
    <section className="content-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">CAISSE</p>
          <h1>À valider</h1>
          <p className="page-description">
            Les demandes qui attendent votre décision. Un rejet exige toujours un motif.
          </p>
        </div>
      </div>

      {error && <p className="work-alert" role="alert">{error}</p>}
      {!error && requests === null && <p role="status">Chargement…</p>}

      {requests !== null && todo.length === 0 && (
        <div className="work-empty">
          <Icon name="validation" size={26} />
          <strong>Rien à traiter pour le moment</strong>
          <span>Vous serez notifié dès qu’une demande attendra votre décision.</span>
        </div>
      )}

      {todo.length > 0 && (
        <div className="work-table-wrap">
          <table className="work-table">
            <thead>
              <tr>
                <th>Demande</th>
                <th>Demandeur</th>
                <th>Mission</th>
                <th>Montant (FCFA)</th>
                <th>À faire</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {todo.map(({ request, action }) => (
                <tr key={request.id}>
                  <td>{request.subject}</td>
                  <td>{request.requesterName}</td>
                  <td>{request.startDate ? dateFormatter.format(new Date(`${request.startDate}T00:00:00`)) : '—'}</td>
                  <td>{amountFormatter.format(request.finalAmount ?? 0)}</td>
                  <td><span className="work-badge">{action}</span></td>
                  <td>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => onNavigate(action === 'Visas et décaissement' || action === 'Contrôle des justificatifs' ? 'bons_caisse' : 'demandes')}
                    >
                      Ouvrir <Icon name="arrow" size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

export default ValidationsPage
