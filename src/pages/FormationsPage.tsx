import { BookOpenCheck, CalendarDays, CirclePlus, ClipboardList, Download, Trash2, UsersRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useAuth } from "../auth/AuthContext";
import { ErrorState, InlineNotice, LoadingState, PageHeader, StatusBadge, TableFrame } from "../components/PortalUI";
import { getApiErrorMessage, useResource } from "../hooks/useResource";
import { api } from "../lib/api";
import { ENROLLMENT_DELETE_ROLES, ENROLLMENT_MANAGER_ROLES, TRAINING_MANAGER_ROLES, hasRole } from "../lib/roles";

type Training = {
  id: string;
  code: string;
  title: string;
  description: string;
  starts_on: string | null;
  ends_on: string | null;
  capacity: number;
  fee_cents: number;
  currency: string;
  status: string;
  enrollment_count: number;
};

type Enrollment = {
  id: string;
  participant_name: string;
  participant_email: string;
  participant_phone: string;
  selected_module: string;
  formation_title: string;
  formation_code: string;
  status: string;
  created_at: string;
};

function formatDate(value: string | null) {
  if (!value) return "À planifier";
  return new Intl.DateTimeFormat("fr-CD", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(`${value}T00:00:00`));
}

function formatMoney(cents: number, currency: string) {
  return new Intl.NumberFormat("fr-CD", { style: "currency", currency, maximumFractionDigits: 0 }).format(cents / 100);
}

