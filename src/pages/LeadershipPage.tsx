import { motion, useReducedMotion, useScroll, useSpring } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Building2,
  CheckCircle2,
  Compass,
  GraduationCap,
  Lightbulb,
  Mail,
  MapPin,
  Phone,
  Rocket,
  Sparkles,
  Target,
  UsersRound,
} from "lucide-react";
import { useEffect } from "react";
import { Link } from "react-router-dom";

const commitments = [
  { text: "La formation et le renforcement des compétences.", icon: BookOpenCheck },
  { text: "L’esprit entrepreneurial auprès des étudiants.", icon: Lightbulb },
  { text: "L’innovation et la créativité.", icon: Sparkles },
  { text: "L’initiative et la participation des étudiants.", icon: UsersRound },
  { text: "L’accès aux opportunités d’apprentissage et de développement.", icon: Target },
];

const viceCommitments = [
  { text: "Promotion de la culture entrepreneuriale.", icon: Sparkles },
  { text: "Sensibilisation des étudiants à l’initiative économique.", icon: Target },
  { text: "Encouragement de la formation et du développement des compétences.", icon: BookOpenCheck },
  { text: "Participation aux activités et projets du Ministère de l’Entrepreneuriat.", icon: UsersRound },
];

export default function LeadershipPage() {
  const shouldReduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, { stiffness: 150, damping: 32, restDelta: 0.001 });
  const progress = shouldReduceMotion ? scrollYProgress : smoothProgress;

  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Notre équipe | FASEG Entrepreneuriat";
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    const scrollReset = window.setTimeout(() => {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    }, 80);
    return () => {
      window.clearTimeout(scrollReset);
      document.title = previousTitle;
    };
  }, []);

  return (
    <main className="leadership-site public-site">
      <motion.div className="public-scroll-progress" style={{ scaleX: progress }} aria-hidden="true" />
      <header className="public-header">
        <div className="public-header__inner">
          <Link className="public-brand" to="/" aria-label="FASEG — accueil">
            <span className="public-brand__seal"><img src="/assets/images/faseg-icon-192.png?v=2" alt="" /></span>
            <span className="public-brand__copy"><strong>FASEG</strong><small>ENTREPRENEURIAT & RÉUSSITE</small></span>
          </Link>
          <div className="public-institutions" aria-label="Institutions partenaires">
            <span className="public-institutions__item"><img src="/assets/images/delegation.png" alt="Délégation facultaire de la FASEG" /></span>
            <span className="public-institutions__item"><img src="/assets/images/unikin.png" alt="Université de Kinshasa" /></span>
            <span className="public-institutions__item"><img src="/assets/images/ministere.jpg" alt="Ministère" /></span>
          </div>
          <nav className="public-nav" aria-label="Navigation principale">
            <Link to="/">Formations</Link>
            <a href="#equipe">Notre équipe</a>
            <Link className="public-nav__cta" to="/inscription">Préinscription <ArrowRight size={15} /></Link>
          </nav>
        </div>
      </header>

      <section className="leadership-hero" id="equipe">
        <div className="leadership-hero__glow leadership-hero__glow--one" aria-hidden="true" />
        <div className="leadership-hero__glow leadership-hero__glow--two" aria-hidden="true" />
        <div className="public-container leadership-hero__layout">
          <motion.div
            className="leadership-hero__copy"
            initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.65, ease: [0.2, 0.7, 0.2, 1] }}
          >
            <span className="leadership-eyebrow"><span /> DÉLÉGATION FACULTAIRE · FASEG</span>
            <h1>Une vision portée<br />par <em>l’engagement.</em></h1>
            <p className="leadership-hero__lead">
              Découvrez les responsables de l’Entrepreneuriat de la Faculté des Sciences
              Économiques et de Gestion de l’Université de Kinshasa.
            </p>
            <div className="leadership-hero__actions">
              <a className="public-button public-button--gold" href="#stephane">Découvrir leur engagement <ArrowRight size={16} /></a>
              <span><MapPin size={15} /> Université de Kinshasa</span>
            </div>
            <div className="leadership-hero__signature">
              <Sparkles size={16} />
              <span>Apprendre <i>•</i> Innover <i>•</i> Réussir</span>
            </div>
          </motion.div>

          <motion.figure
            className="leadership-hero__portrait"
            initial={{ opacity: 0, x: shouldReduceMotion ? 0 : 30, scale: shouldReduceMotion ? 1 : 0.98 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.75, delay: shouldReduceMotion ? 0 : 0.12, ease: [0.2, 0.7, 0.2, 1] }}
            whileHover={shouldReduceMotion ? undefined : { y: -4, transition: { duration: 0.25 } }}
          >
            <div className="leadership-hero__portrait-frame">
              <img src="/assets/images/stephane-akelawa-balondo.png" alt="Portrait de Stéphane Akelawa Balondo" />
              <div className="leadership-hero__portrait-shade" />
              <figcaption>
                <span>MINISTRE DE L’ENTREPRENEURIAT</span>
                <strong>Stéphane Akelawa Balondo</strong>
                <small>Délégation facultaire de la FASEG</small>
              </figcaption>
            </div>
            <div className="leadership-portrait-seal"><GraduationCap size={19} /><span>FASEG<br />UNIKIN</span></div>
          </motion.figure>
        </div>
      </section>

      <section className="leadership-intro" id="stephane">
        <div className="public-container leadership-intro__layout">
          <motion.div
            className="leadership-section-label"
            initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.5 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.45 }}
          >
            <span className="public-overline">LE MINISTRE</span>
            <h2>Stéphane<br /><em>Akelawa Balondo</em></h2>
            <span className="leadership-role"><GraduationCap size={15} /> Étudiant en Master 1 en Ingénierie</span>
            <span className="leadership-role"><Building2 size={15} /> FASEG · Université de Kinshasa</span>
          </motion.div>
          <motion.div
            className="leadership-biography"
            initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.35 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.5, delay: shouldReduceMotion ? 0 : 0.08 }}
          >
            <span className="leadership-biography__mark">“</span>
            <p>
              Stéphane Akelawa Balondo est étudiant en Master 1 en Ingénierie à la Faculté des
              Sciences Économiques et de Gestion (FASEG) de l’Université de Kinshasa. Il exerce
              également les fonctions de Ministre de l’Entrepreneuriat au sein de la Délégation
              facultaire de cette faculté.
            </p>
            <p>
              À travers cette responsabilité, il s’inscrit dans une dynamique de promotion de
              l’entrepreneuriat, de valorisation des initiatives étudiantes et de développement
              d’une culture de formation, d’innovation et d’engagement entrepreneurial au sein de
              la communauté universitaire.
            </p>
            <p>
              Il porte notamment le projet <strong>FASEG ENTREPRENEURIAT</strong>, une plateforme
              destinée à structurer, promouvoir et faciliter l’accès aux formations, aux activités
              et aux initiatives entrepreneuriales.
            </p>
          </motion.div>
        </div>
      </section>

      <section className="leadership-vision">
        <div className="public-container leadership-vision__layout">
          <motion.article
            className="leadership-info-card leadership-info-card--vision"
            initial={{ opacity: 0, x: shouldReduceMotion ? 0 : -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.35 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.5 }}
          >
            <span className="leadership-info-card__icon"><Compass size={21} /></span>
            <span className="public-overline">CAP & AMBITION</span>
            <h2>Une vision tournée<br />vers <em>l’action.</em></h2>
            <p>
              Contribuer à l’émergence d’une communauté universitaire dynamique, créative et
              entreprenante, dans laquelle les étudiants disposent de possibilités concrètes pour
              développer leurs compétences, transformer leurs idées en projets et mieux se préparer
              aux défis du monde professionnel.
            </p>
          </motion.article>

          <motion.article
            className="leadership-info-card leadership-info-card--platform"
            initial={{ opacity: 0, x: shouldReduceMotion ? 0 : 20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.35 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.5, delay: shouldReduceMotion ? 0 : 0.08 }}
          >
            <span className="leadership-info-card__icon"><Rocket size={21} /></span>
            <span className="public-overline">LE PROJET</span>
            <h2>FASEG<br /><em>Entrepreneuriat.</em></h2>
            <p>
              Une plateforme destinée à structurer, promouvoir et faciliter l’accès aux formations,
              aux activités et aux initiatives entrepreneuriales de la communauté FASEG.
            </p>
            <Link to="/" className="leadership-inline-link">Explorer les formations <ArrowRight size={15} /></Link>
          </motion.article>
        </div>
      </section>

      <section className="leadership-commitments">
        <div className="public-container">
          <motion.div
            className="leadership-commitments__heading"
            initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.5 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.48 }}
          >
            <span className="public-overline">DES PRIORITÉS CONCRÈTES</span>
            <h2>Un engagement au service<br />des <em>étudiants.</em></h2>
            <p>Les axes d’action portés par le ministère de l’Entrepreneuriat.</p>
          </motion.div>
          <div className="leadership-commitments__grid">
            {commitments.map(({ text, icon: Icon }, index) => {
              return (
                <motion.article
                  className="leadership-commitment"
                  key={text}
                  initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.3 }}
                  transition={{ duration: shouldReduceMotion ? 0 : 0.4, delay: shouldReduceMotion ? 0 : index * 0.06 }}
                  whileHover={shouldReduceMotion ? undefined : { y: -4, transition: { duration: 0.18 } }}
                >
                  <span className="leadership-commitment__icon"><Icon size={19} /></span>
                  <span className="leadership-commitment__index">0{index + 1}</span>
                  <p>{text}</p>
                  <CheckCircle2 size={15} className="leadership-commitment__check" />
                </motion.article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="leadership-vice">
        <div className="public-container">
          <motion.div
            className="leadership-vice-card"
            initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.55 }}
          >
            <div className="leadership-vice-card__portrait">
              <img className="leadership-vice-card__backdrop" src="/assets/images/ntuangi-nshisha-grace.jpg" alt="" aria-hidden="true" loading="lazy" />
              <img className="leadership-vice-card__image" src="/assets/images/ntuangi-nshisha-grace.jpg" alt="Portrait de Ntuangia Nshisha Grace" loading="lazy" />
              <div className="leadership-vice-card__portrait-caption">
                <span>VICE-MINISTRE DE L’ENTREPRENEURIAT</span>
                <strong>FASEG <i>•</i> UNIKIN</strong>
              </div>
            </div>
            <div className="leadership-vice-card__content">
              <span className="public-overline">VICE-MINISTRE · DÉLÉGATION FACULTAIRE</span>
              <h2>Ntuangia<br /><em>Nshisha Grace</em></h2>
              <div className="leadership-vice-card__title"><UsersRound size={16} /> Vice-ministre de l’Entrepreneuriat</div>
              <p>Faculté des Sciences Économiques et de Gestion (FASEG), Université de Kinshasa.</p>
              <div className="leadership-vice-card__note"><CheckCircle2 size={16} /> Responsable au sein de la Délégation facultaire de la FASEG.</div>
              <div className="leadership-vice-card__bio">
                <span className="public-overline">PRÉSENTATION</span>
                <p>Ntuangia Nshisha Grace est en troisième année de Licence (L3) en Économie à la Faculté des Sciences Économiques et de Gestion (FASEG) de l’Université de Kinshasa.</p>
                <p>En qualité de Vice-ministre de l’Entrepreneuriat au sein de la Délégation facultaire de la FASEG, elle participe à la dynamique institutionnelle de promotion de l’entrepreneuriat, de la formation et de l’innovation au sein de la communauté universitaire.</p>
                <p>Dans le cadre de ses responsabilités, elle contribue à accompagner les initiatives du Ministère de l’Entrepreneuriat et à soutenir les actions visant à encourager l’esprit entrepreneurial auprès des étudiants.</p>
              </div>
              <div className="leadership-vice-card__vision">
                <span className="leadership-vice-card__vision-icon"><Compass size={17} /></span>
                <div><span className="public-overline">VISION & ENGAGEMENT</span><p>Contribuer à la construction d’un environnement universitaire favorable à l’apprentissage, à la créativité, à l’innovation et au développement de l’esprit d’entreprise.</p></div>
              </div>
              <div className="leadership-vice-card__domains">
                <span className="public-overline">DOMAINES D’ENGAGEMENT</span>
                <ul>
                  {viceCommitments.map(({ text, icon: Icon }) => (
                    <li key={text}><Icon size={15} /><span>{text}</span></li>
                  ))}
                </ul>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <section className="leadership-cta">
        <div className="public-container leadership-cta__inner">
          <motion.div
            initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.6 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.42 }}
          >
            <span className="public-overline">FASEG ENTREPRENEURIAT</span>
            <h2>Apprendre. Innover. <em>Réussir.</em></h2>
            <p>Rejoignez une dynamique de formation et d’initiative entrepreneuriale.</p>
          </motion.div>
          <Link className="public-button public-button--gold" to="/inscription">Préinscription <ArrowRight size={16} /></Link>
        </div>
      </section>

      <footer className="public-footer">
        <div className="public-container public-footer__inner">
          <Link className="public-brand public-brand--footer" to="/">
            <span className="public-brand__seal"><img src="/assets/images/faseg-icon-192.png?v=2" alt="" /></span>
            <span className="public-brand__copy"><strong>FASEG</strong><small>ENTREPRENEURIAT & RÉUSSITE</small></span>
          </Link>
          <p>Apprendre • Innover • Réussir.</p>
          <div className="public-footer__contact"><a href="tel:0821371765"><Phone size={14} /> 0821371765</a><a href="mailto:akelawastephane7@gmail.com"><Mail size={14} /> akelawastephane7@gmail.com</a></div>
          <Link to="/">Retour aux formations <ArrowLeft size={14} /></Link>
        </div>
      </footer>
    </main>
  );
}
