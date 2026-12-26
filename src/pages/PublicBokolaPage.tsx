import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Store,
  UsersRound,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { getApiErrorMessage } from "../hooks/useResource";
import { api } from "../lib/api";

type RegistrationDraft = {
  nom: string;
  postnom: string;
  prenom: string;
  matricule: string;
  academicLevel: string;
  promotion: string;
  email: string;
  phone: string;
  whatsappPhone: string;
  businessName: string;
  activityCategory: string;
  activityDescription: string;
  productsServices: string;
  locationOnCampus: string;
  operatingDays: string;
  startYear: string;
  consent: boolean;
  website: string;
};

type Confirmation = {
  reference: string;
  message: string;
};

const initialDraft: RegistrationDraft = {
  nom: "",
  postnom: "",
  prenom: "",
  matricule: "",
  academicLevel: "",
  promotion: "",
  email: "",
  phone: "",
  whatsappPhone: "",
  businessName: "",
  activityCategory: "",
  activityDescription: "",
  productsServices: "",
  locationOnCampus: "",
  operatingDays: "",
  startYear: "",
  consent: false,
  website: "",
};

const academicLevels: Record<string, string> = {
  licence1: "Licence 1",
  licence2: "Licence 2",
  licence3: "Licence 3",
  master1: "Master 1",
  master2: "Master 2",
  autre: "Autre niveau",
};

const activityCategories: Record<string, string> = {
  alimentation: "Alimentation & boissons",
  vetements: "Vêtements & accessoires",
  informatique: "Informatique & numérique",
  beaute: "Beauté & soins",
  papeterie: "Papeterie & fournitures",
  artisanat: "Artisanat",
  services: "Services",
  autre: "Autre activité",
};