export default function FormationsPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<"formations" | "enrollments">("formations");
  const [createOpen, setCreateOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deletingEnrollmentId, setDeletingEnrollmentId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; message: string } | null>(null);
  const canManageTrainings = hasRole(user?.role, TRAINING_MANAGER_ROLES);
  const canManageEnrollments = hasRole(user?.role, ENROLLMENT_MANAGER_ROLES);
  const canDeleteEnrollments = hasRole(user?.role, ENROLLMENT_DELETE_ROLES);
  const trainings = useResource<{ formations: Training[] }>("/api/formations");
  const enrollments = useResource<{ enrollments: Enrollment[] }>("/api/enrollments");

  async function createTraining(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    setBusy(true);
    setNotice(null);
    try {
      await api("/api/formations", {
        method: "POST",
        body: JSON.stringify({
          code: values.get("code"),
          title: values.get("title"),
          description: values.get("description"),
          startsOn: values.get("startsOn") || null,
          endsOn: values.get("endsOn") || null,
          capacity: Number(values.get("capacity")),
          feeCents: Math.round(Number(values.get("fee")) * 100),
          currency: values.get("currency"),
          status: values.get("status"),
        }),
      });
      form.reset();
      setCreateOpen(false);
      setNotice({ kind: "success", message: "La formation a été créée." });
      trainings.refresh();
    } catch (error) {
      setNotice({ kind: "error", message: getApiErrorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  async function deleteTraining(training: Training) {
    if (!window.confirm(`Supprimer le brouillon « ${training.title} » ?`)) return;
    setNotice(null);
    try {
      await api(`/api/formations/${training.id}`, { method: "DELETE" });
      setNotice({ kind: "success", message: "Le brouillon a été supprimé." });
      trainings.refresh();
    } catch (error) {
      setNotice({ kind: "error", message: getApiErrorMessage(error) });
    }
  }

  async function updateEnrollment(enrollment: Enrollment, status: string) {
    setNotice(null);
    try {
      await api(`/api/enrollments/${enrollment.id}`, { method: "PATCH", body: JSON.stringify({ status }) });
      setNotice({ kind: "success", message: "Le statut de l’inscription a été actualisé." });
      enrollments.refresh();
      trainings.refresh();
    } catch (error) {
      setNotice({ kind: "error", message: getApiErrorMessage(error) });
    }
  }

  async function deleteEnrollment(enrollment: Enrollment) {
    if (!window.confirm(`Supprimer définitivement la demande de « ${enrollment.participant_name} » ?`)) return;
    setDeletingEnrollmentId(enrollment.id);
    setNotice(null);
    try {
      await api(`/api/enrollments/${enrollment.id}`, { method: "DELETE" });
      setNotice({ kind: "success", message: "La demande d’inscription a été supprimée." });
      enrollments.refresh();
      trainings.refresh();
    } catch (error) {
      setNotice({ kind: "error", message: getApiErrorMessage(error) });
    } finally {
      setDeletingEnrollmentId(null);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Offre pédagogique"
        title="Formations"
        description="Structurez les sessions de formation et suivez les demandes d’inscription depuis un espace unique."
        actions={tab === "formations" && canManageTrainings ? <button className="button button--primary" type="button" onClick={() => setCreateOpen(true)}><CirclePlus size={16} /> Nouvelle formation</button> : undefined}
      />
      {notice && <InlineNotice kind={notice.kind} message={notice.message} onClose={() => setNotice(null)} />}

      <section className="panel management-panel">
        <div className="management-toolbar">
          <div className="panel-heading"><div><span className="panel-kicker">Pilotage pédagogique</span><h2>{tab === "formations" ? "Catalogue des formations" : "Demandes d’inscription"}</h2></div></div>
          <div className="segmented-control" role="tablist" aria-label="Vue pédagogique">
            <button type="button" role="tab" aria-selected={tab === "formations"} className={tab === "formations" ? "is-selected" : ""} onClick={() => setTab("formations")}><BookOpenCheck size={15} /> Formations</button>
            <button type="button" role="tab" aria-selected={tab === "enrollments"} className={tab === "enrollments" ? "is-selected" : ""} onClick={() => setTab("enrollments")}><ClipboardList size={15} /> Inscriptions</button>
          </div>
        </div>

        {tab === "formations" ? (
          <>
            {trainings.error && <ErrorState message={trainings.error} onRetry={trainings.refresh} />}
            {trainings.loading && !trainings.data ? <LoadingState label="Chargement des formations…" /> : (
              <TableFrame minWidth={900}>
                <thead><tr><th>Formation</th><th>Calendrier</th><th>Inscriptions</th><th>Frais</th><th>Statut</th><th>Action</th></tr></thead>
                <tbody>{trainings.data?.formations.map((training) => (
                  <tr key={training.id}>
                    <td><strong className="table-primary">{training.title}</strong><small className="table-subline">{training.code}</small></td>
                    <td><span className="cell-with-icon"><CalendarDays size={14} /> {formatDate(training.starts_on)}{training.ends_on ? ` — ${formatDate(training.ends_on)}` : ""}</span></td>
                    <td><span className="cell-with-icon"><UsersRound size={14} /> {training.enrollment_count}{training.capacity ? ` / ${training.capacity}` : ""}</span></td>
                    <td>{formatMoney(training.fee_cents, training.currency)}</td>
                    <td><StatusBadge status={training.status} /></td>
                    <td>{canManageTrainings && training.status === "draft" && training.enrollment_count === 0 && <button className="icon-action icon-action--disable" type="button" onClick={() => void deleteTraining(training)} title="Supprimer le brouillon" aria-label={`Supprimer ${training.title}`}><Trash2 size={15} /></button>}</td>
                  </tr>
                ))}</tbody>
              </TableFrame>
            )}
            {!trainings.loading && !trainings.error && !trainings.data?.formations.length && (
              <div className="empty-state"><div className="empty-state__icon"><BookOpenCheck size={21} /></div><h3>Le catalogue est prêt à démarrer</h3><p>{canManageTrainings ? "Créez une première formation pour ouvrir le suivi pédagogique." : "Les formations publiées apparaîtront ici."}</p>{canManageTrainings && <button className="button button--quiet" type="button" onClick={() => setCreateOpen(true)}><CirclePlus size={15} /> Créer une formation</button>}</div>
            )}
            <div className="table-footer"><span>{trainings.data?.formations.length || 0} formation(s)</span><span>Les changements sont enregistrés dans Supabase.</span></div>
          </>
        ) : (
          <>
            {enrollments.error && <ErrorState message={enrollments.error} onRetry={enrollments.refresh} />}
            {enrollments.loading && !enrollments.data ? <LoadingState label="Chargement des inscriptions…" /> : (
              <TableFrame minWidth={920}>
                <thead><tr><th>Participant</th><th>Formation</th><th>Module souhaité</th><th>Contact</th><th>Reçue le</th><th>Statut</th>{canManageEnrollments && <th>Actions</th>}</tr></thead>
                <tbody>{enrollments.data?.enrollments.map((enrollment) => (
                  <tr key={enrollment.id}>
                    <td><strong className="table-primary">{enrollment.participant_name}</strong></td>
                    <td><strong className="table-primary">{enrollment.formation_title}</strong><small className="table-subline">{enrollment.formation_code}</small></td>
                    <td>{enrollment.selected_module || "—"}</td>
                    <td>{enrollment.participant_email}<small className="table-subline">{enrollment.participant_phone || "—"}</small></td>
                    <td className="table-muted">{formatDate(enrollment.created_at.slice(0, 10))}</td>
                    <td><StatusBadge status={enrollment.status} /></td>
                    {canManageEnrollments && <td>
                      <div className="table-actions">
                        <label className="visually-hidden" htmlFor={`enroll-${enrollment.id}`}>Statut pour {enrollment.participant_name}</label>
                        <select id={`enroll-${enrollment.id}`} className="table-select" value={enrollment.status} onChange={(event) => void updateEnrollment(enrollment, event.target.value)}>
                          <option value="pending">En attente</option><option value="confirmed">Confirmée</option><option value="cancelled">Annulée</option>
                        </select>
                        {canDeleteEnrollments && <button className="icon-action icon-action--disable" type="button" disabled={deletingEnrollmentId === enrollment.id} onClick={() => void deleteEnrollment(enrollment)} title="Supprimer la demande" aria-label={`Supprimer la demande de ${enrollment.participant_name}`}><Trash2 size={15} /></button>}
                      </div>
                    </td>}
                  </tr>
                ))}</tbody>
              </TableFrame>
            )}
            {!enrollments.loading && !enrollments.error && !enrollments.data?.enrollments.length && (
              <div className="empty-state"><div className="empty-state__icon"><ClipboardList size={21} /></div><h3>Aucune inscription à traiter</h3><p>Les inscriptions apparaîtront ici lorsqu’elles seront ajoutées au registre.</p></div>
            )}
            <div className="table-footer"><span>{enrollments.data?.enrollments.length || 0} inscription(s)</span><span>Statuts synchronisés en temps réel.</span></div>
          </>
        )}
      </section>

      {createOpen && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setCreateOpen(false); }}>
          <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="create-training-title">
            <div className="modal-card__header"><div><span className="panel-kicker">Nouveau programme</span><h2 id="create-training-title">Créer une formation</h2></div><button className="icon-button" type="button" aria-label="Fermer" onClick={() => setCreateOpen(false)}>×</button></div>
            <form className="modal-form" onSubmit={createTraining}>
              <div className="field-grid field-grid--two">
                <label className="form-control-label">Code de référence<input name="code" placeholder="EX. NUM-2026" maxLength={30} required /></label>
                <label className="form-control-label">Intitulé<input name="title" placeholder="Nom de la formation" minLength={3} maxLength={160} required /></label>
              </div>
              <label className="form-control-label">Description<textarea name="description" rows={3} maxLength={4000} placeholder="Objectifs et contenu du programme" /></label>
              <div className="field-grid field-grid--two">
                <label className="form-control-label">Date de début<input name="startsOn" type="date" /></label>
                <label className="form-control-label">Date de fin<input name="endsOn" type="date" /></label>
              </div>
              <div className="field-grid field-grid--three">
                <label className="form-control-label">Places<input name="capacity" type="number" min="0" max="100000" defaultValue="0" required /></label>
                <label className="form-control-label">Frais<input name="fee" type="number" min="0" step="0.01" defaultValue="0" required /></label>
                <label className="form-control-label">Devise<select name="currency"><option value="CDF">CDF</option><option value="USD">USD</option></select></label>
              </div>
              <label className="form-control-label">Publication<select name="status"><option value="draft">Brouillon</option><option value="published">Publier maintenant</option></select></label>
              <div className="modal-actions"><button className="button button--quiet" type="button" onClick={() => setCreateOpen(false)}>Annuler</button><button className="button button--primary" type="submit" disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer la formation"}<Download size={15} /></button></div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
