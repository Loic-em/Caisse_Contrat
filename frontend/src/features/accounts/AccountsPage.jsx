import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  CloseOutlined,
  CloudUploadOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  FileProtectOutlined,
  PlusOutlined,
  ReloadOutlined,
  SaveOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { Tooltip } from 'antd'
import {
  archiveAccount,
  createAccount,
  getAccounts,
  getEmployeeDirectory,
  setAccountActive,
  updateAccount,
} from './accountsApi'
import {
  archiveContract,
  createContract,
  getEmployeeContracts,
  getContractSupervisors,
  updateContract,
} from '../contracts/contractsApi'
import './AccountsPage.css'

const DEPARTMENTS = ['DEV', 'RH', 'Chef de projet', 'Comptabilité']
const DEPARTMENT_CODES = {
  DEV: 'D',
  RH: 'R',
  'CHEF DE PROJET': 'P',
  COMPTABILITÉ: 'C',
  COMPTABILITE: 'C',
}
const ROLE_LABELS = {
  RESPONSABLE: 'Responsable',
  ADMINISTRATEUR: 'Administrateur',
  DIRECTEUR_GENERAL: 'Direction générale',
  COMPTABLE: 'Comptable',
  ADJOINT_COMPTABLE: 'Adjoint comptable',
}
const STATUS_LABELS = {
  PENDING: 'À activer',
  ACTIVE: 'Actif',
  REJECTED: 'Refusé',
  DISABLED: 'Suspendu',
  ARCHIVED: 'Archivé',
}
const CONTRACT_LABELS = { STAGE: 'Stage', CDD: 'CDD', CDI: 'CDI' }
const CONTRACT_STATUS_LABELS = {
  BROUILLON: 'Brouillon',
  ACTIF: 'Actif',
  A_RENOUVELER: 'À renouveler',
  TERMINE: 'Terminé',
  ROMPU: 'Rompu',
}
const DIRECTORY_TABS = [
  { id: 'ACTIVE', label: 'Employés actifs' },
  { id: 'SUSPENDED', label: 'Employés suspendus' },
  { id: 'ARCHIVED', label: 'Employés archivés' },
]
const PROFESSIONAL_EMAIL_PATTERN = /^[^\s@]+@diginfactory\.com$/i

const EMPTY_ACCOUNT_FORM = {
  employeeId: '',
  firstName: '',
  lastName: '',
  email: '',
  department: 'DEV',
  jobTitle: '',
  role: '',
  managerN1Id: '',
  managerN2Id: '',
  photoDataUrl: '',
}

function emptyContractForm(employee) {
  return {
    employeeId: employee.id,
    type: 'CDD',
    startDate: '',
    endDate: '',
    jobTitle: employee.jobTitle || '',
    department: employee.department || '',
    probationPeriod: '',
    workplace: '',
    supervisorId: employee.managerN1Id || '',
    internalNotes: '',
    baseSalaryAmount: '',
    monthlyBonusAmount: '',
    bonusDetails: '',
    otherBenefits: '',
  }
}

function formatRole(account) {
  return ROLE_LABELS[account.role] || (account.hasDualProfile ? 'Responsable / Employé' : 'Employé')
}

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('fr-FR').format(date)
}

function departmentCode(department) {
  const normalized = department?.trim().toLocaleUpperCase('fr-FR') || ''
  const mappedCode = DEPARTMENT_CODES[normalized]
  if (mappedCode) return mappedCode
  return normalized.normalize('NFD').replace(/\p{M}/gu, '').match(/[A-Z]/)?.[0] || ''
}

function initials(account) {
  return `${account.firstName?.[0] || ''}${account.lastName?.[0] || ''}`.toLocaleUpperCase('fr-FR')
}

function OrgTreeNode({ account, childrenById, isUnlinked = false, ancestorIds = [] }) {
  const nextAncestorIds = [...ancestorIds, account.id]
  const children = (childrenById.get(account.id) || [])
    .filter((child) => !nextAncestorIds.includes(child.id))
  const badge = account.role === 'DIRECTEUR_GENERAL'
    ? 'Direction générale'
    : account.role === 'ADMINISTRATEUR'
      ? 'Administration'
      : account.hasDualProfile
        ? 'Responsable N+1/N+2'
        : formatRole(account)

  return (
    <li className="org-tree-item">
      <article className={`org-node${account.role === 'DIRECTEUR_GENERAL' ? ' is-root' : ''}${isUnlinked ? ' is-unlinked' : ''}`}>
        <div className="org-node-labels">
          <span className="org-node-badge">{badge}</span>
          {isUnlinked && <span className="org-node-warning">Rattachement à vérifier</span>}
        </div>
        <div className="org-node-person">
          <span className="org-node-avatar" aria-hidden="true">{initials(account)}</span>
          <div className="org-node-identity">
            <strong>{account.firstName} {account.lastName}</strong>
            <small>{account.jobTitle || formatRole(account)}</small>
          </div>
        </div>
        <span className="org-node-department">{account.department}</span>
        {account.managerN1Name && <small><b>N+1</b> {account.managerN1Name}</small>}
        {account.managerN2Name && <small><b>N+2</b> {account.managerN2Name}</small>}
      </article>
      {children.length > 0 && (
        <ul className="org-tree-children">
          {children.map((child) => (
            <OrgTreeNode
              key={child.id}
              account={child}
              childrenById={childrenById}
              ancestorIds={nextAncestorIds}
            />
          ))}
        </ul>
      )}
    </li>
  )
}

