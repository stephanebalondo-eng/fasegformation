import { Archive, Check, CirclePlus, Clock3, ImagePlus, Newspaper, Pencil, RotateCcw, Search, Send, Trash2, Video } from "lucide-react";
import { useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { useAuth } from "../auth/AuthContext";
import { EmptyState, ErrorState, InlineNotice, LoadingState, MetricCard, PageHeader, StatusBadge } from "../components/PortalUI";
import { getApiErrorMessage, useResource } from "../hooks/useResource";
import { api, uploadNewsMedia, type NewsMedia } from "../lib/api";
import { NEWS_APPROVAL_ROLES, NEWS_MANAGE_ROLES, hasRole } from "../lib/roles";

type NewsCategory = "communique" | "decision" | "event" | "initiative" | "partnership" | "formation" | "other";
type NewsStatus = "draft" | "pending_review" | "published" | "archived";
type InstitutionalNews = {
  id: string;
  reference: string;
  slug: string;
  category: NewsCategory;
  title: string;
  summary: string;
  body: string;
  status: NewsStatus;
  is_featured: boolean;
  media_json: NewsMedia[];
  published_at: string | null;
};

const categoryLabels: Record<NewsCategory, string> = {
  communique: "Communiqué",
  decision: "Décision",
  event: "Évènement",
  initiative: "Initiative",
  partnership: "Partenariat",
  formation: "Formation",
  other: "Autre",
};
const statusLabels: Record<NewsStatus, string> = {
  draft: "Brouillon",
  pending_review: "À valider",
  published: "Publié",
  archived: "Archivé",
};

function formatDate(value: string | null) {
  if (!value) return "Date non publiée";
  return new Intl.DateTimeFormat("fr-CD", { day: "2-digit", month: "short", year: "numeric" })
    .format(new Date(value));
}

export default function NewsPage() {
  const { user } = useAuth();
  const { data, loading, error, refresh } = useResource<{ news: InstitutionalNews[] }>("/api/news");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingNews, setEditingNews] = useState<InstitutionalNews | null>(null);
  const [media, setMedia] = useState<NewsMedia[]>([]);
  const [mediaBusy, setMediaBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [busyNews, setBusyNews] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; message: string } | null>(null);
  const canManage = hasRole(user?.role, NEWS_MANAGE_ROLES);
  const isLeadership = hasRole(user?.role, NEWS_APPROVAL_ROLES);
  const news = data?.news ?? [];

  const filteredNews = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("fr");
    return news.filter((item) =>
      (!normalized || [item.reference, item.title, item.summary].some((value) => value.toLocaleLowerCase("fr").includes(normalized)))
      && (statusFilter === "all" || item.status === statusFilter)
      && (categoryFilter === "all" || item.category === categoryFilter),
    );
  }, [news, query, statusFilter, categoryFilter]);

  function actions(item: InstitutionalNews) {
    switch (item.status) {
      case "draft":
        return canManage ? [
          { status: "pending_review" as const, label: "Soumettre pour validation", icon: Send },
          ...(isLeadership ? [{ status: "published" as const, label: "Publier maintenant", icon: Check }] : []),
        ] : [];
      case "pending_review":
        return isLeadership ? [
          { status: "published" as const, label: "Publier", icon: Check },
          { status: "draft" as const, label: "Renvoyer en brouillon", icon: RotateCcw },
        ] : [];
      case "published":
        return isLeadership ? [{ status: "archived" as const, label: "Archiver", icon: Archive }] : [];
      default:
        return [];
    }
  }

  async function saveNews(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    const body = JSON.stringify({
      category: values.get("category"),
      title: values.get("title"),
      summary: values.get("summary"),
      body: values.get("body"),
      isFeatured: values.get("isFeatured") === "on",
      media,
    });
    setBusy(true);
    setNotice(null);
    try {
      if (editingNews) await api(`/api/news/${editingNews.id}`, { method: "PATCH", body });
      else await api("/api/news", { method: "POST", body });
      setModalOpen(false);
      setEditingNews(null);
      setNotice({ kind: "success", message: editingNews ? "L’actualité a été mise à jour." : "L’actualité a été créée en brouillon." });
      refresh();
    } catch (cause) {
      setNotice({ kind: "error", message: getApiErrorMessage(cause) });
    } finally {
      setBusy(false);
    }
  }

  function openNewsModal(item: InstitutionalNews | null = null) {
    setEditingNews(item);
    setMedia(item?.media_json || []);
    setModalOpen(true);
  }

  async function addMedia(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files || []);
    event.currentTarget.value = "";
    if (!files.length) return;
    setMediaBusy(true);
    setNotice(null);
    try {
      const uploaded = await Promise.all(files.map((file) => uploadNewsMedia(file)));
      setMedia((current) => [...current, ...uploaded].slice(0, 10));
    } catch (cause) {
      setNotice({ kind: "error", message: getApiErrorMessage(cause) });
    } finally {
      setMediaBusy(false);
    }
  }

  async function changeStatus(item: InstitutionalNews, status: NewsStatus) {
    if (!actions(item).some((action) => action.status === status)) return;
    if (status === "archived" && !window.confirm(`Archiver « ${item.title} » ?`)) return;
    setBusyNews(item.id);
    setNotice(null);
    try {
      await api(`/api/news/${item.id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
      setNotice({ kind: "success", message: `Actualité : ${statusLabels[status].toLocaleLowerCase("fr")}.` });
      refresh();
    } catch (cause) {
      setNotice({ kind: "error", message: getApiErrorMessage(cause) });
    } finally {
      setBusyNews(null);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Communication institutionnelle"
        title="Actualités & communiqués"
        description="Préparez les publications du Ministère, faites-les valider puis diffusez-les sur le portail officiel."
        actions={canManage ? <button className="button button--primary" type="button" onClick={() => openNewsModal()}><CirclePlus size={16} /> Nouvelle actualité</button> : undefined}
      />
      {notice && <InlineNotice kind={notice.kind} message={notice.message} onClose={() => setNotice(null)} />}
      <section className="metrics-grid news-metrics" aria-label="Synthèse des actualités">
        <MetricCard label="À valider" value={news.filter((item) => item.status === "pending_review").length} note="Relecture institutionnelle" icon={Clock3} tone="gold" />
        <MetricCard label="Publiées" value={news.filter((item) => item.status === "published").length} note="Visibles sur le portail" icon={Newspaper} tone="green" />
        <MetricCard label="Mises en avant" value={news.filter((item) => item.status === "published" && Boolean(item.is_featured)).length} note="À la une publique" icon={Check} tone="blue" />
        <MetricCard label="Archivées" value={news.filter((item) => item.status === "archived").length} note="Historique institutionnel" icon={Archive} tone="navy" />
      </section>
      <section className="panel management-panel news-admin-panel">
        <div className="news-admin-toolbar">
          <div className="panel-heading"><div><span className="panel-kicker">Editorial</span><h2>Registre des publications</h2></div></div>
          <span className="call-admin-count">{filteredNews.length} actualité(s)</span>
        </div>
        <div className="news-admin-filters">
          <label className="call-admin-search"><Search size={16} /><span className="visually-hidden">Rechercher une actualité</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher une publication…" /></label>
          <label className="filter-control"><span className="visually-hidden">Filtrer par statut</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">Tous les statuts</option>{Object.entries(statusLabels).map(([status, label]) => <option value={status} key={status}>{label}</option>)}</select></label>
          <label className="filter-control"><span className="visually-hidden">Filtrer par catégorie</span><select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="all">Toutes les catégories</option>{Object.entries(categoryLabels).map(([category, label]) => <option value={category} key={category}>{label}</option>)}</select></label>
        </div>
        {error && <ErrorState message={error} onRetry={refresh} />}
        {loading && !data ? <LoadingState label="Chargement des actualités…" /> : error && !data ? null : (
          filteredNews.length ? <div className="news-admin-list">{filteredNews.map((item) => (
            <article className="news-admin-card" key={item.id}>
              <div className="news-admin-card__heading">
                <div><span className="call-admin-card__reference">{item.reference} · {categoryLabels[item.category]}</span><h3>{item.title}</h3></div>
                <StatusBadge status={item.status} label={statusLabels[item.status]} />
              </div>
              <p>{item.summary}</p>
              <div className="news-admin-card__meta"><span>{item.is_featured ? "À la une" : "Publication standard"}</span><span>{formatDate(item.published_at)}</span></div>
              <div className="call-admin-actions">
                {canManage && ["draft", "pending_review"].includes(item.status) && <button className="button button--quiet" type="button" onClick={() => openNewsModal(item)}><Pencil size={14} /> Modifier</button>}
                {actions(item).map(({ status, label, icon: Icon }) => (
                  <button className={`button ${status === "published" ? "button--primary" : "button--quiet"}`} type="button" key={status} disabled={busyNews === item.id} onClick={() => void changeStatus(item, status)}><Icon size={14} /> {busyNews === item.id ? "Mise à jour…" : label}</button>
                ))}
              </div>
            </article>
          ))}</div> : <EmptyState icon={Newspaper} title="Aucune actualité correspondante" description="Créez une publication ou modifiez les filtres." />
        )}
      </section>
      {modalOpen && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setModalOpen(false); }}>
          <section className="modal-card news-form-modal" role="dialog" aria-modal="true" aria-labelledby="news-form-title">
            <div className="modal-card__header"><div><span className="panel-kicker">{editingNews?.reference || "Communication officielle"}</span><h2 id="news-form-title">{editingNews ? "Modifier l’actualité" : "Nouvelle actualité"}</h2></div><button className="icon-button" type="button" aria-label="Fermer" disabled={busy || mediaBusy} onClick={() => setModalOpen(false)}>×</button></div>
            <form className="modal-form" onSubmit={saveNews}>
              <div className="field-grid field-grid--two">
                <label className="form-control-label">Catégorie<select name="category" defaultValue={editingNews?.category || "communique"}>{Object.entries(categoryLabels).map(([category, label]) => <option value={category} key={category}>{label}</option>)}</select></label>
                <label className="form-control-label">Titre<input name="title" minLength={5} maxLength={180} defaultValue={editingNews?.title} required /></label>
              </div>
              <label className="form-control-label">Résumé public<textarea name="summary" rows={3} minLength={15} maxLength={500} defaultValue={editingNews?.summary} required /></label>
              <label className="form-control-label">Contenu<textarea name="body" rows={10} minLength={30} maxLength={12000} defaultValue={editingNews?.body} required /></label>
              <div className="news-media-editor">
                <div className="news-media-editor__heading">
                  <div><strong>Photos et vidéos</strong><small>Ajoutez jusqu’à 10 médias. Formats : JPG, PNG, WebP, GIF, MP4, WebM ou MOV.</small></div>
                  <label className="button button--quiet">
                    <ImagePlus size={15} /> {mediaBusy ? "Envoi…" : "Ajouter"}
                    <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime" multiple disabled={mediaBusy || busy || media.length >= 10} onChange={(event) => void addMedia(event)} />
                  </label>
                </div>
                {media.length > 0 && (
                  <div className="news-media-editor__grid">
                    {media.map((item, index) => (
                      <figure className="news-media-editor__item" key={`${item.path}-${index}`}>
                        {item.kind === "video" ? <video src={item.url} controls preload="metadata" /> : <img src={item.url} alt="" />}
                        <figcaption><span>{item.name}</span><button type="button" aria-label={`Retirer ${item.name}`} disabled={busy || mediaBusy} onClick={() => setMedia((current) => current.filter((_, itemIndex) => itemIndex !== index))}><Trash2 size={14} /></button></figcaption>
                      </figure>
                    ))}
                  </div>
                )}
                {media.length === 0 && <div className="news-media-editor__empty"><Video size={18} /><span>Aucun média ajouté. La publication restera uniquement textuelle.</span></div>}
              </div>
              <label className="news-featured-control"><input type="checkbox" name="isFeatured" defaultChecked={Boolean(editingNews?.is_featured)} /><span><strong>Mettre à la une</strong><small>La publication sera priorisée sur le portail public.</small></span></label>
              <div className="modal-actions"><button className="button button--quiet" type="button" disabled={busy || mediaBusy} onClick={() => setModalOpen(false)}>Annuler</button><button className="button button--primary" type="submit" disabled={busy || mediaBusy}>{busy ? "Enregistrement…" : editingNews ? "Enregistrer" : "Créer le brouillon"}<Newspaper size={15} /></button></div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
