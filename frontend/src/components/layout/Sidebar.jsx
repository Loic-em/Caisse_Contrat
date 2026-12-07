import { getNavigationGroupsForRole } from '../../app/navigation'
import Icon from '../icons/Icon'
import './Sidebar.css'
import { LogoutOutlined } from '@ant-design/icons'
import logoDiginFactory from '../../assets/logo_diginfactory.png'

function Sidebar({ activePage, currentUser, homePageId, onNavigate, onLogout }) {
  const visibleGroups = getNavigationGroupsForRole(currentUser?.role, currentUser?.activeProfile)

  return (
    <aside className="sidebar">

      {/* Logo et identité de l'application */}
      <button
        className="brand"
        type="button"
        onClick={() => onNavigate(homePageId)}
        aria-label={
          currentUser.role === 'ADMINISTRATEUR'
            ? 'Digin Factory — Retour aux comptes'
            : 'Digin Factory — Retour à la vue d’ensemble'
        }
      >
        <span className="brand-logo-frame" aria-hidden="true">
          <img
            className="brand-logo"
            src={logoDiginFactory}
            alt=""
          />
        </span>
      </button>

      {/* Navigation principale */}
      <nav className="main-nav" aria-label="Navigation principale">
        {visibleGroups.map((group) => (
          <div className="nav-group" key={group.label}>
            <p className="nav-group-title">
              {group.label}
            </p>

            {group.items.map((item) => {
              const isActive = activePage === item.id

              return (
                <button
                  className={`nav-link ${isActive ? 'active' : ''}`}
                  key={item.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => onNavigate(item.id)}
                >
                  <Icon name={item.icon} size={17} />
                  <span>{item.label}</span>
                </button>
              )
            })}
          </div>
        ))}
      </nav>

      {/* Pied de la barre latérale : Bouton Déconnexion tout en bas */}
      <div className="sidebar-footer">
        <button
        className="nav-link logout-link"
        type="button"
        onClick={onLogout}
      >
        <LogoutOutlined style={{ fontSize: 17 }} />
        <span>Déconnexion</span>
      </button>
      </div>

    </aside>
  )
}

export default Sidebar