export default function PublicBokolaPage() {
  const reduceMotion = useReducedMotion();
  const formRef = useRef<HTMLFormElement>(null);
  const [draft, setDraft] = useState<RegistrationDraft>(initialDraft);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Bokola Business | FASEG Entrepreneuriat";
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    return () => { document.title = previousTitle; };
  }, []);

  function update<K extends keyof RegistrationDraft>(field: K, value: RegistrationDraft[K]) {
    setDraft((current) => ({ ...current, [field]: value }));
    setError("");
  }

  function nextStep() {
    if (!formRef.current?.reportValidity()) return;
    setStep((current) => current === 1 ? 2 : 3);
    setError("");
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    setBusy(true);
    setError("");
    try {
      const result = await api<Confirmation>("/api/public/bokola-business", {
        method: "POST",
        body: JSON.stringify({
          ...draft,
          startYear: Number(draft.startYear),
        }),
      });
      setConfirmation(result);
      window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    } catch (cause) {
      setError(getApiErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  function restart() {
    setDraft(initialDraft);
    setStep(1);
    setConfirmation(null);
    setError("");
  }

  return (
    <main className="public-site bokola-page">
      <header className="public-header public-header--home bokola-header">
        <div className="public-header__inner public-header__inner--home">
          <Link className="public-brand" to="/" aria-label="FASEG — accueil">
            <span className="public-brand__seal"><img src="/assets/images/faseg-icon-192.png?v=2" alt="" /></span>
            <span className="public-brand__copy"><strong>FASEG</strong><small>ENTREPRENEURIAT & RÉUSSITE</small><i>UNIKIN · KINSHASA</i></span>
          </Link>
          <nav className="public-nav" aria-label="Navigation Bokola Business">
            <Link to="/">Accueil</Link>
            <Link to="/equipe-dirigeante">Notre équipe</Link>
            <Link to="/inscription">Formations</Link>
          </nav>
        </div>
      </header>

      <section className="bokola-hero">
        <div className="bokola-hero__pattern" aria-hidden="true" />
        <div className="public-container bokola-hero__inner">
          <motion.div
            className="bokola-hero__copy"
            initial={{ opacity: 0, y: reduceMotion ? 0 : 18 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <span className="bokola-eyebrow"><Store size={15} /> Sous-plateforme FASEG</span>
            <h1>Bokola <em>Business</em></h1>
            <p>Le registre officiel des étudiants entrepreneurs qui exercent une activité commerciale au sein de la faculté.</p>
            <div className="bokola-hero__proof">
              <span><CheckCircle2 size={15} /> Inscription gratuite</span>
              <span><ShieldCheck size={15} /> Données protégées</span>
              <span><UsersRound size={15} /> Réseau étudiant</span>
            </div>
          </motion.div>
          <motion.div
            className="bokola-hero__card"
            initial={{ opacity: 0, scale: reduceMotion ? 1 : 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
          >
            <span>REGISTRE ÉTUDIANT</span>
            <strong>Votre activité mérite d’être reconnue.</strong>
            <p>Renseignez votre identité, votre parcours académique et les informations essentielles de votre commerce.</p>
            <div><Check size={14} /> Une fiche unique par matricule</div>
            <div><Check size={14} /> Vérification par l’équipe facultaire</div>
          </motion.div>
        </div>
      </section>

      <section className="bokola-content">
        <div className="public-container bokola-layout">
          <aside className="bokola-aside">
            <span className="bokola-overline">COMMENT ÇA MARCHE</span>
            <h2>Une inscription simple, claire et sécurisée.</h2>
            <div className="bokola-aside__steps">
              {[
                ["01", "Votre identité", "Nom, matricule, niveau et coordonnées."],
                ["02", "Votre activité", "Commerce, produits, lieu et horaires."],
                ["03", "Validation", "Consentement puis confirmation de votre fiche."],
              ].map(([number, title, text]) => (
                <div key={number}>
                  <span>{number}</span>
                  <div><strong>{title}</strong><p>{text}</p></div>
                </div>
              ))}
            </div>
            <div className="bokola-aside__note"><ShieldCheck size={18} /><p><strong>Confidentialité</strong><span>Les informations sont utilisées uniquement pour le recensement étudiant et le suivi institutionnel.</span></p></div>
          </aside>

          <section className="bokola-form-card" aria-labelledby="bokola-form-title">
            {confirmation ? (
              <motion.div className="bokola-confirmation" initial={{ opacity: 0, y: reduceMotion ? 0 : 12 }} animate={{ opacity: 1, y: 0 }}>
                <span className="bokola-confirmation__icon"><CheckCircle2 size={34} /></span>
                <span className="bokola-overline">INSCRIPTION ENREGISTRÉE</span>
                <h2 id="bokola-form-title">Merci, votre activité est recensée.</h2>
                <p>{confirmation.message}</p>
                <div className="bokola-reference"><small>RÉFÉRENCE BOKOLA</small><strong>{confirmation.reference}</strong></div>
                <button className="bokola-button bokola-button--primary" type="button" onClick={restart}>Enregistrer une autre activité <ArrowRight size={16} /></button>
              </motion.div>
            ) : (
              <>
                <div className="bokola-form-card__heading">
                  <div><span className="bokola-overline">FICHE D’INSCRIPTION</span><h2 id="bokola-form-title">Rejoindre Bokola Business</h2></div>
                  <span className="bokola-step-count">Étape {step} / 3</span>
                </div>
                <div className="bokola-progress" aria-label={`Étape ${step} sur 3`}>
                  {[1, 2, 3].map((item) => <span key={item} className={item <= step ? "is-active" : ""} />)}
                </div>
                <form ref={formRef} className="bokola-form" onSubmit={submit}>
                  {step === 1 && (
                    <div className="bokola-step">
                      <div className="bokola-step__title"><GraduationCap size={20} /><div><strong>Identité de l’étudiant</strong><span>Informations académiques et coordonnées.</span></div></div>
                      <div className="bokola-field-grid bokola-field-grid--three">
                        <label><span>Nom *</span><input value={draft.nom} onChange={(event) => update("nom", event.target.value)} minLength={2} maxLength={100} required /></label>
                        <label><span>Postnom *</span><input value={draft.postnom} onChange={(event) => update("postnom", event.target.value)} minLength={2} maxLength={100} required /></label>
                        <label><span>Prénom *</span><input value={draft.prenom} onChange={(event) => update("prenom", event.target.value)} minLength={2} maxLength={100} required /></label>
                      </div>
                      <div className="bokola-field-grid bokola-field-grid--two">
                        <label><span>Matricule étudiant *</span><input value={draft.matricule} onChange={(event) => update("matricule", event.target.value.toUpperCase())} minLength={3} maxLength={40} required placeholder="Ex. FASEG/2026/001" /></label>
                        <label><span>Niveau d’études *</span><select value={draft.academicLevel} onChange={(event) => update("academicLevel", event.target.value)} required><option value="">Choisir le niveau</option>{Object.entries(academicLevels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
                      </div>
                      <div className="bokola-field-grid bokola-field-grid--two">
                        <label><span>Promotion / année *</span><input value={draft.promotion} onChange={(event) => update("promotion", event.target.value)} minLength={2} maxLength={80} required placeholder="Ex. Promotion 2026" /></label>
                        <label><span>Téléphone *</span><input value={draft.phone} onChange={(event) => update("phone", event.target.value)} minLength={6} maxLength={40} required inputMode="tel" placeholder="+243..." /></label>
                      </div>
                      <div className="bokola-field-grid bokola-field-grid--two">
                        <label><span>E-mail</span><input value={draft.email} onChange={(event) => update("email", event.target.value)} maxLength={254} type="email" placeholder="nom@exemple.com" /></label>
                        <label><span>WhatsApp</span><input value={draft.whatsappPhone} onChange={(event) => update("whatsappPhone", event.target.value)} maxLength={40} inputMode="tel" placeholder="+243..." /></label>
                      </div>
                    </div>
                  )}

                  {step === 2 && (
                    <div className="bokola-step">
                      <div className="bokola-step__title"><Store size={20} /><div><strong>Votre activité commerciale</strong><span>Décrivez précisément votre commerce au sein de la faculté.</span></div></div>
                      <div className="bokola-field-grid bokola-field-grid--two">
                        <label><span>Nom du commerce *</span><input value={draft.businessName} onChange={(event) => update("businessName", event.target.value)} minLength={2} maxLength={120} required /></label>
                        <label><span>Catégorie *</span><select value={draft.activityCategory} onChange={(event) => update("activityCategory", event.target.value)} required><option value="">Choisir une catégorie</option>{Object.entries(activityCategories).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
                      </div>
                      <label><span>Description de l’activité *</span><textarea value={draft.activityDescription} onChange={(event) => update("activityDescription", event.target.value)} minLength={15} maxLength={1000} rows={4} required placeholder="Expliquez votre activité, votre clientèle et votre façon de travailler." /></label>
                      <label><span>Produits ou services proposés *</span><textarea value={draft.productsServices} onChange={(event) => update("productsServices", event.target.value)} minLength={3} maxLength={1000} rows={3} required placeholder="Ex. Fruits, boissons, impressions, réparations..." /></label>
                      <div className="bokola-field-grid bokola-field-grid--three">
                        <label><span>Lieu dans la faculté *</span><input value={draft.locationOnCampus} onChange={(event) => update("locationOnCampus", event.target.value)} minLength={2} maxLength={160} required placeholder="Ex. Devant amphithéâtre" /></label>
                        <label><span>Jours / horaires *</span><input value={draft.operatingDays} onChange={(event) => update("operatingDays", event.target.value)} minLength={2} maxLength={120} required placeholder="Ex. Lundi à vendredi, 8h–17h" /></label>
                        <label><span>Année de début *</span><input value={draft.startYear} onChange={(event) => update("startYear", event.target.value)} type="number" min={2000} max={new Date().getFullYear()} required /></label>
                      </div>
                    </div>
                  )}

                  {step === 3 && (
                    <div className="bokola-step">
                      <div className="bokola-step__title"><ClipboardCheck size={20} /><div><strong>Vérifier et confirmer</strong><span>Assurez-vous que les informations sont exactes.</span></div></div>
                      <div className="bokola-review">
                        <div><span>Étudiant</span><strong>{draft.nom} {draft.postnom} {draft.prenom}</strong><small>{draft.matricule} · {academicLevels[draft.academicLevel]}</small></div>
                        <div><span>Activité</span><strong>{draft.businessName}</strong><small>{activityCategories[draft.activityCategory]} · {draft.locationOnCampus}</small></div>
                        <div><span>Contact</span><strong>{draft.phone}</strong><small>{draft.email || "E-mail non renseigné"}</small></div>
                      </div>
                      <label className="bokola-consent">
                        <input type="checkbox" checked={draft.consent} onChange={(event) => update("consent", event.target.checked)} required />
                        <span><Check size={13} /></span>
                        <small>J’autorise la Faculté FASEG à utiliser ces informations pour le recensement étudiant, la vérification de l’activité et les échanges institutionnels liés à Bokola Business.</small>
                      </label>
                      <label className="bokola-honeypot" aria-hidden="true">Site web<input value={draft.website} onChange={(event) => update("website", event.target.value)} tabIndex={-1} autoComplete="off" /></label>
                    </div>
                  )}

                  {error && <div className="bokola-form-error" role="alert">{error}</div>}
                  <div className="bokola-form-actions">
                    {step > 1 ? <button className="bokola-button bokola-button--quiet" type="button" disabled={busy} onClick={() => setStep((current) => current === 3 ? 2 : 1)}><ArrowLeft size={16} /> Retour</button> : <span />}
                    {step < 3 ? <button className="bokola-button bokola-button--primary" type="button" onClick={nextStep}>Continuer <ArrowRight size={16} /></button> : <button className="bokola-button bokola-button--primary" type="submit" disabled={busy}>{busy ? "Enregistrement…" : "Envoyer mon inscription"} {!busy && <ArrowRight size={16} />}</button>}
                  </div>
                </form>
              </>
            )}
          </section>
        </div>
      </section>

      <section className="bokola-contact">
        <div className="public-container bokola-contact__inner">
          <div><span className="bokola-overline">BESOIN D’AIDE ?</span><h2>L’équipe FASEG vous accompagne.</h2></div>
          <div><span><Phone size={15} /> 0821371765</span><span><Mail size={15} /> akelawastephane7@gmail.com</span><span><MapPin size={15} /> FASEG · Université de Kinshasa</span></div>
        </div>
      </section>
    </main>
  );
}
