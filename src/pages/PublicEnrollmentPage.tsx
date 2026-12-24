import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Check,
  CheckCircle2,
  FileDown,
  GraduationCap,
  Mail,
  MessageCircle,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
  UsersRound,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { getApiErrorMessage, useResource } from "../hooks/useResource";
import { api, downloadEnrollmentConfirmation } from "../lib/api";

type ModuleGroup = {
  category: string;
  items: string[];
};

type PublicFormation = {
  id: string;
  code: string;
  title: string;
  description: string;
  starts_on: string | null;
  ends_on: string | null;
  capacity: number;
  fee_cents: number;
  registration_fee_cents: number;
  currency: string;
  duration_text: string;
  schedule_text: string;
  location: string;
  delivery_mode: "in_person" | "online" | "hybrid";
  modules: ModuleGroup[];
  enrollment_count: number;
  isFull: boolean;
};

type Confirmation = {
  reference: string;
  message: string;
  confirmationPdf: string | null;
  confirmationPdfStatus: "ready" | "failed";
  whatsappNotificationStatus: "not_requested" | "accepted" | "unavailable" | "failed";
};

type Participant = {
  name: string;
  email: string;
  phone: string;
  consent: boolean;
  whatsappConsent: boolean;
  website: string;
};

const initialParticipant: Participant = {
  name: "",
  email: "",
  phone: "",
  consent: false,
  whatsappConsent: false,
  website: "",
};

const contactPhone = "0821371765";
const contactEmail = "akelawastephane7@gmail.com";

function formatCurrency(cents: number, currency: string) {
  return `${new Intl.NumberFormat("fr-CD", { maximumFractionDigits: 0 }).format(cents / 100)} ${currency}`;
}

