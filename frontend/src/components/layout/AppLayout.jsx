import Sidebar from './Sidebar'
import Topbar from './Topbar'
import './AppLayout.css'

function AppLayout({ activePage, pageTitle, onNavigate, user, theme, onThemeChange, onSwitchProfile, onLogout, children }) {
  // Le menu et l'en-tête sont partagés ; "children" reçoit la page sélectionnée.
  return (
    <div className="app-shell">
      <Sidebar
        activePage={activePage}
        currentUser={user}
        homePageId={user?.role === 'ADMINISTRATEUR' ? 'team' : 'overview'}
        onNavigate={onNavigate}
        onLogout={onLogout}
      />
      <main className="main-area">
        <Topbar
          pageTitle={pageTitle}
          user={user}
          theme={theme}
          onThemeChange={onThemeChange}
          onSwitchProfile={onSwitchProfile}
          onLogout={onLogout}
          onNavigate={onNavigate}
        />
        {children}
      </main>
    </div>
  )
}

export default AppLayout
