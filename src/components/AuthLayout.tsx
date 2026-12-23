import { motion, useReducedMotion } from "framer-motion";
import { ArrowDownRight, LockKeyhole, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

type Props = { eyebrow: string; title: string; description: string; children: ReactNode };

function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <Link className={`brand-mark${compact ? " brand-mark--compact" : ""}`} to="/login" aria-label="FASEG Entrepreneuriat — accueil">
      <span className="brand-mark__seal"><img src="/assets/images/delegation.png" alt="" /></span>
      <span className="brand-mark__copy"><strong>FASEG</strong><small>ENTREPRENEURIAT</small></span>
    </Link>
  );
}

function IdentityLockup() {
  return (
    <div className="identity-lockup" role="group" aria-label="Université de Kinshasa, FASEG, Ministère de l’Entrepreneuriat">
      <div className="identity-lockup__marks">
        <span className="identity-seal identity-seal--unikin"><img src="/assets/images/unikin.png" alt="Université de Kinshasa" /></span>
        <span className="identity-seal"><img src="/assets/images/delegation.png" alt="Délégation facultaire FASEG" /></span>
      </div>
      <span className="identity-lockup__rule" />
      <span className="identity-lockup__text">
        <strong>Université de Kinshasa</strong>
        <small>Faculté des Sciences Économiques et de Gestion</small>
      </span>
      <span className="identity-seal identity-seal--ministry">
        <img src="/assets/images/ministere.jpg" alt="Ministère de l’Entrepreneuriat" />
      </span>
    </div>
  );
}

export default function AuthLayout({ eyebrow, title, description, children }: Props) {
  const reduceMotion = useReducedMotion();
  return (
    <main className="app-shell">
      <section className="visual-panel" aria-label="Présentation de FASEG Entrepreneuriat">
        <div className="visual-panel__grain" />
        <div className="visual-panel__grid" />
        <motion.div
          className="visual-panel__orbit visual-panel__orbit--one"
          animate={reduceMotion ? undefined : { rotate: 360 }}
          transition={{ duration: 85, ease: "linear", repeat: Infinity }}
        />
        <motion.div
          className="visual-panel__orbit visual-panel__orbit--two"
          animate={reduceMotion ? undefined : { rotate: -360 }}
          transition={{ duration: 110, ease: "linear", repeat: Infinity }}
        />
        <div className="visual-panel__inner">
          <div className="visual-topbar">
            <BrandMark />
            <div className="campus-pill"><span /> UNIKIN <i>·</i> KINSHASA</div>
          </div>
          <motion.div
            className="visual-copy"
            initial={reduceMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, ease: [0.2, 0.75, 0.25, 1], delay: 0.12 }}
          >
            <span className="overline"><span className="overline__dash" /> L’ENTREPRENEURIAT EN MOUVEMENT</span>
            <h1>Le savoir ouvre.<br /><em>L’action transforme.</em></h1>
            <p>Un espace dédié à la formation, à l’innovation et à l’émergence des talents qui façonnent l’avenir.</p>
            <div className="visual-tagline"><span>Apprendre</span><i /><span>Innover</span><i /><span>Réussir</span></div>
          </motion.div>
          <motion.div
            className="ministry-card"
            initial={reduceMotion ? false : { opacity: 0, y: 22, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.7, ease: [0.2, 0.75, 0.25, 1], delay: 0.28 }}
          >
            <div className="ministry-card__image"><img src="/assets/images/ministere.jpg" alt="Emblème du Ministère de l’Entrepreneuriat" /></div>
            <div className="ministry-card__copy">
              <span>Une initiative de</span>
              <strong>Ministère de l’Entrepreneuriat</strong>
              <small>Délégation facultaire · FASEG / UNIKIN</small>
            </div>
            <ArrowDownRight className="ministry-card__arrow" size={18} aria-hidden="true" />
          </motion.div>
          <footer className="visual-footer">
            <IdentityLockup />
            <span className="visual-footer__caption">Excellence · Engagement · Impact</span>
          </footer>
        </div>
      </section>

      <section className="form-panel">
        <div className="form-panel__top">
          <div className="mobile-brand"><BrandMark compact /><IdentityLockup /></div>
          <div className="secure-label"><ShieldCheck size={15} strokeWidth={1.8} /><span>PORTAIL ADMINISTRATIF SÉCURISÉ</span></div>
        </div>
        <motion.section
          key={title}
          className="form-content"
          initial={reduceMotion ? false : { opacity: 0, y: 12, filter: "blur(4px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: reduceMotion ? 0 : 0.34, ease: [0.2, 0.75, 0.25, 1] }}
        >
          <header className="form-heading">
            <span className="form-heading__eyebrow">{eyebrow}</span>
            <h2>{title}</h2>
            <p>{description}</p>
          </header>
          {children}
        </motion.section>
        <footer className="form-panel__footer">
          <span><LockKeyhole size={13} /> Vos données sont traitées de manière confidentielle.</span>
          <span>© {new Date().getFullYear()} FASEG ENTREPRENEURIAT</span>
        </footer>
      </section>
    </main>
  );
}
