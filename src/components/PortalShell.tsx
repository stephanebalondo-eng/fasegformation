import {
  BookOpenCheck,
  ChartNoAxesCombined,
  CircleDollarSign,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings2,
  Shield,
  X,
} from "lucide-react";
import { useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { getApiErrorMessage } from "../hooks/useResource";
import { ACCESS_READ_ROLES, FINANCE_ROLES, PEDAGOGICAL_ROLES, SETTINGS_ROLES, hasRole, roleLabel } from "../lib/roles";
import { InlineNotice } from "./PortalUI";

const navigation = [
  { to: "/dashboard", label: "Vue d’ensemble", icon: LayoutDashboard, roles: [] },
  { to: "/admin/access", label: "Accès & équipe", icon: Shield, roles: [...ACCESS_READ_ROLES] },
  { to: "/admin/formations", label: "Formations", icon: BookOpenCheck, roles: [...PEDAGOGICAL_ROLES] },
  { to: "/admin/finances", label: "Finances", icon: CircleDollarSign, roles: [...FINANCE_ROLES] },
  { to: "/admin/reports", label: "Rapports", icon: ChartNoAxesCombined, roles: [] },
  { to: "/admin/settings", label: "Paramètres", icon: Settings2, roles: [...SETTINGS_ROLES] },
];

const headings: Record<string, { eyebrow: string; title: string }> = {
  "/dashboard": { eyebrow: "Votre espace", title: "Vue d’ensemble" },
  "/admin/access": { eyebrow: "Administration", title: "Accès & équipe" },
  "/admin/formations": { eyebrow: "Pédagogie", title: "Formations" },
  "/admin/finances": { eyebrow: "Gestion", title: "Finances" },
  "/admin/reports": { eyebrow: "Pilotage", title: "Rapports" },
  "/admin/settings": { eyebrow: "Configuration", title: "Paramètres" },
};

function initials(firstName: string, lastName: string) {
  return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
}

export default function PortalShell() {
  const { user, signOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const heading = headings[location.pathname] || headings["/dashboard"];
  const currentRoleLabel = user?.role ? roleLabel(user.role) : "Administration";

  async function handleSignOut() {
    setNotice(null);
    try {
      await signOut();
      navigate("/login", { replace: true });
    } catch (error) {
      setNotice(getApiErrorMessage(error));
    }
  }

  return (
    <div className="portal-shell">
      {sidebarOpen && <button className="sidebar-backdrop" aria-label="Fermer le menu" onClick={() => setSidebarOpen(false)} />}
      <aside className={`portal-sidebar ${sidebarOpen ? "portal-sidebar--open" : ""}`}>
        <div className="portal-brand">
          <span className="portal-brand__seal"><img src="/assets/images/delegation.png" alt="" /></span>
          <span><strong>FASEG</strong><small>ENTREPRENEURIAT</small></span>
          <button className="sidebar-close icon-button" aria-label="Fermer le menu" onClick={() => setSidebarOpen(false)}><X size={18} /></button>
        </div>

        <div className="sidebar-institution">
          <img src="/assets/images/unikin.png" alt="" />
          <span><strong>Université de Kinshasa</strong><small>Portail de gestion</small></span>
        </div>

        <span className="sidebar-section-label">ESPACE DE TRAVAIL</span>
        <nav className="sidebar-nav" aria-label="Navigation principale">
          {navigation.filter((item) => item.roles.length === 0 || hasRole(user?.role, item.roles)).map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end
                className={({ isActive }) => `sidebar-link${isActive ? " sidebar-link--active" : ""}`}
                onClick={() => setSidebarOpen(false)}
              >
                <Icon size={17} strokeWidth={1.8} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className="ministery-mini">
            <img src="/assets/images/ministere.jpg" alt="" />
            <span>Ministère de l’Entrepreneuriat</span>
          </div>
          <button className="sidebar-logout" type="button" onClick={handleSignOut}>
            <LogOut size={16} /><span>Se déconnecter</span>
          </button>
        </div>
      </aside>

      <div className="portal-main">
        <header className="portal-topbar">
          <button className="mobile-menu icon-button" type="button" aria-label="Ouvrir le menu" onClick={() => setSidebarOpen(true)}><Menu size={20} /></button>
          <div className="topbar-title"><span>{heading.eyebrow}</span><strong>{heading.title}</strong></div>
          <div className="topbar-right">
            <div className="topbar-status"><span /> Session sécurisée</div>
            <div className="topbar-user">
              <span className="avatar">{initials(user?.prenom || "F", user?.nom || "A")}</span>
              <span className="topbar-user__copy"><strong>{user?.prenom} {user?.nom}</strong><small>{currentRoleLabel}</small></span>
            </div>
          </div>
        </header>
        <main className="portal-content">
          {notice && <InlineNotice kind="error" message={notice} onClose={() => setNotice(null)} />}
          <Outlet />
        </main>
      </div>
    </div>
  );
}
