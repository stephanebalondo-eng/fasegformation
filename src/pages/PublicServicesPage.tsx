import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, ArrowUpRight, Clock3, Landmark, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { EmptyState, ErrorState, LoadingState } from "../components/PortalUI";
import { useResource } from "../hooks/useResource";

type ServiceItem = {
  reference:string;
  slug:string;
  service_category:string;
  title:string;
  summary:string;
  process_description?:string;
  required_documents?:string;
  processing_time:string;
  fee_text:string;
  contact_channel?:string;
  is_featured:boolean;
};
const labels:Record<string,string> = {
  administrative:"Administratif",
  entrepreneurship:"Entrepreneuriat",
  training:"Formation",
  partnership:"Partenariat",
  legal:"Juridique",
  other:"Autre",
};

export default function PublicServicesPage() {
  const reduce = useReducedMotion();
  const [query,setQuery] = useState("");
  const [filter,setFilter] = useState("all");
  const {data,loading,error,refresh} = useResource<{services:ServiceItem[]}>("/api/public/services");
  const items = data?.services ?? [];
  const filtered = useMemo(() => {
    const normalized=query.trim().toLocaleLowerCase("fr");
    return items.filter((item)=>(filter==="all"||item.service_category===filter)&&(!normalized||[item.reference,item.title,item.summary].some((value)=>value.toLocaleLowerCase("fr").includes(normalized))));
  },[items,query,filter]);

  useEffect(()=>{const previous=document.title;document.title="Services & démarches | FASEG";window.scrollTo({top:0,left:0,behavior:"auto"});return()=>{document.title=previous}},[]);

  return <main className="public-site services-public-page">
    <header className="public-header public-header--home"><div className="public-header__inner public-header__inner--home"><Link className="public-brand" to="/" aria-label="FASEG — accueil"><span className="public-brand__seal"><img src="/assets/images/faseg-icon-192.png?v=2" alt=""/></span><span className="public-brand__copy"><strong>FASEG</strong><small>ENTREPRENEURIAT & RÉUSSITE</small><i>UNIKIN · KINSHASA</i></span></Link><div className="public-institutions"><span className="public-institutions__item"><img src="/assets/images/delegation.png" alt=""/><small>Délégation FASEG</small></span><span className="public-institutions__item"><img src="/assets/images/unikin.png" alt=""/><small>Université de Kinshasa</small></span><span className="public-institutions__item"><img src="/assets/images/ministere.jpg" alt=""/><small>Ministère</small></span></div><nav className="public-nav"><div className="public-nav__links"><Link to="/">Accueil</Link><Link to="/actualites">Actualités</Link><Link to="/documents">Documents</Link><Link to="/services">Services</Link></div><div className="public-nav__actions"><Link to="/inscription" className="public-nav__cta">Formations <ArrowRight size={15}/></Link></div></nav></div></header>
    <section className="services-public-hero"><div className="calls-public-container"><span className="calls-public-kicker">Accueil des démarches</span><motion.h1 initial={reduce?false:{opacity:0,y:12}} animate={{opacity:1,y:0}}>Services & démarches</motion.h1><p>Identifiez les procédures, pièces à fournir, délais indicatifs et modalités de contact du Ministère.</p></div></section>
    <section className="services-public-content calls-public-container">
      <div className="documents-public-tools"><label className="documents-public-search"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Rechercher une démarche…"/></label><label className="documents-public-filter"><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Toutes les catégories</option>{Object.entries(labels).map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label></div>
      {error&&<ErrorState message={error} onRetry={refresh}/>}
      {loading&&!data?<LoadingState label="Chargement des services…"/>:filtered.length?<div className="services-public-grid">{filtered.map((item,index)=><motion.article className={`services-public-card${item.is_featured?" services-public-card--featured":""}`} key={item.slug} initial={reduce?false:{opacity:0,y:14}} whileInView={{opacity:1,y:0}} viewport={{once:true,amount:.15}} transition={{duration:reduce?0:.32,delay:reduce?0:index*.04}}><div className="documents-public-card__top"><span>{labels[item.service_category]||"Service"}</span>{item.is_featured?<strong>À la une</strong>:null}</div><span className="public-call-card__reference">{item.reference}</span><h2>{item.title}</h2><p>{item.summary}</p><div className="services-public-card__meta"><span><Clock3 size={14}/>{item.processing_time||"Délai à confirmer"}</span><strong>{item.fee_text||"Frais à confirmer"}</strong></div><Link className="documents-public-card__link" to={`/services/${encodeURIComponent(item.slug)}`}>Voir la démarche <ArrowUpRight size={16}/></Link></motion.article>)}</div>:<EmptyState icon={Landmark} title="Aucun service trouvé" description="Modifiez votre recherche ou revenez plus tard."/>}
    </section>
  </main>;
}

export function PublicServiceDetailPage() {
  const {slug=""}=useParams(); const reduce=useReducedMotion();
  const {data,loading,error,refresh}=useResource<{service:ServiceItem}>(`/api/public/services/${encodeURIComponent(slug)}`);
  useEffect(()=>{if(!data?.service)return;const previous=document.title;document.title=`${data.service.title} | FASEG`;return()=>{document.title=previous}},[data?.service]);
  return <main className="public-site services-detail-page"><header className="public-header public-header--home"><div className="public-header__inner public-header__inner--home"><Link className="public-brand" to="/" aria-label="FASEG — accueil"><span className="public-brand__seal"><img src="/assets/images/faseg-icon-192.png?v=2" alt=""/></span><span className="public-brand__copy"><strong>FASEG</strong><small>ENTREPRENEURIAT & RÉUSSITE</small></span></Link></div></header><section className="news-detail-shell calls-public-container"><Link className="calls-back-link" to="/services">← Tous les services</Link>{error&&<ErrorState message={error} onRetry={refresh}/>} {loading&&!data?<LoadingState label="Chargement du service…"/>:data?.service?<motion.article className="news-detail-article" initial={reduce?false:{opacity:0,y:12}} animate={{opacity:1,y:0}}><span className="calls-public-overline">{labels[data.service.service_category]||"Service"} · {data.service.reference}</span><h1>{data.service.title}</h1><p className="news-detail-standfirst">{data.service.summary}</p><div className="services-detail-grid"><div><strong>Démarche</strong><p>{data.service.process_description}</p></div><div><strong>Pièces à fournir</strong><p>{data.service.required_documents||"Aucune pièce indiquée."}</p></div><div><strong>Délai</strong><p>{data.service.processing_time||"À confirmer."}</p></div><div><strong>Frais</strong><p>{data.service.fee_text||"À confirmer."}</p></div><div><strong>Contact</strong><p>{data.service.contact_channel||"Contacter l’administration du Ministère."}</p></div></div></motion.article>:null}</section></main>;
}
