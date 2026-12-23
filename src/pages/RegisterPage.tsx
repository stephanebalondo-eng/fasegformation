import { ArrowRight, Mail, Phone, ShieldCheck, UserRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import AuthLayout from "../components/AuthLayout";
import { Field, NoticeBox, PasswordField, PasswordStrength, SubmitButton, type Notice } from "../components/AuthControls";
import { getApiErrorMessage } from "../hooks/useResource";
import { api } from "../lib/api";

export default function RegisterPage() {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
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

    setBusy(true);
    try {
      const result = await api<{ message: string }>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          nom: String(values.get("nom")).trim(),
          postnom: String(values.get("postnom")).trim(),
          prenom: String(values.get("prenom")).trim(),
          email: String(values.get("email")).trim().toLowerCase(),
          telephone: String(values.get("telephone")).trim(),
          password: String(values.get("password")),
        }),
      });
      form.reset();
      setPassword("");
      setNotice({ kind: "success", message: result.message });
    } catch (error) {
      setNotice({ kind: "error", message: getApiErrorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout eyebrow="Demande d’accès" title="Rejoindre l’équipe." description="Renseignez ces quelques informations. Chaque demande est examinée par l’administration avant activation.">
      <NoticeBox notice={notice} />
      <form className="auth-form auth-form--register" onSubmit={handleSubmit}>
        <div className="field-grid field-grid--three">
          <Field id="register-nom" name="nom" label="Nom" icon={UserRound} autoComplete="family-name" required />
          <Field id="register-postnom" name="postnom" label="Postnom" icon={UserRound} required />
          <Field id="register-prenom" name="prenom" label="Prénom" icon={UserRound} autoComplete="given-name" required />
        </div>
        <div className="field-grid field-grid--two">
          <Field id="register-email" name="email" label="Adresse e-mail" icon={Mail} type="email" autoComplete="email" placeholder="nom@unikin.ac.cd" required />
          <Field id="register-phone" name="telephone" label="Téléphone" icon={Phone} type="tel" autoComplete="tel" placeholder="+243 ..." required />
        </div>
        <div className="field-grid field-grid--two">
          <div>
            <PasswordField id="register-password" name="password" label="Mot de passe" autoComplete="new-password" minLength={12} required onChange={(event) => setPassword(event.target.value)} />
            <PasswordStrength password={password} />
          </div>
          <PasswordField id="register-confirm" name="confirmPassword" label="Confirmer le mot de passe" autoComplete="new-password" minLength={12} required />
        </div>
        <div className="role-notice"><ShieldCheck size={16} /><span>Les rôles et privilèges sont attribués exclusivement par un administrateur autorisé.</span></div>
        <SubmitButton busy={busy}>Envoyer ma demande</SubmitButton>
      </form>
      <div className="form-divider"><span>Déjà autorisé ?</span></div>
      <p className="form-switch">Vous avez déjà un compte ? <Link to="/login">Se connecter <ArrowRight size={14} /></Link></p>
    </AuthLayout>
  );
}
