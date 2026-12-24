import {
  Archive,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  CirclePlus,
  Clock3,
  GraduationCap,
  Handshake,
  Lightbulb,
  Megaphone,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Search,
  Send,
  XCircle,
} from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { useAuth } from "../auth/AuthContext";
import { EmptyState, ErrorState, InlineNotice, LoadingState, MetricCard, PageHeader, StatusBadge } from "../components/PortalUI";
import { getApiErrorMessage, useResource } from "../hooks/useResource";
import { api } from "../lib/api";
import { INITIATIVE_APPROVAL_ROLES, INITIATIVE_MANAGE_ROLES, hasRole } from "../lib/roles";

type InitiativeType = "program" | "project";
type ThematicArea = "education" | "entrepreneurship" | "partnerships" | "communication" | "innovation" | "institutional" | "other";
type InitiativeStatus = "draft" | "pending_review" | "approved" | "in_progress" | "paused" | "completed" | "cancelled" | "archived";
type Initiative = {
  id: string;
  reference: string;
  initiative_type: InitiativeType;
  title: string;
  thematic_area: ThematicArea;
  objective: string;
  description: string;
  responsible: string;
  starts_on: string;
  ends_on: string;
  progress_percentage: number;
  status: InitiativeStatus;
};

const typeLabels: Record<InitiativeType, string> = {
  program: "Programme",
  project: "Projet",
};

const areaLabels: Record<ThematicArea, string> = {
  education: "Éducation & formation",
  entrepreneurship: "Entrepreneuriat",
  partnerships: "Partenariats",
  communication: "Communication",
  innovation: "Innovation",
  institutional: "Développement institutionnel",
  other: "Autre domaine",
};

const statusLabels: Record<InitiativeStatus, string> = {
  draft: "Brouillon",
  pending_review: "À valider",
  approved: "Validé",
  in_progress: "En cours",
  paused: "En pause",
  completed: "Terminé",
  cancelled: "Annulé",
  archived: "Archivé",
};

function localDateValue(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("fr-CD", { day: "2-digit", month: "short", year: "numeric" })
    .format(new Date(`${value}T00:00:00`));
}

function transitionFor(initiative: Initiative, isLeadership: boolean, canManage: boolean) {
  if (!canManage) return [];
  switch (initiative.status) {
    case "draft":
      return [{ status: "pending_review" as const, label: "Soumettre", icon: Send }];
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
        { status: "paused" as const, label: "Mettre en pause", icon: Pause },
        { status: "completed" as const, label: "Clôturer", icon: Check },
        { status: "cancelled" as const, label: "Annuler", icon: XCircle },
      ];
    case "paused":
      return [
        { status: "in_progress" as const, label: "Reprendre", icon: Play },
        { status: "cancelled" as const, label: "Annuler", icon: XCircle },
      ];
    case "completed":
    case "cancelled":
      return isLeadership ? [{ status: "archived" as const, label: "Archiver", icon: Archive }] : [];
    default:
      return [];
  }
}

function AreaIcon({ area }: { area: ThematicArea }) {
  if (area === "education") return <GraduationCap size={15} />;
  if (area === "partnerships") return <Handshake size={15} />;
  if (area === "communication") return <Megaphone size={15} />;
  if (area === "innovation") return <Lightbulb size={15} />;
  return <BriefcaseBusiness size={15} />;
}

