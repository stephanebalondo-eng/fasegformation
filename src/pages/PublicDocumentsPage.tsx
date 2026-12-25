import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, ArrowUpRight, CalendarDays, FileStack, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { EmptyState, ErrorState, LoadingState } from "../components/PortalUI";
import { useResource } from "../hooks/useResource";

type PublicDocument = {
  reference: string;
  slug: string;
  document_type: string;
  title: string;
  summary: string;
  document_body?: string;
  issuing_authority: string;
  document_number: string;
  effective_date: string | null;
  is_featured: boolean;
  published_at: string | null;
};

const typeLabels: Record<string, string> = {
  law: "Loi",
  decree: "Décret",
  order: "Arrêté",
  decision: "Décision",
  report: "Rapport",
  guide: "Guide",
  press_release: "Communiqué de presse",
  other: "Document",
};

function formatDate(value: string | null) {
  if (!value) return "";
  return new Intl.DateTimeFormat("fr-CD", { day: "2-digit", month: "long", year: "numeric" })
    .format(new Date(`${value.slice(0, 10)}T00:00:00`));
}

export default function PublicDocumentsPage() {
  const reduceMotion = useReducedMotion();
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const { data, loading, error, refresh } = useResource<{ documents: PublicDocument[] }>("/api/public/documents");
  const documents = data?.documents ?? [];
  const filteredDocuments = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("fr");
    return documents.filter((item) =>
      (typeFilter === "all" || item.document_type === typeFilter)
      && (!normalized || [item.reference, item.title, item.summary, item.document_number, item.issuing_authority]
        .some((value) => value.toLocaleLowerCase("fr").includes(normalized))),
    );
  }, [documents, query, typeFilter]);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Documents officiels | FASEG Entrepreneuriat";
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    return () => { document.title = previousTitle; };
  }, []);

  return (
    <main className="public-site documents-public-page">
      <header className="public-header public-header--home">
        <div className="public-header__inner public-header__inner--home">
          <Link className="public-brand" to="/" aria-label="FASEG — accueil"><span className="public-brand__seal"><img src="/assets/images/faseg-icon-192.png?v=2" alt="" /></span><span className="public-brand__copy"><strong>FASEG</strong><small>ENTREPRENEURIAT & RÉUSSITE</small><i>UNIKIN · KINSHASA</i></span></Link>
          <div className="public-institutions" aria-label="Institutions"><span className="public-institutions__item"><img src="/assets/images/delegation.png" alt="" /><small>Délégation FASEG</small></span><span className="public-institutions__item"><img src="/assets/images/unikin.png" alt="" /><small>Université de Kinshasa</small></span><span className="public-institutions__item"><img src="/assets/images/ministere.jpg" alt="" /><small>Ministère</small></span></div>
          <nav className="public-nav" aria-label="Navigation principale"><div className="public-nav__links"><Link to="/">Accueil</Link><Link to="/actualites">Actualités</Link><Link to="/documents">Documents</Link><Link to="/appels">Appels</Link></div><div className="public-nav__actions"><Link to="/inscription" className="public-nav__cta">Formations <ArrowRight size={15} /></Link></div></nav>
        </div>
      </header>
      <section className="documents-public-hero"><div className="calls-public-container"><span className="calls-public-kicker">Référentiel institutionnel</span><motion.h1 initial={reduceMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>Documents officiels</motion.h1><p>Consultez les textes, décisions, rapports et guides publiés par le Ministère et ses partenaires institutionnels.</p></div></section>
      <section className="documents-public-content calls-public-container">
        <div className="documents-public-tools">
          <label className="documents-public-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher un document…" /></label>
          <label className="documents-public-filter"><span className="visually-hidden">Filtrer par type</span><select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}><option value="all">Tous les types</option>{Object.entries(typeLabels).map(([type, label]) => <option value={type} key={type}>{label}</option>)}</select></label>
        </div>
        {error && <ErrorState message={error} onRetry={refresh} />}
        {loading && !data ? <LoadingState label="Chargement des documents…" /> : error && !data ? null : filteredDocuments.length ? (
          <div className="documents-public-grid">{filteredDocuments.map((item, index) => (
            <motion.article className={`documents-public-card${item.is_featured ? " documents-public-card--featured" : ""}`} key={item.slug} initial={reduceMotion ? false : { opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .15 }} transition={{ duration: reduceMotion ? 0 : .32, delay: reduceMotion ? 0 : index * .04 }}>
              <div className="documents-public-card__top"><span>{typeLabels[item.document_type] || "Document"}</span>{item.is_featured ? <strong>À la une</strong> : null}</div>
              <span className="public-call-card__reference">{item.reference}{item.document_number ? ` · ${item.document_number}` : ""}</span>
              <h2>{item.title}</h2>
              <p>{item.summary}</p>
              <div className="documents-public-card__meta"><span>{item.issuing_authority || "Autorité institutionnelle"}</span>{item.effective_date && <span><CalendarDays size={14} /> {formatDate(item.effective_date)}</span>}</div>
              <Link className="documents-public-card__link" to={`/documents/${encodeURIComponent(item.slug)}`}>Consulter <ArrowUpRight size={16} /></Link>
            </motion.article>
          ))}</div>
        ) : <EmptyState icon={FileStack} title="Aucun document trouvé" description="Modifiez votre recherche ou revenez plus tard." />}
      </section>
    </main>
  );
}

export function PublicDocumentDetailPage() {
  const { slug = "" } = useParams();
  const reduceMotion = useReducedMotion();
  const { data, loading, error, refresh } = useResource<{ document: PublicDocument }>(`/api/public/documents/${encodeURIComponent(slug)}`);
  useEffect(() => {
    if (!data?.document) return;
    const previousTitle = document.title;
    document.title = `${data.document.title} | FASEG`;
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    return () => { document.title = previousTitle; };
  }, [data?.document]);
  return (
    <main className="public-site documents-detail-page">
      <header className="public-header public-header--home"><div className="public-header__inner public-header__inner--home"><Link className="public-brand" to="/" aria-label="FASEG — accueil"><span className="public-brand__seal"><img src="/assets/images/faseg-icon-192.png?v=2" alt="" /></span><span className="public-brand__copy"><strong>FASEG</strong><small>ENTREPRENEURIAT & RÉUSSITE</small><i>UNIKIN · KINSHASA</i></span></Link></div></header>
      <section className="news-detail-shell calls-public-container">
        <Link className="calls-back-link" to="/documents">← Tous les documents</Link>
        {error && <ErrorState message={error} onRetry={refresh} />}
        {loading && !data ? <LoadingState label="Chargement du document…" /> : data?.document ? (
          <motion.article className="news-detail-article" initial={reduceMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
            <span className="calls-public-overline">{typeLabels[data.document.document_type] || "Document"} · {data.document.reference}</span>
            <h1>{data.document.title}</h1>
            <p className="news-detail-standfirst">{data.document.summary}</p>
            <div className="documents-detail-meta"><span>{data.document.issuing_authority || "Autorité institutionnelle"}</span>{data.document.document_number && <strong>{data.document.document_number}</strong>}{data.document.effective_date && <span>Entrée en vigueur : {formatDate(data.document.effective_date)}</span>}</div>
            <div className="news-detail-body">{data.document.document_body}</div>
          </motion.article>
        ) : null}
      </section>
    </main>
  );
}
