import { Activity, BadgeCheck, KeyRound, Save, ShieldCheck, UserRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { ErrorState, InlineNotice, LoadingState, PageHeader, StatusBadge } from "../components/PortalUI";
import { getApiErrorMessage, useResource } from "../hooks/useResource";
import { api } from "../lib/api";

type SettingsData = {
  roles: { value: string; label: string }[];
  sessionHours: number;
  passwordResetMinutes: number;
  audit: { id: string; action: string; entity: string; created_at: string; prenom: string | null; nom: string | null }[];
};

const roleDescriptions: Record<string, string> = {
  ministre: "Pilotage global et attribution des responsabilités administratives.",
  vice_ministre: "Suivi opérationnel des formations et des inscriptions, sans accès financier ni gestion des comptes.",
  dircab: "Consultation du tableau de bord et de l’équipe, sans modification des accès ni données financières.",
  secretaire: "Suivi des dossiers, inscriptions et activités pédagogiques.",
  charge_formation: "Création et suivi des formations ainsi que traitement des inscriptions.",
  formateur: "Consultation des formations et des inscriptions liées aux activités pédagogiques.",
  communication: "Consultation du catalogue des formations, sans données personnelles ou financières.",
  tresorier: "Accès au journal financier et au suivi des paiements.",
  responsable_pedagogique: "Gestion des formations et du traitement des inscriptions.",
  responsable_technique: "Gestion technique du portail et des accès administratifs.",
};

export default function SettingsPage() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; message: string } | null>(null);
  const { data, loading, error, refresh } = useResource<SettingsData>("/api/admin/settings");

  async function updateProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    setBusy(true);
    setNotice(null);
    try {
      const result = await api<{ user: typeof user }>("/api/account/profile", {
        method: "PATCH",
        body: JSON.stringify({
          nom: values.get("nom"),
          postnom: values.get("postnom"),
          prenom: values.get("prenom"),
          telephone: values.get("telephone"),
        }),
      });
      if (result.user) setUser(result.user);
      setNotice({ kind: "success", message: "Votre profil a été mis à jour." });
    } catch (cause) {
      setNotice({ kind: "error", message: getApiErrorMessage(cause) });
    } finally {
      setBusy(false);
    }
  }

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    if (values.get("password") !== values.get("confirmPassword")) {
      setNotice({ kind: "error", message: "La confirmation du mot de passe ne correspond pas." });
      return;
    }
    setPasswordBusy(true);
    setNotice(null);
    try {
      const result = await api<{ message: string }>("/api/account/password", {
        method: "POST",
        body: JSON.stringify({ currentPassword: values.get("currentPassword"), password: values.get("password") }),
      });
      form.reset();
      setUser(null);
      navigate("/login", { replace: true, state: { notice: result.message } });
    } catch (cause) {
      setNotice({ kind: "error", message: getApiErrorMessage(cause) });
    } finally {
      setPasswordBusy(false);
    }
  }

  return (
    <>
      <PageHeader eyebrow="Préférences & sécurité" title="Paramètres" description="Gérez les informations de votre compte et consultez les règles d’accès et l’activité administrative." />
      {notice && <InlineNotice kind={notice.kind} message={notice.message} onClose={() => setNotice(null)} />}

      <div className="settings-grid">
        <section className="panel settings-panel">
          <div className="panel-heading"><div><span className="panel-kicker">Informations personnelles</span><h2>Mon profil</h2></div><UserRound size={18} /></div>
          <form className="settings-form" onSubmit={updateProfile}>
            <div className="field-grid field-grid--two">
              <label className="form-control-label">Nom<input name="nom" defaultValue={user?.nom} maxLength={100} required /></label>
              <label className="form-control-label">Postnom<input name="postnom" defaultValue={user?.postnom} maxLength={100} required /></label>
            </div>
            <div className="field-grid field-grid--two">
              <label className="form-control-label">Prénom<input name="prenom" defaultValue={user?.prenom} maxLength={100} required /></label>
              <label className="form-control-label">Téléphone<input name="telephone" type="tel" defaultValue={user?.telephone} minLength={6} maxLength={40} required /></label>
            </div>
            <label className="form-control-label">E-mail institutionnel<input value={user?.email || ""} readOnly /></label>
            <div className="settings-form__footer"><span><BadgeCheck size={15} /> Rôle : {user?.role?.replaceAll("_", " ")}</span><button className="button button--primary" disabled={busy} type="submit"><Save size={15} /> {busy ? "Enregistrement…" : "Enregistrer"}</button></div>
          </form>
        </section>

        <section className="panel settings-panel">
          <div className="panel-heading"><div><span className="panel-kicker">Protection de compte</span><h2>Changer le mot de passe</h2></div><KeyRound size={18} /></div>
          <form className="settings-form" onSubmit={updatePassword}>
            <label className="form-control-label">Mot de passe actuel<input name="currentPassword" type="password" autoComplete="current-password" required /></label>
            <div className="field-grid field-grid--two">
              <label className="form-control-label">Nouveau mot de passe<input name="password" type="password" autoComplete="new-password" minLength={12} required /></label>
              <label className="form-control-label">Confirmation<input name="confirmPassword" type="password" autoComplete="new-password" minLength={12} required /></label>
            </div>
            <div className="security-banner"><ShieldCheck size={16} /><span>Le changement invalide toutes les sessions. Vous devrez vous reconnecter.</span></div>
            <div className="settings-form__footer"><span>Minimum 12 caractères</span><button className="button button--quiet" disabled={passwordBusy} type="submit">{passwordBusy ? "Mise à jour…" : "Mettre à jour"}</button></div>
          </form>
        </section>
      </div>

      <section className="panel settings-panel roles-panel">
        <div className="panel-heading"><div><span className="panel-kicker">Gouvernance des accès</span><h2>Rôles disponibles</h2></div><ShieldCheck size={18} /></div>
        <p className="panel-description">Les rôles sont attribués ou modifiés uniquement par un ministre ou un responsable technique autorisé. Ils sont contrôlés par l’API avant chaque opération.</p>
        {loading && !data ? <LoadingState label="Chargement des règles…" /> : error ? <ErrorState message={error} onRetry={refresh} /> : (
          <div className="role-cards">
            {data?.roles.map((role) => (
              <article className="role-card" key={role.value}>
                <div><strong>{role.label}</strong>{role.value === user?.role && <StatusBadge status="active" />}</div>
                <p>{roleDescriptions[role.value]}</p>
              </article>
            ))}
          </div>
        )}
        {data && <div className="session-policy"><span>Durée maximale d’une session <strong>{data.sessionHours} h</strong></span><span>Lien de réinitialisation <strong>{data.passwordResetMinutes} min</strong></span></div>}
      </section>

      <section className="panel settings-panel audit-panel">
        <div className="panel-heading"><div><span className="panel-kicker">Traçabilité</span><h2>Activité récente</h2></div><Activity size={18} /></div>
        {data?.audit.length ? (
          <div className="audit-list">
            {data.audit.map((event) => (
              <div className="audit-row" key={event.id}>
                <span className="audit-row__marker" />
                <span><strong>{event.action.replaceAll(".", " ")}</strong><small>{event.prenom} {event.nom} · {event.entity}</small></span>
                <time dateTime={event.created_at}>{new Intl.DateTimeFormat("fr-CD", { dateStyle: "medium", timeStyle: "short" }).format(new Date(event.created_at))}</time>
              </div>
            ))}
          </div>
        ) : !loading && <p className="panel-description">Aucune action administrative n’a encore été journalisée.</p>}
      </section>
    </>
  );
}
