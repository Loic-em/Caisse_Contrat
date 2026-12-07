import { useEffect, useRef, useState } from 'react'
import { PlusOutlined, WalletOutlined } from '@ant-design/icons'
import {
  approveCashRequest,
  cancelCashRequest,
  getCashVoucher,
  getCashRequests,
  issueCashVoucher,
  rejectCashRequest,
  setCashRequestFinalAmount,
  submitCashRequest,
  signCashVoucher,
  disburseCashVoucher,
} from '../api/cashRequestsApi'
import { getOwnSignature, reauthenticate, saveOwnSignature } from '../../auth/authApi'
import PageBackButton from '../../../components/layout/PageBackButton'
import RequestForm from '../components/RequestForm'
import RegularizationPanel from './RegularizationPanel'
import './CashRequestsPage.css'
import './CashRequestsTabs.css'

const statusLabels = {
  DRAFT: 'Brouillon',
  SOUMISE: 'En attente de la première validation',
  VALIDEE_N1: 'En attente de l’étape suivante',
  VALIDEE: 'À traiter en comptabilité',
  A_CORRIGER: 'À corriger',
  MONTANT_ARRETE: 'Montant arrêté',
  BON_EMIS: 'Bon émis · visas en attente',
  VISA_REFUSE: 'Visa refusé',
  DECAISSEE: 'Décaissée',
  EN_REGULARISATION: 'En régularisation',
  REGULARISEE: 'Clôturée',
  ANNULEE: 'Annulée',
}

const dateFormatter = new Intl.DateTimeFormat('fr-FR')
const amountFormatter = new Intl.NumberFormat('fr-FR')
const cancellableStatuses = new Set(['DRAFT', 'SOUMISE', 'VALIDEE_N1', 'A_CORRIGER'])
const voucherStatuses = new Set(['BON_EMIS', 'VISA_REFUSE', 'DECAISSEE', 'EN_REGULARISATION', 'REGULARISEE'])
const visaLabels = {
  DIRECTION: 'La Direction',
  CAISSE: 'La Caisse',
  BENEFICIAIRE: 'Le bénéficiaire',
}
const fundOriginLabels = {
  BNI: 'BNI',
  NSIA: 'NSIA',
  BRIDGE_BANK: 'Bridge Bank',
  BGDI: 'BGDI',
  BICICI: 'BICICI',
  DG: 'DG',
}
const cashProgressSteps = ['Demande', 'Validation N+1', 'Validation N+2', 'Comptabilité', 'Bon et visas', 'Régularisation']
const cashProgressByStatus = {
  DRAFT: 0,
  SOUMISE: 1,
  A_CORRIGER: 1,
  VALIDEE_N1: 2,
  VALIDEE: 3,
  MONTANT_ARRETE: 4,
  BON_EMIS: 4,
  VISA_REFUSE: 4,
  DECAISSEE: 5,
  EN_REGULARISATION: 5,
  REGULARISEE: 6,
  ANNULEE: 0,
}
const visaOrder = ['BENEFICIAIRE', 'CAISSE', 'DIRECTION']

// Onglets de classement : un onglet regroupe un ou plusieurs statuts (statuses = null : tout afficher).
const requestTabs = [
  { id: 'all', label: 'Toutes', statuses: null },
  { id: 'draft', label: 'Brouillons', statuses: ['DRAFT'] },
  { id: 'pending', label: 'En attente de validation', statuses: ['SOUMISE', 'VALIDEE_N1'] },
  { id: 'validated', label: 'Validés', statuses: ['VALIDEE', 'MONTANT_ARRETE'] },
  { id: 'cancelled', label: 'Annulées', statuses: ['ANNULEE'] },
]
const voucherTabs = [
  { id: 'all', label: 'Tous', statuses: null },
  { id: 'visas', label: 'Visas en attente', statuses: ['BON_EMIS'] },
  { id: 'refused', label: 'Visa refusé', statuses: ['VISA_REFUSE'] },
  { id: 'documents', label: 'En attente de justificatifs', statuses: ['DECAISSEE'] },
  { id: 'regularization', label: 'En attente de régularisation', statuses: ['EN_REGULARISATION'] },
  { id: 'closed', label: 'Clôturés', statuses: ['REGULARISEE'] },
]

function formatDate(value) {
  return dateFormatter.format(new Date(`${value}T00:00:00`))
}

