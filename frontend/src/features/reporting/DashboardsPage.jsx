import { useEffect, useMemo, useState } from 'react'
import { getCashRequests } from '../requests/api/cashRequestsApi'
import '../validations/WorkPages.css'
import './DashboardPage.css'

const amountFormatter = new Intl.NumberFormat('fr-FR')
// Une dépense = montant définitif d'une demande décaissée (ou en cours de régularisation / clôturée).
const SPENT_STATUSES = ['DECAISSEE', 'EN_REGULARISATION', 'REGULARISEE']
const PENDING_STATUSES = ['SOUMISE', 'VALIDEE_N1', 'VALIDEE', 'MONTANT_ARRETE', 'BON_EMIS']
const statusLabels = {
  DRAFT: 'Brouillon', SOUMISE: 'En attente N+1', VALIDEE_N1: 'En attente N+2', VALIDEE: 'À traiter en comptabilité',
  A_CORRIGER: 'À corriger', MONTANT_ARRETE: 'Montant arrêté', BON_EMIS: 'Bon émis', VISA_REFUSE: 'Visa refusé',
  DECAISSEE: 'Décaissée', EN_REGULARISATION: 'En régularisation', REGULARISEE: 'Clôturée', ANNULEE: 'Annulée',
}

function sumBy(rows, keyFn) {
  const totals = new Map()
  rows.forEach((row) => {
    const key = keyFn(row) || 'Non renseigné'
    totals.set(key, (totals.get(key) ?? 0) + (row.finalAmount ?? 0))
  })
  return [...totals.entries()].sort((a, b) => b[1] - a[1])
}

function BarList({ title, entries }) {
  const max = Math.max(1, ...entries.map(([, value]) => value))
  return (
    <article className="work-card">
      <h2>{title}</h2>
      {entries.length === 0 && <p className="work-note">Aucune donnée pour ces filtres.</p>}
      {entries.map(([label, value]) => (
        <div className="work-bar" key={label}>
          <span>{label}</span>
          <strong>{amountFormatter.format(value)} FCFA</strong>
          <i style={{ width: `${(value / max) * 100}%` }} />
        </div>
      ))}
    </article>
  )
}

function DashboardsPage() {
  const [requests, setRequests] = useState(null)
  const [error, setError] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    getCashRequests({ signal: controller.signal })
      .then(setRequests)
      .catch((e) => { if (e.name !== 'AbortError') setError(e.message) })
    return () => controller.abort()
  }, [])

  const categories = useMemo(
    () => [...new Set((requests ?? []).map((r) => r.category).filter(Boolean))].sort(),
    [requests],
  )

  const filtered = useMemo(() => (requests ?? []).filter((r) => (
    (!from || (r.startDate && r.startDate >= from))
    && (!to || (r.startDate && r.startDate <= to))
    && (!category || r.category === category)
    && (!status || r.status === status)
  )), [requests, from, to, category, status])

  const spent = filtered.filter((r) => SPENT_STATUSES.includes(r.status))
  const totalSpent = spent.reduce((sum, r) => sum + (r.finalAmount ?? 0), 0)
  const pending = filtered.filter((r) => PENDING_STATUSES.includes(r.status)).length
  const closed = filtered.filter((r) => r.status === 'REGULARISEE').length

  function exportCsv() {
    const header = ['Objet', 'Demandeur', 'Catégorie', 'Statut', 'Début', 'Montant définitif (FCFA)']
    const lines = filtered.map((r) => [
      r.subject, r.requesterName, r.category, statusLabels[r.status] ?? r.status,
      r.startDate, r.finalAmount ?? '',
    ].map((v) => `"${String(v ?? '').replaceAll('"', '""')}"`).join(';'))
    const blob = new Blob([`\uFEFF${[header.join(';'), ...lines].join('\n')}`], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'reporting-caisse.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <section className="content-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">PILOTAGE</p>
          <h1>Tableaux de bord</h1>
          <p className="page-description">Dépenses et suivi des dossiers de caisse, calculés sur les mêmes chiffres pour tous les profils autorisés.</p>
        </div>
      </div>

      {error && <p className="work-alert" role="alert">{error}</p>}
      {!error && requests === null && <p role="status">Chargement…</p>}

      {requests !== null && (
        <>
          <div className="work-filters">
            <label>Du<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
            <label>Au<input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
            <label>Catégorie
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">Toutes</option>
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label>Statut
              <select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">Tous</option>
                {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <button type="button" onClick={exportCsv}>Exporter en CSV</button>
            <button type="button" onClick={() => window.print()}>Imprimer</button>
          </div>

          <div className="work-kpis">
            <div className="work-kpi"><span>Dépenses (montant définitif décaissé)</span><strong>{amountFormatter.format(totalSpent)} FCFA</strong></div>
            <div className="work-kpi"><span>Dossiers en attente</span><strong>{pending}</strong></div>
            <div className="work-kpi"><span>Dossiers clôturés</span><strong>{closed}</strong></div>
          </div>

          <div className="work-grid">
            <BarList title="Dépenses par catégorie" entries={sumBy(spent, (r) => r.category)} />
            <BarList title="Dépenses par demandeur" entries={sumBy(spent, (r) => r.requesterName)} />
            <BarList title="Dépenses par mois" entries={sumBy(spent, (r) => r.startDate?.slice(0, 7)).sort((a, b) => a[0].localeCompare(b[0]))} />
          </div>
          <p className="work-note">
            Les retours de fonds, l’origine des fonds (BNI, NSIA…) et le « justifié accepté » seront ajoutés au reporting
            quand l’API correspondante exposera ces données ; les montants ci-dessus ne sont donc pas encore nets des fonds retournés.
          </p>
        </>
      )}
    </section>
  )
}

export default DashboardsPage
