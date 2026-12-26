import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, ArrowUpRight, CalendarDays, Newspaper } from "lucide-react";
import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { EmptyState, ErrorState, LoadingState } from "../components/PortalUI";
import { useResource } from "../hooks/useResource";
import type { NewsMedia } from "../lib/api";

type PublicNews = {
  reference: string;
  slug: string;
  category: string;
  title: string;
  summary: string;
  body?: string;
  is_featured: boolean;
  media_json: NewsMedia[];
  published_at: string | null;
};

const categoryLabels: Record<string, string> = {
  communique: "Communiqué",
  decision: "Décision",
  event: "Évènement",
  initiative: "Initiative",
  partnership: "Partenariat",
  formation: "Formation",
  other: "Actualité",
};

function formatDate(value: string | null) {
  if (!value) return "";
  return new Intl.DateTimeFormat("fr-CD", { day: "2-digit", month: "long", year: "numeric" }).format(new Date(value));
}

function NewsMediaGallery({ media, featured = false }: { media: NewsMedia[]; featured?: boolean }) {
  const visibleMedia = featured ? media.slice(0, 1) : media;
  if (!visibleMedia.length) return null;
  return (
    <div className={`news-public-media${featured ? " news-public-media--featured" : ""}`}>
      {visibleMedia.map((item, index) => item.kind === "video" ? (
        <video key={`${item.path}-${index}`} src={item.url} controls preload="metadata" playsInline />
      ) : (
        <img key={`${item.path}-${index}`} src={item.url} alt="" loading="lazy" />
      ))}
    </div>
  );
}

export default function PublicNewsPage() {
  const reduceMotion = useReducedMotion();
  const { data, loading, error, refresh } = useResource<{ news: PublicNews[] }>("/api/public/news");
  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Actualités | FASEG Entrepreneuriat";
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    return () => { document.title = previousTitle; };
  }, []);
  return (
    <main className="public-site news-public-page">
      <header className="public-header public-header--home">
        <div className="public-header__inner public-header__inner--home">
          <Link className="public-brand" to="/" aria-label="FASEG — accueil"><span className="public-brand__seal"><img src="/assets/images/faseg-icon-192.png?v=2" alt="" /></span><span className="public-brand__copy"><strong>FASEG</strong><small>ENTREPRENEURIAT & RÉUSSITE</small><i>UNIKIN · KINSHASA</i></span></Link>
          <div className="public-institutions" aria-label="Institutions"><span className="public-institutions__item"><img src="/assets/images/delegation.png" alt="" /><small>Délégation FASEG</small></span><span className="public-institutions__item"><img src="/assets/images/unikin.png" alt="" /><small>Université de Kinshasa</small></span><span className="public-institutions__item"><img src="/assets/images/ministere.jpg" alt="" /><small>Ministère</small></span></div>
          <nav className="public-nav" aria-label="Navigation principale"><div className="public-nav__links"><Link to="/">Accueil</Link><Link to="/equipe-dirigeante">Notre équipe</Link><Link to="/actualites">Actualités</Link><Link to="/appels">Appels</Link></div><div className="public-nav__actions"><Link to="/inscription" className="public-nav__cta">Formations <ArrowRight size={15} /></Link></div></nav>
        </div>
      </header>
      <section className="news-public-hero"><div className="calls-public-container"><span className="calls-public-kicker">Informations officielles</span><motion.h1 initial={reduceMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>Actualités du Ministère</motion.h1><p>Communiqués, décisions, initiatives et nouvelles activités du portefeuille institutionnel.</p></div></section>
      <section className="news-public-content calls-public-container">
        <div className="calls-public-section-heading"><div><span className="calls-public-overline">Journal institutionnel</span><h2>Dernières publications</h2></div><span>{data?.news.length ?? 0} publication(s)</span></div>
        {error && <ErrorState message={error} onRetry={refresh} />}
        {loading && !data ? <LoadingState label="Chargement des actualités…" /> : error && !data ? null : data?.news.length ? (
          <div className="news-public-grid">{data.news.map((item, index) => (
            <motion.article className={`news-public-card${item.is_featured ? " news-public-card--featured" : ""}`} key={item.slug} initial={reduceMotion ? false : { opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .15 }} transition={{ duration: reduceMotion ? 0 : .32, delay: reduceMotion ? 0 : index * .04 }}>
              <NewsMediaGallery media={item.media_json || []} featured />
              <div className="news-public-card__top"><span>{categoryLabels[item.category] || "Actualité"}</span>{item.is_featured ? <strong>À la une</strong> : null}</div>
              <span className="public-call-card__reference">{item.reference}</span>
              <h2>{item.title}</h2>
              <p>{item.summary}</p>
              <div className="news-public-card__bottom"><span><CalendarDays size={14} /> {formatDate(item.published_at)}</span><Link to={`/actualites/${encodeURIComponent(item.slug)}`} aria-label={`Lire ${item.title}`}><ArrowUpRight size={17} /></Link></div>
            </motion.article>
          ))}</div>
        ) : <EmptyState icon={Newspaper} title="Aucune actualité publiée" description="Les prochaines publications institutionnelles apparaîtront ici." />}
      </section>
    </main>
  );
}

export function PublicNewsDetailPage() {
  const { slug = "" } = useParams();
  const reduceMotion = useReducedMotion();
  const { data, loading, error, refresh } = useResource<{ news: PublicNews }>(`/api/public/news/${encodeURIComponent(slug)}`);
  useEffect(() => {
    if (!data?.news) return;
    const previousTitle = document.title;
    document.title = `${data.news.title} | FASEG`;
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    return () => { document.title = previousTitle; };
  }, [data?.news]);
  return (
    <main className="public-site news-detail-page">
      <header className="public-header public-header--home"><div className="public-header__inner public-header__inner--home"><Link className="public-brand" to="/" aria-label="FASEG — accueil"><span className="public-brand__seal"><img src="/assets/images/faseg-icon-192.png?v=2" alt="" /></span><span className="public-brand__copy"><strong>FASEG</strong><small>ENTREPRENEURIAT & RÉUSSITE</small><i>UNIKIN · KINSHASA</i></span></Link></div></header>
      <section className="news-detail-shell calls-public-container">
        <Link className="calls-back-link" to="/actualites">← Toutes les actualités</Link>
        {error && <ErrorState message={error} onRetry={refresh} />}
        {loading && !data ? <LoadingState label="Chargement de l’actualité…" /> : data?.news ? (
          <motion.article className="news-detail-article" initial={reduceMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
            <span className="calls-public-overline">{categoryLabels[data.news.category] || "Actualité"} · {data.news.reference}</span>
            <h1>{data.news.title}</h1>
            <p className="news-detail-standfirst">{data.news.summary}</p>
            <div className="news-detail-date"><CalendarDays size={15} /> Publié le {formatDate(data.news.published_at)}</div>
            <NewsMediaGallery media={data.news.media_json || []} />
            <div className="news-detail-body">{data.news.body}</div>
          </motion.article>
        ) : null}
      </section>
    </main>
  );
}
