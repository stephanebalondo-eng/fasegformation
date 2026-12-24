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
  enrollmentToday?: {
    date: string;
    currentHour: number;
    hours: { hour: string; count: number }[];
  };
  enrollmentTrend?: { month: string; count: number }[];
  enrollmentStatuses?: { status: "pending" | "confirmed" | "cancelled"; count: number }[];
  popularModules?: { module: string; count: number }[];
  canViewFinance: boolean;
};

const enrollmentStatusLabels = [
  { status: "pending", label: "En attente", tone: "pending" },
  { status: "confirmed", label: "Confirmées", tone: "confirmed" },
  { status: "cancelled", label: "Annulées", tone: "cancelled" },
] as const;

function money(cents: number, currency: string) {
  return new Intl.NumberFormat("fr-CD", { style: "currency", currency, maximumFractionDigits: 0 }).format(cents / 100);
}

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("fr-CD", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(value));
}

function monthLabel(value: string) {
  return new Intl.DateTimeFormat("fr-CD", { month: "short", timeZone: "UTC" })
    .format(new Date(`${value}-01T00:00:00Z`))
    .replace(/\.$/, "");
}

function dayLabel(value: string) {
  return new Intl.DateTimeFormat("fr-CD", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${value}T00:00:00Z`));
}

function DashboardCharts({ data }: { data: Summary }) {
  const hourlyTrend = data.enrollmentToday?.hours || [];
  const hourlyMaximum = Math.max(0, ...hourlyTrend.map((item) => item.count));
  const hourlyChartMaximum = Math.max(2, Math.ceil(hourlyMaximum / 2) * 2);
  const hourlyPlot = { left: 43, top: 18, width: 570, height: 134 };
  const hourlyBarWidth = hourlyPlot.width / 24 * 0.56;
  const todayTotal = hourlyTrend.reduce((total, item) => total + item.count, 0);
  const trend = data.enrollmentTrend || [];
  const trendMaximum = Math.max(0, ...trend.map((item) => item.count));
  const chartMaximum = Math.max(3, Math.ceil(trendMaximum / 3) * 3);
  const plot = { left: 43, top: 18, width: 570, height: 134 };
  const points = trend.map((item, index) => ({
    ...item,
    x: plot.left + (trend.length > 1 ? index / (trend.length - 1) : 0.5) * plot.width,
    y: plot.top + plot.height - (item.count / chartMaximum) * plot.height,
  }));
  const linePoints = points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ");
  const areaPath = points.length
    ? `M ${points[0].x} ${plot.top + plot.height} L ${points.map((point) => `${point.x} ${point.y}`).join(" L ")} L ${points[points.length - 1].x} ${plot.top + plot.height} Z`
    : "";
  const trendDescription = points.map((point) => `${monthLabel(point.month)} : ${point.count}`).join(", ");
  const statusCounts = new Map((data.enrollmentStatuses || []).map((item) => [item.status, item.count]));
  const statuses = enrollmentStatusLabels.map((item) => ({
    ...item,
    count: statusCounts.get(item.status) || 0,
  }));
  const statusTotal = statuses.reduce((total, item) => total + item.count, 0);
  const circumference = 2 * Math.PI * 52;
  let segmentOffset = 0;
  const donutSegments = statuses.flatMap((item) => {
    if (!item.count || !statusTotal) return [];
    const length = item.count / statusTotal * circumference;
    const segment = { ...item, length, offset: segmentOffset };
    segmentOffset += length;
    return [segment];
  });
  const modules = data.popularModules || [];
  const moduleMaximum = Math.max(1, ...modules.map((item) => item.count));

  return (
    <section className="dashboard-analytics" aria-label="Analyses des préinscriptions">
      <article className="panel dashboard-chart dashboard-chart--daily">
        <div className="dashboard-chart__heading">
          <div>
            <span className="panel-kicker">ACTIVITÉ DU JOUR · KINSHASA</span>
            <h2>Préinscriptions par heure</h2>
            <p>{data.enrollmentToday ? dayLabel(data.enrollmentToday.date) : "Suivi de l’activité quotidienne"}</p>
          </div>
          <span className="dashboard-chart__daily-total">
            <strong>{todayTotal}</strong>
            <small>{todayTotal === 1 ? "demande aujourd’hui" : "demandes aujourd’hui"}</small>
          </span>
        </div>
        {hourlyTrend.length ? (
          <svg
            className="dashboard-trend__svg dashboard-hourly__svg"
            viewBox="0 0 640 194"
            role="img"
            aria-label={`Préinscriptions par heure à Kinshasa : ${hourlyTrend.map((item) => `${item.hour} heures, ${item.count}`).join(", ")}`}
          >
            <title>Préinscriptions reçues aujourd’hui par heure, heure de Kinshasa</title>
            {[0, 1, 2].map((tick) => {
              const value = hourlyChartMaximum - (hourlyChartMaximum / 2) * tick;
              const y = hourlyPlot.top + (hourlyPlot.height / 2) * tick;
              return (
                <g key={tick}>
                  <line className="dashboard-trend__grid" x1={hourlyPlot.left} x2={hourlyPlot.left + hourlyPlot.width} y1={y} y2={y} />
                  <text className="dashboard-trend__axis" x={hourlyPlot.left - 10} y={y + 3} textAnchor="end">{value}</text>
                </g>
              );
            })}
            {hourlyTrend.map((item, index) => {
              const hour = Number(item.hour);
              const barHeight = item.count / hourlyChartMaximum * hourlyPlot.height;
              const x = hourlyPlot.left + index / 24 * hourlyPlot.width + (hourlyPlot.width / 24 - hourlyBarWidth) / 2;
              const y = hourlyPlot.top + hourlyPlot.height - barHeight;
              return (
                <g key={item.hour}>
                  <title>{`${item.hour}:00–${String((hour + 1) % 24).padStart(2, "0")}:00 : ${item.count} préinscription${item.count === 1 ? "" : "s"}`}</title>
                  <rect
                    className={`dashboard-hourly__bar${hour === data.enrollmentToday?.currentHour ? " is-current" : ""}`}
                    x={x}
                    y={y}
                    width={hourlyBarWidth}
                    height={Math.max(barHeight, 1)}
                    rx="3"
                  />
                  {hour % 3 === 0 && (
                    <text className="dashboard-trend__month" x={x + hourlyBarWidth / 2} y={hourlyPlot.top + hourlyPlot.height + 24} textAnchor="middle">
                      {item.hour}h
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        ) : (
          <p className="dashboard-chart__empty">Les données horaires ne sont pas disponibles.</p>
        )}
        {hourlyTrend.length > 0 && todayTotal === 0 && (
          <p className="dashboard-chart__empty">Aucune préinscription enregistrée aujourd’hui.</p>
        )}
      </article>

      <article className="panel dashboard-chart dashboard-chart--trend">
        <div className="dashboard-chart__heading">
          <div>
            <span className="panel-kicker">TENDANCE</span>
            <h2>Préinscriptions reçues</h2>
            <p>Évolution mensuelle sur les six derniers mois</p>
          </div>
          <span className="dashboard-chart__period">6 mois</span>
        </div>
        {trend.length ? (
          <>
            <svg
              className="dashboard-trend__svg"
              viewBox="0 0 640 194"
              role="img"
              aria-label={`Préinscriptions par mois : ${trendDescription}`}
            >
              <title>Évolution des préinscriptions</title>
              <defs>
                <linearGradient id="dashboard-trend-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#b99755" stopOpacity=".22" />
                  <stop offset="100%" stopColor="#b99755" stopOpacity="0" />
                </linearGradient>
              </defs>
              {[0, 1, 2, 3].map((tick) => {
                const value = chartMaximum - (chartMaximum / 3) * tick;
                const y = plot.top + (plot.height / 3) * tick;
                return (
                  <g key={tick}>
                    <line className="dashboard-trend__grid" x1={plot.left} x2={plot.left + plot.width} y1={y} y2={y} />
                    <text className="dashboard-trend__axis" x={plot.left - 10} y={y + 3} textAnchor="end">{value}</text>
                  </g>
                );
              })}
              {points.length > 1 && <path className="dashboard-trend__area" d={areaPath} />}
              {points.length > 1 && <polyline className="dashboard-trend__line" points={linePoints} />}
              {points.map((point) => (
                <g key={point.month}>
                  <title>{`${monthLabel(point.month)} : ${point.count} préinscription${point.count === 1 ? "" : "s"}`}</title>
                  <circle className="dashboard-trend__point" cx={point.x} cy={point.y} r="4" />
                  <text className="dashboard-trend__month" x={point.x} y={plot.top + plot.height + 24} textAnchor="middle">
                    {monthLabel(point.month)}
                  </text>
                </g>
              ))}
            </svg>
            {trendMaximum === 0 && <p className="dashboard-chart__empty">Aucune préinscription sur cette période.</p>}
          </>
        ) : (
          <p className="dashboard-chart__empty">Les données de tendance ne sont pas disponibles.</p>
        )}
      </article>

      <article className="panel dashboard-chart dashboard-chart--status">
        <div className="dashboard-chart__heading">
          <div>
            <span className="panel-kicker">SUIVI</span>
            <h2>État des demandes</h2>
            <p>Répartition de toutes les inscriptions</p>
          </div>
        </div>
        <div className="dashboard-status">
          <svg
            className="dashboard-donut"
            viewBox="0 0 140 140"
            role="img"
            aria-label={`Statuts des inscriptions : ${statuses.map((item) => `${item.label} ${item.count}`).join(", ")}`}
          >
            <circle className="dashboard-donut__track" cx="70" cy="70" r="52" />
            {donutSegments.map((segment) => (
              <circle
                key={segment.status}
                className={`dashboard-donut__segment dashboard-donut__segment--${segment.tone}`}
                cx="70"
                cy="70"
                r="52"
                transform="rotate(-90 70 70)"
                strokeDasharray={`${segment.length} ${circumference - segment.length}`}
                strokeDashoffset={-segment.offset}
              />
            ))}
            <text className="dashboard-donut__total" x="70" y="68" textAnchor="middle">{statusTotal}</text>
            <text className="dashboard-donut__caption" x="70" y="84" textAnchor="middle">DEMANDES</text>
          </svg>
          <div className="dashboard-status__legend">
            {statuses.map((item) => (
              <div className="dashboard-status__item" key={item.status}>
                <span className={`dashboard-status__marker dashboard-status__marker--${item.tone}`} />
                <span className="dashboard-status__label">{item.label}</span>
                <strong>{item.count}</strong>
                <small>{statusTotal ? `${Math.round(item.count / statusTotal * 100)} %` : "—"}</small>
              </div>
            ))}
          </div>
        </div>
        {!statusTotal && <p className="dashboard-chart__empty">Aucune demande enregistrée.</p>}
      </article>

      <article className="panel dashboard-chart dashboard-chart--modules">
        <div className="dashboard-chart__heading">
          <div>
            <span className="panel-kicker">PROGRAMME</span>
            <h2>Modules les plus demandés</h2>
            <p>Préinscriptions reçues, quel que soit leur statut</p>
          </div>
        </div>
        {modules.length ? (
          <ol className="dashboard-module-list">
            {modules.map((item, index) => (
              <li className="dashboard-module" key={item.module}>
                <div className="dashboard-module__heading">
                  <span><small>{String(index + 1).padStart(2, "0")}</small>{item.module}</span>
                  <strong>{item.count}</strong>
                </div>
                <div className="dashboard-module__track" aria-hidden="true">
                  <span style={{ width: `${item.count / moduleMaximum * 100}%` }} />
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="dashboard-chart__empty">Les choix de modules apparaîtront avec les premières préinscriptions.</p>
        )}
      </article>
    </section>
  );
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

          <DashboardCharts data={data} />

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
