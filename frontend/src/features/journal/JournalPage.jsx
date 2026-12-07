import { useEffect, useState } from 'react'
import { fetchJournal } from './journalApi'
import './JournalPage.css'

const actionLabels = {
  CREATED: 'Demande créée',
  MODIFIED: 'Demande modifiée',
  SUBMITTED: 'Demande soumise',
  N1_APPROVED: 'Validation N+1',
  N2_APPROVED: 'Validation N+2',
  REJECTED: 'Demande rejetée',
  CANCELLED: 'Demande annulée',
  FINAL_AMOUNT_SET: 'Montant définitif fixé',
  VOUCHER_ISSUED: 'Bon émis',
  DISBURSED: 'Décaissement',
  SYSTEM_REGULARIZATION_STARTED: 'Régularisation automatique',
  VISA_BENEFICIAIRE: 'Visa bénéficiaire',
  VISA_CAISSE: 'Visa caisse',
  VISA_DIRECTION: 'Visa direction',
  CONTRACT_CREATED: 'Contrat créé',
  CONTRACT_UPDATED: 'Contrat modifié',
  CONTRACT_VIEWED: 'Consultation de contrat',
  CONTRACT_LIST_VIEWED: 'Liste des contrats consultée',
  CONTRACT_DOCUMENTS_VIEWED: 'Documents consultés',
  CONTRACT_DOCUMENT_UPLOADED: 'Document déposé',
  CONTRACT_DOCUMENT_DOWNLOADED: 'Document téléchargé',
  CONTRACT_HISTORY_VIEWED: 'Historique consulté',
  PAGE_VIEWED: 'Page consultée',
  ACCOUNT_CREATED: 'Compte créé',
  ACCOUNT_UPDATED: 'Compte modifié',
  ACCOUNT_ARCHIVED: 'Compte archivé',
  ACCOUNT_SUSPENDED: 'Compte suspendu',
  ACCOUNT_REACTIVATED: 'Compte réactivé',
}

export default function JournalPage() {
  const [entries, setEntries] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    fetchJournal()
      .then((data) => {
        if (active) setEntries(Array.isArray(data) ? data : [])
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Impossible de charger le journal.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  return (
    <section className="content-page page-card journal-page">
      <h2>Journal des actions</h2>
      <p className="page-subtitle">Registre non modifiable des actions effectuées sur la caisse et les contrats.</p>
      {loading && <p>Chargement…</p>}
      {error && <p className="form-error">{error}</p>}
      {!loading && !error && entries.length === 0 && <p>Aucune action enregistrée.</p>}
      {!loading && !error && entries.length > 0 && (
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Type</th>
                <th>Action</th>
                <th>Acteur</th>
                <th>Référence</th>
                <th>Détail</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry, index) => (
                <tr key={index}>
                  <td>{new Date(entry.occurredAt).toLocaleString('fr-FR')}</td>
                  <td>{entry.type}</td>
                  <td>{actionLabels[entry.action] || entry.action}</td>
                  <td>{entry.actor}</td>
                  <td>{entry.reference}</td>
                  <td>{entry.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
