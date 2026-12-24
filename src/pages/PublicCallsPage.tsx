import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  FileText,
  LockKeyhole,
  Send,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { EmptyState, ErrorState, LoadingState } from "../components/PortalUI";
import { getApiErrorMessage, useResource } from "../hooks/useResource";
import { api } from "../lib/api";

type PublicCall = {
  reference: string;
  call_type: string;
  title: string;
  summary: string;
  description: string;
  eligibility: string;
  instructions: string;
  opens_on: string;
  closes_on: string;
  is_open: boolean;
};

type Applicant = {
  fullName: string;
  email: string;
  phone: string;
  organization: string;
  motivation: string;
  consent: boolean;
  website: string;
};

type ApplicationConfirmation = {
  reference: string;
  message: string;
};

const callTypeLabels: Record<string, string> = {
  participation: "Appel à participation",
  candidature: "Candidature",
  competition: "Concours",
  scholarship: "Bourse",
  event: "Évènement",
  other: "Autre opportunité",
};

const initialApplicant: Applicant = {
  fullName: "",
  email: "",
  phone: "",
  organization: "",
  motivation: "",
  consent: false,
  website: "",
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("fr-CD", { day: "2-digit", month: "long", year: "numeric" })
    .format(new Date(`${value}T00:00:00`));
}

function PublicCallsHeader() {
  return (
    <header className="public-header public-header--home">
      <div className="public-header__inner public-header__inner--home">
        <Link className="public-brand" to="/" aria-label="FASEG — accueil">
          <span className="public-brand__seal"><img src="/assets/images/faseg-icon-192.png?v=2" alt="" /></span>
          <span className="public-brand__copy"><strong>FASEG</strong><small>ENTREPRENEURIAT & RÉUSSITE</small><i>UNIKIN · KINSHASA</i></span>
        </Link>
        <div className="public-institutions" aria-label="Institutions">
          <span className="public-institutions__label">Institutions</span>
          <span className="public-institutions__item"><img src="/assets/images/delegation.png" alt="" /><small>Délégation FASEG</small></span>
          <span className="public-institutions__item"><img src="/assets/images/unikin.png" alt="" /><small>Université de Kinshasa</small></span>
          <span className="public-institutions__item"><img src="/assets/images/ministere.jpg" alt="" /><small>Ministère</small></span>
        </div>
        <nav className="public-nav" aria-label="Navigation principale">
          <div className="public-nav__links">
            <Link to="/">Accueil</Link>
            <Link to="/equipe-dirigeante">Notre équipe</Link>
            <Link to="/appels">Appels</Link>
          </div>
          <div className="public-nav__actions">
            <Link to="/inscription" className="public-nav__cta">Formations <ArrowRight size={15} /></Link>
            <Link to="/login" className="public-nav__admin">Espace administratif</Link>
          </div>
        </nav>
      </div>
    </header>
  );
}

