import { AlertCircle, CheckCircle2, LoaderCircle, type LucideIcon } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow: string; title: string; description: string; actions?: ReactNode }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.header
      className="page-header"
      initial={reduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.36, ease: [0.2, 0.75, 0.25, 1] }}
    >
      <div>
        <span className="page-header__eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {actions && <div className="page-header__actions">{actions}</div>}
    </motion.header>
  );
}

export function LoadingState({ label = "Chargement…" }: { label?: string }) {
  return <div className="loading-state"><LoaderCircle className="spin" size={20} /> {label}</div>;
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="inline-state inline-state--error" role="alert">
      <AlertCircle size={18} />
      <span>{message}</span>
      {onRetry && <button className="text-button" type="button" onClick={onRetry}>Réessayer</button>}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }: { icon: LucideIcon; title: string; description: string; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <div className="empty-state__icon"><Icon size={21} strokeWidth={1.7} /></div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}

export function InlineNotice({ message, kind = "success", onClose }: { message: string; kind?: "success" | "error"; onClose?: () => void }) {
  const reduceMotion = useReducedMotion();
  const Icon = kind === "success" ? CheckCircle2 : AlertCircle;
  return (
    <motion.div
      className={`inline-state inline-state--${kind}`}
      role={kind === "error" ? "alert" : "status"}
      initial={reduceMotion ? false : { opacity: 0, y: -7 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.22 }}
    >
      <Icon size={17} />
      <span>{message}</span>
      {onClose && <button className="icon-button" type="button" aria-label="Fermer le message" onClick={onClose}>×</button>}
    </motion.div>
  );
}

export function MetricCard({ label, value, note, icon: Icon, tone = "navy" }: { label: string; value: string | number; note: string; icon: LucideIcon; tone?: "navy" | "gold" | "green" | "blue" }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.article
      className={`metric-card metric-card--${tone}`}
      initial={reduceMotion ? false : { opacity: 0, y: 14, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      whileHover={reduceMotion ? undefined : { y: -4, scale: 1.01 }}
      transition={{ type: "spring", stiffness: 330, damping: 26, delay: 0.035 }}
    >
      <div className="metric-card__top"><span>{label}</span><Icon size={17} strokeWidth={1.7} /></div>
      <strong>{value}</strong>
      <small>{note}</small>
    </motion.article>
  );
}

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const labels: Record<string, string> = {
    pending: "En attente",
    pending_review: "À valider",
    prospect: "Prospect",
    in_discussion: "En discussion",
    agreement_pending: "Accord en préparation",
    paused: "En pause",
    active: "Actif",
    disabled: "Désactivé",
    confirmed: "Confirmée",
    cancelled: "Annulée",
    approved: "Validée",
    in_progress: "En cours",
    completed: "Terminée",
    draft: "Brouillon",
    published: "Publiée",
    archived: "Archivée",
    paid: "Payé",
    refunded: "Remboursé",
  };
  return <span className={`status-badge status-badge--${status}`}>{label || labels[status] || status}</span>;
}

export function TableFrame({ children, minWidth = 720 }: { children: ReactNode; minWidth?: number }) {
  return <div className="table-scroll"><table className="data-table" style={{ minWidth }}>{children}</table></div>;
}
