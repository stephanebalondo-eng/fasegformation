import {
  Archive,
  ArrowUpRight,
  CalendarDays,
  Check,
  CirclePlus,
  ClipboardList,
  Clock3,
  FileText,
  Pencil,
  RotateCcw,
  Search,
  Send,
  UsersRound,
  XCircle,
} from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { EmptyState, ErrorState, InlineNotice, LoadingState, MetricCard, PageHeader, StatusBadge } from "../components/PortalUI";
import { getApiErrorMessage, useResource } from "../hooks/useResource";
import { api } from "../lib/api";
import {
  CALL_APPLICATION_READ_ROLES,
  CALL_APPROVAL_ROLES,
  CALL_MANAGE_ROLES,
  hasRole,
} from "../lib/roles";

type CallType = "participation" | "candidature" | "competition" | "scholarship" | "event" | "other";
type CallStatus = "draft" | "pending_review" | "published" | "closed" | "archived";
type ApplicationStatus = "submitted" | "reviewing" | "shortlisted" | "accepted" | "declined";
type ParticipationCall = {
  id: string;
  reference: string;
  call_type: CallType;
  title: string;
  summary: string;
  description: string;
  eligibility: string;
  instructions: string;
  opens_on: string;
  closes_on: string;
  status: CallStatus;
  application_count: number;
};
type CallApplication = {
  id: string;
  reference: string;
  full_name: string;
  email: string;
  phone: string;
  organization: string;
  motivation: string;
  status: ApplicationStatus;
  created_at: string;
};

const callTypeLabels: Record<CallType, string> = {
  participation: "Participation",
  candidature: "Candidature",
  competition: "Concours",
  scholarship: "Bourse",
  event: "Évènement",
  other: "Autre opportunité",
};

const callStatusLabels: Record<CallStatus, string> = {
  draft: "Brouillon",
  pending_review: "À valider",
  published: "Publié",
  closed: "Clôturé",
  archived: "Archivé",
};

const applicationStatusLabels: Record<ApplicationStatus, string> = {
  submitted: "Reçue",
  reviewing: "En examen",
  shortlisted: "Présélectionnée",
  accepted: "Retenue",
  declined: "Non retenue",
};

function localDateValue(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("fr-CD", { day: "2-digit", month: "short", year: "numeric" })
    .format(new Date(`${value}T00:00:00`));
}

function allowedCallTransitions(call: ParticipationCall, isLeadership: boolean) {
  switch (call.status) {
    case "draft":
      return [{ status: "pending_review" as const, label: "Soumettre pour validation", icon: Send }];
    case "pending_review":
      return isLeadership
        ? [
            { status: "published" as const, label: "Publier l’appel", icon: Check },
            { status: "draft" as const, label: "Renvoyer en brouillon", icon: RotateCcw },
          ]
        : [];
    case "published":
      return [{ status: "closed" as const, label: "Clôturer l’appel", icon: XCircle }];
    case "closed":
      return isLeadership ? [{ status: "archived" as const, label: "Archiver", icon: Archive }] : [];
    default:
      return [];
  }
}

function allowedApplicationTransitions(application: CallApplication, isLeadership: boolean): ApplicationStatus[] {
  switch (application.status) {
    case "submitted":
      return ["reviewing" as const];
    case "reviewing":
      return ["shortlisted" as const, ...(isLeadership ? ["accepted" as const, "declined" as const] : [])];
    case "shortlisted":
      return ["reviewing" as const, ...(isLeadership ? ["accepted" as const, "declined" as const] : [])];
    default:
      return [];
  }
}

