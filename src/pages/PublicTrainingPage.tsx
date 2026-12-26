import { motion, useReducedMotion, useScroll, useSpring } from "framer-motion";
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  BookOpen,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  GraduationCap,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UsersRound,
} from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useResource } from "../hooks/useResource";

type TrainingModuleGroup = {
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
  modules: TrainingModuleGroup[];
  enrollment_count: number;
  isFull: boolean;
};

const contactPhone = "0821371765";
const contactEmail = "akelawastephane7@gmail.com";
const MotionLink = motion.create(Link);
const defaultModuleGroups: TrainingModuleGroup[] = [
  { category: "Bureautique", items: ["Word", "Excel", "PowerPoint"] },
  { category: "Programmation & données", items: ["Algorithmique", "Programmation web", "VB.Net", "Bases de données"] },
];

function formatCurrency(cents: number, currency: string) {
  const amount = new Intl.NumberFormat("fr-CD", { maximumFractionDigits: 0 }).format(cents / 100);
  return `${amount} ${currency}`;
}

function formatDeliveryMode(mode: PublicFormation["delivery_mode"]) {
  if (mode === "online") return "À distance";
  if (mode === "hybrid") return "Hybride";
  return "En présentiel";
}

export default function PublicTrainingPage() {
  const { data, error, loading, refresh } = useResource<{ formations: PublicFormation[] }>("/api/public/formations");
  const shouldReduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const smoothScrollProgress = useSpring(scrollYProgress, { stiffness: 150, damping: 32, restDelta: 0.001 });
  const scrollProgress = shouldReduceMotion ? scrollYProgress : smoothScrollProgress;
  const formation = useMemo(() => data?.formations[0] || null, [data?.formations]);
  const moduleGroups = formation?.modules.length ? formation.modules : defaultModuleGroups;
  const moduleCount = moduleGroups.reduce((total, group) => total + group.items.length, 0);

  return (
    <main className="public-site">
      <motion.div className="public-scroll-progress" style={{ scaleX: scrollProgress }} aria-hidden="true" />
      <header className="public-header public-header--home">
        <div className="public-header__inner public-header__inner--home">
          <a className="public-brand" href="#accueil" aria-label="FASEG — accueil">
            <span className="public-brand__seal"><img src="/assets/images/faseg-icon-192.png?v=2" alt="" /></span>
            <span className="public-brand__copy"><strong>FASEG</strong><small>ENTREPRENEURIAT & RÉUSSITE</small><i>UNIKIN · KINSHASA</i></span>
          </a>
          <div className="public-institutions" aria-label="Institutions partenaires">
            <span className="public-institutions__label">Nos institutions</span>
            <span className="public-institutions__item"><img src="/assets/images/delegation.png" alt="" /><small>Délégation FASEG</small></span>
            <span className="public-institutions__item"><img src="/assets/images/unikin.png" alt="" /><small>Université de Kinshasa</small></span>
            <span className="public-institutions__item"><img src="/assets/images/ministere.jpg" alt="" /><small>Ministère</small></span>
          </div>
          <nav className="public-nav" aria-label="Navigation principale">
            <div className="public-nav__links">
              <a href="#programme">Programme</a>
              <a href="#modalites">Modalités</a>
              <Link to="/equipe-dirigeante">Notre équipe</Link>
              <Link to="/bokola-business">Bokola Business</Link>
              <Link to="/appels">Appels</Link>
            </div>
            <div className="public-nav__actions">
              <Link to="/inscription" className="public-nav__cta">Préinscription <ArrowRight size={15} /></Link>
              <Link to="/login" className="public-nav__admin">Espace administratif</Link>
            </div>
          </nav>
        </div>
      </header>

      <section className="public-hero" id="accueil">
        <div className="public-hero__texture" aria-hidden="true" />
        <div className="public-hero__orb public-hero__orb--one" aria-hidden="true" />
        <div className="public-hero__orb public-hero__orb--two" aria-hidden="true" />
        <div className="public-container public-hero__inner">
          <div className="public-hero__copy">
            <motion.div
              className="public-eyebrow"
              initial={{ opacity: 0, x: shouldReduceMotion ? 0 : -14 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.55, delay: shouldReduceMotion ? 0 : 0.05 }}
            >
              <span className="public-eyebrow__dot" /> Programme de formation · UNIKIN
            </motion.div>
            <motion.h1
              initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.72, delay: shouldReduceMotion ? 0 : 0.12, ease: [0.2, 0.7, 0.2, 1] }}
            >
              <motion.span
                initial={shouldReduceMotion ? false : { opacity: 0, y: 14, filter: "blur(4px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                transition={{ duration: shouldReduceMotion ? 0 : 0.48, delay: shouldReduceMotion ? 0 : 0.19, ease: "easeOut" }}
              >
                Ne subissez plus le numérique.
              </motion.span>
              <br />
              <motion.span
                initial={shouldReduceMotion ? false : { opacity: 0, y: 14, filter: "blur(4px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                transition={{ duration: shouldReduceMotion ? 0 : 0.48, delay: shouldReduceMotion ? 0 : 0.33, ease: "easeOut" }}
              >
                <em>Maîtrisez-le.</em>
              </motion.span>
            </motion.h1>
            <motion.p
              className="public-hero__lead"
              initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.55, delay: shouldReduceMotion ? 0 : 0.28 }}
            >
              Une série complète de formations pour acquérir des compétences numériques utiles,
              concrètes et directement mobilisables.
            </motion.p>
            <motion.div
              className="public-hero__actions"
              initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.5, delay: shouldReduceMotion ? 0 : 0.39 }}
            >
              <Link className="public-button public-button--gold" to="/inscription">
                Commencer ma préinscription <ArrowRight size={17} />
              </Link>
              <a className="public-text-link" href="#programme">Découvrir le programme <ArrowDown size={15} /></a>
              <Link className="public-text-link" to="/bokola-business">Inscrire mon commerce <ArrowRight size={15} /></Link>
            </motion.div>
            <motion.div
              className="public-hero__proof"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.55, delay: shouldReduceMotion ? 0 : 0.54 }}
            >
              <span><Check size={14} /> Préinscription en ligne</span>
              <span><Check size={14} /> Aucun paiement demandé ici</span>
            </motion.div>
          </div>

          <motion.div
            className="public-hero-card"
            initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 24, scale: shouldReduceMotion ? 1 : 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.7, delay: shouldReduceMotion ? 0 : 0.12, ease: [0.2, 0.7, 0.2, 1] }}
            whileHover={shouldReduceMotion ? undefined : { y: -5, transition: { duration: 0.25 } }}
          >
            <div className="public-hero-card__head">
              <span className="public-hero-card__icon"><GraduationCap size={22} /></span>
              <span className="public-hero-card__label">LE PROGRAMME</span>
              <span className="public-hero-card__tag">OUVERT À TOUS</span>
            </div>
            <h2>{formation?.title || "Série de formations en informatique"}</h2>
            <p>Un parcours cohérent, des fondamentaux à la création numérique.</p>
            <div className={`public-hero-card__modules${moduleCount % 2 === 1 ? " public-hero-card__modules--odd" : ""}`}>
              {moduleGroups.flatMap((group) => group.items).map((item, index) => (
                <motion.span
                  className="public-module-chip"
                  key={item}
                  initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: shouldReduceMotion ? 0 : 0.38, delay: shouldReduceMotion ? 0 : 0.27 + index * 0.055 }}
                >
                  <i>{String(index + 1).padStart(2, "0")}</i>{item}
                </motion.span>
              ))}
            </div>
            <div className="public-hero-card__foot">
              <span><BookOpen size={15} /> {moduleCount} modules</span>
              <span><MapPin size={15} /> Présentiel · UNIKIN</span>
            </div>
          </motion.div>
        </div>
        <div className="public-hero__bottom-rule" />
      </section>

      <section className="public-facts" aria-label="Informations essentielles">
        <div className="public-container public-facts__grid">
          {[
            { label: "FORMAT", value: formation ? formatDeliveryMode(formation.delivery_mode) : "En présentiel", icon: Building2 },
            { label: "LIEU", value: formation?.location || "UNIKIN", icon: MapPin },
            { label: "CALENDRIER", value: formation?.schedule_text || "Communiqué après préinscription", icon: CalendarDays },
            { label: "DURÉE", value: formation?.duration_text || "Communiquée après préinscription", icon: Clock3 },
          ].map(({ label, value, icon: Icon }, index) => (
            <motion.div
              className="public-fact"
              key={label}
              initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              whileHover={shouldReduceMotion ? undefined : { y: -2, transition: { duration: 0.2 } }}
              viewport={{ once: true, amount: 0.7 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.38, delay: shouldReduceMotion ? 0 : index * 0.07 }}
            >
              <span className="public-fact__index">{String(index + 1).padStart(2, "0")}</span>
              <span className="public-fact__icon"><Icon size={17} /></span>
              <span><small>{label}</small><strong>{value}</strong></span>
            </motion.div>
          ))}
        </div>
      </section>

      <section className="public-team" aria-labelledby="public-team-title">
        <div className="public-container public-team__inner">
          <motion.div
            className="public-team__intro"
            initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.6 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.42 }}
          >
            <span className="public-overline">DÉLÉGATION FACULTAIRE · FASEG</span>
            <h2 id="public-team-title">Les responsables<br />de <em>l’Entrepreneuriat.</em></h2>
            <p>Découvrez l’équipe qui porte cette dynamique au sein de la Faculté des Sciences Économiques et de Gestion.</p>
            <Link to="/equipe-dirigeante">Découvrir leur engagement <ArrowRight size={15} /></Link>
          </motion.div>
          <div className="public-team__profiles">
            {[
              {
                name: "Stéphane Akelawa Balondo",
                role: "Ministre de l’Entrepreneuriat",
                image: "/assets/images/stephane-akelawa-balondo.png",
              },
              {
                name: "Ntuangia Nshisha Grace",
                role: "Vice-ministre de l’Entrepreneuriat",
                image: "/assets/images/ntuangi-nshisha-grace.jpg",
              },
            ].map((person) => (
              <MotionLink
                className="public-team-card"
                to="/equipe-dirigeante"
                key={person.name}
                whileHover={shouldReduceMotion ? undefined : { y: -5, transition: { duration: 0.22 } }}
                whileTap={shouldReduceMotion ? undefined : { scale: 0.99 }}
              >
                <span className="public-team-card__portrait"><img src={person.image} alt="" loading="lazy" /></span>
                <span className="public-team-card__copy"><strong>{person.name}</strong><small>{person.role}</small></span>
                <ArrowRight className="public-team-card__arrow" size={16} aria-hidden="true" />
              </MotionLink>
            ))}
          </div>
        </div>
      </section>

      <section className="public-section public-programme" id="programme">
        <div className="public-container">
          <motion.div
            className="public-section-heading"
            initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.6 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.52 }}
          >
            <div>
              <span className="public-overline">UN PARCOURS, DES COMPÉTENCES DURABLES</span>
              <h2>Un programme pensé<br /><em>pour passer à l’action.</em></h2>
            </div>
            <p>Les sept modules de la série couvrent les outils essentiels de travail, la logique informatique et les bases de la création numérique.</p>
          </motion.div>

          {error && (
            <motion.div
              className="public-data-notice"
              role="alert"
              initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.25 }}
            >
              <span className="public-data-notice__icon"><AlertCircle size={18} /></span>
              <span className="public-data-notice__copy">
                <strong>Les informations de la session sont momentanément indisponibles.</strong>
                <small>Le programme reste consultable ; notre équipe confirmera les détails lors de votre préinscription.</small>
              </span>
              <button type="button" onClick={refresh} disabled={loading}>
                <RefreshCw size={14} /> {loading ? "Vérification…" : "Réessayer"}
              </button>
            </motion.div>
          )}
          {loading && !data ? (
            <div className="public-loading" role="status"><span className="public-spinner" /> Chargement du programme…</div>
          ) : null}
          {!loading && !error && !formation && (
            <div className="public-session-note" role="status">
              <span className="public-session-note__icon"><CalendarDays size={17} /></span>
              <span><strong>Aucune session n’est actuellement ouverte.</strong><small>Le programme reste disponible ; contactez l’équipe pour connaître les prochaines dates.</small></span>
              <a href={`tel:${contactPhone}`}>{contactPhone} <ArrowRight size={14} /></a>
            </div>
          )}
          {(!loading || data) && (
            <div className="public-module-groups">
              {moduleGroups.map((group, groupIndex) => (
                <motion.article
                  className="public-module-group"
                  key={group.category}
                  initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  whileHover={shouldReduceMotion ? undefined : { y: -4, transition: { duration: 0.22 } }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: shouldReduceMotion ? 0 : 0.45, delay: shouldReduceMotion ? 0 : groupIndex * 0.08 }}
                >
                  <div className="public-module-group__head">
                    <span className="public-module-group__number">0{groupIndex + 1}</span>
                    <div><small>AXE DE FORMATION</small><h3>{group.category}</h3></div>
                  </div>
                  <div className="public-module-list">
                    {group.items.map((item, itemIndex) => (
                      <div className="public-module" key={item}>
                        <span className="public-module__index">{String(itemIndex + 1).padStart(2, "0")}</span>
                        <span>{item}</span>
                        <CheckCircle2 size={16} aria-hidden="true" />
                      </div>
                    ))}
                  </div>
                </motion.article>
              ))}
            </div>
          )}

          <motion.div
            className="public-programme-note"
            initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.7 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.42 }}
          >
            <Sparkles size={17} />
            <p><strong>Un programme complet, votre module au choix.</strong> Choisissez la formation qui correspond à vos objectifs lors de votre préinscription.</p>
          </motion.div>
        </div>
      </section>

      <section className="public-section public-process" id="modalites">
        <div className="public-container">
          <motion.div
            className="public-section-heading public-section-heading--center"
            initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.6 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.52 }}
          >
            <div><span className="public-overline">SIMPLE, CLAIR, SANS ENGAGEMENT FINANCIER IMMÉDIAT</span><h2>Comment ça <em>se passe ?</em></h2></div>
            <p>Votre préinscription permet à l’équipe de recueillir votre intérêt et de vous transmettre les informations confirmées.</p>
          </motion.div>
          <div className="public-steps">
            {[
              { title: "Vous vous préinscrivez", text: "Choisissez votre module, indiquez vos coordonnées et confirmez votre consentement.", icon: UsersRound },
              { title: "L’équipe vous contacte", text: "Le calendrier, la durée et les prochaines étapes vous seront communiqués directement.", icon: Phone },
              { title: "Vous confirmez votre place", text: "Les modalités de règlement sont précisées après confirmation de la session.", icon: GraduationCap },
            ].map(({ title, text, icon: Icon }, index) => (
              <motion.article
                className="public-step"
                key={title}
                initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.35 }}
                transition={{ duration: shouldReduceMotion ? 0 : 0.48, delay: shouldReduceMotion ? 0 : index * 0.11 }}
                whileHover={shouldReduceMotion ? undefined : { y: -4, transition: { duration: 0.2 } }}
              >
                <span className="public-step__number">0{index + 1}</span>
                <span className="public-step__icon"><Icon size={20} /></span>
                <h3>{title}</h3>
                <p>{text}</p>
              </motion.article>
            ))}
          </div>
        </div>
      </section>

      <section className="public-costs">
        <div className="public-container public-costs__inner">
          <motion.div
            className="public-costs__copy"
            initial={{ opacity: 0, x: shouldReduceMotion ? 0 : -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.45 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.55 }}
          >
            <span className="public-overline">TRANSPARENCE DES FRAIS</span>
            <h2>Les frais, en toute<br /><em>clarté.</em></h2>
            <p>La préinscription en ligne est une démarche d’intérêt. Aucun paiement ne vous sera demandé sur ce site.</p>
          </motion.div>
          <motion.div
            className="public-cost-card"
            initial={{ opacity: 0, x: shouldReduceMotion ? 0 : 20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.45 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.55, delay: shouldReduceMotion ? 0 : 0.1 }}
            whileHover={shouldReduceMotion ? undefined : { y: -3, transition: { duration: 0.22 } }}
          >
            <div className="public-cost-line"><span>Frais d’inscription</span><strong>{formatCurrency(formation?.registration_fee_cents ?? 500000, formation?.currency ?? "CDF")}</strong></div>
            <div className="public-cost-line"><span>Frais de formation</span><strong>{formatCurrency(formation?.fee_cents ?? 500000, formation?.currency ?? "CDF")}</strong></div>
            <div className="public-cost-total"><span>Total indicatif</span><strong>{formatCurrency((formation?.registration_fee_cents ?? 500000) + (formation?.fee_cents ?? 500000), formation?.currency ?? "CDF")}</strong></div>
            <div className="public-cost-disclaimer"><ShieldCheck size={16} /><span>Pas de paiement en ligne. Les modalités vous seront précisées par l’équipe après la préinscription.</span></div>
          </motion.div>
        </div>
      </section>

      <footer className="public-footer">
        <motion.div
          className="public-container public-footer__inner"
          initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.9 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.4 }}
        >
          <a className="public-brand public-brand--footer" href="#accueil">
            <span className="public-brand__seal"><img src="/assets/images/faseg-icon-192.png?v=2" alt="" /></span>
            <span className="public-brand__copy"><strong>FASEG</strong><small>ENTREPRENEURIAT & RÉUSSITE</small></span>
          </a>
          <p>Former aujourd’hui. Entreprendre demain.</p>
          <div className="public-footer__contact"><a href={`tel:${contactPhone}`}><Phone size={14} /> {contactPhone}</a><a href={`mailto:${contactEmail}`}><Mail size={14} /> {contactEmail}</a></div>
          <Link to="/login">Accès administratif <ArrowRight size={14} /></Link>
        </motion.div>
      </footer>
    </main>
  );
}
