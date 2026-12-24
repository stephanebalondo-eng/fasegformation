import {
  Archive,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CirclePlus,
  Clock3,
  List,
  MapPin,
  Pencil,
  Play,
  RotateCcw,
  Search,
  Send,
  UsersRound,
  XCircle,
} from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { useAuth } from "../auth/AuthContext";
import { EmptyState, ErrorState, InlineNotice, LoadingState, MetricCard, PageHeader, StatusBadge } from "../components/PortalUI";
import { getApiErrorMessage, useResource } from "../hooks/useResource";
import { api } from "../lib/api";
import { ACTIVITY_APPROVAL_ROLES, ACTIVITY_MANAGE_ROLES, hasRole } from "../lib/roles";

type ActivityStatus = "draft" | "pending_review" | "approved" | "in_progress" | "completed" | "cancelled" | "archived";
type ActivityType = "conference" | "workshop" | "training" | "competition" | "campaign" | "visit" | "meeting" | "other";
type Activity = {
  id: string;
  reference: string;
  title: string;
  activity_type: ActivityType;
  description: string;
  starts_at: string;
  ends_at: string;
  location: string;
  target_audience: string;
  status: ActivityStatus;
  created_by_name: string;
  approved_by_name: string | null;
};

const typeLabels: Record<ActivityType, string> = {
  conference: "Conférence",
  workshop: "Atelier",
  training: "Formation",
  competition: "Concours",
  campaign: "Campagne",
  visit: "Visite",
  meeting: "Réunion",
  other: "Autre",
};

const statusLabels: Record<ActivityStatus, string> = {
  draft: "Brouillon",
  pending_review: "À valider",
  approved: "Validée",
  in_progress: "En cours",
  completed: "Terminée",
  cancelled: "Annulée",
  archived: "Archivée",
};