export default function CallsPage() {
  const { user } = useAuth();
  const { data, loading, error, refresh } = useResource<{ calls: ParticipationCall[] }>("/api/calls");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCall, setEditingCall] = useState<ParticipationCall | null>(null);
  const [selectedCall, setSelectedCall] = useState<ParticipationCall | null>(null);
  const [applications, setApplications] = useState<CallApplication[] | null>(null);
  const [applicationsLoading, setApplicationsLoading] = useState(false);
  const [applicationsError, setApplicationsError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyCall, setBusyCall] = useState<string | null>(null);
  const [busyApplication, setBusyApplication] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; message: string } | null>(null);
  const calls = data?.calls ?? [];
  const canManage = hasRole(user?.role, CALL_MANAGE_ROLES);
  const canReadApplications = hasRole(user?.role, CALL_APPLICATION_READ_ROLES);
  const isLeadership = hasRole(user?.role, CALL_APPROVAL_ROLES);
  const pendingCount = calls.filter((call) => call.status === "pending_review").length;
  const publishedCount = calls.filter((call) => call.status === "published").length;
  const applicationCount = calls.reduce((total, call) => total + call.application_count, 0);
  const closedCount = calls.filter((call) => ["closed", "archived"].includes(call.status)).length;

  const filteredCalls = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("fr");
    return calls.filter((call) => {
      const matchesQuery = !normalizedQuery || [call.reference, call.title, call.summary]
        .some((value) => value.toLocaleLowerCase("fr").includes(normalizedQuery));
      return matchesQuery
        && (statusFilter === "all" || call.status === statusFilter)
        && (typeFilter === "all" || call.call_type === typeFilter);
    });
  }, [calls, query, statusFilter, typeFilter]);

  function openCreate() {
    setEditingCall(null);
    setModalOpen(true);
  }

  function openEdit(call: ParticipationCall) {
    setEditingCall(call);
    setModalOpen(true);
  }

  async function saveCall(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    const opensOn = String(values.get("opensOn") || "");
    const closesOn = String(values.get("closesOn") || "");
    if (closesOn < opensOn) {
      setNotice({ kind: "error", message: "La date de clôture doit être postérieure ou égale à la date d’ouverture." });
      return;
    }

    setBusy(true);
    setNotice(null);
    try {
      const body = JSON.stringify({
        callType: values.get("callType"),
        title: values.get("title"),
        summary: values.get("summary"),
        description: values.get("description"),
        eligibility: values.get("eligibility"),
        instructions: values.get("instructions"),
        opensOn,
        closesOn,
      });
      if (editingCall) {
        await api(`/api/calls/${editingCall.id}`, { method: "PATCH", body });
      } else {
        await api("/api/calls", { method: "POST", body });
      }
      setModalOpen(false);
      setEditingCall(null);
      setNotice({ kind: "success", message: editingCall ? "L’appel a été mis à jour." : "L’appel a été créé en brouillon." });
      refresh();
    } catch (cause) {
      setNotice({ kind: "error", message: getApiErrorMessage(cause) });
    } finally {
      setBusy(false);
    }
  }

  async function changeCallStatus(call: ParticipationCall, status: CallStatus) {
    if (!allowedCallTransitions(call, isLeadership).some((action) => action.status === status)) return;
    if (["closed", "archived"].includes(status) && !window.confirm(`${status === "closed" ? "Clôturer" : "Archiver"} « ${call.title} » ?`)) return;
    setBusyCall(call.id);
    setNotice(null);
    try {
      await api(`/api/calls/${call.id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
      setNotice({ kind: "success", message: `Appel : ${callStatusLabels[status].toLocaleLowerCase("fr")}.` });
      refresh();
    } catch (cause) {
      setNotice({ kind: "error", message: getApiErrorMessage(cause) });
    } finally {
      setBusyCall(null);
    }
  }

  async function openApplications(call: ParticipationCall) {
    setSelectedCall(call);
    setApplications(null);
    setApplicationsError(null);
    setApplicationsLoading(true);
    try {
      const result = await api<{ applications: CallApplication[] }>(`/api/calls/${call.id}/applications`);
      setApplications(result.applications);
    } catch (cause) {
      setApplicationsError(getApiErrorMessage(cause));
    } finally {
      setApplicationsLoading(false);
    }
  }

  async function changeApplicationStatus(application: CallApplication, status: ApplicationStatus) {
    if (!allowedApplicationTransitions(application, isLeadership).includes(status)) return;
    setBusyApplication(application.id);
    setApplicationsError(null);
    try {
      await api(`/api/call-applications/${application.id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
      setApplications((current) => current?.map((item) => item.id === application.id ? { ...item, status } : item) ?? current);
      setNotice({ kind: "success", message: `Candidature : ${applicationStatusLabels[status].toLocaleLowerCase("fr")}.` });
      refresh();
    } catch (cause) {
      setApplicationsError(getApiErrorMessage(cause));
    } finally {
      setBusyApplication(null);
    }
  }

  function callActions(call: ParticipationCall) {
    const actions = allowedCallTransitions(call, isLeadership);
    const canEdit = canManage && call.status === "draft";
    if (!actions.length && !canEdit && !canReadApplications) return null;
    return (
      <div className="call-admin-actions">
        {canEdit && <button className="button button--quiet" type="button" onClick={() => openEdit(call)}><Pencil size={14} /> Modifier</button>}
        {canReadApplications && call.status !== "draft" && (
          <button className="button button--quiet" type="button" onClick={() => void openApplications(call)}><UsersRound size={14} /> Candidatures ({call.application_count})</button>
        )}
        {call.status === "published" && call.closes_on >= localDateValue(new Date()) && (
          <Link className="button button--quiet" to={`/appels/${encodeURIComponent(call.reference)}`} target="_blank"><ArrowUpRight size={14} /> Page publique</Link>
        )}
        {actions.map(({ status, label, icon: Icon }) => (
          <button className={`button ${status === "published" ? "button--primary" : "button--quiet"}`} type="button" key={status} disabled={busyCall === call.id} onClick={() => void changeCallStatus(call, status)}>
            <Icon size={14} /> {busyCall === call.id ? "Mise à jour…" : label}
          </button>
        ))}
      </div>
    );
  }

  function renderCall(call: ParticipationCall) {
    return (
      <article className="call-admin-card" key={call.id}>
        <div className="call-admin-card__heading">
          <div><span className="call-admin-card__reference">{call.reference} · {callTypeLabels[call.call_type]}</span><h3>{call.title}</h3></div>
          <StatusBadge status={call.status} label={callStatusLabels[call.status]} />
        </div>
        <p>{call.summary}</p>
        <div className="call-admin-card__meta"><span><CalendarDays size={14} /> {formatDate(call.opens_on)} — {formatDate(call.closes_on)}</span><span><ClipboardList size={14} /> {call.application_count} candidature(s)</span></div>
        {callActions(call)}
      </article>
    );
  }

  const defaultOpensOn = localDateValue(new Date());
  const defaultClosesOn = localDateValue(new Date(Date.now() + 30 * 86_400_000));

  return (
    <>
      <PageHeader
        eyebrow="Opportunités publiques"
        title="Appels à participation"
        description="Préparez les opportunités, faites-les valider avant publication et suivez les candidatures dans un espace confidentiel."
        actions={canManage ? <button className="button button--primary" type="button" onClick={openCreate}><CirclePlus size={16} /> Nouvel appel</button> : undefined}
      />
      {notice && <InlineNotice kind={notice.kind} message={notice.message} onClose={() => setNotice(null)} />}
      <div className="security-banner call-privacy-note"><FileText size={16} /><span>Les appels approuvés sont publics. Les coordonnées et motivations des candidats ne sont accessibles qu’au Ministre, à la Vice-ministre, au DirCab et au Secrétariat.</span></div>

      <section className="metrics-grid call-metrics" aria-label="Synthèse des appels">
        <MetricCard label="À valider" value={pendingCount} note="Relecture du leadership" icon={Clock3} tone="gold" />
        <MetricCard label="Publiés" value={publishedCount} note="Visible sur le portail public" icon={FileText} tone="green" />
        <MetricCard label="Candidatures" value={applicationCount} note="Total des dossiers reçus" icon={UsersRound} tone="blue" />
        <MetricCard label="Clôturés" value={closedCount} note="Terminés ou archivés" icon={Check} tone="navy" />
      </section>

      <section className="panel management-panel call-admin-panel">
        <div className="call-admin-toolbar"><div className="panel-heading"><div><span className="panel-kicker">Gestion des opportunités</span><h2>Registre des appels</h2></div></div><span className="call-admin-count">{filteredCalls.length} appel(s)</span></div>
        <div className="call-admin-filters">
          <label className="call-admin-search"><Search size={16} /><span className="visually-hidden">Rechercher un appel</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher un appel…" /></label>
          <label className="filter-control"><span className="visually-hidden">Filtrer par statut</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">Tous les statuts</option>{Object.entries(callStatusLabels).map(([status, label]) => <option value={status} key={status}>{label}</option>)}</select></label>
          <label className="filter-control"><span className="visually-hidden">Filtrer par catégorie</span><select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}><option value="all">Toutes les catégories</option>{Object.entries(callTypeLabels).map(([type, label]) => <option value={type} key={type}>{label}</option>)}</select></label>
        </div>
        {error && <ErrorState message={error} onRetry={refresh} />}
        {loading && !data ? <LoadingState label="Chargement des appels…" /> : error && !data ? null : (
          filteredCalls.length
            ? <div className="call-admin-list">{filteredCalls.map(renderCall)}</div>
            : <EmptyState icon={FileText} title="Aucun appel correspondant" description={calls.length ? "Aucun appel ne correspond à vos filtres." : "Créez un brouillon pour préparer votre première opportunité publique."} action={canManage && !calls.length ? <button className="button button--quiet" type="button" onClick={openCreate}><CirclePlus size={15} /> Créer un appel</button> : undefined} />
        )}
        <div className="table-footer"><span>{filteredCalls.length} appel(s) affiché(s)</span><span>La publication est soumise à validation du leadership.</span></div>
      </section>

      {modalOpen && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setModalOpen(false); }}>
          <section className="modal-card call-form-modal" role="dialog" aria-modal="true" aria-labelledby="call-form-title">
            <div className="modal-card__header"><div><span className="panel-kicker">{editingCall ? editingCall.reference : "Publication institutionnelle"}</span><h2 id="call-form-title">{editingCall ? "Modifier le brouillon" : "Créer un appel"}</h2></div><button className="icon-button" type="button" aria-label="Fermer" disabled={busy} onClick={() => setModalOpen(false)}>×</button></div>
            <form className="modal-form" onSubmit={saveCall}>
              <div className="field-grid field-grid--two">
                <label className="form-control-label">Type d’opportunité<select name="callType" defaultValue={editingCall?.call_type || "participation"}>{Object.entries(callTypeLabels).map(([type, label]) => <option value={type} key={type}>{label}</option>)}</select></label>
                <label className="form-control-label">Intitulé<input name="title" minLength={5} maxLength={180} defaultValue={editingCall?.title} required placeholder="Ex. Appel à projets entrepreneuriaux" /></label>
              </div>
              <label className="form-control-label">Résumé public<textarea name="summary" rows={2} minLength={15} maxLength={400} defaultValue={editingCall?.summary} required placeholder="Une présentation courte de l’opportunité" /></label>
              <label className="form-control-label">Description détaillée<textarea name="description" rows={4} minLength={20} maxLength={6000} defaultValue={editingCall?.description} required placeholder="Objet, contexte et résultats attendus" /></label>
              <label className="form-control-label">Critères d’éligibilité<textarea name="eligibility" rows={3} minLength={5} maxLength={3000} defaultValue={editingCall?.eligibility} required placeholder="Qui peut candidater et sous quelles conditions ?" /></label>
              <label className="form-control-label">Modalités de candidature<textarea name="instructions" rows={3} minLength={5} maxLength={3000} defaultValue={editingCall?.instructions} required placeholder="Étapes et informations à fournir dans le formulaire" /></label>
              <div className="field-grid field-grid--two">
                <label className="form-control-label">Ouverture<input name="opensOn" type="date" defaultValue={editingCall?.opens_on || defaultOpensOn} required /></label>
                <label className="form-control-label">Clôture<input name="closesOn" type="date" defaultValue={editingCall?.closes_on || defaultClosesOn} required /></label>
              </div>
              <p className="call-form-note">Les coordonnées des candidats ne seront visibles que par les personnes habilitées. Aucun fichier ne sera demandé dans ce formulaire.</p>
              <div className="modal-actions"><button className="button button--quiet" type="button" disabled={busy} onClick={() => setModalOpen(false)}>Annuler</button><button className="button button--primary" type="submit" disabled={busy}>{busy ? "Enregistrement…" : editingCall ? "Enregistrer les modifications" : "Enregistrer le brouillon"}<FileText size={15} /></button></div>
            </form>
          </section>
        </div>
      )}

      {selectedCall && canReadApplications && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busyApplication) setSelectedCall(null); }}>
          <section className="modal-card call-applications-modal" role="dialog" aria-modal="true" aria-labelledby="call-applications-title">
            <div className="modal-card__header"><div><span className="panel-kicker">{selectedCall.reference} · {applications?.length ?? selectedCall.application_count} dossier(s)</span><h2 id="call-applications-title">Candidatures reçues</h2><p className="call-applications-modal__call-title">{selectedCall.title}</p></div><button className="icon-button" type="button" aria-label="Fermer" onClick={() => setSelectedCall(null)}>×</button></div>
            {applicationsError && <ErrorState message={applicationsError} onRetry={() => void openApplications(selectedCall)} />}
            {applicationsLoading ? <LoadingState label="Chargement des candidatures…" /> : applicationsError ? null : applications?.length ? (
              <div className="call-application-list">{applications.map((application) => {
                const nextStatuses = allowedApplicationTransitions(application, isLeadership);
                return (
                  <article className="call-application-card" key={application.id}>
                    <div className="call-application-card__heading"><div><span className="call-application-card__reference">{application.reference} · {formatDate(application.created_at.slice(0, 10))}</span><h3>{application.full_name}</h3>{application.organization && <span className="call-application-card__organization">{application.organization}</span>}</div><StatusBadge status={application.status} label={applicationStatusLabels[application.status]} /></div>
                    <div className="call-application-card__contact"><a href={`mailto:${application.email}`}>{application.email}</a><a href={`tel:${application.phone}`}>{application.phone}</a></div>
                    <p>{application.motivation}</p>
                    {!!nextStatuses.length && <label className="call-application-card__review">Mettre à jour le dossier
                      <select value="" disabled={busyApplication === application.id} onChange={(event) => { if (event.target.value) void changeApplicationStatus(application, event.target.value as ApplicationStatus); }}>
                        <option value="">Choisir une action</option>{nextStatuses.map((status) => <option value={status} key={status}>{applicationStatusLabels[status]}</option>)}
                      </select>
                    </label>}
                  </article>
                );
              })}</div>
            ) : <EmptyState icon={UsersRound} title="Aucune candidature reçue" description="Les dossiers apparaîtront ici après leur envoi par le formulaire public." />}
            <div className="modal-actions"><button className="button button--quiet" type="button" onClick={() => setSelectedCall(null)}>Fermer</button></div>
          </section>
        </div>
      )}
    </>
  );
}
