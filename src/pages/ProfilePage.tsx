import { BadgeCheck, Camera, KeyRound, Save, ShieldCheck, UserRound } from "lucide-react";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import UserAvatar from "../components/UserAvatar";
import { InlineNotice, LoadingState, PageHeader } from "../components/PortalUI";
import { getApiErrorMessage } from "../hooks/useResource";
import { api, type ApiUser } from "../lib/api";
import { roleLabel } from "../lib/roles";

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const AVATAR_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const fileInput = useRef<HTMLInputElement>(null);
  const [profileBusy, setProfileBusy] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; message: string } | null>(null);

  async function updateProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    setProfileBusy(true);
    setNotice(null);
    try {
      const result = await api<{ user: ApiUser }>("/api/account/profile", {
        method: "PATCH",
        body: JSON.stringify({
          nom: values.get("nom"),
          postnom: values.get("postnom"),
          prenom: values.get("prenom"),
          telephone: values.get("telephone"),
        }),
      });
      setUser(result.user);
      setNotice({ kind: "success", message: "Vos informations ont été mises à jour." });
    } catch (cause) {
      setNotice({ kind: "error", message: getApiErrorMessage(cause) });
    } finally {
      setProfileBusy(false);
    }
  }

  async function uploadAvatar(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (!AVATAR_TYPES.has(file.type)) {
      setNotice({ kind: "error", message: "Choisissez une photo au format JPG, PNG ou WebP." });
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setNotice({ kind: "error", message: "La photo doit faire 5 Mo ou moins." });
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setAvatarPreview(previewUrl);
    setAvatarBusy(true);
    setNotice(null);
    try {
      const result = await api<{ user: ApiUser }>("/api/account/avatar", {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });
      setUser(result.user);
      setNotice({ kind: "success", message: "Votre photo de profil a été mise à jour." });
    } catch (cause) {
      setNotice({ kind: "error", message: getApiErrorMessage(cause) });
    } finally {
      URL.revokeObjectURL(previewUrl);
      setAvatarPreview(null);
      setAvatarBusy(false);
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

  if (!user) return <LoadingState label="Chargement de votre compte…" />;

  return (
    <>
      <PageHeader
        eyebrow="Espace personnel"
        title="Mon compte"
        description="Consultez vos informations, personnalisez votre profil et protégez votre accès."
      />
      {notice && <InlineNotice kind={notice.kind} message={notice.message} onClose={() => setNotice(null)} />}

      <section className="panel profile-hero">
        <div className="profile-hero__identity">
          <UserAvatar user={user} size="profile" previewUrl={avatarPreview} />
          <div className="profile-hero__copy">
            <span className="panel-kicker">Profil utilisateur</span>
            <h2>{user.prenom} {user.postnom} {user.nom}</h2>
            <p>{user.email}</p>
            <div className="profile-badges">
              <span><BadgeCheck size={14} /> Compte actif</span>
              <span><ShieldCheck size={14} /> {roleLabel(user.role)}</span>
            </div>
          </div>
        </div>
        <div className="profile-avatar-control">
          <input
            ref={fileInput}
            className="profile-file-input"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label="Choisir une photo de profil"
            onChange={uploadAvatar}
          />
          <button
            className="button button--primary"
            type="button"
            disabled={avatarBusy}
            onClick={() => fileInput.current?.click()}
          >
            <Camera size={16} /> {avatarBusy ? "Envoi de la photo…" : user.avatarUrl ? "Changer la photo" : "Ajouter une photo"}
          </button>
          <small>Photo privée · galerie ou ordinateur · JPG, PNG ou WebP · 5 Mo maximum</small>
        </div>
      </section>

      <div className="settings-grid profile-panels">
        <section className="panel settings-panel">
          <div className="panel-heading">
            <div><span className="panel-kicker">Informations personnelles</span><h2>Vos coordonnées</h2></div>
            <UserRound size={18} />
          </div>
          <form className="settings-form" onSubmit={updateProfile}>
            <div className="field-grid field-grid--two">
              <label className="form-control-label">Nom<input name="nom" defaultValue={user.nom} maxLength={100} required /></label>
              <label className="form-control-label">Postnom<input name="postnom" defaultValue={user.postnom} maxLength={100} required /></label>
            </div>
            <div className="field-grid field-grid--two">
              <label className="form-control-label">Prénom<input name="prenom" defaultValue={user.prenom} maxLength={100} required /></label>
              <label className="form-control-label">Téléphone<input name="telephone" type="tel" defaultValue={user.telephone} minLength={6} maxLength={40} required /></label>
            </div>
            <label className="form-control-label">Adresse e-mail<input value={user.email} readOnly /></label>
            <div className="settings-form__footer">
              <span><BadgeCheck size={15} /> Vos informations de compte</span>
              <button className="button button--primary" disabled={profileBusy} type="submit">
                <Save size={15} /> {profileBusy ? "Enregistrement…" : "Enregistrer"}
              </button>
            </div>
          </form>
        </section>

        <section className="panel settings-panel">
          <div className="panel-heading">
            <div><span className="panel-kicker">Protection de compte</span><h2>Changer le mot de passe</h2></div>
            <KeyRound size={18} />
          </div>
          <form className="settings-form" onSubmit={updatePassword}>
            <label className="form-control-label">Mot de passe actuel<input name="currentPassword" type="password" autoComplete="current-password" required /></label>
            <div className="field-grid field-grid--two">
              <label className="form-control-label">Nouveau mot de passe<input name="password" type="password" autoComplete="new-password" minLength={12} required /></label>
              <label className="form-control-label">Confirmation<input name="confirmPassword" type="password" autoComplete="new-password" minLength={12} required /></label>
            </div>
            <div className="security-banner"><ShieldCheck size={16} /><span>Le changement invalide toutes les sessions. Vous devrez vous reconnecter.</span></div>
            <div className="settings-form__footer">
              <span>Minimum 12 caractères</span>
              <button className="button button--quiet" disabled={passwordBusy} type="submit">
                {passwordBusy ? "Mise à jour…" : "Mettre à jour"}
              </button>
            </div>
          </form>
        </section>
      </div>
    </>
  );
}
