const FINANCE_ROLES = ['COMPTABLE', 'ADJOINT_COMPTABLE', 'DIRECTEUR_GENERAL']

export const navigationGroups = [
  {
    label: 'Opérations de caisse',
    items: [
      { id: 'overview', label: 'Accueil', icon: 'overview', access: 'ALL' },
      {
        id: 'validations',
        label: 'Demandes à valider',
        icon: 'validation',
        eyebrow: 'CAISSE',
        description: 'Retrouvez les demandes qui attendent votre validation ou votre traitement.',
        access: 'ALL',
        profiles: ['validator'],
      },
      {
        id: 'demandes',
        label: 'Demandes de caisse',
        icon: 'wallet',
        eyebrow: 'CAISSE',
        description: 'Les demandes de mission et leur circuit de validation seront disponibles ici.',
        access: 'ALL',
        profiles: ['employee', 'comptable', 'directeur_general', 'adjoint_comptable','validator'],
      },
      {
        id: 'bons_caisse',
        label: 'Bons de caisse',
        icon: 'receipt',
        eyebrow: 'CAISSE',
        description: 'Consultez les bons émis, leurs visas et les décaissements.',
        access: 'ALL',
        profiles: ['employee', 'comptable', 'directeur_general', 'adjoint_comptable', 'validator'],
      },
      {
        id: 'justificatifs',
        label: 'Justificatifs de dépenses',
        icon: 'document',
        eyebrow: 'CAISSE',
        description: 'Après la mission, déposez les preuves de dépenses et suivez leur contrôle.',
        access:  'ALL',
        profiles: ['employee', 'comptable', 'directeur_general', 'adjoint_comptable'],
      },
    ],
  },
  {
    label: 'Pilotage',
    items: [
      {
        id: 'dashboard',
        label: 'Tableaux de bord',
        icon: 'chart',
        eyebrow: 'PILOTAGE',
        description: 'Dépenses par période, catégorie, demandeur et statut, avec filtres et export.',
        access: FINANCE_ROLES,
      },
      {
        id: 'journal',
        label: 'Journal des actions',
        icon: 'journal',
        eyebrow: 'PILOTAGE',
        description: 'Registre non modifiable : qui a fait quoi, et quand (validations, visas, décaissements, consultations de contrats).',
        access: ['ADMINISTRATEUR'],
      },
      {
        id: 'journal_comptes',
        label: 'Journal des comptes',
        icon: 'journal',
        eyebrow: 'ADMINISTRATION',
        description: 'Créations, désactivations de comptes et changements de hiérarchie.',
        access: ['ADMINISTRATEUR'],
      },
    ],
  },
  {
    label: 'Ressources humaines',
    items: [
      {
        id: 'contracts',
        label: 'Contrats de travail',
        icon: 'briefcase',
        eyebrow: 'RESSOURCES HUMAINES',
        description: 'Consultez les contrats de travail, leurs documents signés et leur historique.',
        access:  'ALL',
        profiles: ['employee', 'comptable', 'directeur_general', 'adjoint_comptable'],
      },
      {
        id: 'Alertes',
        label: 'Échéances et renouvellements',
        icon: 'alert',
        eyebrow: 'RESSOURCES HUMAINES',
        description: 'Fins de CDD et de stage à un mois, rappels tous les 2 jours, avenants et passages en CDI.',
        access: 'ALL',
        profiles: ['comptable', 'adjoint_comptable', 'directeur_general', 'employe'],
      },
      {
        id: 'Conges-anciennete',
        label: 'Congés et ancienneté',
        icon: 'calendar',
        eyebrow: 'RESSOURCES HUMAINES',
        description: 'Soldes de congés détaillés et ancienneté calculée selon la règle validée par Digin.',
        access: 'ALL',
        profiles: ['comptable', 'adjoint_comptable', 'directeur_general', 'employe'],
      },
      {
        id: 'team',
        label: 'Équipe & Organigramme',
        icon: 'users',
        eyebrow: 'RESSOURCES HUMAINES',
        description: 'Organigramme N+1/N+2 et annuaire ; la création et la gestion des comptes sont réservées à l’administration.',
        access: 'ANY',
      },
    ],
  },
  {
    label: 'Administration',
    items: [
      {
        id: 'delegations',
        label: 'Délégations',
        icon: 'delegation',
        eyebrow: 'ADMINISTRATION',
        description: 'Le DG autorise les délégations datées et les retours de fonds multiples.',
        access: 'ALL',
        profiles: ['comptable', 'adjoint_comptable', 'directeur_general', 'employe'],
      },
      {
        id: 'parametre',
        label: 'Paramètres',
        icon: 'settings',
        eyebrow: 'ADMINISTRATION',
        description: 'Délais de justification, seuils de dépassement, catégories de dépense, origines des fonds, numérotation des bons.',
        access: 'ALL',
        profiles: ['comptable', 'adjoint_comptable', 'directeur_general', 'employe'],
      },
    ],
  },
  {
    label: 'Mon espace',
    items: [
      {
        id: 'notifications',
        label: 'Notifications',
        icon: 'bell',
        eyebrow: 'MON ESPACE',
        description: 'Rappels, demandes à traiter, rejets, montants arrêtés et clôtures.',
        access: 'ANY',
      },
      {
        id: 'signature',
        label: 'Ma signature',
        icon: 'signature',
        eyebrow: 'MON ESPACE',
        description: 'Chargez la signature utilisée pour vos visas. Vous seul pouvez la voir et l’utiliser.',
        access: 'ALL',
      },
    ],
  },
]

export const navigationItems = navigationGroups.flatMap((group) =>
  group.items.map((item) => ({
    ...item,
    group: group.label,
    path: `/${item.id}`,
  })),
)

function roleMatches(role, access) {
  if (access === 'ANY') return true
  if (access === 'ALL') return role !== 'ADMINISTRATEUR'
  return Array.isArray(access) && access.includes(role)
}

function profileMatches(item, activeProfile) {
  if (!activeProfile) return true
  if (!Array.isArray(item.profiles)) return true
  return item.profiles.includes(activeProfile)
}

export function canAccessPage(role, pageId, activeProfile = null) {
  const item = navigationItems.find((entry) => entry.id === pageId)
  return Boolean(item) && roleMatches(role, item.access) && profileMatches(item, activeProfile)
}

export function getNavigationGroupsForRole(role, activeProfile = null) {
  return navigationGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => roleMatches(role, item.access) && profileMatches(item, activeProfile)),
    }))
    .filter((group) => group.items.length > 0)
}

export const overviewPage = {
  id: 'overview',
  label: 'Accueil',
  title: 'Accueil',
  path: '/overview',
}

export function getPageByPath(pathname) {
  const normalizedPath = pathname.replace(/\/+$/, '') || '/'
  return navigationItems.find((page) => page.path === normalizedPath) || null
}

export function getPagePath(pageId) {
  const page = navigationItems.find((item) => item.id === pageId)
  return page?.path || overviewPage.path || `/${overviewPage.id}`
}
