import {
  ArrowUpRight,
  BookOpenCheck,
  BriefcaseBusiness,
  CalendarDays,
  ChartNoAxesCombined,
  CircleDollarSign,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Handshake,
  Newspaper,
  FileStack,
  Landmark,
  MessagesSquare,
  Settings2,
  Shield,
  Store,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { getApiErrorMessage } from "../hooks/useResource";
import { ACCESS_READ_ROLES, BOKOLA_READ_ROLES, CALL_READ_ROLES, COMMUNITY_READ_ROLES, DOCUMENT_READ_ROLES, FINANCE_ROLES, NEWS_READ_ROLES, PARTNER_READ_ROLES, PEDAGOGICAL_ROLES, SERVICE_READ_ROLES, SETTINGS_ROLES, hasRole, roleLabel } from "../lib/roles";
import { InlineNotice } from "./PortalUI";
import AppCredits from "./AppCredits";
import UserAvatar from "./UserAvatar";

type NavigationItem = {
  to: string;
  label: string;
  mobileLabel: string | null;
  icon: LucideIcon;
  roles: readonly string[];
};

const navigationGroups: { label: string; items: NavigationItem[] }[] = [
  {
    label: "PILOTAGE",
    items: [
      { to: "/dashboard", label: "Vue d’ensemble", mobileLabel: "Accueil", icon: LayoutDashboard, roles: [] },
      { to: "/admin/activities", label: "Activités", mobileLabel: "Activités", icon: CalendarDays, roles: [] },
      { to: "/admin/initiatives", label: "Programmes & projets", mobileLabel: "Projets", icon: BriefcaseBusiness, roles: [] },
      { to: "/admin/partners", label: "Partenaires", mobileLabel: "Partenaires", icon: Handshake, roles: [...PARTNER_READ_ROLES] },
      { to: "/admin/calls", label: "Appels à participation", mobileLabel: "Appels", icon: FileText, roles: [...CALL_READ_ROLES] },
      { to: "/admin/news", label: "Actualités & communiqués", mobileLabel: "Actualités", icon: Newspaper, roles: [...NEWS_READ_ROLES] },
      { to: "/admin/documents", label: "Documents officiels", mobileLabel: "Documents", icon: FileStack, roles: [...DOCUMENT_READ_ROLES] },
      { to: "/admin/services", label: "Services & démarches", mobileLabel: "Services", icon: Landmark, roles: [...SERVICE_READ_ROLES] },
      { to: "/admin/community", label: "Fil communautaire", mobileLabel: "Communauté", icon: MessagesSquare, roles: [...COMMUNITY_READ_ROLES] },
      { to: "/admin/bokola-business", label: "Bokola Business", mobileLabel: "Bokola", icon: Store, roles: [...BOKOLA_READ_ROLES] },
      { to: "/admin/reports", label: "Rapports", mobileLabel: "Rapports", icon: ChartNoAxesCombined, roles: [] },
    ],
  },
  {
    label: "GESTION",
    items: [
      { to: "/admin/access", label: "Accès & équipe", mobileLabel: null, icon: Shield, roles: [...ACCESS_READ_ROLES] },
      { to: "/admin/formations", label: "Formations", mobileLabel: "Formations", icon: BookOpenCheck, roles: [...PEDAGOGICAL_ROLES] },
      { to: "/admin/finances", label: "Finances", mobileLabel: "Finances", icon: CircleDollarSign, roles: [...FINANCE_ROLES] },
    ],
  },
  {
    label: "ESPACE",
    items: [
      { to: "/admin/profile", label: "Mon compte", mobileLabel: null, icon: UserRound, roles: [] },
      { to: "/admin/settings", label: "Paramètres", mobileLabel: null, icon: Settings2, roles: [...SETTINGS_ROLES] },
    ],
  },
];

const headings: Record<string, { eyebrow: string; title: string }> = {
  "/dashboard": { eyebrow: "Votre espace", title: "Vue d’ensemble" },
  "/admin/activities": { eyebrow: "Coordination ministérielle", title: "Activités" },
  "/admin/initiatives": { eyebrow: "Portefeuille institutionnel", title: "Programmes & projets" },
  "/admin/partners": { eyebrow: "Coopération institutionnelle", title: "Partenaires" },
  "/admin/calls": { eyebrow: "Opportunités publiques", title: "Appels à participation" },
  "/admin/news": { eyebrow: "Communication institutionnelle", title: "Actualités & communiqués" },
  "/admin/documents": { eyebrow: "Référentiel institutionnel", title: "Documents officiels" },
  "/admin/services": { eyebrow: "Accès aux démarches", title: "Services & démarches" },
  "/admin/community": { eyebrow: "Communication directe", title: "Fil communautaire" },
  "/admin/bokola-business": { eyebrow: "Recensement entrepreneurial", title: "Bokola Business" },
  "/admin/access": { eyebrow: "Administration", title: "Accès & équipe" },
  "/admin/formations": { eyebrow: "Pédagogie", title: "Formations" },
  "/admin/finances": { eyebrow: "Gestion", title: "Finances" },
  "/admin/reports": { eyebrow: "Pilotage", title: "Rapports" },
  "/admin/settings": { eyebrow: "Configuration", title: "Paramètres" },
  "/admin/profile": { eyebrow: "Espace personnel", title: "Mon compte" },
};

function initials(firstName: string, lastName: string) {
  return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
}

export default function PortalShell() {
  const { user, signOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const heading = headings[location.pathname] || headings["/dashboard"];
  const currentRoleLabel = user?.role ? roleLabel(user.role) : "Administration";
  const mobileItems = navigationGroups
    .flatMap((group) => group.items)
    .filter((item) => item.mobileLabel && (item.roles.length === 0 || hasRole(user?.role, item.roles)));
  const mobileFocusPath = hasRole(user?.role, PEDAGOGICAL_ROLES)
    ? "/admin/formations"
    : hasRole(user?.role, FINANCE_ROLES)
      ? "/admin/finances"
      : "/admin/reports";
  const mobilePrimaryPaths = ["/dashboard", mobileFocusPath, "/admin/reports"];
  const mobilePrimaryItems = mobilePrimaryPaths
    .filter((path, index, paths) => paths.indexOf(path) === index)
    .map((path) => mobileItems.find((item) => item.to === path))
    .filter((item) => item !== undefined);
  const hasPrimaryCurrentPage = mobilePrimaryItems.some((item) => item.to === location.pathname);

  useEffect(() => {
    if (!sidebarOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSidebarOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = sidebarRef.current?.querySelectorAll<HTMLElement>(
        'a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex]:not([tabindex="-1"])',
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("keydown", closeOnEscape);
      document.body.style.overflow = previousOverflow;
      if (menuButtonRef.current?.offsetParent) menuButtonRef.current.focus();
    };
  }, [sidebarOpen]);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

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
      <a className="skip-link" href="#portal-main">Accéder au contenu</a>
      {sidebarOpen && <button className="sidebar-backdrop" type="button" aria-label="Fermer le menu" onClick={() => setSidebarOpen(false)} />}
      <aside
        ref={sidebarRef}
        id="admin-sidebar"
        className={`portal-sidebar ${sidebarOpen ? "portal-sidebar--open" : ""}`}
        role={sidebarOpen ? "dialog" : undefined}
        aria-modal={sidebarOpen || undefined}
        aria-label={sidebarOpen ? "Menu de navigation administratif" : undefined}
      >
        <div className="portal-brand">
          <span className="portal-brand__seal"><img src="/assets/images/delegation.png" alt="" /></span>
          <span><strong>FASEG</strong><small>ENTREPRENEURIAT</small></span>
          <button ref={closeButtonRef} className="sidebar-close icon-button" type="button" aria-label="Fermer le menu" onClick={() => setSidebarOpen(false)}><X size={18} /></button>
        </div>

        <div className="sidebar-institution">
          <img src="/assets/images/unikin.png" alt="" />
          <span><strong>Université de Kinshasa</strong><small>Portail de gestion</small></span>
        </div>

        <nav className="sidebar-nav" aria-label="Navigation principale">
          {navigationGroups.map((group) => {
            const items = group.items.filter((item) => item.roles.length === 0 || hasRole(user?.role, item.roles));
            if (!items.length) return null;
            return (
              <div className="sidebar-group" key={group.label}>
                <span className="sidebar-section-label">{group.label}</span>
                <div className="sidebar-group__links">
                  {items.map((item) => {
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
                </div>
              </div>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <Link className="sidebar-public-link" to="/" onClick={() => setSidebarOpen(false)}>
            <ArrowUpRight size={15} /><span>Voir le site public</span>
          </Link>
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
          <div className="topbar-title"><span>{heading.eyebrow}</span><strong>{heading.title}</strong></div>
          <div className="topbar-right">
            <div className="topbar-status"><span /> Session sécurisée</div>
            <Link className="topbar-user" to="/admin/profile" aria-label={`Ouvrir le profil de ${user?.prenom || ""} ${user?.nom || ""}`}>
              {user
                ? <UserAvatar user={user} />
                : <span className="avatar">{initials("F", "A")}</span>}
              <span className="topbar-user__copy"><strong>{user?.prenom} {user?.nom}</strong><small>{currentRoleLabel}</small></span>
            </Link>
          </div>
        </header>
        <main className="portal-content" id="portal-main" tabIndex={-1}>
          {notice && <InlineNotice kind="error" message={notice} onClose={() => setNotice(null)} />}
          <Outlet />
        </main>
        <nav className={`mobile-bottom-nav${sidebarOpen ? " mobile-bottom-nav--menu-open" : ""}`} aria-label="Navigation mobile">
          {mobilePrimaryItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end
                aria-label={item.label}
                className={({ isActive }) => `mobile-bottom-nav__link${isActive ? " mobile-bottom-nav__link--active" : ""}`}
                onClick={() => setSidebarOpen(false)}
              >
                <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
                <span>{item.mobileLabel}</span>
              </NavLink>
            );
          })}
          <button
            ref={menuButtonRef}
            className={`mobile-bottom-nav__menu${sidebarOpen ? " mobile-bottom-nav__menu--open" : ""}${!hasPrimaryCurrentPage ? " mobile-bottom-nav__menu--current" : ""}`}
            type="button"
            aria-label={sidebarOpen ? "Fermer le menu complet" : "Ouvrir le menu complet"}
            aria-controls="admin-sidebar"
            aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen((open) => !open)}
          >
            {sidebarOpen
              ? <X size={19} strokeWidth={1.8} aria-hidden="true" />
              : <Menu size={19} strokeWidth={1.8} aria-hidden="true" />}
            <span>{sidebarOpen ? "Fermer" : "Menu"}</span>
          </button>
        </nav>
        <AppCredits />
      </div>
    </div>
  );
}