export default function PublicCallsPage() {
  const { data, error, loading, refresh } = useResource<{ calls: PublicCall[] }>("/api/public/calls");
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Appels à participation | FASEG Entrepreneuriat";
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    return () => { document.title = previousTitle; };
  }, []);

  return (
    <main className="public-site calls-public-page">
      <PublicCallsHeader />
      <section className="calls-public-hero">
        <div className="calls-public-hero__orb" aria-hidden="true" />
        <div className="calls-public-container">
          <motion.span className="calls-public-kicker" initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>Opportunités institutionnelles</motion.span>
          <motion.h1 initial={reduceMotion ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduceMotion ? 0 : .06 }}>Appels à participation</motion.h1>
          <motion.p initial={reduceMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduceMotion ? 0 : .12 }}>Découvrez les initiatives ouvertes et les modalités officielles pour y prendre part.</motion.p>
          <div className="calls-public-hero__trust"><ShieldCheck size={15} /> Informations publiées après validation institutionnelle</div>
        </div>
      </section>

      <section className="calls-public-content calls-public-container">
        <div className="calls-public-section-heading"><div><span className="calls-public-overline">OPPORTUNITÉS OUVERTES</span><h2>Les appels en cours</h2></div><span>{data?.calls.length ?? 0} appel(s)</span></div>
        {error && <ErrorState message={error} onRetry={refresh} />}
        {loading && !data ? <LoadingState label="Chargement des appels…" /> : error && !data ? null : data?.calls.length ? (
          <div className="calls-public-grid">
            {data.calls.map((call, index) => (
              <motion.article
                className="public-call-card"
                key={call.reference}
                initial={reduceMotion ? false : { opacity: 0, y: 15 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: .18 }}
                transition={{ duration: reduceMotion ? 0 : .35, delay: reduceMotion ? 0 : index * .035 }}
              >
                <div className="public-call-card__top"><span className="public-call-card__type"><FileText size={14} /> {callTypeLabels[call.call_type] || "Opportunité"}</span><span className={`public-call-card__state${call.is_open ? " is-open" : ""}`}>{call.is_open ? "Candidatures ouvertes" : "Ouverture prochaine"}</span></div>
                <span className="public-call-card__reference">{call.reference}</span>
                <h3>{call.title}</h3>
                <p>{call.summary}</p>
                <div className="public-call-card__dates"><CalendarDays size={15} /><span>{call.is_open ? "Clôture le" : "Ouverture le"} <strong>{formatDate(call.is_open ? call.closes_on : call.opens_on)}</strong></span></div>
                <Link className="public-call-card__link" to={`/appels/${encodeURIComponent(call.reference)}`}>Consulter l’appel <ArrowUpRight size={16} /></Link>
              </motion.article>
            ))}
          </div>
        ) : (
          <EmptyState icon={FileText} title="Aucun appel ouvert pour le moment" description="Les nouvelles opportunités de la délégation apparaîtront ici après leur validation." />
        )}
      </section>
      <footer className="calls-public-footer"><div className="calls-public-container"><span>FASEG · Université de Kinshasa</span><Link to="/">Retour au portail</Link></div></footer>
    </main>
  );
}