export default function PublicEnrollmentPage() {
  const { data, error, loading, refresh } = useResource<{ formations: PublicFormation[] }>("/api/public/formations");
  const [formationId, setFormationId] = useState("");
  const [selectedModule, setSelectedModule] = useState("");
  const [participant, setParticipant] = useState<Participant>(initialParticipant);
  const [step, setStep] = useState<1 | 2>(1);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [pdfDownloadError, setPdfDownloadError] = useState<string | null>(null);
  const shouldReduceMotion = useReducedMotion();
  const motionDuration = shouldReduceMotion ? 0 : 0.3;

  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Préinscription | FASEG Entrepreneuriat";
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    return () => { document.title = previousTitle; };
  }, []);

  const formation = useMemo(
    () => data?.formations.find((item) => item.id === formationId) || data?.formations[0] || null,
    [data?.formations, formationId],
  );
  const modules = useMemo(
    () => formation?.modules.flatMap((group) => group.items.map((title) => ({ title, category: group.category }))) || [],
    [formation?.modules],
  );
  const selectedModuleInfo = modules.find((item) => item.title === selectedModule);
  const fees = (formation?.registration_fee_cents ?? 0) + (formation?.fee_cents ?? 0);
  const moduleCount = modules.length || 7;
  const isUnavailable = !formation || formation.isFull || !modules.length;

  function updateParticipant<K extends keyof Participant>(key: K, value: Participant[K]) {
    setParticipant((current) => ({ ...current, [key]: value }));
    setFormError("");
  }

  function selectFormation(nextId: string) {
    setFormationId(nextId);
    setSelectedModule("");
    setFormError("");
  }

  function continueToDetails() {
    if (!formation || !selectedModuleInfo) {
      setFormError("Choisissez un module pour continuer.");
      return;
    }
    if (formation.isFull) {
      setFormError("Les inscriptions sont complètes pour cette session. Contactez l’équipe pour connaître les prochaines dates.");
      return;
    }
    setFormError("");
    setStep(2);
    window.scrollTo({ top: 0, behavior: shouldReduceMotion ? "auto" : "smooth" });
  }

  async function submitEnrollment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!formation || !selectedModuleInfo || !event.currentTarget.reportValidity()) return;
    if (formation.isFull) {
      setFormError("Les inscriptions sont complètes pour cette session. Contactez l’équipe pour connaître les prochaines dates.");
      return;
    }

    setBusy(true);
    setFormError("");
    try {
      const result = await api<Confirmation>("/api/public/enrollments", {
        method: "POST",
        body: JSON.stringify({
          formationId: formation.id,
          selectedModule: selectedModuleInfo.title,
          name: participant.name,
          email: participant.email,
          phone: participant.phone,
          consent: participant.consent,
          whatsappConsent: participant.whatsappConsent,
          website: participant.website,
        }),
      });
      setConfirmation(result);
      setPdfDownloadError(null);
      if (result.confirmationPdf) {
        try {
          downloadEnrollmentConfirmation(result.confirmationPdf, result.reference);
        } catch {
          setPdfDownloadError("Le téléchargement automatique n’a pas abouti. Utilisez le bouton de téléchargement ci-dessous ; votre demande reste enregistrée.");
        }
      }
      window.scrollTo({ top: 0, behavior: shouldReduceMotion ? "auto" : "smooth" });
    } catch (cause) {
      setFormError(getApiErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  function startAnotherEnrollment() {
    setParticipant(initialParticipant);
    setSelectedModule("");
    setStep(1);
    setFormError("");
    setConfirmation(null);
    setPdfDownloadError(null);
  }

  function downloadConfirmation() {
    if (!confirmation?.confirmationPdf) return;
    try {
      downloadEnrollmentConfirmation(confirmation.confirmationPdf, confirmation.reference);
      setPdfDownloadError(null);
    } catch {
      setPdfDownloadError("Le PDF n’a pas pu être téléchargé. Votre demande reste enregistrée ; contactez l’équipe en indiquant votre référence.");
    }
  }

  const whatsappNotificationMessage = {
    accepted: "La notification a été acceptée par WhatsApp Business. La livraison finale dépend du service WhatsApp.",
    unavailable: "Votre demande est bien enregistrée sur le portail, mais l’alerte WhatsApp n’est pas encore configurée. Ne renvoyez pas le formulaire ; contactez l’équipe avec votre référence.",
    failed: "Votre demande est bien enregistrée sur le portail, mais l’alerte WhatsApp n’a pas abouti. Ne renvoyez pas le formulaire ; contactez l’équipe avec votre référence.",
  } as const;

  return (
    <main className="public-site enrollment-page">
      <header className="public-header public-header--home enrollment-header">
        <div className="public-header__inner public-header__inner--home">
          <Link className="public-brand" to="/" aria-label="FASEG — accueil">
            <span className="public-brand__seal"><img src="/assets/images/faseg-icon-192.png?v=2" alt="" /></span>
            <span className="public-brand__copy"><strong>FASEG</strong><small>ENTREPRENEURIAT & RÉUSSITE</small><i>UNIKIN · KINSHASA</i></span>
          </Link>
          <div className="public-institutions" aria-label="Institutions partenaires">
            <span className="public-institutions__label">Nos institutions</span>
            <span className="public-institutions__item"><img src="/assets/images/delegation.png" alt="" /><small>Délégation FASEG</small></span>
            <span className="public-institutions__item"><img src="/assets/images/unikin.png" alt="" /><small>Université de Kinshasa</small></span>
            <span className="public-institutions__item"><img src="/assets/images/ministere.jpg" alt="" /><small>Ministère</small></span>
          </div>
          <nav className="public-nav" aria-label="Navigation principale">
            <div className="public-nav__links">
              <Link to="/">Accueil & formations</Link>
              <Link to="/appels">Appels</Link>
              <Link to="/equipe-dirigeante">Notre équipe</Link>
            </div>
            <div className="public-nav__actions">
              <a className="public-nav__admin" href={`tel:${contactPhone}`}><Phone size={14} /> {contactPhone}</a>
              <Link to="/" className="public-nav__admin">Retour à l’accueil</Link>
            </div>
          </nav>
        </div>
      </header>

      <section className="enrollment-hero">
        <div className="enrollment-hero__texture" aria-hidden="true" />
        <div className="public-container enrollment-hero__inner">
          <motion.div
            initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: motionDuration }}
          >
            <span className="enrollment-hero__eyebrow"><span /> INSCRIPTION · SESSION FASEG</span>
            <h1>Investissez dans<br />vos <em>compétences.</em></h1>
            <p>Choisissez votre module, puis indiquez vos coordonnées. Notre équipe vous accompagnera pour la suite de votre inscription.</p>
            <div className="enrollment-hero__trust">
              <span><UsersRound size={15} /> Ouvert à tous</span>
              <span><MapPin size={15} /> UNIKIN · présentiel</span>
              <span><ShieldCheck size={15} /> Aucun paiement en ligne</span>
            </div>
            <a className="enrollment-hero__action" href="#inscription-formulaire">
              Choisir mon module <ArrowRight size={16} />
            </a>
          </motion.div>
          <motion.aside
            className="enrollment-hero__showcase"
            initial={{ opacity: 0, scale: shouldReduceMotion ? 1 : 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: motionDuration, delay: shouldReduceMotion ? 0 : 0.08 }}
            whileHover={shouldReduceMotion ? undefined : { y: -3 }}
          >
            <div className="enrollment-showcase__head">
              <span className="enrollment-showcase__icon"><GraduationCap size={20} /></span>
              <span><small>PROGRAMME FASEG</small><strong>Le numérique, en pratique.</strong></span>
              <span className="enrollment-showcase__seal"><Sparkles size={14} /> UNIKIN</span>
            </div>
            <div className="enrollment-showcase__body">
              <div className="enrollment-showcase__count">
                <span>UN PARCOURS COMPLET</span>
                <strong>{String(moduleCount).padStart(2, "0")}</strong>
                <small>modules de formation</small>
              </div>
              <motion.div
                className="enrollment-showcase__orbit"
                aria-hidden="true"
                animate={shouldReduceMotion ? undefined : { rotate: 360 }}
                transition={shouldReduceMotion ? undefined : { duration: 38, repeat: Infinity, ease: "linear" }}
              >
                <span /><span /><span />
              </motion.div>
              <span className="enrollment-showcase__core" aria-hidden="true"><BookOpen size={23} /></span>
            </div>
            <div className="enrollment-showcase__rail">
              <span>FONDAMENTAUX</span>
              <div aria-hidden="true">
                {modules.slice(0, 7).map((item, index) => (
                  <motion.i
                    key={item.title}
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ delay: shouldReduceMotion ? 0 : 0.2 + index * 0.055, type: "spring", stiffness: 380, damping: 22 }}
                  />
                ))}
              </div>
              <span>CRÉATION</span>
            </div>
          </motion.aside>
        </div>
      </section>

      <section className="enrollment-content" id="inscription-formulaire">
        <div className="public-container enrollment-content__layout">
          <motion.section
            className="enrollment-form-card"
            aria-labelledby="enrollment-title"
            initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: motionDuration, delay: shouldReduceMotion ? 0 : 0.05 }}
          >
            {confirmation ? (
              <motion.div
                className="public-confirmation"
                initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: motionDuration }}
              >
                <span className="public-confirmation__icon"><CheckCircle2 size={30} /></span>
                <span className="public-overline">DEMANDE ENREGISTRÉE</span>
                <h2 id="enrollment-title">Merci, {participant.name.trim().split(/\s+/)[0]}.</h2>
                <p>{confirmation.message}</p>
                <div className="public-reference"><small>VOTRE RÉFÉRENCE</small><strong>{confirmation.reference}</strong></div>
                <div className="enrollment-success__module"><BookOpen size={17} /><span>Module souhaité</span><strong>{selectedModule}</strong></div>
                {confirmation.confirmationPdfStatus === "ready" && confirmation.confirmationPdf ? (
                  <button className="public-button public-button--submit public-confirmation__download" type="button" onClick={downloadConfirmation}>
                    <FileDown size={17} /> Télécharger ma confirmation PDF
                  </button>
                ) : (
                  <div className="public-confirmation__notice public-confirmation__notice--warning" role="status">
                    Votre demande est enregistrée, mais le PDF de confirmation n’a pas pu être généré. Ne renvoyez pas le formulaire ; contactez l’équipe avec votre référence.
                  </div>
                )}
                {pdfDownloadError && <div className="public-confirmation__notice public-confirmation__notice--warning" role="status">{pdfDownloadError}</div>}
                {confirmation.whatsappNotificationStatus !== "not_requested" && (
                  <div
                    className={`public-confirmation__notice ${confirmation.whatsappNotificationStatus === "accepted" ? "public-confirmation__notice--success" : "public-confirmation__notice--warning"}`}
                    role="status"
                  >
                    <MessageCircle size={16} />
                    <span>{whatsappNotificationMessage[confirmation.whatsappNotificationStatus]}</span>
                  </div>
                )}
                <p className="public-confirmation__tip">Conservez cette référence. Pour toute question, appelez le <a href={`tel:${contactPhone}`}>{contactPhone}</a>.</p>
                <Link className="public-button public-button--outline" to="/">Retour à l’accueil <ArrowRight size={16} /></Link>
                <button className="enrollment-text-button" type="button" onClick={startAnotherEnrollment}>Préinscrire une autre personne</button>
              </motion.div>
            ) : (
              <>
                <div className="enrollment-form-card__top">
                  <div>
                    <span className="public-overline">VOTRE PRÉINSCRIPTION</span>
                    <h2 id="enrollment-title">{step === 1 ? "Choisissez votre parcours" : "Vos coordonnées"}</h2>
                    <p>{step === 1 ? "Sélectionnez le module qui correspond à votre objectif." : "Indiquez comment notre équipe peut vous joindre."}</p>
                  </div>
                  <span className="enrollment-step-count">0{step}<i>/</i>02</span>
                </div>

                <div className="enrollment-progress" role="progressbar" aria-label="Progression de la préinscription" aria-valuemin={1} aria-valuemax={2} aria-valuenow={step}>
                  <span className={step >= 1 ? "is-complete" : ""} />
                  <span className={step >= 2 ? "is-complete" : ""} />
                </div>
                <div className="enrollment-progress__labels" aria-hidden="true">
                  <span className={step === 1 ? "is-current" : "is-complete"}><i>01</i> Module</span>
                  <span className={step === 2 ? "is-current" : ""}><i>02</i> Coordonnées</span>
                </div>

                {error && <div className="public-inline-error" role="alert">{error} <button type="button" onClick={refresh}>Réessayer</button></div>}
                {loading && !data ? (
                  <div className="public-loading" role="status"><span className="public-spinner" /> Chargement des formations ouvertes…</div>
                ) : !error && !data?.formations.length ? (
                  <div className="enrollment-empty">
                    <BookOpen size={21} />
                    <h3>Aucune session ouverte pour le moment</h3>
                    <p>Contactez l’équipe pour connaître les prochaines sessions de formation.</p>
                    <a href={`tel:${contactPhone}`}><Phone size={15} /> {contactPhone}</a>
                  </div>
                ) : !error && (
                  <>
                    <AnimatePresence mode="wait" initial={false}>
                    {step === 1 ? (
                      <motion.div
                        key="module-selection"
                        className="enrollment-step"
                        initial={{ opacity: 0, x: shouldReduceMotion ? 0 : 12 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: shouldReduceMotion ? 0 : -12 }}
                        transition={{ duration: motionDuration }}
                      >
                        {data && data.formations.length > 1 && (
                          <label className="public-field enrollment-course-field">
                            <span>Session de formation</span>
                            <select value={formation?.id || ""} onChange={(event) => selectFormation(event.target.value)} required>
                              {data.formations.map((item) => <option value={item.id} key={item.id}>{item.title}</option>)}
                            </select>
                          </label>
                        )}
                        <div className="enrollment-module-heading">
                          <span>01</span>
                          <div><strong>Quel module souhaitez-vous suivre ?</strong><small>Choisissez un module dans le programme de formation.</small></div>
                        </div>
                        {formation && (
                          <div className="enrollment-module-groups">
                            {formation.modules.map((group, groupIndex) => (
                              <fieldset className="enrollment-module-group" key={`${formation.id}-${group.category}`}>
                                <legend><span>0{groupIndex + 1}</span>{group.category}<small>{group.items.length} {group.items.length === 1 ? "MODULE" : "MODULES"}</small></legend>
                                <div className="enrollment-module-group__options">
                                  {group.items.map((moduleTitle, moduleIndex) => {
                                    const selected = selectedModule === moduleTitle;
                                    const number = String(groupIndex === 0 ? moduleIndex + 1 : formation.modules.slice(0, groupIndex).reduce((count, current) => count + current.items.length, 0) + moduleIndex + 1).padStart(2, "0");
                                    return (
                                      <motion.label
                                        className={`enrollment-module-option${selected ? " is-selected" : ""}`}
                                        key={moduleTitle}
                                        layout
                                        initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 8 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        whileHover={shouldReduceMotion ? undefined : { y: -2 }}
                                        whileTap={shouldReduceMotion ? undefined : { scale: 0.985 }}
                                        transition={{ duration: motionDuration, delay: shouldReduceMotion ? 0 : Number(number) * 0.025, layout: { type: "spring", stiffness: 360, damping: 28 } }}
                                      >
                                        <input
                                          type="radio"
                                          name="selected-module"
                                          value={moduleTitle}
                                          checked={selected}
                                          onChange={() => { setSelectedModule(moduleTitle); setFormError(""); }}
                                        />
                                        <span className="enrollment-module-option__number">{number}</span>
                                        <span className="enrollment-module-option__title">{moduleTitle}</span>
                                        <span className="enrollment-module-option__check"><Check size={14} /></span>
                                      </motion.label>
                                    );
                                  })}
                                </div>
                              </fieldset>
                            ))}
                          </div>
                        )}
                        <AnimatePresence initial={false}>
                          {selectedModuleInfo && (
                            <motion.div
                              className="enrollment-choice-summary"
                              key={selectedModuleInfo.title}
                              role="status"
                              aria-live="polite"
                              initial={{ opacity: 0, height: 0, y: shouldReduceMotion ? 0 : -5 }}
                              animate={{ opacity: 1, height: "auto", y: 0 }}
                              exit={{ opacity: 0, height: 0, y: shouldReduceMotion ? 0 : -5 }}
                              transition={{ duration: motionDuration }}
                            >
                              <CheckCircle2 size={17} />
                              <span><small>MODULE SÉLECTIONNÉ</small><strong>{selectedModuleInfo.title}</strong></span>
                              <i>{selectedModuleInfo.category}</i>
                            </motion.div>
                          )}
                        </AnimatePresence>
                        {formation?.isFull && <div className="public-inline-error" role="status">Les inscriptions sont complètes pour cette session. Contactez l’équipe pour connaître les prochaines dates.</div>}
                        {formError && <p className="public-form-error" role="alert">{formError}</p>}
                        <motion.button
                          className="public-button public-button--submit enrollment-continue"
                          type="button"
                          onClick={continueToDetails}
                          disabled={isUnavailable || !selectedModuleInfo}
                          whileHover={shouldReduceMotion || isUnavailable || !selectedModuleInfo ? undefined : { y: -2 }}
                          whileTap={shouldReduceMotion || isUnavailable || !selectedModuleInfo ? undefined : { scale: 0.99 }}
                        >
                          {selectedModuleInfo ? "Continuer vers mes coordonnées" : "Sélectionnez un module pour continuer"}
                          {selectedModuleInfo && <ArrowRight size={17} />}
                        </motion.button>
                        <p className="enrollment-privacy-note"><ShieldCheck size={14} /> Vos données restent confidentielles et servent uniquement au suivi de votre demande.</p>
                      </motion.div>
                    ) : (
                      <motion.form
                        key="participant-details"
                        className="enrollment-step"
                        onSubmit={submitEnrollment}
                        initial={{ opacity: 0, x: shouldReduceMotion ? 0 : 12 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: shouldReduceMotion ? 0 : -12 }}
                        transition={{ duration: motionDuration }}
                      >
                        <div className="enrollment-selected-course">
                          <span className="enrollment-selected-course__icon"><BookOpen size={18} /></span>
                          <span><small>VOTRE CHOIX</small><strong>{selectedModule}</strong><i>{selectedModuleInfo?.category} · {formation?.title}</i></span>
                          <button type="button" onClick={() => { setStep(1); setFormError(""); }} aria-label="Modifier le module choisi">Modifier</button>
                        </div>
                        <div className="enrollment-contact-fields">
                          <label className="public-field">
                            <span>Nom complet</span>
                            <input autoComplete="name" name="name" value={participant.name} onChange={(event) => updateParticipant("name", event.target.value)} placeholder="Votre nom et prénom" minLength={2} maxLength={200} required />
                          </label>
                          <label className="public-field">
                            <span>Adresse e-mail</span>
                            <input autoComplete="email" name="email" type="email" value={participant.email} onChange={(event) => updateParticipant("email", event.target.value)} placeholder="vous@exemple.com" maxLength={254} required />
                          </label>
                          <label className="public-field enrollment-contact-fields__phone">
                            <span>Numéro de téléphone</span>
                            <input autoComplete="tel" name="phone" type="tel" value={participant.phone} onChange={(event) => updateParticipant("phone", event.target.value)} placeholder="+243…" minLength={6} maxLength={40} required />
                          </label>
                        </div>
                        <div className="public-honeypot" aria-hidden="true">
                          <label htmlFor="enrollment-website">Site web</label>
                          <input id="enrollment-website" name="website" value={participant.website} onChange={(event) => updateParticipant("website", event.target.value)} tabIndex={-1} autoComplete="off" />
                        </div>
                        <label className="public-consent enrollment-consent">
                          <input type="checkbox" checked={participant.consent} onChange={(event) => updateParticipant("consent", event.target.checked)} required />
                          <span className="public-consent__box"><Check size={13} /></span>
                          <span>J’accepte que mes coordonnées soient utilisées pour traiter cette préinscription et me contacter au sujet de la formation FASEG.</span>
                        </label>
                        <label className="public-consent enrollment-consent enrollment-whatsapp-consent">
                          <input type="checkbox" checked={participant.whatsappConsent} onChange={(event) => updateParticipant("whatsappConsent", event.target.checked)} />
                          <span className="public-consent__box"><Check size={13} /></span>
                          <span>Optionnel : j’autorise la transmission de mon nom, téléphone, e-mail, module et référence au compte WhatsApp Business FASEG (+243 821 371 765), via Meta/WhatsApp, afin de notifier l’équipe. La préinscription reste possible sans cette autorisation.</span>
                        </label>
                        {formError && <p className="public-form-error" role="alert">{formError}</p>}
                        <div className="enrollment-submit-row">
                          <button className="public-button public-button--outline" type="button" onClick={() => { setStep(1); setFormError(""); }} disabled={busy}><ArrowLeft size={16} /> Retour</button>
                          <button className="public-button public-button--submit" type="submit" disabled={busy || isUnavailable}>
                            {busy ? "Enregistrement…" : "Envoyer ma préinscription"} {!busy && <ArrowRight size={16} />}
                          </button>
                        </div>
                        <p className="enrollment-privacy-note"><ShieldCheck size={14} /> Cette demande ne déclenche aucun paiement.</p>
                      </motion.form>
                    )}
                    </AnimatePresence>
                  </>
                )}
              </>
            )}
          </motion.section>

          <motion.aside
            className="enrollment-aside"
            initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: motionDuration, delay: shouldReduceMotion ? 0 : 0.13 }}
          >
            <div className="enrollment-aside__program">
              <span className="enrollment-aside__icon"><GraduationCap size={21} /></span>
              <span className="public-overline">VOTRE PROGRAMME</span>
              <h2>{formation?.title || "Série de formations en informatique"}</h2>
              <p>Un parcours en présentiel à l’UNIKIN pour développer des compétences numériques concrètes.</p>
              <div className="enrollment-aside__facts">
                <span><MapPin size={15} /> {formation?.location || "UNIKIN"}</span>
                <span><UsersRound size={15} /> Ouvert à tous</span>
                {formation && <span><BookOpen size={15} /> {modules.length} modules au choix</span>}
                {formation && <span><BadgeCheck size={15} /> Certificat délivré par la Délégation facultaire FASEG</span>}
              </div>
              {formation && (
                <div className="enrollment-aside__fees">
                  <div className="enrollment-aside__fees-heading"><span>MODALITÉS FINANCIÈRES</span><small>{formation.currency}</small></div>
                  <span><small>Frais d’inscription</small><strong>{formatCurrency(formation.registration_fee_cents, formation.currency)}</strong></span>
                  <span><small>Frais de formation</small><strong>{formatCurrency(formation.fee_cents, formation.currency)}</strong></span>
                  <span className="enrollment-aside__total"><small>Total indicatif</small><strong>{formatCurrency(fees, formation.currency)}</strong></span>
                </div>
              )}
              <p className="enrollment-aside__disclaimer"><ShieldCheck size={15} /> Aucun paiement n’est demandé sur ce formulaire. Les modalités seront confirmées par l’équipe.</p>
            </div>
            <div className="enrollment-aside__contact">
              <div className="enrollment-aside__contact-heading">
                <span className="enrollment-aside__contact-icon"><Phone size={17} /></span>
                <span><small className="public-overline">UNE QUESTION ?</small><strong>Notre équipe est à votre écoute.</strong></span>
              </div>
              <a href={`tel:${contactPhone}`}><Phone size={15} /><span><small>APPELEZ-NOUS</small><strong>{contactPhone}</strong></span><ArrowRight size={14} /></a>
              <a href={`mailto:${contactEmail}`}><Mail size={15} /><span><small>ÉCRIVEZ-NOUS</small><strong>{contactEmail}</strong></span><ArrowRight size={14} /></a>
            </div>
          </motion.aside>
        </div>
      </section>

      <footer className="public-footer">
        <div className="public-container public-footer__inner">
          <Link className="public-brand public-brand--footer" to="/">
            <span className="public-brand__seal"><img src="/assets/images/faseg-icon-192.png?v=2" alt="" /></span>
            <span className="public-brand__copy"><strong>FASEG</strong><small>ENTREPRENEURIAT & RÉUSSITE</small></span>
          </Link>
          <p>Apprendre • Innover • Réussir.</p>
          <div className="public-footer__contact"><a href={`tel:${contactPhone}`}><Phone size={14} /> {contactPhone}</a><a href={`mailto:${contactEmail}`}><Mail size={14} /> {contactEmail}</a></div>
          <Link to="/">Retour aux formations <ArrowRight size={14} /></Link>
        </div>
      </footer>
    </main>
  );
}
