import { ArrowLeft, KeyRound, Mail } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import AuthLayout from "../components/AuthLayout";
import { Field, NoticeBox, SubmitButton, type Notice } from "../components/AuthControls";
import { getApiErrorMessage } from "../hooks/useResource";
import { api } from "../lib/api";

export default function ForgotPasswordPage() {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    setNotice(null);
    setBusy(true);
    try {
      const result = await api<{ message: string }>("/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: String(new FormData(form).get("email")).trim().toLowerCase() }),
      });
      form.reset();
      setNotice({ kind: "success", message: result.message });
    } catch (error) {
      setNotice({ kind: "error", message: getApiErrorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout eyebrow="Sécurité du compte" title="Retrouver l’accès." description="Saisissez l’adresse e-mail associée à votre compte. Nous vous enverrons les instructions nécessaires.">
      <Link className="back-link" to="/login"><ArrowLeft size={15} /> Retour à la connexion</Link>
      <NoticeBox notice={notice} />
      <form className="auth-form" onSubmit={handleSubmit}>
        <Field id="forgot-email" name="email" label="Adresse e-mail" icon={Mail} type="email" autoComplete="email" placeholder="nom@unikin.ac.cd" required />
        <SubmitButton busy={busy}>Envoyer les instructions</SubmitButton>
      </form>
      <div className="privacy-note"><KeyRound size={16} /><span>Pour votre sécurité, nous ne révélons jamais si une adresse est enregistrée.</span></div>
    </AuthLayout>
  );
}