export function PublicCallApplicationPage() {
  const { reference = "" } = useParams();
  const { data, error, loading, refresh } = useResource<{ call: PublicCall }>(`/api/public/calls/${encodeURIComponent(reference)}`);
  const [applicant, setApplicant] = useState(initialApplicant);
  const [confirmation, setConfirmation] = useState<ApplicationConfirmation | null>(null);
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const reduceMotion = useReducedMotion();
  const call = data?.call;

  useEffect(() => {
    const previousTitle = document.title;
    document.title = call ? `${call.title} | FASEG` : "Candidature | FASEG";
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    return () => { document.title = previousTitle; };
  }, [call?.title]);

  async function submitApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!event.currentTarget.reportValidity() || !call?.is_open) return;
    setBusy(true);
    setFormError("");
    try {
      const result = await api<ApplicationConfirmation>(`/api/public/calls/${encodeURIComponent(call.reference)}/applications`, {
        method: "POST",
        body: JSON.stringify(applicant),
      });
      setConfirmation(result);
      window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    } catch (cause) {
      setFormError(getApiErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="public-site calls-application-page">
      <PublicCallsHeader />
      <section className="calls-application-shell calls-public-container">
        <Link className="calls-back-link" to="/appels">← Tous les appels</Link>
        {error && <ErrorState message={error} onRetry={refresh} />}
        {loading && !data ? <LoadingState label="Chargement de l’appel…" /> : error && !data ? null : call ? (
          <>
            <motion.article className="calls-application-overview" initial={reduceMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
              <span className="calls-public-kicker">{callTypeLabels[call.call_type] || "Opportunité"} · {call.reference}</span>
              <h1>{call.title}</h1>
              <p className="calls-application-summary">{call.summary}</p>
              <div className="calls-application-dates"><CalendarDays size={16} /><span>Du {formatDate(call.opens_on)} au {formatDate(call.closes_on)}</span></div>
              <section><h2>À propos de l’appel</h2><p>{call.description}</p></section>
              <section><h2>Qui peut candidater ?</h2><p>{call.eligibility}</p></section>
              <section><h2>Modalités</h2><p>{call.instructions}</p></section>
            </motion.article>

            <section className="calls-application-form-panel">
              {confirmation ? (
                <AnimatePresence mode="wait">
                  <motion.div className="calls-application-confirmation" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                    <CheckCircle2 size={31} />
                    <span className="calls-public-overline">CANDIDATURE ENREGISTRÉE</span>
                    <h2>Merci pour votre participation.</h2>
                    <p>{confirmation.message}</p>
                    <strong>{confirmation.reference}</strong>
                    <p>Conservez cette référence. La soumission d’une candidature ne vaut pas sélection.</p>
                    <Link className="public-call-card__link" to="/appels">Retour aux appels <ArrowRight size={16} /></Link>
                  </motion.div>
                </AnimatePresence>
              ) : call.is_open ? (
                <>
                  <div className="calls-application-form-heading"><span className="calls-public-overline">CANDIDATURE</span><h2>Présenter ma candidature</h2><p>Les champs marqués d’un astérisque sont obligatoires.</p></div>
                  {formError && <div className="calls-form-error" role="alert">{formError}</div>}
                  <form className="calls-application-form" onSubmit={submitApplication}>
                    <label className="calls-field">Nom complet *<input name="fullName" autoComplete="name" minLength={2} maxLength={200} value={applicant.fullName} onChange={(event) => setApplicant((current) => ({ ...current, fullName: event.target.value }))} required /></label>
                    <div className="calls-field-grid">
                      <label className="calls-field">E-mail *<input name="email" type="email" autoComplete="email" maxLength={254} value={applicant.email} onChange={(event) => setApplicant((current) => ({ ...current, email: event.target.value }))} required /></label>
                      <label className="calls-field">Téléphone *<input name="phone" type="tel" autoComplete="tel" minLength={6} maxLength={40} value={applicant.phone} onChange={(event) => setApplicant((current) => ({ ...current, phone: event.target.value }))} required /></label>
                    </div>
                    <label className="calls-field">Organisation ou établissement<input name="organization" autoComplete="organization" maxLength={180} value={applicant.organization} onChange={(event) => setApplicant((current) => ({ ...current, organization: event.target.value }))} placeholder="Facultatif" /></label>
                    <label className="calls-field">Motivation et contribution *<textarea name="motivation" rows={6} minLength={20} maxLength={3000} value={applicant.motivation} onChange={(event) => setApplicant((current) => ({ ...current, motivation: event.target.value }))} required placeholder="Présentez brièvement votre intérêt et votre contribution à cet appel." /></label>
                    <label className="calls-honeypot" aria-hidden="true">Ne pas remplir<input name="website" tabIndex={-1} autoComplete="off" value={applicant.website} onChange={(event) => setApplicant((current) => ({ ...current, website: event.target.value }))} /></label>
                    <label className="calls-consent"><input type="checkbox" checked={applicant.consent} onChange={(event) => setApplicant((current) => ({ ...current, consent: event.target.checked }))} required /><span>J’accepte que mes coordonnées soient utilisées pour traiter cette candidature et que les personnes habilitées les consultent. Je n’inclus pas d’informations sensibles.</span></label>
                    <div className="calls-privacy-note"><LockKeyhole size={15} /><span>Seuls le Ministre, la Vice-ministre, le DirCab et le Secrétariat peuvent consulter les candidatures. Aucun fichier n’est demandé.</span></div>
                    <button className="public-button public-button--gold calls-submit-button" type="submit" disabled={busy}>{busy ? "Envoi sécurisé…" : "Envoyer ma candidature"}<Send size={16} /></button>
                  </form>
                </>
              ) : (
                <div className="calls-not-open"><UsersRound size={26} /><span className="calls-public-overline">CANDIDATURES NON OUVERTES</span><h2>Consultez les modalités.</h2><p>{call.opens_on > new Date().toISOString().slice(0, 10) ? `Les candidatures ouvriront le ${formatDate(call.opens_on)}.` : "La période de candidature n’est pas actuellement ouverte."}</p><Link className="calls-back-link" to="/appels">Voir les autres appels</Link></div>
              )}
            </section>
          </>
        ) : null}
      </section>
      <footer className="calls-public-footer"><div className="calls-public-container"><span>FASEG · Université de Kinshasa</span><Link to="/appels">Tous les appels</Link></div></footer>
    </main>
  );
}
