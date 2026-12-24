import { ArrowLeft, ArrowRight } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import AuthLayout from "../components/AuthLayout";
import { NoticeBox, PasswordField, PasswordStrength, SubmitButton, type Notice } from "../components/AuthControls";
import { getApiErrorMessage } from "../hooks/useResource";
import { api } from "../lib/api";

export default function ResetPasswordPage() {
  const [busy, setBusy] = useState(false);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get("token") || new URLSearchParams(window.location.hash.slice(1)).get("access_token") || "";
  const [ready, setReady] = useState(Boolean(token));
  const [notice, setNotice] = useState<Notice>(token ? null : { kind: "error", message: "Ce lien est absent ou invalide. Demandez un nouveau lien de réinitialisation." });
  const [password, setPassword] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    setNotice(null);
    const values = new FormData(form);
    if (values.get("password") !== values.get("confirmPassword")) {
      setNotice({ kind: "error", message: "Les mots de passe ne correspondent pas." });
      return;
    }
    if (!token) {
      setReady(false);
      setNotice({ kind: "error", message: "Ce lien est invalide ou a expiré. Demandez un nouveau lien de réinitialisation." });
      return;
    }

    setBusy(true);
    try {
      const result = await api<{ message: string }>("/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, password: String(values.get("password")) }),
      });
      setReady(false);
      setPassword("");
      form.reset();
      navigate("/reset-password", { replace: true });
      setNotice({ kind: "success", message: result.message });
    } catch (error) {
      setNotice({ kind: "error", message: getApiErrorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout eyebrow="Sécurité du compte" title="Choisir un nouveau mot de passe." description="Créez un mot de passe robuste pour sécuriser votre accès à l’espace administratif.">
      <Link className="back-link" to="/login"><ArrowLeft size={15} /> Retour à la connexion</Link>
      <NoticeBox notice={notice} />
      {ready && token ? (
        <form className="auth-form" onSubmit={handleSubmit}>
          <div>
            <PasswordField id="reset-password" name="password" label="Nouveau mot de passe" autoComplete="new-password" minLength={12} required onChange={(event) => setPassword(event.target.value)} />
            <PasswordStrength password={password} />
          </div>
          <PasswordField id="reset-confirm" name="confirmPassword" label="Confirmer le mot de passe" autoComplete="new-password" minLength={12} required />
          <SubmitButton busy={busy}>Modifier mon mot de passe</SubmitButton>
        </form>
      ) : (
        <Link className="submit-button submit-button--link" to={notice?.kind === "success" ? "/login" : "/forgot-password"}>
          {notice?.kind === "success" ? "Se connecter" : "Demander un nouveau lien"} <ArrowRight size={17} />
        </Link>
      )}
    </AuthLayout>
  );
}
