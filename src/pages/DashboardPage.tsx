import { ArrowRight, BookOpenCheck, CircleDollarSign, Clock3, FileText, ShieldCheck, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { EmptyState, ErrorState, LoadingState, MetricCard, PageHeader, StatusBadge, TableFrame } from "../components/PortalUI";
import { useResource } from "../hooks/useResource";
import { ACCESS_READ_ROLES, FINANCE_ROLES, PEDAGOGICAL_ROLES, hasRole } from "../lib/roles";

type Summary = {
  summary: {
    formations: number;
    pending_access: number;
    pending_enrollments: number;
    total_enrollments: number;
    paid_transactions: number;
  };
  revenue: { currency: "CDF" | "USD"; total_cents: number }[];
  recent: { id: string; participant_name: string; formation_title: string; status: string; created_at: string }[];
  canViewFinance: boolean;
};

function money(cents: number, currency: string) {
  return new Intl.NumberFormat("fr-CD", { style: "currency", currency, maximumFractionDigits: 0 }).format(cents / 100);
}

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("fr-CD", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(value));
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { data, loading, error, refresh } = useResource<Summary>("/api/dashboard/summary");
  const canViewAccess = hasRole(user?.role, ACCESS_READ_ROLES);
  const canViewPedagogy = hasRole(user?.role, PEDAGOGICAL_ROLES);
  const canViewFinance = hasRole(user?.role, FINANCE_ROLES);

  return (
    <>
      <PageHeader
        eyebrow="Tableau de pilotage"
        title={`Bonjour ${user?.prenom || ""}.`}
        description="Voici les informations de votre espace administratif, mises à jour à partir des données enregistrées."
        actions={<Link className="button button--quiet" to="/admin/reports"><FileText size={16} /> Voir les rapports</Link>}
      />
      {error && <ErrorState message={error} onRetry={refresh} />}
      {loading && !data ? <LoadingState label="Actualisation des indicateurs…" /> : data && (
        <>
          <section className="metrics-grid" aria-label="Indicateurs clés">
            <MetricCard label="Formations" value={data.summary.formations} note="Non archivées" icon={BookOpenCheck} tone="navy" />
            <MetricCard label="Inscriptions" value={data.summary.total_enrollments} note={`${data.summary.pending_enrollments} à traiter`} icon={UsersRound} tone="blue" />
            {canViewAccess && <MetricCard label="Demandes d’accès" value={data.summary.pending_access} note="En attente d’examen" icon={ShieldCheck} tone="gold" />}
            {data.canViewFinance
              ? <MetricCard label="Paiements reçus" value={data.summary.paid_transactions} note={data.revenue.length ? data.revenue.map((item) => money(item.total_cents, item.currency)).join(" · ") : "Aucun paiement enregistré"} icon={CircleDollarSign} tone="green" />
              : <MetricCard label="À traiter" value={data.summary.pending_enrollments} note="Inscriptions en attente" icon={Clock3} tone="gold" />}
          </section>

          <section className="dashboard-grid">
            <article className="panel recent-panel">
              <div className="panel-heading">
                <div><span className="panel-kicker">Activité récente</span><h2>Dernières inscriptions</h2></div>
                {canViewPedagogy && <Link className="text-link" to="/admin/formations">Gérer <ArrowRight size={14} /></Link>}
              </div>
              {data.recent.length ? (
                <TableFrame minWidth={560}>
                  <thead><tr><th>Participant</th><th>Formation</th><th>Statut</th><th>Demande reçue</th></tr></thead>
                  <tbody>{data.recent.map((item) => (
                    <tr key={item.id}>
                      <td><strong className="table-primary">{item.participant_name}</strong></td>
                      <td>{item.formation_title}</td>
                      <td><StatusBadge status={item.status} /></td>
                      <td className="table-muted">{dateLabel(item.created_at)}</td>
                    </tr>
                  ))}</tbody>
                </TableFrame>
              ) : (
                <EmptyState icon={UsersRound} title="Pas encore d’inscriptions" description="Les inscriptions apparaîtront ici dès qu’elles seront enregistrées dans le portail." />
              )}
            </article>

            <aside className="panel summary-panel">
              <div className="panel-heading"><div><span className="panel-kicker">Accès rapide</span><h2>Votre espace</h2></div></div>
              <div className="quick-links">
                {canViewAccess && <Link to="/admin/access"><span className="quick-link__icon quick-link__icon--gold"><ShieldCheck size={17} /></span><span><strong>Demandes d’accès</strong><small>Consulter l’équipe</small></span><ArrowRight size={15} /></Link>}
                {canViewPedagogy && <Link to="/admin/formations"><span className="quick-link__icon quick-link__icon--blue"><BookOpenCheck size={17} /></span><span><strong>Formations</strong><small>Sessions et inscriptions</small></span><ArrowRight size={15} /></Link>}
                {canViewFinance && <Link to="/admin/finances"><span className="quick-link__icon quick-link__icon--green"><CircleDollarSign size={17} /></span><span><strong>Finances</strong><small>Journal des paiements</small></span><ArrowRight size={15} /></Link>}
                <Link to="/admin/reports"><span className="quick-link__icon quick-link__icon--green"><FileText size={17} /></span><span><strong>Rapports</strong><small>Exporter les données</small></span><ArrowRight size={15} /></Link>
              </div>
              <div className="institution-note">
                <img src="/assets/images/ministere.jpg" alt="" />
                <p><strong>FASEG Entrepreneuriat</strong><span>Apprendre · Innover · Réussir</span></p>
              </div>
            </aside>
          </section>
        </>
      )}
    </>
  );
}