function CashRequestStepper({ request }) {
  const activeStep = cashProgressByStatus[request.status] ?? 0
  const isStopped = request.status === 'ANNULEE'
  const isRejected = request.status === 'A_CORRIGER' || request.status === 'VISA_REFUSE'
  return (
    <ol className={`cash-progress-stepper${isStopped ? ' is-stopped' : ''}`} aria-label="Étapes du circuit de caisse">
      {cashProgressSteps.map((label, index) => {
        const isComplete = index < activeStep
        const isCurrent = index === activeStep
        const hasError = isCurrent && isRejected
        return (
          <li
            aria-current={isCurrent ? 'step' : undefined}
            className={`cash-progress-step${isComplete ? ' is-complete' : ''}${isCurrent ? ' is-current' : ''}${hasError ? ' has-error' : ''}`}
            key={label}
          >
            <span className="cash-progress-marker" aria-hidden="true">{isComplete ? '✓' : index + 1}</span>
            <span className="cash-progress-label">{label}</span>
          </li>
        )
      })}
    </ol>
  )
}

function CashRequestsPage({
  currentUser,
  initialRegularizationRequestId = '',
  onNavigate,
  onRegularizationOpened,
  view = 'requests',
}) {
  const isVoucherView = view === 'vouchers'
  const isEmployeeMode = currentUser?.activeProfile === 'employee'
  const isValidatorMode = !isEmployeeMode

  const [requests, setRequests] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [isCreatingRequest, setIsCreatingRequest] = useState(false)
  const [requestToEdit, setRequestToEdit] = useState(null)
  const [successMessage, setSuccessMessage] = useState('')
  const [actionForm, setActionForm] = useState(null)
  const [isSavingAction, setIsSavingAction] = useState(false)
  const [selectedVoucher, setSelectedVoucher] = useState(null)
  const voucherPreviewRef = useRef(null)
  const actionFormRef = useRef(null)
  const [voucherError, setVoucherError] = useState('')
  const [signatureAvailable, setSignatureAvailable] = useState(null)
  const [signatureDataUrl, setSignatureDataUrl] = useState('')
  const [regularizationRequest, setRegularizationRequest] = useState(null)
  const [tabByView, setTabByView] = useState({})

  useEffect(() => {
    if (!isVoucherView || !selectedVoucher) return undefined

    const previousTitle = document.title
    document.title = `Bon de caisse ${selectedVoucher.voucherNumber}`
    const frame = window.requestAnimationFrame(() => {
      voucherPreviewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })

    return () => {
      document.title = previousTitle
      window.cancelAnimationFrame(frame)
    }
  }, [isVoucherView, selectedVoucher])

  useEffect(() => {
    if (!actionForm || ['submit', 'approve'].includes(actionForm.action)) return undefined

    const frame = window.requestAnimationFrame(() => {
      actionFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [actionForm?.requestId, actionForm?.action, actionForm?.visaType])

  useEffect(() => {
    const controller = new AbortController()

    getCashRequests({ signal: controller.signal })
      .then(setRequests)
      .catch((error) => {
        if (error.name !== 'AbortError') setLoadError(error.message)
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false)
      })

    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!initialRegularizationRequestId || isLoading) return

    const targetRequest = requests.find((item) => item.id === initialRegularizationRequestId)
    if (targetRequest) {
      setLoadError('')
      setRegularizationRequest(targetRequest)
      onRegularizationOpened?.()
    } else if (!loadError) {
      setLoadError('La demande à régulariser est introuvable dans votre espace.')
      onRegularizationOpened?.()
    }
  }, [initialRegularizationRequestId, isLoading, requests, loadError, onRegularizationOpened])

  function handleCreated(request) {
    setRequests((currentRequests) => currentRequests.some((item) => item.id === request.id)
      ? currentRequests.map((item) => item.id === request.id ? request : item)
      : [request, ...currentRequests])
    setIsCreatingRequest(false)
    setRequestToEdit(null)
    setSuccessMessage(request.submittedAt
      ? 'La demande a été modifiée.'
      : 'Le brouillon a été enregistré. Vous pouvez le vérifier puis le soumettre.')
  }

  function handleRetry() {
    setIsLoading(true)
    setLoadError('')
    getCashRequests()
      .then(setRequests)
      .catch((error) => setLoadError(error.message))
      .finally(() => setIsLoading(false))
  }

  function openActionForm(request, action) {
    setActionError('')
    setActionForm({
      requestId: request.id,
      action,
      reason: action === 'issue-voucher' ? request.subject : '',
      finalAmount: request.finalAmount != null ? String(request.finalAmount) : '',
    })
    setTimeout(() => {
      actionFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 80)
  }

  async function handleActionSubmit(event, request) {
    event.preventDefault()
    setActionError('')
    setIsSavingAction(true)

    try {
      let updated
      if (actionForm.action === 'submit') {
        updated = await submitCashRequest(request.id)
      } else if (actionForm.action === 'approve') {
        updated = await approveCashRequest(request.id)
      } else if (actionForm.action === 'reject') {
        updated = await rejectCashRequest(request.id, actionForm.reason)
      } else if (actionForm.action === 'cancel') {
        updated = await cancelCashRequest(request.id, actionForm.reason)
      } else if (actionForm.action === 'issue-voucher') {
        const voucher = await issueCashVoucher(request.id, actionForm.reason)
        setRequests((current) => current.map((item) => item.id === request.id
          ? { ...item, status: voucher.requestStatus }
          : item))
        setSelectedVoucher(voucher)
        setActionForm(null)
        setSuccessMessage(`Le bon n° ${voucher.voucherNumber} a été émis. Les visas restent à apposer.`)
        onNavigate?.('receipts')
        return
      } else if (actionForm.action === 'sign-voucher') {
        if (signatureDataUrl) {
          await saveOwnSignature(signatureDataUrl)
        } else if (!signatureAvailable) {
          throw new Error('Choisissez votre signature avant de continuer.')
        }
        await reauthenticate(actionForm.password)
        const voucher = await signCashVoucher(request.id, actionForm.visaType)
        setSelectedVoucher(voucher)
        setActionForm(null)
        setSignatureDataUrl('')
        setSuccessMessage(`Le visa « ${visaLabels[actionForm.visaType]} » a été enregistré.`)
        return
      } else if (actionForm.action === 'disburse') {
        const voucher = await disburseCashVoucher(
          request.id,
          actionForm.disbursedOn,
          actionForm.fundOrigin,
        )
        setSelectedVoucher(voucher)
        setRequests((current) => current.map((item) => item.id === request.id
          ? { ...item, status: voucher.requestStatus }
          : item))
        setActionForm(null)
        setSuccessMessage(`Le bon n° ${voucher.voucherNumber} a été décaissé.`)
        return
      } else {
        updated = await setCashRequestFinalAmount(
          request.id,
          actionForm.finalAmount,
          actionForm.reason,
        )
      }

      setRequests((current) => current.map((item) => item.id === updated.id ? updated : item))
      setActionForm(null)
      setSuccessMessage('La demande a été mise à jour.')
    } catch (error) {
      setActionError(error.message)
    } finally {
      setIsSavingAction(false)
    }
  }

  async function handleViewVoucher(request) {
    setVoucherError('')
    setSelectedVoucher(null)
    setActionForm(null)
    try {
      setSelectedVoucher(await getCashVoucher(request.id))
    } catch (error) {
      setVoucherError(error.message)
    }
  }

  const selectedRequest = requests.find((request) => request.id === selectedVoucher?.requestId)

  const roleFilteredRequests = isEmployeeMode
    ? requests.filter((request) => request.requesterId === currentUser.id)
    : requests

  const visibleRequests = roleFilteredRequests.filter((request) => voucherStatuses.has(request.status) === isVoucherView)
  const tabs = isVoucherView ? voucherTabs : requestTabs
  const activeTab = tabs.find((tab) => tab.id === tabByView[view]) ?? tabs[0]
  const tabCounts = Object.fromEntries(tabs.map((tab) => [
    tab.id,
    tab.statuses
      ? visibleRequests.filter((request) => tab.statuses.includes(request.status)).length
      : visibleRequests.length,
  ]))
  const filteredRequests = activeTab.statuses
    ? visibleRequests.filter((request) => (
      activeTab.statuses.includes(request.status) || actionForm?.requestId === request.id
    ))
    : visibleRequests
  const requestsToDisplay = isVoucherView && selectedVoucher
    ? filteredRequests.filter((request) => (
      request.id !== selectedVoucher.requestId || actionForm?.requestId === request.id
    ))
    : filteredRequests

  function handlePrintVoucher() {
    window.print()
  }

  async function openVisaForm(request, type) {
    setActionError('')
    setSignatureDataUrl('')
    setSignatureAvailable(null)
    setActionForm({
      requestId: request.id,
      action: 'sign-voucher',
      visaType: type,
      password: '',
    })
    try {
      await getOwnSignature()
      setSignatureAvailable(true)
    } catch (error) {
      if (error.status === 404) {
        setSignatureAvailable(false)
      } else {
        setActionError(error.message)
      }
    }
  }

  function handleSignatureFile(event) {
    const file = event.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/') || file.size > 2 * 1024 * 1024) {
      setActionError('La signature doit être une image de 2 Mo maximum.')
      event.target.value = ''
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSignatureDataUrl(reader.result)
        setSignatureAvailable(true)
        setActionError('')
      }
    }
    reader.onerror = () => setActionError('Impossible de lire le fichier de signature.')
    reader.readAsDataURL(file)
  }

  if (isCreatingRequest) {
    return (
      <RequestForm
        onCancel={() => {
          setIsCreatingRequest(false)
          setRequestToEdit(null)
        }}
        onCreated={handleCreated}
        requestToEdit={requestToEdit}
      />
    )
  }

  if (regularizationRequest) {
    return (
      <RegularizationPanel
        currentUser={currentUser}
        onNavigate={onNavigate}
        onClose={() => setRegularizationRequest(null)}
        onRequestUpdated={(updated) => setRequests((current) => current.map((item) => (
          item.id === updated.id ? updated : item
        )))}
        request={regularizationRequest}
      />
    )
  }

  return (
    <section className="content-page cash-requests-page">
      <div className="cash-requests-heading">
        <div>
          <p className="eyebrow">CAISSE</p>
          <h1>{isVoucherView ? 'Bons de caisse' : 'Demandes de caisse'}</h1>
          <p className="cash-requests-description">
            {isVoucherView
              ? 'Consultez les bons émis, suivez les visas requis et vérifiez les décaissements.'
              : 'Déclarez une mission et suivez sa validation par vos responsables.'}
          </p>
        </div>
        <div className="cash-requests-heading-actions">
          <PageBackButton onClick={() => onNavigate?.('overview')}>Retour à l’accueil</PageBackButton>
          <button className="refresh-requests-button" type="button" onClick={handleRetry} disabled={isLoading}>
            {isLoading ? 'Actualisation…' : 'Actualiser'}
          </button>
          {!isVoucherView && (
            <button
              className="create-request-button"
              type="button"
              onClick={() => {
                setSuccessMessage('')
                setRequestToEdit(null)
                setIsCreatingRequest(true)
              }}
            >
              <PlusOutlined aria-hidden="true" />
              <span>Nouvelle demande</span>
            </button>
          )}
        </div>
      </div>

      {successMessage && <div className="requests-success-notice" role="status">{successMessage}</div>}

      {!isVoucherView && (
        <div className="requests-prototype-notice" role="status">
          <span className="requests-prototype-dot" />
          Les visas et le décaissement sont disponibles. Après la mission, consultez la régularisation pour suivre les justificatifs de dépenses et les retours de fonds.
        </div>
      )}

      {voucherError && <div className="requests-feedback requests-error" role="alert">{voucherError}</div>}
      {isVoucherView && selectedVoucher && (
        <section className="cash-voucher-preview" aria-label="Bon de caisse émis" ref={voucherPreviewRef}>
          <div className="cash-voucher-heading">
            <div>
              <p className="eyebrow">BON DE CAISSE · {selectedVoucher.type === 'ENTREE' ? 'ENTRÉE' : 'SORTIE'}</p>
              <h2>Bon n° {selectedVoucher.voucherNumber}</h2>
            </div>
            <div className="cash-voucher-toolbar">
              <button type="button" onClick={handlePrintVoucher}>Imprimer le bon</button>
              <button type="button" onClick={() => setSelectedVoucher(null)}>Fermer</button>
            </div>
          </div>
          <div className="cash-voucher-print">
            <header className="voucher-print-header">
              <div className="voucher-print-brand">
                <img src="https://www.diginfactory.com/logo-white.png" alt="DIGIN FACTORY" />
              </div>
              <div className="voucher-print-title">
                <h3>BON DE CAISSE</h3>
                <p>N° <strong>{selectedVoucher.voucherNumber}</strong></p>
              </div>
            </header>
            <div className="voucher-print-meta">
              <div className="voucher-print-type" aria-label="Type du bon">
                <span><i aria-hidden="true">{selectedVoucher.type === 'SORTIE' ? '✓' : ''}</i> SORTIE</span>
                <span><i aria-hidden="true">{selectedVoucher.type === 'ENTREE' ? '✓' : ''}</i> ENTRÉE</span>
              </div>
              <p className="voucher-print-date">Date : <strong>{new Intl.DateTimeFormat('fr-FR').format(new Date(selectedVoucher.issuedAt))}</strong></p>
              <p className="voucher-print-amount">
                <strong>{amountFormatter.format(Number(selectedVoucher.amount))}</strong>
                <span>DE FCFA</span>
              </p>
            </div>
            <div className="voucher-print-recipient">
              <span>M. / Mme / Mlle :</span>
              <strong>{selectedVoucher.beneficiaryName}</strong>
            </div>
            <div className="voucher-print-words">
              <span>La somme de : <small>(en lettres)</small></span>
              <strong>{selectedVoucher.amountInWords}</strong>
            </div>
            <div className="voucher-print-reason">
              <span>Motif (libellé) :</span>
              <strong>{selectedVoucher.reason}</strong>
            </div>
            <div className="voucher-print-visas">
              <h4>VISAS</h4>
              <div className="voucher-print-signatures">
                {[
                  ['BENEFICIAIRE', 'Bénéficiaire'],
                  ['CAISSE', 'Caisse'],
                  ['DIRECTION', 'La Direction'],
                ].map(([type, label]) => {
                  const visa = selectedVoucher.visas.find((entry) => entry.type === type)
                  return (
                    <section className="voucher-print-signature" key={type}>
                      <strong>{label}</strong>
                      <span className="voucher-print-name">Nom : {visa?.signerName || ''}</span>
                      <span className="voucher-print-sign-label">Signature</span>
                      {visa && <img alt={`Signature de ${visa.signerName}`} src={visa.signatureDataUrl} />}
                    </section>
                  )
                })}
              </div>
            </div>
          </div>
          <dl className="cash-voucher-details cash-voucher-context">
            <div><dt>Bénéficiaire</dt><dd>{selectedVoucher.beneficiaryName}</dd></div>
            <div><dt>Mission</dt><dd>{selectedVoucher.requestSubject} · {selectedVoucher.missionLocation}</dd></div>
            <div><dt>Période</dt><dd>{formatDate(selectedVoucher.missionStartDate)} – {formatDate(selectedVoucher.missionEndDate)}</dd></div>
            <div><dt>Motif</dt><dd>{selectedVoucher.reason}</dd></div>
            <div><dt>Catégorie</dt><dd>{selectedVoucher.category}</dd></div>
            <div><dt>Montant</dt><dd>{amountFormatter.format(Number(selectedVoucher.amount))} FCFA</dd></div>
            <div className="cash-voucher-amount-words"><dt>Montant en lettres</dt><dd>{selectedVoucher.amountInWords}</dd></div>
            <div><dt>Émis par</dt><dd>{selectedVoucher.issuedByName} · {new Intl.DateTimeFormat('fr-FR', {
              dateStyle: 'medium',
              timeStyle: 'short',
            }).format(new Date(selectedVoucher.issuedAt))}</dd></div>
            {selectedVoucher.disbursedAt && (
              <>
                <div><dt>Origine des fonds</dt><dd>{fundOriginLabels[selectedVoucher.fundOrigin]}</dd></div>
                <div><dt>Décaissement</dt><dd>{formatDate(selectedVoucher.disbursedOn)} · {selectedVoucher.disbursedByName}</dd></div>
              </>
            )}
          </dl>
          <div className="cash-voucher-visas cash-voucher-context" aria-label="Détail des visas">
            {visaOrder.map((type, index) => {
              const label = visaLabels[type]
              const visa = selectedVoucher.visas.find((entry) => entry.type === type)
              return (
                <div className={visa ? 'cash-voucher-visa is-signed' : 'cash-voucher-visa'} key={type}>
                  <span className="cash-voucher-step-marker" aria-hidden="true">{visa ? '✓' : index + 1}</span>
                  <strong>{label}</strong>
                  {visa ? (
                    <>
                      <img alt={`Signature de ${visa.signerName}`} src={visa.signatureDataUrl} />
                      <span>{visa.signerName}</span>
                      <time dateTime={visa.signedAt}>{new Intl.DateTimeFormat('fr-FR', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      }).format(new Date(visa.signedAt))}</time>
                    </>
                  ) : <span>En attente</span>}
                </div>
              )
            })}
          </div>
          {selectedVoucher.status === 'EMIS' && selectedRequest && (
            <div className="cash-voucher-actions">
              {selectedRequest.requesterId === currentUser.id
                && !selectedVoucher.visas.some((visa) => visa.type === 'BENEFICIAIRE')
                && <button type="button" onClick={() => openVisaForm(selectedRequest, 'BENEFICIAIRE')}>Apposer mon visa bénéficiaire</button>}
              {isValidatorMode
                && ((selectedRequest.validatorN2Id === currentUser.id)
                  || (selectedRequest.validatorN2Id == null
                    && selectedRequest.validatorN1Id === currentUser.id
                    && currentUser.role === 'DIRECTEUR_GENERAL'))
                && !selectedVoucher.visas.some((visa) => visa.type === 'DIRECTION')
                && <button type="button" onClick={() => openVisaForm(selectedRequest, 'DIRECTION')}>Apposer mon visa Direction</button>}
              {(currentUser.role === 'COMPTABLE'
                || (currentUser.role === 'ADJOINT_COMPTABLE' && selectedRequest.requesterRole === 'COMPTABLE'))
                && selectedRequest.requesterId !== currentUser.id
                && !selectedVoucher.visas.some((visa) => visa.type === 'CAISSE')
                && <button type="button" onClick={() => openVisaForm(selectedRequest, 'CAISSE')}>Apposer mon visa Caisse</button>}
              {selectedVoucher.visas.length === 3
                && (currentUser.role === 'COMPTABLE'
                  || (currentUser.role === 'ADJOINT_COMPTABLE' && selectedRequest.requesterRole === 'COMPTABLE'))
                && selectedRequest.requesterId !== currentUser.id
                && <button type="button" onClick={() => {
                  setActionError('')
                  setActionForm({
                    requestId: selectedRequest.id,
                    action: 'disburse',
                    disbursedOn: new Date().toISOString().slice(0, 10),
                    fundOrigin: '',
                  })
                }}>Enregistrer le décaissement</button>}
            </div>
          )}
          {selectedVoucher.status === 'EMIS' ? (
            <p className="cash-voucher-status" role="status">
              Le décaissement est bloqué jusqu'à l'apposition des trois visas distincts.
            </p>
          ) : (
            <div className="cash-voucher-next-steps">
              <p className="cash-voucher-status is-complete" role="status">
                {selectedRequest?.status === 'REGULARISEE'
                  ? 'La régularisation est clôturée. Les justificatifs de dépenses déposés restent consultables.'
                  : 'Fonds remis. Les justificatifs de dépenses et la régularisation restent à traiter.'}
              </p>
              {selectedRequest && (
                <div>
                  <button
                    type="button"
                    onClick={() => onNavigate?.('justificatifs', { requestId: selectedRequest.id })}
                  >
                    Ouvrir les justificatifs de dépenses
                  </button>
                  {selectedRequest.status === 'EN_REGULARISATION' && (
                    <button type="button" onClick={() => setRegularizationRequest(selectedRequest)}>
                      Suivre la régularisation
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {!loadError && !isLoading && visibleRequests.length > 0 && (
        <div
          className="cash-requests-tabs"
          role="tablist"
          aria-label={isVoucherView ? 'Classer les bons de caisse' : 'Classer les demandes'}
        >
          {tabs.map((tab) => (
            <button
              aria-selected={tab.id === activeTab.id}
              className={tab.id === activeTab.id ? 'cash-requests-tab is-active' : 'cash-requests-tab'}
              key={tab.id}
              onClick={() => setTabByView((current) => ({ ...current, [view]: tab.id }))}
              role="tab"
              type="button"
            >
              {tab.label}
              <span className="cash-requests-tab-count">{tabCounts[tab.id]}</span>
            </button>
          ))}
        </div>
      )}

      {loadError ? (
        <div className="requests-feedback requests-error" role="alert">
          <p>{loadError}</p>
          <button type="button" onClick={handleRetry}>Réessayer</button>
        </div>
      ) : isLoading ? (
        <div className="requests-feedback" role="status">Chargement des demandes…</div>
      ) : visibleRequests.length === 0 && !selectedVoucher ? (
        <div className="requests-empty-card">
          <span className="requests-empty-icon"><WalletOutlined aria-hidden="true" /></span>
          <h2>{isVoucherView ? 'Aucun bon de caisse à afficher' : 'Aucune demande à afficher'}</h2>
          <p>{isVoucherView
            ? 'Les bons émis pour les demandes visibles par votre compte apparaîtront ici.'
            : 'Les demandes que vous créez ou qui vous sont confiées apparaîtront ici.'}</p>
          {!isVoucherView && (
            <button
              className="requests-empty-action"
              type="button"
              onClick={() => {
                setRequestToEdit(null)
                setIsCreatingRequest(true)
              }}
            >
              <PlusOutlined aria-hidden="true" />
              Créer une demande
            </button>
          )}
        </div>
      ) : requestsToDisplay.length > 0 ? (
        <div className="cash-request-list" aria-label={isVoucherView ? 'Bons de caisse' : 'Demandes enregistrées'}>
          {requestsToDisplay.map((request) => {
            const isRequester = request.requesterId === currentUser.id
            const isN1 = isValidatorMode && request.status === 'SOUMISE' && request.validatorN1Id === currentUser.id
            const isN2 = isValidatorMode && request.status === 'VALIDEE_N1' && request.validatorN2Id === currentUser.id
            const isAccountingOfficer = currentUser.role === 'COMPTABLE' || currentUser.role === 'ADJOINT_COMPTABLE'
            const canReviewAmount = !isRequester && request.status === 'VALIDEE' && isAccountingOfficer
            const canIssueVoucher = !isRequester && request.status === 'MONTANT_ARRETE' && isAccountingOfficer
            const canSubmit = isRequester && (request.status === 'DRAFT' || request.status === 'A_CORRIGER')
            const canCancel = isRequester && cancellableStatuses.has(request.status)
            const canEdit = isRequester
              && (request.status === 'DRAFT'
                || request.status === 'A_CORRIGER'
                || (request.status === 'SOUMISE' && !request.n1DecisionAt && !request.n2DecisionAt))
            const isActionFormOpen = actionForm?.requestId === request.id
            const isVoucherActionTarget = isVoucherView
              && selectedVoucher?.requestId === request.id
              && isActionFormOpen

            return (
              <article
                className={`cash-request-card ${isVoucherView ? 'cash-voucher-card' : ''} ${isVoucherActionTarget ? 'cash-voucher-action-target' : ''}`}
                key={request.id}
              >
                <div className="cash-request-card-heading">
                  <div>
                    {isVoucherView && <p className="cash-voucher-card-label">BON DE CAISSE</p>}
                    <h2>{request.subject}</h2>
                    <p>{isVoucherView && 'Mission : '}{request.location} · {request.category}</p>
                    {request.requesterName && (
                      <p>Demandeur : {request.requesterName} · {request.requesterDepartment}</p>
                    )}
                  </div>
                  <span className={`cash-request-status status-${request.status.toLowerCase().replaceAll('_', '-')}`}>
                    {statusLabels[request.status] || request.status}
                  </span>
                </div>
                <div className="cash-request-card-details">
                  <span>Du {formatDate(request.startDate)} au {formatDate(request.endDate)}</span>
                  {isVoucherView && request.finalAmount != null && (
                    <span>Montant du bon : <strong>{amountFormatter.format(Number(request.finalAmount))} FCFA</strong></span>
                  )}
                  {!isVoucherView && request.finalAmount != null && (
                    <span>Montant retenu : <strong>{amountFormatter.format(Number(request.finalAmount))} FCFA</strong></span>
                  )}
                </div>
                <CashRequestStepper request={request} />
                {request.rejectionReason && (
                  <p className="cash-request-reason"><strong>Motif du rejet :</strong> {request.rejectionReason}</p>
                )}
                {request.cancellationReason && (
                  <p className="cash-request-reason"><strong>Motif de l'annulation :</strong> {request.cancellationReason}</p>
                )}
                <div className="cash-request-actions">
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        setRequestToEdit(request)
                        setIsCreatingRequest(true)
                      }}
                    >
                      Modifier
                    </button>
                  )}
                  {canSubmit && (
                    <button type="button" onClick={() => openActionForm(request, 'submit')}>
                      {request.status === 'A_CORRIGER' ? 'Resoumettre' : 'Soumettre'}
                    </button>
                  )}
                  {(isN1 || isN2) && (
                    <>
                      <button type="button" onClick={() => openActionForm(request, 'approve')}>
                        Valider {isN1 ? 'la première étape' : 'l’étape suivante'}
                      </button>
                      <button className="request-reject-action" type="button" onClick={() => openActionForm(request, 'reject')}>
                        Rejeter
                      </button>
                    </>
                  )}
                  {canReviewAmount && (
                    <button type="button" onClick={() => openActionForm(request, 'accounting')}>
                      Fixer le montant
                    </button>
                  )}
                  {canIssueVoucher && (
                    <button type="button" onClick={() => openActionForm(request, 'issue-voucher')}>
                      Émettre le bon
                    </button>
                  )}
                  {isVoucherView && voucherStatuses.has(request.status) && (
                    <button type="button" onClick={() => handleViewVoucher(request)}>
                      {request.status === 'DECAISSEE'
                        ? 'Consulter le bon décaissé'
                        : request.status === 'REGULARISEE'
                          ? 'Consulter le bon clôturé'
                          : 'Consulter le bon'}
                    </button>
                  )}
                  {request.status === 'EN_REGULARISATION' && (
                    <button type="button" onClick={() => setRegularizationRequest(request)}>
                      Suivre la régularisation
                    </button>
                  )}
                  {canCancel && (
                    <button className="request-reject-action" type="button" onClick={() => openActionForm(request, 'cancel')}>
                      Annuler la demande
                    </button>
                  )}
                </div>
                {isActionFormOpen && actionForm.action !== 'submit' && actionForm.action !== 'approve' && (
                  <form
                    className="cash-request-action-form"
                    onSubmit={(event) => handleActionSubmit(event, request)}
                    ref={isActionFormOpen ? actionFormRef : null}
                  >
                    {actionForm.action === 'disburse' ? (
                      <>
                        <label>
                          Date de remise des fonds
                          <input
                            required
                            type="date"
                            value={actionForm.disbursedOn}
                            onChange={(event) => setActionForm((current) => ({
                              ...current,
                              disbursedOn: event.target.value,
                            }))}
                          />
                        </label>
                        <label>
                          Origine des fonds
                          <select
                            required
                            value={actionForm.fundOrigin}
                            onChange={(event) => setActionForm((current) => ({
                              ...current,
                              fundOrigin: event.target.value,
                            }))}
                          >
                            <option value="">Choisir une origine</option>
                            {Object.entries(fundOriginLabels).map(([value, label]) => (
                              <option key={value} value={value}>{label}</option>
                            ))}
                          </select>
                        </label>
                      </>
                    ) : actionForm.action === 'sign-voucher' ? (
                      <>
                        <p>
                          Confirmez votre identité avec votre mot de passe juste avant le visa
                          « {visaLabels[actionForm.visaType]} ». Cette confirmation ne permet pas
                          de signer pour une autre personne.
                        </p>
                        {signatureAvailable === false && <p>Enregistrez une signature pour pouvoir signer.</p>}
                        {signatureAvailable === true && !signatureDataUrl && <p>Votre signature enregistrée sera copiée sur ce bon.</p>}
                        <label>
                          Signature personnelle (image, 2 Mo maximum)
                          <input accept="image/*" type="file" onChange={handleSignatureFile} />
                        </label>
                        {signatureDataUrl && <img className="cash-signature-preview" alt="Aperçu de votre signature" src={signatureDataUrl} />}
                        <label>
                          Mot de passe pour confirmer votre identité
                          <input
                            autoComplete="current-password"
                            required
                            type="password"
                            value={actionForm.password}
                            onChange={(event) => setActionForm((current) => ({
                              ...current,
                              password: event.target.value,
                            }))}
                          />
                        </label>
                      </>
                    ) : actionForm.action === 'accounting' ? (
                      <>
                        <label>
                          Montant définitif (FCFA)
                          <input
                            min="1"
                            onChange={(event) => setActionForm((current) => ({ ...current, finalAmount: event.target.value }))}
                            required
                            step="1"
                            type="number"
                            value={actionForm.finalAmount}
                          />
                        </label>
                        <label>
                          Motif ou commentaire (facultatif)
                          <textarea
                            onChange={(event) => setActionForm((current) => ({ ...current, reason: event.target.value }))}
                            rows="2"
                            value={actionForm.reason}
                          />
                        </label>
                      </>
                    ) : (
                      <label>
                        {actionForm.action === 'reject'
                          ? 'Motif du rejet'
                          : actionForm.action === 'issue-voucher'
                            ? 'Motif du bon'
                            : 'Motif de l’annulation'}
                        <textarea
                          minLength={1}
                          onChange={(event) => setActionForm((current) => ({ ...current, reason: event.target.value }))}
                          required
                          rows="2"
                          value={actionForm.reason}
                        />
                      </label>
                    )}
                    {actionError && <p className="requests-action-error" role="alert">{actionError}</p>}
                    <div className="cash-request-form-actions">
                      <button disabled={isSavingAction} type="submit">
                        {isSavingAction ? 'Enregistrement…' : 'Confirmer'}
                      </button>
                      <button disabled={isSavingAction} type="button" onClick={() => setActionForm(null)}>
                        Retour
                      </button>
                    </div>
                  </form>
                )}
                {isActionFormOpen && (actionForm.action === 'submit' || actionForm.action === 'approve') && (
                  <form className="cash-request-action-form" ref={actionFormRef} onSubmit={(event) => handleActionSubmit(event, request)}>
                    <p>
                      {actionForm.action === 'submit'
                        ? 'La demande sera transmise à vos responsables N+1 et N+2.'
                        : 'Votre décision validera directement la demande et sera enregistrée dans le suivi.'}
                    </p>
                    {actionError && <p className="requests-action-error" role="alert">{actionError}</p>}
                    <div className="cash-request-form-actions">
                      <button disabled={isSavingAction} type="submit">
                        {isSavingAction ? 'Enregistrement…' : 'Confirmer'}
                      </button>
                      <button disabled={isSavingAction} type="button" onClick={() => setActionForm(null)}>
                        Retour
                      </button>
                    </div>
                  </form>
                )}
              </article>
            )
          })}
        </div>
      ) : visibleRequests.length > 0 && !selectedVoucher ? (
        <div className="requests-feedback" role="status">Aucun élément dans cette catégorie.</div>
      ) : null}
    </section>
  )
}

export default CashRequestsPage