const weekDays = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("fr-CD", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function localDateTimeValue(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function transitionFor(activity: Activity, isLeadership: boolean, canManage: boolean) {
  if (!canManage) return [];
  switch (activity.status) {
    case "draft":
      return [{ status: "pending_review" as const, label: "Soumettre pour validation", icon: Send }];
    case "pending_review":
      return isLeadership
        ? [
            { status: "approved" as const, label: "Valider", icon: Check },
            { status: "draft" as const, label: "Renvoyer en brouillon", icon: RotateCcw },
          ]
        : [];
    case "approved":
      return [
        { status: "in_progress" as const, label: "Démarrer", icon: Play },
        { status: "cancelled" as const, label: "Annuler", icon: XCircle },
      ];
    case "in_progress":
      return [
        { status: "completed" as const, label: "Clôturer", icon: Check },
        { status: "cancelled" as const, label: "Annuler", icon: XCircle },
      ];
    case "completed":
    case "cancelled":
      return isLeadership ? [{ status: "archived" as const, label: "Archiver", icon: Archive }] : [];
    default:
      return [];
  }
}

export default function ActivitiesPage() {
  const { user } = useAuth();
  const { data, loading, error, refresh } = useResource<{ activities: Activity[] }>("/api/activities");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [view, setView] = useState<"list" | "calendar">("list");
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyActivity, setBusyActivity] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; message: string } | null>(null);
  const activities = data?.activities ?? [];
  const canManage = hasRole(user?.role, ACTIVITY_MANAGE_ROLES);
  const isLeadership = hasRole(user?.role, ACTIVITY_APPROVAL_ROLES);
  const now = new Date();
  const pendingCount = activities.filter((activity) => activity.status === "pending_review").length;
  const upcomingCount = activities.filter((activity) => activity.status === "approved" && new Date(activity.starts_at) >= now).length;
  const inProgressCount = activities.filter((activity) => activity.status === "in_progress").length;
  const completedCount = activities.filter((activity) => activity.status === "completed").length;

  const filteredActivities = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("fr");
    return activities.filter((activity) => {
      const matchesQuery = !normalizedQuery || [
        activity.reference,
        activity.title,
        activity.description,
        activity.location,
      ].some((value) => value.toLocaleLowerCase("fr").includes(normalizedQuery));
      return matchesQuery
        && (statusFilter === "all" || activity.status === statusFilter)
        && (typeFilter === "all" || activity.activity_type === typeFilter);
    });
  }, [activities, query, statusFilter, typeFilter]);

  const monthLabel = new Intl.DateTimeFormat("fr-CD", { month: "long", year: "numeric" }).format(month);
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const firstDayOffset = (new Date(month.getFullYear(), month.getMonth(), 1).getDay() + 6) % 7;
  const calendarCells = Array.from({ length: firstDayOffset + daysInMonth }, (_, index) => (
    index < firstDayOffset ? null : index - firstDayOffset + 1
  ));
  const selectedActivity = filteredActivities.find((activity) => activity.id === selectedId) ?? null;

  function openCreate() {
    setEditingActivity(null);
    setModalOpen(true);
  }

  function openEdit(activity: Activity) {
    setEditingActivity(activity);
    setModalOpen(true);
  }

  async function saveActivity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    const startsAt = String(values.get("startsAt") || "");
    const endsAt = String(values.get("endsAt") || "");
    if (endsAt <= startsAt) {
      setNotice({ kind: "error", message: "La date de fin doit être après la date de début." });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const body = JSON.stringify({
        title: values.get("title"),
        activityType: values.get("activityType"),
        description: values.get("description"),
        startsAt,
        endsAt,
        location: values.get("location"),
        targetAudience: values.get("targetAudience"),
      });
      if (editingActivity) {
        await api(`/api/activities/${editingActivity.id}`, { method: "PATCH", body });
      } else {
        await api("/api/activities", { method: "POST", body });
      }
      setModalOpen(false);
      setEditingActivity(null);
      setNotice({ kind: "success", message: editingActivity ? "L’activité a été mise à jour." : "L’activité a été créée en brouillon." });
      refresh();
    } catch (cause) {
      setNotice({ kind: "error", message: getApiErrorMessage(cause) });
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(activity: Activity, status: ActivityStatus) {
    const action = transitionFor(activity, isLeadership, canManage).find((item) => item.status === status);
    if (!action) return;
    if (status === "cancelled" && !window.confirm(`Annuler l’activité « ${activity.title} » ?`)) return;
    setBusyActivity(activity.id);
    setNotice(null);
    try {
      await api(`/api/activities/${activity.id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
      setNotice({ kind: "success", message: `Activité : ${statusLabels[status].toLocaleLowerCase("fr")}.` });
      refresh();
    } catch (cause) {
      setNotice({ kind: "error", message: getApiErrorMessage(cause) });
    } finally {
      setBusyActivity(null);
    }
  }

  function activityActions(activity: Activity) {
    const actions = transitionFor(activity, isLeadership, canManage);
    if (!actions.length && !(canManage && activity.status === "draft")) return null;
    return (
      <div className="activity-actions">
        {canManage && activity.status === "draft" && (
          <button className="button button--quiet" type="button" onClick={() => openEdit(activity)}><Pencil size={14} /> Modifier</button>
        )}
        {actions.map(({ status, label, icon: Icon }) => (
          <button
            className={`button ${status === "approved" || status === "completed" ? "button--primary" : "button--quiet"}`}
            type="button"
            key={status}
            disabled={busyActivity === activity.id}
            onClick={() => void changeStatus(activity, status)}
          >
            <Icon size={14} /> {busyActivity === activity.id ? "Mise à jour…" : label}
          </button>
        ))}
      </div>
    );
  }

  function renderActivity(activity: Activity) {
    return (
      <article className="activity-card" key={activity.id}>
        <div className="activity-card__main">
          <div className="activity-card__eyebrow"><span>{activity.reference}</span><StatusBadge status={activity.status} /></div>
          <h3>{activity.title}</h3>
          <div className="activity-card__meta">
            <span><CalendarDays size={14} /> {formatDateTime(activity.starts_at)} — {formatDateTime(activity.ends_at)}</span>
            <span><MapPin size={14} /> {activity.location}</span>
            <span><CalendarDays size={14} /> {typeLabels[activity.activity_type]}</span>
          </div>
          {activity.description && <p>{activity.description}</p>}
          {activity.target_audience && <small className="activity-card__audience"><UsersRound size={13} /> Public cible : {activity.target_audience}</small>}
        </div>
        {activityActions(activity)}
      </article>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="Coordination ministérielle"
        title="Activités"
        description="Planifiez les initiatives, coordonnez leur validation et suivez leur réalisation dans un registre unique."
        actions={canManage ? <button className="button button--primary" type="button" onClick={openCreate}><CirclePlus size={16} /> Nouvelle activité</button> : undefined}
      />
      {notice && <InlineNotice kind={notice.kind} message={notice.message} onClose={() => setNotice(null)} />}

      <section className="metrics-grid activity-metrics" aria-label="Synthèse des activités">
        <MetricCard label="À valider" value={pendingCount} note="Décision du leadership" icon={Clock3} tone="gold" />
        <MetricCard label="À venir" value={upcomingCount} note="Activités validées" icon={CalendarDays} tone="blue" />
        <MetricCard label="En cours" value={inProgressCount} note="Réalisation active" icon={Play} tone="green" />
        <MetricCard label="Terminées" value={completedCount} note="Prêtes à archiver" icon={Check} tone="navy" />
      </section>

      <section className="panel management-panel activity-panel">
        <div className="activity-toolbar">
          <div className="panel-heading"><div><span className="panel-kicker">Registre opérationnel</span><h2>Calendrier des activités</h2></div></div>
          <div className="segmented-control" role="group" aria-label="Mode d’affichage">
            <button type="button" aria-pressed={view === "list"} className={view === "list" ? "is-selected" : ""} onClick={() => setView("list")}><List size={15} /> Liste</button>
            <button type="button" aria-pressed={view === "calendar"} className={view === "calendar" ? "is-selected" : ""} onClick={() => setView("calendar")}><CalendarDays size={15} /> Calendrier</button>
          </div>
        </div>

        <div className="activity-filters">
          <label className="activity-search"><Search size={16} /><span className="visually-hidden">Rechercher une activité</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher une activité…" /></label>
          <label className="filter-control"><span className="visually-hidden">Filtrer par statut</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">Tous les statuts</option>{Object.entries(statusLabels).map(([status, label]) => <option value={status} key={status}>{label}</option>)}</select></label>
          <label className="filter-control"><span className="visually-hidden">Filtrer par type</span><select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}><option value="all">Tous les types</option>{Object.entries(typeLabels).map(([type, label]) => <option value={type} key={type}>{label}</option>)}</select></label>
        </div>

        {error && <ErrorState message={error} onRetry={refresh} />}
        {loading && !data ? <LoadingState label="Chargement des activités…" /> : error && !data ? null : (
          view === "list" ? (
            filteredActivities.length
              ? <div className="activity-list">{filteredActivities.map(renderActivity)}</div>
              : <EmptyState icon={CalendarDays} title="Aucune activité correspondante" description={activities.length ? "Aucun résultat ne correspond à vos filtres. Essayez une autre recherche." : "Le registre est prêt. Créez une activité pour commencer à structurer le calendrier ministériel."} action={canManage && !activities.length ? <button className="button button--quiet" type="button" onClick={openCreate}><CirclePlus size={15} /> Créer une activité</button> : undefined} />
          ) : (
            <>
              <div className="activity-calendar__header">
                <button className="icon-button" type="button" aria-label="Mois précédent" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft size={17} /></button>
                <h3>{monthLabel}</h3>
                <button className="icon-button" type="button" aria-label="Mois suivant" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight size={17} /></button>
              </div>
              <div className="activity-calendar" role="group" aria-label={`Calendrier des activités, ${monthLabel}`}>
                {weekDays.map((day) => <div className="activity-calendar__weekday" key={day}>{day}</div>)}
                {calendarCells.map((day, index) => {
                  const dayActivities = day === null ? [] : filteredActivities.filter((activity) => {
                    const date = new Date(activity.starts_at);
                    return date.getFullYear() === month.getFullYear() && date.getMonth() === month.getMonth() && date.getDate() === day;
                  });
                  return (
                    <div
                      className={`activity-calendar__day${day === null ? " is-empty" : ""}`}
                      key={`${month.getFullYear()}-${month.getMonth()}-${index}`}
                      aria-label={day === null ? undefined : `${day} ${monthLabel}${dayActivities.length ? `. Activités : ${dayActivities.map((activity) => activity.title).join(", ")}` : ""}`}
                    >
                      {day !== null && <span className="activity-calendar__date">{day}</span>}
                      {dayActivities.map((activity) => (
                        <button
                          type="button"
                          className={`activity-calendar__event activity-calendar__event--${activity.status}${selectedId === activity.id ? " is-selected" : ""}`}
                          key={activity.id}
                          title={`${activity.title} — ${formatDateTime(activity.starts_at)}`}
                          aria-pressed={selectedId === activity.id}
                          onClick={() => setSelectedId(activity.id)}
                        >
                          <span>{activity.title}</span>
                        </button>
                      ))}
                    </div>
                  );
                })}
              </div>
              {selectedActivity ? (
                <div className="activity-calendar-detail">
                  <div><span className="panel-kicker">{selectedActivity.reference}</span><h3>{selectedActivity.title}</h3><p><CalendarDays size={14} /> {formatDateTime(selectedActivity.starts_at)} · {selectedActivity.location}</p></div>
                  <div className="activity-calendar-detail__actions"><StatusBadge status={selectedActivity.status} />{activityActions(selectedActivity)}</div>
                </div>
              ) : <p className="activity-calendar__hint">Sélectionnez une activité dans le calendrier pour afficher ses détails.</p>}
            </>
          )
        )}
        <div className="table-footer"><span>{filteredActivities.length} activité(s)</span><span>Les brouillons restent privés jusqu’à leur validation.</span></div>
      </section>

      {modalOpen && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setModalOpen(false); }}>
          <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="activity-form-title">
            <div className="modal-card__header"><div><span className="panel-kicker">{editingActivity ? editingActivity.reference : "Nouveau registre"}</span><h2 id="activity-form-title">{editingActivity ? "Modifier le brouillon" : "Créer une activité"}</h2></div><button className="icon-button" type="button" aria-label="Fermer" disabled={busy} onClick={() => setModalOpen(false)}>×</button></div>
            <form className="modal-form" onSubmit={saveActivity}>
              <label className="form-control-label">Intitulé de l’activité<input name="title" minLength={3} maxLength={160} defaultValue={editingActivity?.title} required placeholder="Ex. Forum de l’entrepreneuriat" /></label>
              <label className="form-control-label">Type d’activité<select name="activityType" defaultValue={editingActivity?.activity_type || "conference"}>{Object.entries(typeLabels).map(([type, label]) => <option value={type} key={type}>{label}</option>)}</select></label>
              <div className="field-grid field-grid--two">
                <label className="form-control-label">Début<input name="startsAt" type="datetime-local" defaultValue={editingActivity?.starts_at || localDateTimeValue(new Date(Date.now() + 86_400_000))} required /></label>
                <label className="form-control-label">Fin<input name="endsAt" type="datetime-local" defaultValue={editingActivity?.ends_at || localDateTimeValue(new Date(Date.now() + 90_000_000))} required /></label>
              </div>
              <label className="form-control-label">Lieu<input name="location" minLength={2} maxLength={200} defaultValue={editingActivity?.location} required placeholder="Ex. Université de Kinshasa" /></label>
              <label className="form-control-label">Public cible<input name="targetAudience" maxLength={300} defaultValue={editingActivity?.target_audience} placeholder="Ex. Étudiants, entrepreneurs, partenaires" /></label>
              <label className="form-control-label">Description<textarea name="description" rows={4} maxLength={4000} defaultValue={editingActivity?.description} placeholder="Objectifs et informations utiles à la coordination" /></label>
              <div className="modal-actions"><button className="button button--quiet" type="button" disabled={busy} onClick={() => setModalOpen(false)}>Annuler</button><button className="button button--primary" type="submit" disabled={busy}>{busy ? "Enregistrement…" : editingActivity ? "Enregistrer les modifications" : "Enregistrer le brouillon"}<CirclePlus size={15} /></button></div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