export default function InitiativesPage() {
  const { user } = useAuth();
  const { data, loading, error, refresh } = useResource<{ initiatives: Initiative[] }>("/api/initiatives");
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingInitiative, setEditingInitiative] = useState<Initiative | null>(null);
  const [progressInitiative, setProgressInitiative] = useState<Initiative | null>(null);
  const [progressValue, setProgressValue] = useState(0);
  const [busy, setBusy] = useState(false);
  const [busyInitiative, setBusyInitiative] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; message: string } | null>(null);
  const initiatives = data?.initiatives ?? [];
  const canManage = hasRole(user?.role, INITIATIVE_MANAGE_ROLES);
  const isLeadership = hasRole(user?.role, INITIATIVE_APPROVAL_ROLES);
  const pendingCount = initiatives.filter((initiative) => initiative.status === "pending_review").length;
  const activeCount = initiatives.filter((initiative) => initiative.status === "in_progress").length;
  const pausedCount = initiatives.filter((initiative) => initiative.status === "paused").length;
  const completedCount = initiatives.filter((initiative) => initiative.status === "completed").length;

  const filteredInitiatives = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("fr");
    return initiatives.filter((initiative) => {
      const matchesQuery = !normalizedQuery || [
        initiative.reference,
        initiative.title,
        initiative.objective,
        initiative.responsible,
      ].some((value) => value.toLocaleLowerCase("fr").includes(normalizedQuery));
      return matchesQuery
        && (typeFilter === "all" || initiative.initiative_type === typeFilter)
        && (statusFilter === "all" || initiative.status === statusFilter);
    });
  }, [initiatives, query, statusFilter, typeFilter]);

  function openCreate() {
    setEditingInitiative(null);
    setModalOpen(true);
  }

  function openEdit(initiative: Initiative) {
    setEditingInitiative(initiative);
    setModalOpen(true);
  }

  async function saveInitiative(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    const startsOn = String(values.get("startsOn") || "");
    const endsOn = String(values.get("endsOn") || "");
    if (endsOn < startsOn) {
      setNotice({ kind: "error", message: "La date de fin doit être postérieure ou égale à la date de début." });
      return;
    }

    setBusy(true);
    setNotice(null);
    try {
      const body = JSON.stringify({
        initiativeType: values.get("initiativeType"),
        title: values.get("title"),
        thematicArea: values.get("thematicArea"),
        objective: values.get("objective"),
        description: values.get("description"),
        responsible: values.get("responsible"),
        startsOn,
        endsOn,
      });
      if (editingInitiative) {
        await api(`/api/initiatives/${editingInitiative.id}`, { method: "PATCH", body });
      } else {
        await api("/api/initiatives", { method: "POST", body });
      }
      setModalOpen(false);
      setEditingInitiative(null);
      setNotice({ kind: "success", message: editingInitiative ? "Le dossier a été mis à jour." : "Le dossier a été créé en brouillon." });
      refresh();
    } catch (cause) {
      setNotice({ kind: "error", message: getApiErrorMessage(cause) });
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(initiative: Initiative, status: InitiativeStatus) {
    if (!transitionFor(initiative, isLeadership, canManage).some((action) => action.status === status)) return;
    if (status === "cancelled" && !window.confirm(`Annuler « ${initiative.title} » ?`)) return;
    setBusyInitiative(initiative.id);
    setNotice(null);
    try {
      await api(`/api/initiatives/${initiative.id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
      setNotice({ kind: "success", message: `Dossier : ${statusLabels[status].toLocaleLowerCase("fr")}.` });
      refresh();
    } catch (cause) {
      setNotice({ kind: "error", message: getApiErrorMessage(cause) });
    } finally {
      setBusyInitiative(null);
    }
  }

  function openProgress(initiative: Initiative) {
    setProgressInitiative(initiative);
    setProgressValue(initiative.progress_percentage);
  }

  async function saveProgress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!progressInitiative) return;
    setBusy(true);
    setNotice(null);
    try {
      await api(`/api/initiatives/${progressInitiative.id}/progress`, {
        method: "PATCH",
        body: JSON.stringify({ progressPercentage: progressValue }),
      });
      setProgressInitiative(null);
      setNotice({ kind: "success", message: "L’avancement a été actualisé." });
      refresh();
    } catch (cause) {
      setNotice({ kind: "error", message: getApiErrorMessage(cause) });
    } finally {
      setBusy(false);
    }
  }

  function initiativeActions(initiative: Initiative) {
    const actions = transitionFor(initiative, isLeadership, canManage);
    const canUpdateProgress = canManage && ["in_progress", "paused"].includes(initiative.status);
    if (!actions.length && !(canManage && initiative.status === "draft") && !canUpdateProgress) return null;
    return (
      <div className="initiative-actions">
        {canManage && initiative.status === "draft" && (
          <button className="button button--quiet" type="button" onClick={() => openEdit(initiative)}><Pencil size={14} /> Modifier</button>
        )}
        {canUpdateProgress && (
          <button className="button button--quiet" type="button" onClick={() => openProgress(initiative)}>Actualiser l’avancement</button>
        )}
        {actions.map(({ status, label, icon: Icon }) => (
          <button
            className={`button ${status === "approved" || status === "completed" ? "button--primary" : "button--quiet"}`}
            type="button"
            key={status}
            disabled={busyInitiative === initiative.id}
            onClick={() => void changeStatus(initiative, status)}
          >
            <Icon size={14} /> {busyInitiative === initiative.id ? "Mise à jour…" : label}
          </button>
        ))}
      </div>
    );
  }

  function renderInitiative(initiative: Initiative) {
    return (
      <article className="initiative-card" key={initiative.id}>
        <div className="initiative-card__heading">
          <div className="initiative-card__title">
            <span className={`initiative-card__icon initiative-card__icon--${initiative.thematic_area}`}><AreaIcon area={initiative.thematic_area} /></span>
            <div><div className="initiative-card__eyebrow"><span>{initiative.reference}</span><StatusBadge status={initiative.status} label={statusLabels[initiative.status]} /></div><h3>{initiative.title}</h3></div>
          </div>
          <span className="initiative-card__type">{typeLabels[initiative.initiative_type]}</span>
        </div>
        <div className="initiative-card__body">
          <span className="initiative-card__area">{areaLabels[initiative.thematic_area]}</span>
          <p className="initiative-card__objective">{initiative.objective}</p>
          {initiative.description && <p className="initiative-card__description">{initiative.description}</p>}
        </div>
        <div className="initiative-card__meta">
          <span><CalendarDays size={14} /> {formatDate(initiative.starts_on)} — {formatDate(initiative.ends_on)}</span>
          <span><BriefcaseBusiness size={14} /> Responsable : {initiative.responsible}</span>
        </div>
        <div className="initiative-progress">
          <div className="initiative-progress__label"><span>Avancement</span><strong>{initiative.progress_percentage}%</strong></div>
          <div className="initiative-progress__track" role="progressbar" aria-label={`Avancement de ${initiative.title}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={initiative.progress_percentage}>
            <span style={{ width: `${initiative.progress_percentage}%` }} />
          </div>
        </div>
        {initiativeActions(initiative)}
      </article>
    );
  }

  const defaultStart = localDateValue(new Date());
  const defaultEnd = localDateValue(new Date(new Date().getFullYear(), new Date().getMonth() + 6, new Date().getDate()));

  return (
    <>
      <PageHeader
        eyebrow="Portefeuille institutionnel"
        title="Programmes & projets"
        description="Définissez les objectifs, les responsables et les échéances, puis suivez l’avancement des initiatives de la délégation."
        actions={canManage ? <button className="button button--primary" type="button" onClick={openCreate}><CirclePlus size={16} /> Nouveau dossier</button> : undefined}
      />
      {notice && <InlineNotice kind={notice.kind} message={notice.message} onClose={() => setNotice(null)} />}

      <section className="metrics-grid initiative-metrics" aria-label="Synthèse des programmes et projets">
        <MetricCard label="À valider" value={pendingCount} note="Décision du leadership" icon={Clock3} tone="gold" />
        <MetricCard label="En cours" value={activeCount} note="Réalisation active" icon={Play} tone="green" />
        <MetricCard label="En pause" value={pausedCount} note="À réexaminer" icon={Pause} tone="blue" />
        <MetricCard label="Terminés" value={completedCount} note="Prêts à archiver" icon={Check} tone="navy" />
      </section>

      <section className="panel management-panel initiative-panel">
        <div className="initiative-toolbar">
          <div className="panel-heading"><div><span className="panel-kicker">Vision d’ensemble</span><h2>Portefeuille des initiatives</h2></div></div>
          <span className="initiative-count">{filteredInitiatives.length} dossier(s)</span>
        </div>
        <div className="initiative-filters">
          <label className="initiative-search"><Search size={16} /><span className="visually-hidden">Rechercher un dossier</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher un programme ou projet…" /></label>
          <label className="filter-control"><span className="visually-hidden">Filtrer par type</span><select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}><option value="all">Programmes & projets</option>{Object.entries(typeLabels).map(([type, label]) => <option value={type} key={type}>{label}s</option>)}</select></label>
          <label className="filter-control"><span className="visually-hidden">Filtrer par statut</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">Tous les statuts</option>{Object.entries(statusLabels).map(([status, label]) => <option value={status} key={status}>{label}</option>)}</select></label>
        </div>
        {error && <ErrorState message={error} onRetry={refresh} />}
        {loading && !data ? <LoadingState label="Chargement du portefeuille…" /> : error && !data ? null : (
          filteredInitiatives.length
            ? <div className="initiative-list">{filteredInitiatives.map(renderInitiative)}</div>
            : <EmptyState
                icon={BriefcaseBusiness}
                title="Aucun dossier correspondant"
                description={initiatives.length ? "Aucun résultat ne correspond à vos filtres. Essayez une autre recherche." : "Le portefeuille est prêt. Créez un premier programme ou projet pour structurer les priorités de la délégation."}
                action={canManage && !initiatives.length ? <button className="button button--quiet" type="button" onClick={openCreate}><CirclePlus size={15} /> Créer un dossier</button> : undefined}
              />
        )}
        <div className="table-footer"><span>{filteredInitiatives.length} dossier(s) affiché(s)</span><span>Les budgets et données financières restent hors de ce registre.</span></div>
      </section>

      {modalOpen && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setModalOpen(false); }}>
          <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="initiative-form-title">
            <div className="modal-card__header"><div><span className="panel-kicker">{editingInitiative ? editingInitiative.reference : "Nouveau portefeuille"}</span><h2 id="initiative-form-title">{editingInitiative ? "Modifier le brouillon" : "Créer un dossier"}</h2></div><button className="icon-button" type="button" aria-label="Fermer" disabled={busy} onClick={() => setModalOpen(false)}>×</button></div>
            <form className="modal-form" onSubmit={saveInitiative}>
              <div className="field-grid field-grid--two">
                <label className="form-control-label">Nature du dossier<select name="initiativeType" defaultValue={editingInitiative?.initiative_type || "project"}>{Object.entries(typeLabels).map(([type, label]) => <option value={type} key={type}>{label}</option>)}</select></label>
                <label className="form-control-label">Domaine<select name="thematicArea" defaultValue={editingInitiative?.thematic_area || "entrepreneurship"}>{Object.entries(areaLabels).map(([area, label]) => <option value={area} key={area}>{label}</option>)}</select></label>
              </div>
              <label className="form-control-label">Intitulé<input name="title" minLength={3} maxLength={160} defaultValue={editingInitiative?.title} required placeholder="Ex. Programme d’accompagnement entrepreneurial" /></label>
              <label className="form-control-label">Objectif principal<textarea name="objective" rows={3} minLength={8} maxLength={1000} defaultValue={editingInitiative?.objective} required placeholder="Résultat concret attendu pour la délégation ou ses bénéficiaires" /></label>
              <label className="form-control-label">Description complémentaire<textarea name="description" rows={3} maxLength={4000} defaultValue={editingInitiative?.description} placeholder="Périmètre, approche et informations de coordination" /></label>
              <label className="form-control-label">Responsable désigné<input name="responsible" minLength={2} maxLength={120} defaultValue={editingInitiative?.responsible} required placeholder="Nom de la personne ou de l’équipe responsable" /></label>
              <div className="field-grid field-grid--two">
                <label className="form-control-label">Date de début<input name="startsOn" type="date" defaultValue={editingInitiative?.starts_on || defaultStart} required /></label>
                <label className="form-control-label">Échéance prévue<input name="endsOn" type="date" defaultValue={editingInitiative?.ends_on || defaultEnd} required /></label>
              </div>
              <div className="modal-actions"><button className="button button--quiet" type="button" disabled={busy} onClick={() => setModalOpen(false)}>Annuler</button><button className="button button--primary" type="submit" disabled={busy}>{busy ? "Enregistrement…" : editingInitiative ? "Enregistrer les modifications" : "Enregistrer le brouillon"}<CirclePlus size={15} /></button></div>
            </form>
          </section>
        </div>
      )}

      {progressInitiative && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setProgressInitiative(null); }}>
          <section className="modal-card initiative-progress-modal" role="dialog" aria-modal="true" aria-labelledby="initiative-progress-title">
            <div className="modal-card__header"><div><span className="panel-kicker">{progressInitiative.reference}</span><h2 id="initiative-progress-title">Actualiser l’avancement</h2></div><button className="icon-button" type="button" aria-label="Fermer" disabled={busy} onClick={() => setProgressInitiative(null)}>×</button></div>
            <form className="modal-form" onSubmit={saveProgress}>
              <p className="initiative-progress-modal__title">{progressInitiative.title}</p>
              <label className="form-control-label" htmlFor="initiative-progress-range">Progression du dossier</label>
              <div className="initiative-progress-input"><input id="initiative-progress-range" type="range" min="0" max="100" step="5" value={progressValue} onChange={(event) => setProgressValue(Number(event.target.value))} /><output htmlFor="initiative-progress-range">{progressValue}%</output></div>
              <div className="modal-actions"><button className="button button--quiet" type="button" disabled={busy} onClick={() => setProgressInitiative(null)}>Annuler</button><button className="button button--primary" type="submit" disabled={busy}>{busy ? "Actualisation…" : "Enregistrer l’avancement"}<Check size={15} /></button></div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
