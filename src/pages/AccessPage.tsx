import { Check, Filter, ShieldCheck, UserPlus, UserRoundCog, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useAuth } from "../auth/AuthContext";
import { ErrorState, InlineNotice, LoadingState, PageHeader, StatusBadge, TableFrame } from "../components/PortalUI";
import { getApiErrorMessage, useResource } from "../hooks/useResource";
import { api } from "../lib/api";

type UserRecord = {
  id: string;
  nom: string;
  postnom: string;
  prenom: string;
  email: string;
  telephone: string;
  role: string | null;
  status: string;
  created_at: string;
};

const roles = [
  ["ministre", "Ministre"],
  ["vice_ministre", "Vice-ministre"],
  ["dircab", "Directeur de cabinet"],
  ["secretaire", "Secrétaire"],
  ["charge_formation", "Chargé de formation"],
  ["formateur", "Formateur"],
  ["communication", "Communication"],
  ["tresorier", "Trésorier"],
  ["responsable_pedagogique", "Responsable pédagogique"],
  ["responsable_technique", "Responsable technique"],
];

export default function AccessPage() {
  const { user: currentUser } = useAuth();
  const [filter, setFilter] = useState("pending");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; message: string } | null>(null);
  const { data, loading, error, refresh } = useResource<{ users: UserRecord[] }>(`/api/admin/users?status=${filter}`);

  async function createUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    if (values.get("password") !== values.get("confirmPassword")) {
      setNotice({ kind: "error", message: "La confirmation du mot de passe ne correspond pas." });
      return;
    }

    setCreateBusy(true);
    setNotice(null);
    try {
      await api("/api/admin/users", {
        method: "POST",
        body: JSON.stringify({
          nom: values.get("nom"),
          postnom: values.get("postnom"),
          prenom: values.get("prenom"),
          email: values.get("email"),
          telephone: values.get("telephone"),
          role: values.get("role"),
          password: values.get("password"),
        }),
      });
      form.reset();
      setCreateOpen(false);
      setNotice({ kind: "success", message: "Le compte est actif. La personne peut se connecter avec son e-mail et le mot de passe convenu." });
      if (filter === "active") refresh();
      else setFilter("active");
    } catch (cause) {
      setNotice({ kind: "error", message: getApiErrorMessage(cause) });
    } finally {
      setCreateBusy(false);
    }
  }

  async function updateUser(user: UserRecord, values: { status?: string; role?: string | null }) {
    setBusyId(user.id);
    setNotice(null);
    try {
      await api(`/api/admin/users/${user.id}`, { method: "PATCH", body: JSON.stringify(values) });
      setNotice({ kind: "success", message: "Les droits de ce compte ont été mis à jour." });
      refresh();
    } catch (cause) {
      setNotice({ kind: "error", message: getApiErrorMessage(cause) });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Administration des comptes"
        title="Accès & équipe"
        description={currentUser?.role === "dircab"
          ? "Consultez les demandes et les responsabilités attribuées au sein de l’équipe."
          : "Examinez les demandes, validez les comptes et attribuez les rôles nécessaires à chaque responsabilité."}
        actions={currentUser?.role === "ministre" && <button className="button button--primary" type="button" onClick={() => setCreateOpen(true)}><UserPlus size={16} /> Ajouter un membre</button>}
      />
      {notice && <InlineNotice kind={notice.kind} message={notice.message} onClose={() => setNotice(null)} />}
      <section className="panel management-panel">
        <div className="management-toolbar">
          <div className="panel-heading"><div><span className="panel-kicker">Répertoire administratif</span><h2>Comptes & demandes</h2></div></div>
          <div className="filter-control"><Filter size={15} /><label className="visually-hidden" htmlFor="access-filter">Filtrer les comptes</label>
            <select id="access-filter" value={filter} onChange={(event) => setFilter(event.target.value)}>
              <option value="pending">En attente</option><option value="active">Actifs</option><option value="disabled">Désactivés</option>
            </select>
          </div>
        </div>
        <div className="security-banner"><ShieldCheck size={17} /><span>{currentUser?.role === "ministre"
          ? "Les comptes créés ici sont actifs immédiatement. Attribuez un mot de passe initial à communiquer par un canal sécurisé ; chaque décision est journalisée."
          : "Les mots de passe et les secrets ne sont jamais visibles dans ce répertoire. Les décisions sont journalisées."}</span></div>
        {error && <ErrorState message={error} onRetry={refresh} />}
        {loading && !data ? <LoadingState label="Chargement du répertoire…" /> : (
          <TableFrame minWidth={920}>
            <thead><tr><th>Membre</th><th>Coordonnées</th><th>Rôle attribué</th><th>Statut</th><th>Demande</th><th>Actions</th></tr></thead>
            <tbody>
              {data?.users.map((user) => {
                const cannotManage = !["ministre", "responsable_technique"].includes(currentUser?.role || "") ||
                  user.id === currentUser?.id ||
                  (currentUser?.role === "responsable_technique" && user.role === "ministre");
                return (
                  <tr key={user.id}>
                    <td><strong className="table-primary">{user.prenom} {user.nom} {user.postnom}</strong><small className="table-subline">{user.email}</small></td>
                    <td>{user.telephone || "—"}</td>
                    <td>
                      <label className="visually-hidden" htmlFor={`role-${user.id}`}>Rôle pour {user.email}</label>
                      <select id={`role-${user.id}`} className="table-select" value={user.role || ""} onChange={(event) => void updateUser(user, { role: event.target.value || null })} disabled={busyId === user.id || cannotManage}>
                        <option value="">Attribuer un rôle</option>
                        {roles.filter(([value]) => currentUser?.role !== "responsable_technique" || !["ministre", "vice_ministre", "dircab"].includes(value)).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select>
                    </td>
                    <td><StatusBadge status={user.status} /></td>
                    <td className="table-muted">{new Intl.DateTimeFormat("fr-CD", { dateStyle: "medium" }).format(new Date(user.created_at))}</td>
                    <td>
                      <div className="table-actions">
                        {user.status !== "active"
                          ? <button className="icon-action icon-action--approve" type="button" disabled={busyId === user.id || !user.role || cannotManage} title="Activer l’accès" aria-label={`Activer l’accès de ${user.email}`} onClick={() => void updateUser(user, { status: "active" })}><Check size={16} /></button>
                          : <button className="icon-action icon-action--disable" type="button" disabled={busyId === user.id || cannotManage} title="Désactiver l’accès" aria-label={`Désactiver l’accès de ${user.email}`} onClick={() => void updateUser(user, { status: "disabled" })}><X size={16} /></button>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </TableFrame>
        )}
        {!loading && !error && !data?.users.length && (
          <div className="empty-state"><div className="empty-state__icon"><UserRoundCog size={21} /></div><h3>Aucun compte dans cette vue</h3><p>Les nouvelles demandes d’accès apparaîtront ici après leur soumission.</p></div>
        )}
        <div className="table-footer"><span>{data?.users.length || 0} compte(s) affiché(s)</span><span>Gestion des accès · FASEG</span></div>
      </section>

      {createOpen && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setCreateOpen(false); }}>
          <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="create-member-title">
            <div className="modal-card__header">
              <div><span className="panel-kicker">Nouvel accès ministériel</span><h2 id="create-member-title">Ajouter un membre</h2></div>
              <button className="icon-button" type="button" aria-label="Fermer" onClick={() => setCreateOpen(false)}>×</button>
            </div>
            <form className="modal-form" onSubmit={createUser}>
              <div className="field-grid field-grid--three">
                <label className="form-control-label">Nom<input name="nom" maxLength={100} required /></label>
                <label className="form-control-label">Postnom<input name="postnom" maxLength={100} required /></label>
                <label className="form-control-label">Prénom<input name="prenom" maxLength={100} required /></label>
              </div>
              <div className="field-grid field-grid--two">
                <label className="form-control-label">E-mail de connexion<input name="email" type="email" maxLength={254} autoComplete="email" required /></label>
                <label className="form-control-label">Téléphone<input name="telephone" type="tel" minLength={6} maxLength={40} required /></label>
              </div>
              <label className="form-control-label">Rôle institutionnel
                <select name="role" required defaultValue="">
                  <option value="" disabled>Choisir un rôle</option>
                  {roles.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <div className="field-grid field-grid--two">
                <label className="form-control-label">Mot de passe initial<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
                <label className="form-control-label">Confirmer le mot de passe<input name="confirmPassword" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
              </div>
              <div className="security-banner"><ShieldCheck size={16} /><span>Au moins 12 caractères. Ne réutilisez pas de mot de passe déjà partagé par e-mail ou messagerie.</span></div>
              <div className="modal-actions">
                <button className="button button--quiet" type="button" onClick={() => setCreateOpen(false)}>Annuler</button>
                <button className="button button--primary" type="submit" disabled={createBusy}>{createBusy ? "Création…" : "Créer le compte"}<UserPlus size={15} /></button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
