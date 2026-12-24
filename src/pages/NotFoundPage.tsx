import { ArrowLeft, ArrowRight, Compass } from "lucide-react";
import { Link } from "react-router-dom";

export default function NotFoundPage() {
  return (
    <main className="public-site not-found-page">
      <header className="not-found-page__header">
        <Link className="public-brand" to="/" aria-label="FASEG — accueil">
          <span className="public-brand__seal"><img src="/assets/images/faseg-icon-192.png?v=2" alt="" /></span>
          <span className="public-brand__copy"><strong>FASEG</strong><small>ENTREPRENEURIAT & RÉUSSITE</small></span>
        </Link>
        <Link className="not-found-page__home" to="/"><ArrowLeft size={15} /> Accueil</Link>
      </header>
      <section className="not-found-page__content" aria-labelledby="not-found-title">
        <span className="not-found-page__icon"><Compass size={23} /></span>
        <span className="public-overline">ERREUR 404 · PAGE INTROUVABLE</span>
        <h1 id="not-found-title">Cette page n’est pas dans notre parcours.</h1>
        <p>Le lien a peut-être changé ou l’adresse a été saisie incorrectement. Retrouvez les informations FASEG depuis l’accueil.</p>
        <div className="not-found-page__actions">
          <Link className="public-button public-button--gold" to="/">Retourner à l’accueil <ArrowRight size={16} /></Link>
          <Link className="public-button public-button--outline" to="/inscription">Découvrir les formations</Link>
        </div>
      </section>
      <footer className="not-found-page__footer">FASEG Entrepreneuriat · UNIKIN</footer>
    </main>
  );
}
