import { ArrowUpRight, ClipboardCheck, FileStack, FileText, Home, Landmark, Menu, Newspaper, MessagesSquare, Shield, Store, UsersRound, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";

export default function PublicMobileNavigation() {
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const isHome = location.pathname === "/";
  const primaryItems = [
    {
      to: "/#accueil",
      label: "Accueil",
      icon: Home,
      active: isHome,
    },
    {
      to: "/equipe-dirigeante#equipe",
      label: "Notre équipe",
      icon: UsersRound,
      active: location.pathname === "/equipe-dirigeante",
    },
    {
      to: "/bokola-business",
      label: "Bokola Business",
      icon: Store,
      active: location.pathname === "/bokola-business",
    },
    {
      to: "/inscription",
      label: "Inscription",
      icon: ClipboardCheck,
      active: location.pathname === "/inscription",
    },
  ];
  const institutionalItems = [
    {
      to: "/appels",
      label: "Appels à participation",
      icon: FileText,
      active: location.pathname === "/appels" || location.pathname.startsWith("/appels/"),
    },
    {
      to: "/actualites",
      label: "Actualités",
      icon: Newspaper,
      active: location.pathname === "/actualites" || location.pathname.startsWith("/actualites/"),
    },
    {
      to: "/equipe-dirigeante#equipe",
      label: "Notre équipe",
      icon: UsersRound,
      active: location.pathname === "/equipe-dirigeante",
    },
    {
      to: "/documents",
      label: "Documents",
      icon: FileStack,
      active: location.pathname === "/documents" || location.pathname.startsWith("/documents/"),
    },
    {
      to: "/services",
      label: "Services",
      icon: Landmark,
      active: location.pathname === "/services" || location.pathname.startsWith("/services/"),
    },
    {
      to: "/communauté",
      label: "Communauté",
      icon: MessagesSquare,
      active: location.pathname === "/communauté",
    },
  ];
  const accessItems = [
    {
      to: "/login",
      label: "Espace",
      icon: Shield,
      active: location.pathname === "/login",
    },
  ];

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    if (!menuOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = drawerRef.current?.querySelectorAll<HTMLElement>(
        'a[href],button:not(:disabled)',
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
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [menuOpen]);

  const drawerActive = [...institutionalItems, ...accessItems].some((item) => item.active);

  return (
    <>
      {menuOpen && (
        <button
          className="public-mobile-menu__backdrop"
          type="button"
          aria-label="Fermer le menu"
          onClick={() => {
            setMenuOpen(false);
            menuButtonRef.current?.focus();
          }}
        />
      )}
      <aside
        id="public-mobile-menu"
        ref={drawerRef}
        className={`public-mobile-menu${menuOpen ? " public-mobile-menu--open" : ""}`}
        role={menuOpen ? "dialog" : undefined}
        aria-modal={menuOpen || undefined}
        aria-label={menuOpen ? "Menu principal" : undefined}
        aria-hidden={!menuOpen}
      >
        <div className="public-mobile-menu__header">
          <div className="public-mobile-menu__brand">
            <div className="public-mobile-menu__crest">
              <img src="/assets/images/delegation.png" alt="" />
            </div>
            <span><small>Portail institutionnel</small><strong>FASEG · UNIKIN</strong></span>
          </div>
          <button
            ref={closeButtonRef}
            className="public-mobile-menu__close"
            type="button"
            aria-label="Fermer le menu"
            tabIndex={menuOpen ? 0 : -1}
            onClick={() => {
              setMenuOpen(false);
              menuButtonRef.current?.focus();
            }}
          >
            <X size={18} />
          </button>
        </div>
        <div className="public-mobile-menu__hero">
          <span>Ministère de l’Entrepreneuriat</span>
          <strong>Explorer le portail</strong>
        </div>
        <nav className="public-mobile-menu__nav" aria-label="Toutes les sections publiques">
          <div className="public-mobile-menu__section">
            <span className="public-mobile-menu__section-label">Découvrir</span>
            {institutionalItems.map(({ to, label, icon: Icon, active }) => (
              <Link
                key={to}
                to={to}
                tabIndex={menuOpen ? 0 : -1}
                aria-current={active ? "page" : undefined}
                className={`public-mobile-menu__link${active ? " public-mobile-menu__link--active" : ""}`}
                onClick={() => setMenuOpen(false)}
              >
                <span className="public-mobile-menu__icon"><Icon size={18} strokeWidth={1.8} /></span>
                <span>{label}</span>
                <ArrowUpRight className="public-mobile-menu__arrow" size={14} />
              </Link>
            ))}
          </div>
          <div className="public-mobile-menu__section public-mobile-menu__section--access">
            <span className="public-mobile-menu__section-label">Accès sécurisé</span>
            {accessItems.map(({ to, label, icon: Icon, active }) => (
              <Link
                key={to}
                to={to}
                tabIndex={menuOpen ? 0 : -1}
                aria-current={active ? "page" : undefined}
                className={`public-mobile-menu__link${active ? " public-mobile-menu__link--active" : ""}`}
                onClick={() => setMenuOpen(false)}
              >
                <span className="public-mobile-menu__icon"><Icon size={18} strokeWidth={1.8} /></span>
                <span>{label}</span>
                <ArrowUpRight className="public-mobile-menu__arrow" size={14} />
              </Link>
            ))}
          </div>
        </nav>
        <div className="public-mobile-menu__institution">
          <div className="public-mobile-menu__institutions">
            <img src="/assets/images/delegation.png" alt="" />
            <img src="/assets/images/unikin.png" alt="" />
            <img src="/assets/images/ministere.jpg" alt="" />
          </div>
          <span><strong>Ministère de l’Entrepreneuriat</strong><small>Université de Kinshasa · 2026</small></span>
        </div>
      </aside>
      <nav className="public-mobile-nav" aria-label="Navigation mobile principale">
        {primaryItems.map(({ to, label, icon: Icon, active }) => (
          <Link
            key={to}
            to={to}
            aria-current={active ? "page" : undefined}
            className={`public-mobile-nav__link${active ? " public-mobile-nav__link--active" : ""}`}
          >
            <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
            <span>{label}</span>
          </Link>
        ))}
        <button
          ref={menuButtonRef}
          type="button"
          aria-expanded={menuOpen}
          aria-controls="public-mobile-menu"
          className={`public-mobile-nav__link public-mobile-nav__menu${drawerActive ? " public-mobile-nav__menu--current" : ""}${menuOpen ? " public-mobile-nav__menu--open" : ""}`}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <Menu size={18} strokeWidth={1.8} aria-hidden="true" />
          <span>Menu</span>
        </button>
      </nav>
    </>
  );
}
