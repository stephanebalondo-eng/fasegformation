import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Heart,
  MessageCircle,
  Send,
  ShieldCheck,
  Sparkles,
  UsersRound,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { EmptyState, ErrorState, LoadingState } from "../components/PortalUI";
import { getApiErrorMessage, useResource } from "../hooks/useResource";
import { api } from "../lib/api";

type Comment = {
  id: string;
  author_name: string;
  comment_text: string;
  created_at: string;
};

type Post = {
  id: string;
  reference: string;
  post_type: string;
  title: string;
  content: string;
  is_pinned: boolean;
  published_at: string | null;
  like_count: number;
  liked_by_user: number;
  comment_count: number;
  comments: Comment[];
};

type CommentDraft = {
  name: string;
  email: string;
  text: string;
  consent: boolean;
};

const emptyDraft: CommentDraft = {
  name: "",
  email: "",
  text: "",
  consent: false,
};

const postLabels: Record<string, string> = {
  activity: "Activité",
  announcement: "Annonce",
  highlight: "Moment fort",
  moment: "Actualité terrain",
  event: "Évènement",
};

function formatDate(value: string | null) {
  if (!value) return "Date à confirmer";
  return new Intl.DateTimeFormat("fr-CD", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(new Date(value));
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "F";
}

export default function PublicCommunityPage() {
  const reduceMotion = useReducedMotion();
  const { data, loading, error, refresh } = useResource<{ posts: Post[] }>("/api/public/community");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [commentForms, setCommentForms] = useState<Record<string, CommentDraft>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Communauté | FASEG Entrepreneuriat";
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    return () => { document.title = previousTitle; };
  }, []);

  const totals = useMemo(() => ({
    reactions: data?.posts.reduce((sum, post) => sum + post.like_count, 0) || 0,
    comments: data?.posts.reduce((sum, post) => sum + post.comment_count, 0) || 0,
  }), [data?.posts]);

  function draftFor(postId: string) {
    return commentForms[postId] || emptyDraft;
  }

  function updateDraft(postId: string, field: keyof CommentDraft, value: string | boolean) {
    setCommentForms((current) => ({
      ...current,
      [postId]: {
        ...(current[postId] || emptyDraft),
        [field]: value,
      },
    }));
  }

  async function toggleLike(post: Post) {
    const active = !Boolean(post.liked_by_user);
    setBusy(post.id);
    setNotice("");
    try {
      await api<{ liked: boolean; likeCount: number }>(
        `/api/public/community/${post.id}/reactions`,
        {
          method: "POST",
          body: JSON.stringify({ active }),
        },
      );
      refresh();
    } catch (cause) {
      setNotice(getApiErrorMessage(cause));
    } finally {
      setBusy(null);
    }
  }

  async function submitComment(event: FormEvent<HTMLFormElement>, postId: string) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;

    const draft = draftFor(postId);
    setBusy(postId);
    setNotice("");
    try {
      const result = await api<{ message: string }>(
        `/api/public/community/${postId}/comments`,
        {
          method: "POST",
          body: JSON.stringify({
            authorName: draft.name,
            authorEmail: draft.email,
            commentText: draft.text,
            consent: draft.consent,
            website: "",
          }),
        },
      );
      setNotice(result.message);
      setCommentForms((current) => ({ ...current, [postId]: emptyDraft }));
    } catch (cause) {
      setNotice(getApiErrorMessage(cause));
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="public-site community-public-page">
      <header className="public-header public-header--home">
        <div className="public-header__inner public-header__inner--home">
          <Link className="public-brand" to="/" aria-label="FASEG — accueil">
            <span className="public-brand__seal"><img src="/assets/images/faseg-icon-192.png?v=2" alt="" /></span>
            <span className="public-brand__copy"><strong>FASEG</strong><small>ENTREPRENEURIAT & RÉUSSITE</small><i>UNIKIN · KINSHASA</i></span>
          </Link>
          <div className="public-institutions" aria-label="Institutions partenaires">
            <span className="public-institutions__item"><img src="/assets/images/delegation.png" alt="" /><small>Délégation FASEG</small></span>
            <span className="public-institutions__item"><img src="/assets/images/unikin.png" alt="" /><small>Université de Kinshasa</small></span>
            <span className="public-institutions__item"><img src="/assets/images/ministere.jpg" alt="" /><small>Ministère</small></span>
          </div>
          <nav className="public-nav" aria-label="Navigation principale">
            <div className="public-nav__links"><Link to="/">Accueil</Link><Link to="/actualites">Actualités</Link><Link to="/communauté">Communauté</Link><Link to="/services">Services</Link></div>
            <div className="public-nav__actions"><Link to="/inscription" className="public-nav__cta">Formations <ArrowRight size={15} /></Link></div>
          </nav>
        </div>
      </header>

      <section className="community-public-hero">
        <div className="calls-public-container community-public-hero__inner">
          <div>
            <span className="calls-public-kicker">La vie du Ministère</span>
            <motion.h1 initial={reduceMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
              Communauté FASEG
            </motion.h1>
            <p>Suivez les activités, découvrez les initiatives et échangez dans un espace de dialogue modéré.</p>
          </div>
          <div className="community-public-hero__proof" aria-label="Informations sur la communauté">
            <span><UsersRound size={17} /> {data?.posts.length || 0} publication(s)</span>
            <span><ShieldCheck size={17} /> Échanges modérés</span>
          </div>
        </div>
      </section>

      <section className="community-public-content calls-public-container">
        <div className="community-public-heading">
          <div>
            <span className="calls-public-overline">Fil institutionnel</span>
            <h2>Les dernières publications</h2>
            <p>Les contenus sont publiés par l’équipe de communication du Ministère.</p>
          </div>
          <div className="community-public-heading__metrics">
            <span><Heart size={14} /> {totals.reactions} réactions</span>
            <span><MessageCircle size={14} /> {totals.comments} commentaires</span>
          </div>
        </div>

        {notice && <div className="community-public-notice" role="status"><CheckCircle2 size={16} /> {notice}</div>}
        {error && <ErrorState message={error} onRetry={refresh} />}
        {loading && !data ? (
          <LoadingState label="Chargement du fil communautaire…" />
        ) : error && !data ? null : data?.posts.length ? (
          <div className="community-public-grid">
            {data.posts.map((post, index) => {
              const isExpanded = expanded === post.id;
              const commentsId = `community-comments-${post.id}`;
              return (
                <motion.article
                  className={`community-feed-card${isExpanded ? " community-feed-card--expanded" : ""}`}
                  key={post.id}
                  initial={reduceMotion ? false : { opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: .12 }}
                  transition={{ duration: reduceMotion ? 0 : .32, delay: reduceMotion ? 0 : index * .04 }}
                >
                  {post.is_pinned && <div className="community-feed-card__pin"><Sparkles size={13} /> Publication épinglée</div>}
                  <div className="community-feed-card__top">
                    <span className="community-feed-card__avatar">ME</span>
                    <div>
                      <strong>Ministère de l’Entrepreneuriat</strong>
                      <span>{postLabels[post.post_type] || "Publication"} · {post.reference}</span>
                    </div>
                  </div>
                  <div className="community-feed-card__date"><CalendarDays size={14} /> {formatDate(post.published_at)}</div>
                  <h2>{post.title}</h2>
                  <p className="community-feed-card__body">{post.content}</p>
                  <div className="community-feed-card__stats">
                    <span><Heart size={13} /> {post.like_count} réaction(s)</span>
                    <span><MessageCircle size={13} /> {post.comment_count} commentaire(s)</span>
                  </div>
                  <div className="community-feed-card__actions">
                    <button
                      type="button"
                      className={post.liked_by_user ? "is-liked" : ""}
                      disabled={busy === post.id}
                      onClick={() => toggleLike(post)}
                      aria-pressed={Boolean(post.liked_by_user)}
                    >
                      <Heart size={18} fill={post.liked_by_user ? "currentColor" : "none"} />
                      {post.liked_by_user ? "Merci !" : "J’aime"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpanded(isExpanded ? null : post.id)}
                      aria-expanded={isExpanded}
                      aria-controls={commentsId}
                    >
                      <MessageCircle size={18} />
                      Commenter
                      <ChevronDown size={15} className={isExpanded ? "is-rotated" : ""} />
                    </button>
                  </div>

                  <AnimatePresence initial={false}>
                    {isExpanded && (
                      <motion.div
                        id={commentsId}
                        className="community-comments"
                        initial={reduceMotion ? false : { opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: reduceMotion ? 0 : .25 }}
                      >
                        <div className="community-comments__heading">
                          <div><strong>Échanges</strong><span>Les commentaires sont validés avant publication.</span></div>
                          <ShieldCheck size={18} />
                        </div>
                        <div className="community-comments__list">
                          {post.comments.length ? post.comments.map((comment) => (
                            <div className="community-comment" key={comment.id}>
                              <span>{initials(comment.author_name)}</span>
                              <div>
                                <strong>{comment.author_name}</strong>
                                <small>{formatDate(comment.created_at)}</small>
                                <p>{comment.comment_text}</p>
                              </div>
                            </div>
                          )) : <p className="community-comments__empty">Soyez le premier à partager votre avis.</p>}
                        </div>
                        <form className="community-comment-form" onSubmit={(event) => submitComment(event, post.id)}>
                          <div className="community-comment-form__identity">
                            <label><span>Nom complet *</span><input value={draftFor(post.id).name} onChange={(event) => updateDraft(post.id, "name", event.target.value)} minLength={2} maxLength={100} required /></label>
                            <label><span>Adresse e-mail *</span><input type="email" value={draftFor(post.id).email} onChange={(event) => updateDraft(post.id, "email", event.target.value)} maxLength={254} required /></label>
                          </div>
                          <label><span>Votre commentaire *</span><textarea value={draftFor(post.id).text} onChange={(event) => updateDraft(post.id, "text", event.target.value)} minLength={2} maxLength={1000} required /></label>
                          <label className="community-comment-consent">
                            <input type="checkbox" checked={draftFor(post.id).consent} onChange={(event) => updateDraft(post.id, "consent", event.target.checked)} required />
                            <span>J’accepte que mon commentaire soit modéré avant publication.</span>
                          </label>
                          <button className="public-button public-button--gold" type="submit" disabled={busy === post.id}>
                            {busy === post.id ? "Envoi…" : "Publier le commentaire"} <Send size={15} />
                          </button>
                        </form>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.article>
              );
            })}
          </div>
        ) : (
          <EmptyState icon={UsersRound} title="Aucune publication pour le moment" description="Les prochaines activités du Ministère apparaîtront ici." />
        )}
      </section>

      <footer className="calls-public-footer">
        <div className="calls-public-container"><span>FASEG · Université de Kinshasa</span><Link to="/">Retour au portail</Link></div>
      </footer>
    </main>
  );
}