function IconAction({ title, icon: Icon, onClick, danger = false, disabled = false }) {
  return (
    <Tooltip title={title}>
      <button
        aria-label={title}
        className={`employee-icon-button${danger ? ' is-danger' : ''}`}
        disabled={disabled}
        onClick={onClick}
        type="button"
      >
        <Icon aria-hidden="true" />
      </button>
    </Tooltip>
  )
}

function AccountsPage({ currentUser }) {
  const isAdmin = currentUser?.role === 'ADMINISTRATEUR'
  const isAccountant = currentUser?.role === 'COMPTABLE'
  const canOpenDirectory = isAdmin || isAccountant
  const [accounts, setAccounts] = useState([])
  const [employees, setEmployees] = useState([])
  const [activeTab, setActiveTab] = useState('ACTIVE')
  const [view, setView] = useState(canOpenDirectory ? 'employees' : 'organization')
  const [search, setSearch] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('')
  const [contractFilter, setContractFilter] = useState('')
  const [createdFrom, setCreatedFrom] = useState('')
  const [createdTo, setCreatedTo] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [drawer, setDrawer] = useState(null)
  const [accountForm, setAccountForm] = useState(EMPTY_ACCOUNT_FORM)
  const [photoPreview, setPhotoPreview] = useState('')
  const [isPhotoDragging, setIsPhotoDragging] = useState(false)
  const [accountContracts, setAccountContracts] = useState([])
  const [contractSupervisors, setContractSupervisors] = useState([])
  const [contractForm, setContractForm] = useState(null)

  async function loadPage() {
    try {
      const [loadedAccounts, loadedEmployees] = await Promise.all([
        getAccounts(),
        canOpenDirectory ? getEmployeeDirectory() : Promise.resolve([]),
      ])
      setAccounts(loadedAccounts)
      setEmployees(loadedEmployees)
      setError('')
    } catch (loadError) {
      setError(loadError.message)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    let isMounted = true
    Promise.all([
      getAccounts(),
      canOpenDirectory ? getEmployeeDirectory() : Promise.resolve([]),
    ])
      .then(([loadedAccounts, loadedEmployees]) => {
        if (!isMounted) return
        setAccounts(loadedAccounts)
        setEmployees(loadedEmployees)
        setError('')
      })
      .catch((loadError) => {
        if (isMounted) setError(loadError.message)
      })
      .finally(() => {
        if (isMounted) setIsLoading(false)
      })
    return () => { isMounted = false }
  }, [canOpenDirectory])

  useEffect(() => {
    if (!drawer) return undefined

    function handleEscape(event) {
      if (event.key === 'Escape' && !isSaving) closeDrawer()
    }

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleEscape)
    }
  }, [drawer, isSaving])

  const managerOptions = useMemo(
    () => accounts.filter((account) => (
      account.status === 'ACTIVE'
      && account.role !== 'ADMINISTRATEUR'
      && account.id !== drawer?.account?.id
    )),
    [accounts, drawer?.account?.id],
  )
  const departmentOptions = useMemo(
    () => [...new Set([
      ...DEPARTMENTS,
      ...employees.map((employee) => employee.department?.trim()).filter(Boolean),
    ])].sort((left, right) => left.localeCompare(right, 'fr')),
    [employees],
  )
  const selectedManagerN1 = managerOptions.find((account) => account.id === accountForm.managerN1Id) || null
  const isDirectorRole = accountForm.role === 'DIRECTEUR_GENERAL'
  const isAdministratorRole = accountForm.role === 'ADMINISTRATEUR'
  const hasHierarchy = !isDirectorRole && !isAdministratorRole
  const requiresN2 = hasHierarchy
    && Boolean(selectedManagerN1)
    && selectedManagerN1.role !== 'DIRECTEUR_GENERAL'
  const managerN2Options = selectedManagerN1 && requiresN2
    ? managerOptions.filter((account) => account.id === selectedManagerN1.managerN1Id)
    : []

  const hierarchyTree = useMemo(() => {
    const activeMembers = accounts
      .filter((account) => account.status === 'ACTIVE')
      .sort((left, right) => `${left.lastName} ${left.firstName}`.localeCompare(
        `${right.lastName} ${right.firstName}`,
        'fr',
      ))
    const activeIds = new Set(activeMembers.map((account) => account.id))
    const childrenById = new Map()
    const roots = []

    activeMembers.forEach((account) => {
      const parentId = account.managerN1Id
      if (parentId && activeIds.has(parentId) && parentId !== account.id) {
        const children = childrenById.get(parentId) || []
        children.push(account)
        childrenById.set(parentId, children)
      } else {
        roots.push(account)
      }
    })

    const visibleIds = new Set()
    function markVisible(account, ancestors = new Set()) {
      if (visibleIds.has(account.id) || ancestors.has(account.id)) return
      visibleIds.add(account.id)
      const nextAncestors = new Set(ancestors)
      nextAncestors.add(account.id)
      const children = childrenById.get(account.id) || []
      children.forEach((child) => markVisible(child, nextAncestors))
    }
    roots.forEach((root) => markVisible(root))

    return {
      roots,
      childrenById,
      unlinked: activeMembers.filter((account) => !visibleIds.has(account.id)),
      unassignedIds: new Set(activeMembers
        .filter((account) => account.role !== 'DIRECTEUR_GENERAL'
          && account.role !== 'ADMINISTRATEUR'
          && (!account.managerN1Id
            || !activeIds.has(account.managerN1Id)
            || account.managerN1Id === account.id))
        .map((account) => account.id)),
      activeCount: activeMembers.length,
    }
  }, [accounts])

  const visibleEmployees = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('fr-FR')
    return employees.filter((employee) => {
      const statusMatches = activeTab === 'ACTIVE'
        ? employee.status === 'ACTIVE'
        : activeTab === 'SUSPENDED'
          ? ['DISABLED', 'PENDING', 'REJECTED'].includes(employee.status)
          : employee.status === 'ARCHIVED'
      if (!statusMatches) return false
      if (departmentFilter && employee.department !== departmentFilter) return false
      if (contractFilter && employee.contractType !== contractFilter) return false
      if (createdFrom && employee.createdAt?.slice(0, 10) < createdFrom) return false
      if (createdTo && employee.createdAt?.slice(0, 10) > createdTo) return false
      if (!query) return true
      return [
        employee.employeeId,
        employee.firstName,
        employee.lastName,
        employee.email,
        employee.department,
        employee.jobTitle,
      ].some((value) => String(value || '').toLocaleLowerCase('fr-FR').includes(query))
    }).sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt))
  }, [employees, activeTab, departmentFilter, contractFilter, createdFrom, createdTo, search])

  function updateAccountField(field, value) {
    setAccountForm((current) => {
      if (field === 'role' && ['DIRECTEUR_GENERAL', 'ADMINISTRATEUR'].includes(value)) {
        return { ...current, role: value, managerN1Id: '', managerN2Id: '' }
      }
      if (field === 'managerN1Id') {
        const manager = managerOptions.find((option) => option.id === value)
        return {
          ...current,
          managerN1Id: value,
          managerN2Id: manager?.role === 'DIRECTEUR_GENERAL' ? '' : manager?.managerN1Id || '',
        }
      }
      return { ...current, [field]: value }
    })
  }

  function openCreateDrawer() {
    setError('')
    setSuccess('')
    setAccountForm(EMPTY_ACCOUNT_FORM)
    setPhotoPreview('')
    setIsPhotoDragging(false)
    setDrawer({ mode: 'account-form', account: null })
  }

  function openEditDrawer(employee) {
    setError('')
    setSuccess('')
    const account = accounts.find((item) => item.id === employee.id)
    if (!account) {
      setError('Les informations hiérarchiques du compte ne sont pas disponibles.')
      return
    }
    setAccountForm({
      employeeId: account.employeeId,
      firstName: account.firstName,
      lastName: account.lastName,
      email: account.email,
      department: account.department,
      jobTitle: account.jobTitle,
      role: account.role || '',
      managerN1Id: account.managerN1Id || '',
      managerN2Id: account.managerN2Id || '',
      photoDataUrl: '',
    })
    setPhotoPreview(employee.hasPhoto ? `/api/accounts/${employee.id}/photo` : '')
    setDrawer({ mode: 'account-form', account: employee })
  }

  async function openEmployeeDrawer(employee) {
    setError('')
    setAccountContracts([])
    setDrawer({ mode: 'employee', account: employee })
    if (!isAccountant) return
    try {
      const [loadedContracts, loadedSupervisors] = await Promise.all([
        getEmployeeContracts(employee.id),
        getContractSupervisors(),
      ])
      setAccountContracts(loadedContracts)
      setContractSupervisors(loadedSupervisors)
    } catch (loadError) {
      setError(loadError.message)
    }
  }

  function closeDrawer() {
    setDrawer(null)
    setContractForm(null)
    setPhotoPreview('')
    setIsPhotoDragging(false)
    setError('')
  }

  function handlePhotoFile(file, input) {
    if (!file) return
    if (!['image/jpeg', 'image/png'].includes(file.type) || file.size > 3 * 1024 * 1024) {
      setError('Choisissez une photo JPEG ou PNG de 3 Mo maximum.')
      if (input) input.value = ''
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAccountForm((current) => ({ ...current, photoDataUrl: reader.result }))
        setPhotoPreview(reader.result)
        setError('')
      }
    }
    reader.onerror = () => setError('Impossible de lire la photo sélectionnée.')
    reader.readAsDataURL(file)
  }

  function handlePhotoChange(event) {
    handlePhotoFile(event.target.files?.[0], event.target)
  }

  function handlePhotoDrop(event) {
    event.preventDefault()
    setIsPhotoDragging(false)
    handlePhotoFile(event.dataTransfer.files?.[0])
  }

  async function submitAccount(event) {
    event.preventDefault()
    setError('')
    setSuccess('')
    const email = accountForm.email.trim()
    if (!PROFESSIONAL_EMAIL_PATTERN.test(email)) {
      setError('Saisissez une adresse e-mail professionnelle se terminant par @diginfactory.com.')
      return
    }

    setIsSaving(true)
    const payload = {
      ...accountForm,
      email,
      employeeId: drawer.account ? accountForm.employeeId : '',
      role: accountForm.role || null,
      managerN1Id: hasHierarchy ? accountForm.managerN1Id || null : null,
      managerN2Id: requiresN2 ? accountForm.managerN2Id || null : null,
      password: null,
    }
    try {
      if (drawer.account) {
        await updateAccount(drawer.account.id, payload)
        const resentInvitation = drawer.account.status === 'PENDING'
          && drawer.account.email.toLocaleLowerCase('fr-FR') !== accountForm.email.trim().toLocaleLowerCase('fr-FR')
        setSuccess(resentInvitation
          ? 'Les informations ont été mises à jour et une nouvelle invitation a été envoyée.'
          : 'Les informations de l’employé ont été mises à jour.')
      } else {
        await createAccount(payload)
        setSuccess('Compte créé. Le matricule et le lien d’activation ont été envoyés à l’employé.')
      }
      closeDrawer()
      await loadPage()
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setIsSaving(false)
    }
  }

  async function handleArchiveAccount(employee) {
    if (!window.confirm(`Archiver le compte de ${employee.firstName} ${employee.lastName} ? L’historique et les demandes seront conservés.`)) return
    setError('')
    setSuccess('')
    try {
      await archiveAccount(employee.id)
      setSuccess('Compte archivé. Son historique est conservé.')
      await loadPage()
    } catch (archiveError) {
      setError(archiveError.message)
    }
  }

  async function handleReactivate(employee) {
    try {
      const restored = await setAccountActive(employee.id, true)
      setSuccess(restored.status === 'PENDING'
        ? 'Compte restauré. Une nouvelle invitation d’activation a été envoyée.'
        : 'Compte réactivé.')
      await loadPage()
    } catch (reactivationError) {
      setError(reactivationError.message)
    }
  }

  function beginCreateContract(employee) {
    setContractForm({
      id: null,
      values: emptyContractForm(employee),
    })
    setDrawer((current) => ({ ...current, mode: 'contract-form' }))
  }

  function beginEditContract(employee, contract) {
    setContractForm({
      id: contract.id,
      values: {
        employeeId: contract.employeeId,
        type: contract.type,
        startDate: contract.startDate,
        endDate: contract.endDate || '',
        jobTitle: contract.jobTitle,
        department: contract.department,
        probationPeriod: contract.probationPeriod || '',
        workplace: contract.workplace || '',
        supervisorId: contract.supervisorId,
        internalNotes: contract.internalNotes || '',
        baseSalaryAmount: contract.baseSalaryAmount?.toString() || '',
        monthlyBonusAmount: contract.monthlyBonusAmount?.toString() || '',
        bonusDetails: contract.bonusDetails || '',
        otherBenefits: contract.otherBenefits || '',
      },
    })
    setDrawer((current) => ({ ...current, mode: 'contract-form' }))
  }

  async function submitContract(event) {
    event.preventDefault()
    if (!drawer?.account || !contractForm) return
    setIsSaving(true)
    setError('')
    const values = contractForm.values
    const payload = {
      ...values,
      endDate: values.type === 'CDI' ? null : values.endDate || null,
      baseSalaryAmount: values.baseSalaryAmount === '' ? null : Number(values.baseSalaryAmount),
      monthlyBonusAmount: values.monthlyBonusAmount === '' ? null : Number(values.monthlyBonusAmount),
    }
    try {
      if (contractForm.id) {
        await updateContract(contractForm.id, payload)
        setSuccess('Contrat mis à jour.')
      } else {
        await createContract(payload)
        setSuccess('Contrat créé en brouillon.')
      }
      setAccountContracts(await getEmployeeContracts(drawer.account.id))
      await loadPage()
      setContractForm(null)
      setDrawer((current) => ({ ...current, mode: 'employee' }))
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setIsSaving(false)
    }
  }

  async function handleArchiveContract(contract) {
    if (!window.confirm(`Archiver le contrat ${CONTRACT_LABELS[contract.type]} de ${contract.employeeName} ? Le contrat et ses documents seront conservés dans l’historique.`)) return
    setError('')
    try {
      await archiveContract(contract.id)
      setAccountContracts(await getEmployeeContracts(drawer.account.id))
      await loadPage()
      setSuccess('Contrat archivé et historique conservé.')
    } catch (archiveError) {
      setError(archiveError.message)
    }
  }

  const activeCount = employees.filter((employee) => employee.status === 'ACTIVE').length
  const contractCount = employees.filter((employee) => employee.contractType).length
  const suspendedCount = employees.filter((employee) => ['DISABLED', 'PENDING', 'REJECTED'].includes(employee.status)).length
  const archivedCount = employees.filter((employee) => employee.status === 'ARCHIVED').length

  return (
    <section className="content-page employee-directory-page">
      <header className="employee-directory-heading">
        <div>
          <p className="eyebrow">RESSOURCES HUMAINES</p>
          <h1>{canOpenDirectory ? 'Gestion des employés' : 'Équipe & organigramme'}</h1>
          <p>{canOpenDirectory
            ? 'Retrouvez les informations de l’équipe, ses rattachements et son statut.'
            : 'Consultez les rattachements hiérarchiques des comptes actifs.'}</p>
        </div>
        {isAdmin && view === 'employees' && (
          <Tooltip title="Créer un compte">
            <button
              aria-label="Créer un compte"
              className="employee-add-button"
              onClick={openCreateDrawer}
              type="button"
            >
              <PlusOutlined aria-hidden="true" />
            </button>
          </Tooltip>
        )}
      </header>

      {error && <p className="accounts-message is-error" role="alert">{error}</p>}
      {success && <p className="accounts-message is-success" role="status">{success}</p>}

      {canOpenDirectory && (
        <div className="employee-directory-tabs" role="tablist" aria-label="Section employés">
          <button
            aria-selected={view === 'employees'}
            onClick={() => setView('employees')}
            role="tab"
            type="button"
          >
            <TeamOutlined aria-hidden="true" /> Employés
          </button>
          <button
            aria-selected={view === 'organization'}
            onClick={() => setView('organization')}
            role="tab"
            type="button"
          >
            Organigramme
          </button>
        </div>
      )}

      {view === 'employees' && canOpenDirectory ? (
        <>
          <section className="employee-summary-grid" aria-label="Résumé des employés">
            <article><span>Total employés</span><strong>{employees.length}</strong><small>Comptes non administrateurs</small></article>
            <article><span>Employés actifs</span><strong>{activeCount}</strong><small>Accès actif à l’application</small></article>
            <article><span>Contrats renseignés</span><strong>{contractCount}</strong><small>Type du contrat récent</small></article>
            <article><span>À activer / suspendus</span><strong>{suspendedCount + archivedCount}</strong><small>Accès non actif ou archivé</small></article>
          </section>

          <section className="accounts-panel employee-directory-panel">
            <header className="employee-panel-heading">
              <div>
                <h2>Liste des employés enregistrés</h2>
                <p>La date correspond à la création du compte. Les contrats restent réservés à la comptabilité.</p>
              </div>
              <button
                className="employee-refresh-button"
                disabled={isLoading}
                onClick={loadPage}
                type="button"
              >
                <ReloadOutlined aria-hidden="true" /> Actualiser
              </button>
            </header>

            <div className="employee-filters">
              <label className="employee-search">
                <span className="sr-only">Rechercher un employé</span>
                <UserOutlined aria-hidden="true" />
                <input
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Rechercher un nom, matricule ou e-mail"
                  type="search"
                  value={search}
                />
              </label>
              <label>
                <span className="sr-only">Filtrer par département</span>
                <select value={departmentFilter} onChange={(event) => setDepartmentFilter(event.target.value)}>
                  <option value="">Tous les services</option>
                  {departmentOptions.map((department) => <option key={department}>{department}</option>)}
                </select>
              </label>
              <label>
                <span className="sr-only">Filtrer par type de contrat</span>
                <select value={contractFilter} onChange={(event) => setContractFilter(event.target.value)}>
                  <option value="">Tous les types</option>
                  {Object.entries(CONTRACT_LABELS).map(([type, label]) => <option key={type} value={type}>{label}</option>)}
                </select>
              </label>
              <label className="employee-date-filter">
                <span className="sr-only">Créé à partir du</span>
                <input aria-label="Date de création à partir du" type="date" value={createdFrom} onChange={(event) => setCreatedFrom(event.target.value)} />
                <span aria-hidden="true">—</span>
                <input aria-label="Date de création jusqu’au" type="date" value={createdTo} onChange={(event) => setCreatedTo(event.target.value)} />
              </label>
            </div>

            <div className="employee-status-tabs" role="tablist" aria-label="Filtrer par état">
              {DIRECTORY_TABS.map((tab) => (
                <button
                  aria-selected={activeTab === tab.id}
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  role="tab"
                  type="button"
                >
                  {tab.label}
                  <span>{tab.id === 'ACTIVE' ? activeCount : tab.id === 'ARCHIVED' ? archivedCount : suspendedCount}</span>
                </button>
              ))}
            </div>

            {isLoading ? (
              <p className="accounts-empty">Chargement des employés…</p>
            ) : visibleEmployees.length === 0 ? (
              <p className="accounts-empty">Aucun employé ne correspond à ces critères.</p>
            ) : (
              <div className="employee-table-scroll">
                <table className="employee-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Matricule</th>
                      <th>Nom</th>
                      <th>Prénom(s)</th>
                      <th>Service</th>
                      <th>Type</th>
                      <th>Statut</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleEmployees.map((employee) => (
                      <tr key={employee.id}>
                        <td>{formatDate(employee.createdAt)}</td>
                        <td><strong className="employee-id">{employee.employeeId}</strong></td>
                        <td>{employee.lastName}</td>
                        <td>{employee.firstName}</td>
                        <td>{employee.department}</td>
                        <td>{CONTRACT_LABELS[employee.contractType] || '—'}</td>
                        <td><span className={`employee-status-pill is-${employee.status.toLocaleLowerCase('fr-FR')}`}>{STATUS_LABELS[employee.status] || employee.status}</span></td>
                        <td>
                          <div className="employee-row-actions">
                            <IconAction title="Consulter" icon={EyeOutlined} onClick={() => openEmployeeDrawer(employee)} />
                            {isAdmin && (
                              <>
                                <IconAction title="Modifier" icon={EditOutlined} onClick={() => openEditDrawer(employee)} />
                                {employee.status === 'ARCHIVED' || employee.status === 'DISABLED'
                                  ? <IconAction title="Réactiver" icon={CheckCircleOutlined} onClick={() => handleReactivate(employee)} />
                                  : <IconAction title="Supprimer" icon={DeleteOutlined} danger onClick={() => handleArchiveAccount(employee)} />}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : (
        <section className="accounts-panel org-tree-panel" aria-label="Arbre hiérarchique">
          <div className="accounts-panel-heading">
            <h2>Arbre hiérarchique de l’entreprise</h2>
            <p>Les rattachements sont calculés depuis les liens N+1/N+2 enregistrés, sans classement figé par service.</p>
          </div>
          {isLoading ? (
            <p className="accounts-empty">Chargement de l’organigramme…</p>
          ) : hierarchyTree.activeCount === 0 ? (
            <p className="accounts-empty">Aucun compte actif à afficher dans l’organigramme.</p>
          ) : (
            <div className="org-tree-container">
              <ul className="org-tree" aria-label="Comptes actifs classés par responsable N+1">
                {hierarchyTree.roots.map((account) => (
                  <OrgTreeNode
                    key={account.id}
                    account={account}
                    childrenById={hierarchyTree.childrenById}
                    isUnlinked={hierarchyTree.unassignedIds.has(account.id)}
                  />
                ))}
              </ul>
              {hierarchyTree.unlinked.length > 0 && (
                <section className="org-tree-unlinked" aria-labelledby="org-tree-unlinked-title">
                  <h3 id="org-tree-unlinked-title">Rattachements cycliques ou à vérifier</h3>
                  <p>Ces comptes ne peuvent pas être placés dans l’arbre. Vérifiez leurs liens N+1/N+2 depuis la gestion des comptes.</p>
                  <ul className="org-tree org-tree-orphans">
                    {hierarchyTree.unlinked.map((account) => (
                      <OrgTreeNode key={account.id} account={account} childrenById={new Map()} isUnlinked />
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
        </section>
      )}

      {drawer && createPortal(
        <div className="employee-drawer-backdrop" role="presentation">
          <aside className="employee-drawer" role="dialog" aria-modal="true" aria-labelledby="employee-drawer-title">
            <header className="employee-drawer-header">
              <div>
                <p className="eyebrow">{drawer.mode.startsWith('contract') ? 'CONTRAT DE TRAVAIL' : 'DOSSIER EMPLOYÉ'}</p>
                <h2 id="employee-drawer-title">
                  {drawer.mode === 'account-form'
                    ? drawer.account ? 'Modifier l’employé' : 'Créer un compte'
                    : drawer.mode === 'contract-form'
                      ? contractForm?.id ? 'Modifier le contrat' : 'Créer un contrat'
                      : drawer.mode === 'contract'
                        ? `Contrat ${CONTRACT_LABELS[drawer.contract.type]}`
                        : drawer.mode === 'employee'
                          ? `${drawer.account.firstName} ${drawer.account.lastName}`
                          : 'Informations du contrat'}
                </h2>
              </div>
              <button
                aria-label="Fermer le panneau"
                className="employee-drawer-close"
                disabled={isSaving}
                onClick={closeDrawer}
                type="button"
              >
                <CloseOutlined aria-hidden="true" />
              </button>
            </header>

            {drawer.mode === 'account-form' && (
              <form className="employee-drawer-body employee-account-form" onSubmit={submitAccount}>
                <section className="employee-form-section">
                  <h3><span><EditOutlined aria-hidden="true" /></span> Saisir des informations</h3>
                  {error && <p className="accounts-message is-error" role="alert">{error}</p>}
                  <div className="employee-form-grid">
                    <label>
                      Nom <b>*</b>
                      <input autoComplete="family-name" maxLength={120} required value={accountForm.lastName} onChange={(event) => updateAccountField('lastName', event.target.value)} />
                    </label>
                    <label>
                      Prénom(s) <b>*</b>
                      <input autoComplete="given-name" maxLength={120} required value={accountForm.firstName} onChange={(event) => updateAccountField('firstName', event.target.value)} />
                    </label>
                    <label>
                      E-mail professionnel <b>*</b>
                      <input
                        autoComplete="email"
                        autoCapitalize="none"
                        maxLength={320}
                        placeholder="nom@diginfactory.com"
                        required
                        spellCheck={false}
                        type="email"
                        value={accountForm.email}
                        onChange={(event) => updateAccountField('email', event.target.value)}
                      />
                      <small>Format attendu : nom@diginfactory.com</small>
                    </label>
                    <label>
                      Matricule
                      <input disabled value={drawer.account ? accountForm.employeeId : `DIGIN···${departmentCode(accountForm.department) || '?'}`} />
                      <small>{drawer.account ? 'Attribué automatiquement, non modifiable.' : `Numéro global attribué à la création · code département ${departmentCode(accountForm.department) || 'à définir'}.`}</small>
                    </label>
                    <label>
                      Département <b>*</b>
                      <select required value={accountForm.department} onChange={(event) => updateAccountField('department', event.target.value)}>
                        {departmentOptions.map((department) => <option key={department}>{department}</option>)}
                      </select>
                    </label>
                    <label>
                      Fonction <b>*</b>
                      <input maxLength={160} required value={accountForm.jobTitle} onChange={(event) => updateAccountField('jobTitle', event.target.value)} />
                    </label>
                    <label>
                      Rôle d’accès
                      <select value={accountForm.role} onChange={(event) => updateAccountField('role', event.target.value)}>
                        <option value="">Employé</option>
                        <option value="DIRECTEUR_GENERAL">Direction générale</option>
                        <option value="COMPTABLE">Comptable</option>
                        <option value="ADJOINT_COMPTABLE">Adjoint comptable</option>
                        <option value="ADMINISTRATEUR">Administrateur</option>
                      </select>
                    </label>
                    {hasHierarchy && (
                      <label>
                        Responsable N+1 <b>*</b>
                        <select required value={accountForm.managerN1Id} onChange={(event) => updateAccountField('managerN1Id', event.target.value)}>
                          <option value="">Choisir un responsable</option>
                          {managerOptions.map((manager) => (
                            <option key={manager.id} value={manager.id}>
                              {manager.firstName} {manager.lastName} · {manager.department}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    {requiresN2 && (
                      <label>
                        Responsable N+2 <b>*</b>
                        <select required value={accountForm.managerN2Id} onChange={(event) => updateAccountField('managerN2Id', event.target.value)}>
                          <option value="">Choisir un responsable</option>
                          {managerN2Options.map((manager) => (
                            <option key={manager.id} value={manager.id}>
                              {manager.firstName} {manager.lastName} · {manager.department}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>
                </section>

                <label className="employee-photo-upload">
                  <span>Photo {drawer.account ? '(facultative)' : <b>*</b>}</span>
                  <input accept="image/jpeg,image/png" onChange={handlePhotoChange} type="file" />
                  <span
                    className={`employee-photo-dropzone${isPhotoDragging ? ' is-dragging' : ''}`}
                    onDragEnter={(event) => { event.preventDefault(); setIsPhotoDragging(true) }}
                    onDragLeave={() => setIsPhotoDragging(false)}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={handlePhotoDrop}
                  >
                    {photoPreview
                      ? <img alt="Aperçu de la photo de l’employé" src={photoPreview} />
                      : <CloudUploadOutlined aria-hidden="true" />}
                    <strong>{photoPreview ? 'Photo sélectionnée' : 'Glissez une photo ou parcourez vos fichiers'}</strong>
                    <small>JPEG ou PNG · 3 Mo maximum</small>
                  </span>
                </label>

                <footer className="employee-drawer-footer">
                  <p>{drawer.account
                    ? 'La modification ne change pas le mot de passe de l’employé.'
                    : 'Un courriel d’activation à usage unique sera envoyé à cette adresse.'}</p>
                  <button className="employee-primary-button" disabled={isSaving} type="submit">
                    <SaveOutlined aria-hidden="true" />
                    {isSaving ? 'Enregistrement…' : drawer.account ? 'Enregistrer' : 'Créer le compte'}
                  </button>
                </footer>
              </form>
            )}

            {drawer.mode === 'employee' && (
              <div className="employee-drawer-body employee-detail-body">
                {error && <p className="accounts-message is-error" role="alert">{error}</p>}
                <section className="employee-profile-card">
                  {drawer.account.hasPhoto
                    ? <img alt="" src={`/api/accounts/${drawer.account.id}/photo`} />
                    : <span className="employee-profile-placeholder">{initials(drawer.account)}</span>}
                  <div>
                    <h3>{drawer.account.firstName} {drawer.account.lastName}</h3>
                    <p>{drawer.account.jobTitle} · {drawer.account.department}</p>
                    <span className={`employee-status-pill is-${drawer.account.status.toLocaleLowerCase('fr-FR')}`}>
                      {STATUS_LABELS[drawer.account.status] || drawer.account.status}
                    </span>
                  </div>
                </section>
                <dl className="employee-detail-grid">
                  <div><dt>Matricule</dt><dd>{drawer.account.employeeId}</dd></div>
                  <div><dt>E-mail</dt><dd>{drawer.account.email}</dd></div>
                  <div><dt>Rôle</dt><dd>{formatRole(drawer.account)}</dd></div>
                  <div><dt>Service</dt><dd>{drawer.account.department}</dd></div>
                  <div><dt>Date de création</dt><dd>{formatDate(drawer.account.createdAt)}</dd></div>
                  <div><dt>Responsable N+1</dt><dd>{drawer.account.managerN1Name || '—'}</dd></div>
                  <div><dt>Responsable N+2</dt><dd>{drawer.account.managerN2Name || '—'}</dd></div>
                </dl>

                {isAccountant && (
                  <section className="employee-contracts-section">
                    <header>
                      <div><h3>Contrats de travail</h3><p>Consultation et gestion réservées à la comptabilité.</p></div>
                      <button className="employee-primary-button" onClick={() => beginCreateContract(drawer.account)} type="button">
                        <PlusOutlined aria-hidden="true" /> Nouveau contrat
                      </button>
                    </header>
                    {accountContracts.length === 0 ? (
                      <p className="accounts-empty">Aucun contrat actif n’est enregistré pour cet employé.</p>
                    ) : (
                      <ul className="employee-contract-list">
                        {accountContracts.map((contract) => (
                          <li key={contract.id}>
                            <div>
                              <strong>{CONTRACT_LABELS[contract.type]} · {CONTRACT_STATUS_LABELS[contract.status]}</strong>
                              <span>{contract.jobTitle} · {formatDate(contract.startDate)}{contract.endDate ? ` – ${formatDate(contract.endDate)}` : ''}</span>
                            </div>
                            <div className="employee-row-actions">
                              <IconAction title="Consulter" icon={EyeOutlined} onClick={() => setDrawer((current) => ({ ...current, mode: 'contract', contract }))} />
                              <IconAction title="Modifier" icon={EditOutlined} onClick={() => beginEditContract(drawer.account, contract)} />
                              <IconAction title="Supprimer" icon={DeleteOutlined} danger onClick={() => handleArchiveContract(contract)} />
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                )}
              </div>
            )}

            {drawer.mode === 'contract' && (
              <div className="employee-drawer-body employee-contract-detail">
                <button className="employee-back-button" onClick={() => setDrawer((current) => ({ ...current, mode: 'employee' }))} type="button">
                  <ArrowLeftOutlined aria-hidden="true" /> Retour à l’employé
                </button>
                <div className="employee-contract-detail-heading">
                  <FileProtectOutlined aria-hidden="true" />
                  <div><h3>{drawer.contract.employeeName}</h3><p>{CONTRACT_LABELS[drawer.contract.type]} · {CONTRACT_STATUS_LABELS[drawer.contract.status]}</p></div>
                </div>
                <dl className="employee-detail-grid">
                  <div><dt>Fonction</dt><dd>{drawer.contract.jobTitle}</dd></div>
                  <div><dt>Département</dt><dd>{drawer.contract.department}</dd></div>
                  <div><dt>Date de début</dt><dd>{formatDate(drawer.contract.startDate)}</dd></div>
                  <div><dt>Date de fin</dt><dd>{formatDate(drawer.contract.endDate)}</dd></div>
                  <div><dt>Responsable</dt><dd>{drawer.contract.supervisorName}</dd></div>
                  <div><dt>Lieu de travail</dt><dd>{drawer.contract.workplace || '—'}</dd></div>
                  <div><dt>Salaire mensuel</dt><dd>{drawer.contract.baseSalaryAmount == null ? '—' : `${new Intl.NumberFormat('fr-FR').format(Number(drawer.contract.baseSalaryAmount))} FCFA`}</dd></div>
                  <div><dt>Primes mensuelles</dt><dd>{drawer.contract.monthlyBonusAmount == null ? '—' : `${new Intl.NumberFormat('fr-FR').format(Number(drawer.contract.monthlyBonusAmount))} FCFA`}</dd></div>
                  <div><dt>Période d’essai</dt><dd>{drawer.contract.probationPeriod || '—'}</dd></div>
                  <div><dt>Documents signés</dt><dd>{drawer.contract.documentCount}</dd></div>
                  <div className="employee-detail-full"><dt>Détail des primes</dt><dd>{drawer.contract.bonusDetails || '—'}</dd></div>
                  <div className="employee-detail-full"><dt>Autres avantages</dt><dd>{drawer.contract.otherBenefits || '—'}</dd></div>
                  <div className="employee-detail-full"><dt>Notes internes</dt><dd>{drawer.contract.internalNotes || '—'}</dd></div>
                </dl>
                <footer className="employee-drawer-footer">
                  <button className="employee-primary-button" onClick={() => beginEditContract(drawer.account, drawer.contract)} type="button">
                    <EditOutlined aria-hidden="true" /> Modifier le contrat
                  </button>
                </footer>
              </div>
            )}

            {drawer.mode === 'contract-form' && contractForm && (
              <form className="employee-drawer-body employee-contract-form" onSubmit={submitContract}>
                <button className="employee-back-button" onClick={() => { setContractForm(null); setDrawer((current) => ({ ...current, mode: 'employee' })) }} type="button">
                  <ArrowLeftOutlined aria-hidden="true" /> Retour à l’employé
                </button>
                {error && <p className="accounts-message is-error" role="alert">{error}</p>}
                <div className="employee-form-grid">
                  <label>
                    Type de contrat <b>*</b>
                    <select required value={contractForm.values.type} onChange={(event) => setContractForm((current) => ({ ...current, values: { ...current.values, type: event.target.value } }))}>
                      <option value="CDI">CDI</option><option value="CDD">CDD</option><option value="STAGE">Stage</option>
                    </select>
                  </label>
                  <label>
                    Date de début <b>*</b>
                    <input required type="date" value={contractForm.values.startDate} onChange={(event) => setContractForm((current) => ({ ...current, values: { ...current.values, startDate: event.target.value } }))} />
                  </label>
                  {contractForm.values.type !== 'CDI' && (
                    <label>
                      Date de fin <b>*</b>
                      <input required type="date" value={contractForm.values.endDate} onChange={(event) => setContractForm((current) => ({ ...current, values: { ...current.values, endDate: event.target.value } }))} />
                    </label>
                  )}
                  <label>
                    Fonction <b>*</b>
                    <input required maxLength={160} value={contractForm.values.jobTitle} onChange={(event) => setContractForm((current) => ({ ...current, values: { ...current.values, jobTitle: event.target.value } }))} />
                  </label>
                  <label>
                    Département <b>*</b>
                    <input required maxLength={160} value={contractForm.values.department} onChange={(event) => setContractForm((current) => ({ ...current, values: { ...current.values, department: event.target.value } }))} />
                  </label>
                  <label>
                    Responsable <b>*</b>
                    <select required value={contractForm.values.supervisorId} onChange={(event) => setContractForm((current) => ({ ...current, values: { ...current.values, supervisorId: event.target.value } }))}>
                      <option value="">Choisir un responsable</option>
                      {contractSupervisors.map((supervisor) => <option key={supervisor.id} value={supervisor.id}>{supervisor.firstName} {supervisor.lastName}</option>)}
                    </select>
                  </label>
                  <label>
                    Salaire mensuel (FCFA) <b>*</b>
                    <input min="0" required step="1" type="number" value={contractForm.values.baseSalaryAmount} onChange={(event) => setContractForm((current) => ({ ...current, values: { ...current.values, baseSalaryAmount: event.target.value } }))} />
                  </label>
                  <label>
                    Primes mensuelles (FCFA)
                    <input min="0" step="1" type="number" value={contractForm.values.monthlyBonusAmount} onChange={(event) => setContractForm((current) => ({ ...current, values: { ...current.values, monthlyBonusAmount: event.target.value } }))} />
                  </label>
                  <label>
                    Période d’essai
                    <input maxLength={100} value={contractForm.values.probationPeriod} onChange={(event) => setContractForm((current) => ({ ...current, values: { ...current.values, probationPeriod: event.target.value } }))} />
                  </label>
                  <label>
                    Lieu de travail
                    <input maxLength={200} value={contractForm.values.workplace} onChange={(event) => setContractForm((current) => ({ ...current, values: { ...current.values, workplace: event.target.value } }))} />
                  </label>
                  <label className="employee-form-full">
                    Détail des primes
                    <textarea maxLength={2000} rows={2} value={contractForm.values.bonusDetails} onChange={(event) => setContractForm((current) => ({ ...current, values: { ...current.values, bonusDetails: event.target.value } }))} />
                  </label>
                  <label className="employee-form-full">
                    Autres avantages
                    <textarea maxLength={2000} rows={2} value={contractForm.values.otherBenefits} onChange={(event) => setContractForm((current) => ({ ...current, values: { ...current.values, otherBenefits: event.target.value } }))} />
                  </label>
                  <label className="employee-form-full">
                    Notes internes
                    <textarea maxLength={2000} rows={3} value={contractForm.values.internalNotes} onChange={(event) => setContractForm((current) => ({ ...current, values: { ...current.values, internalNotes: event.target.value } }))} />
                  </label>
                </div>
                <footer className="employee-drawer-footer">
                  <p>Les documents signés se déposent après création du brouillon, depuis la page Contrats.</p>
                  <button className="employee-primary-button" disabled={isSaving} type="submit">
                    <SaveOutlined aria-hidden="true" /> {isSaving ? 'Enregistrement…' : 'Enregistrer le contrat'}
                  </button>
                </footer>
              </form>
            )}
          </aside>
        </div>,
        document.body,
      )}
    </section>
  )
}

export default AccountsPage
