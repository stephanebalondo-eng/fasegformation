import { ArrowRight, Mail, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import AuthLayout from "../components/AuthLayout";
import { Field, NoticeBox, PasswordField, SubmitButton, type Notice } from "../components/AuthControls";
import { getApiErrorMessage } from "../hooks/useResource";
import { api, type ApiUser } from "../lib/api";

export default function LoginPage() {
  const { setUser, startupError } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const navigationNotice =
    typeof location.state === "object" &&
    location.state !== null &&
    "notice" in location.state &&
    typeof location.state.notice === "string"
      ? location.state.notice
      : null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    setNotice(null);
    setBusy(true);
    try {
      const values = new FormData(form);
      const result = await api<{ user: ApiUser }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: String(values.get("email")).trim(),
          password: String(values.get("password")),
        }),
      });
      setUser(result.user);
      navigate("/dashboard", { replace: true });
    } catch (error) {
      setNotice({ kind: "error", message: getApiErrorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout eyebrow="Espace administratif" title="Ravi de vous retrouver." description="Connectez-vous avec vos identifiants institutionnels pour accéder à votre espace.">
      <NoticeBox notice={notice || (navigationNotice ? { kind: "success", message: navigationNotice } : startupError ? { kind: "error", message: startupError } : null)} />
      <form className="auth-form" onSubmit={handleSubmit}>
        <Field id="login-email" name="email" label="Adresse e-mail" icon={Mail} type="email" placeholder="nom@unikin.ac.cd" autoComplete="username" required />
        <div className="field-with-link">
          <PasswordField id="login-password" name="password" label="Mot de passe" placeholder="Saisissez votre mot de passe" autoComplete="current-password" minLength={8} required />
          <Link className="inline-link" to="/forgot-password">Mot de passe oublié ?</Link>
        </div>
        <SubmitButton busy={busy}>Accéder à mon espace</SubmitButton>
      </form>
      <div className="form-divider"><span>Accès réservé</span></div>
      <p className="form-switch">Vous faites partie de l’équipe ? <Link to="/register">Demander un accès <ArrowRight size={14} /></Link></p>
      <div className="access-note"><ShieldCheck size={16} /><span>Réservé aux membres autorisés de l’administration FASEG.</span></div>
    </AuthLayout>
  );
}
