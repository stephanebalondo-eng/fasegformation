import { Archive, Check, CirclePlus, Clock3, FileStack, Pencil, RotateCcw, Search, Send } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { useAuth } from "../auth/AuthContext";
import { EmptyState, ErrorState, InlineNotice, LoadingState, MetricCard, PageHeader, StatusBadge } from "../components/PortalUI";
import { getApiErrorMessage, useResource } from "../hooks/useResource";
import { api } from "../lib/api";
import { DOCUMENT_APPROVAL_ROLES, DOCUMENT_MANAGE_ROLES, hasRole } from "../lib/roles";

type DocumentType = "law" | "decree" | "order" | "decision" | "report" | "guide" | "press_release" | "other";
type DocumentStatus = "draft" | "pending_review" | "published" | "archived";
type OfficialDocument = {
  id: string;
  reference: string;
  slug: string;
  document_type: DocumentType;
  title: string;
  summary: string;
  document_body: string;
  issuing_authority: string;
  document_number: string;
  effective_date: string | null;
  status: DocumentStatus;
  is_featured: boolean;
  published_at: string | null;
};

const typeLabels: Record<DocumentType, string> = {
  law: "Loi",
  decree: "Décret",
  order: "Arrêté",
  decision: "Décision",
  report: "Rapport",
  guide: "Guide",
  press_release: "Communiqué de presse",
  other: "Autre",
};
const statusLabels: Record<DocumentStatus, string> = {
  draft: "Brouillon",
  pending_review: "À valider",
  published: "Publié",
  archived: "Archivé",
};

function formatDate(value: string | null) {
  if (!value) return "Sans date";
  return new Intl.DateTimeFormat("fr-CD", { day: "2-digit", month: "short", year: "numeric" })
    .format(new Date(`${value.slice(0, 10)}T00:00:00`));
}

export default function DocumentsPage() {
  const { user } = useAuth();
  const { data, loading, error, refresh } = useResource<{ documents: OfficialDocument[] }>("/api/documents");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDocument, setEditingDocument] = useState<OfficialDocument | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyDocument, setBusyDocument] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; message: string } | null>(null);
  const canManage = hasRole(user?.role, DOCUMENT_MANAGE_ROLES);
  const isLeadership = hasRole(user?.role, DOCUMENT_APPROVAL_ROLES);
  const documents = data?.documents ?? [];
  const filteredDocuments = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("fr");
    return documents.filter((item) =>
      (!normalized || [item.reference, item.title, item.summary, item.document_number, item.issuing_authority]
        .some((value) => value.toLocaleLowerCase("fr").includes(normalized)))
      && (statusFilter === "all" || item.status === statusFilter)
      && (typeFilter === "all" || item.document_type === typeFilter),
    );
  }, [documents, query, statusFilter, typeFilter]);

  function actions(item: OfficialDocument) {
    switch (item.status) {
      case "draft":
        return canManage ? [{ status: "pending_review" as const, label: "Soumettre pour validation", icon: Send }] : [];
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

  async function saveDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    const body = JSON.stringify({
      documentType: values.get("documentType"),
      title: values.get("title"),
      summary: values.get("summary"),
      documentBody: values.get("documentBody"),
      issuingAuthority: values.get("issuingAuthority"),
      documentNumber: values.get("documentNumber"),
      effectiveDate: String(values.get("effectiveDate") || "") || null,
      isFeatured: values.get("isFeatured") === "on",
    });
    setBusy(true);
    setNotice(null);
    try {
      if (editingDocument) await api(`/api/documents/${editingDocument.id}`, { method: "PATCH", body });
      else await api("/api/documents", { method: "POST", body });
      setModalOpen(false);
      setEditingDocument(null);
      setNotice({ kind: "success", message: editingDocument ? "Le document a été mis à jour." : "Le document a été créé en brouillon." });
      refresh();
    } catch (cause) {
      setNotice({ kind: "error", message: getApiErrorMessage(cause) });
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(item: OfficialDocument, status: DocumentStatus) {
    if (!actions(item).some((action) => action.status === status)) return;
    if (status === "archived" && !window.confirm(`Archiver « ${item.title} » ?`)) return;
    setBusyDocument(item.id);
    setNotice(null);
    try {
      await api(`/api/documents/${item.id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
      setNotice({ kind: "success", message: `Document : ${statusLabels[status].toLocaleLowerCase("fr")}.` });
      refresh();
    } catch (cause) {
      setNotice({ kind: "error", message: getApiErrorMessage(cause) });
    } finally {
      setBusyDocument(null);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Documentation institutionnelle"
        title="Documents officiels"
        description="Centralisez les lois, décrets, arrêtés, rapports et décisions validés avant diffusion au public."
        actions={canManage ? <button className="button button--primary" type="button" onClick={() => { setEditingDocument(null); setModalOpen(true); }}><CirclePlus size={16} /> Nouveau document</button> : undefined}
      />
      {notice && <InlineNotice kind={notice.kind} message={notice.message} onClose={() => setNotice(null)} />}
      <section className="metrics-grid documents-metrics" aria-label="Synthèse des documents">
        <MetricCard label="À valider" value={documents.filter((item) => item.status === "pending_review").length} note="Relecture institutionnelle" icon={Clock3} tone="gold" />
        <MetricCard label="Publiés" value={documents.filter((item) => item.status === "published").length} note="Consultables au public" icon={FileStack} tone="green" />
        <MetricCard label="À la une" value={documents.filter((item) => item.status === "published" && Boolean(item.is_featured)).length} note="Documents prioritaires" icon={Check} tone="blue" />
        <MetricCard label="Archivés" value={documents.filter((item) => item.status === "archived").length} note="Historique institutionnel" icon={Archive} tone="navy" />
      </section>
      <section className="panel management-panel documents-admin-panel">
        <div className="documents-admin-toolbar">
          <div className="panel-heading"><div><span className="panel-kicker">Référentiel officiel</span><h2>Registre des documents</h2></div></div>
          <span className="call-admin-count">{filteredDocuments.length} document(s)</span>
        </div>
        <div className="documents-admin-filters">
          <label className="call-admin-search"><Search size={16} /><span className="visually-hidden">Rechercher un document</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Titre, référence, autorité…" /></label>
          <label className="filter-control"><span className="visually-hidden">Filtrer par statut</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">Tous les statuts</option>{Object.entries(statusLabels).map(([status, label]) => <option value={status} key={status}>{label}</option>)}</select></label>
          <label className="filter-control"><span className="visually-hidden">Filtrer par type</span><select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}><option value="all">Tous les types</option>{Object.entries(typeLabels).map(([type, label]) => <option value={type} key={type}>{label}</option>)}</select></label>
        </div>
        {error && <ErrorState message={error} onRetry={refresh} />}
        {loading && !data ? <LoadingState label="Chargement des documents…" /> : error && !data ? null : (
          filteredDocuments.length ? <div className="documents-admin-list">{filteredDocuments.map((item) => (
            <article className="documents-admin-card" key={item.id}>
              <div className="documents-admin-card__heading">
                <div><span className="call-admin-card__reference">{item.reference} · {typeLabels[item.document_type]}</span><h3>{item.title}</h3></div>
                <StatusBadge status={item.status} label={statusLabels[item.status]} />
              </div>
              <p>{item.summary}</p>
              <div className="documents-admin-card__meta">
                <span>{item.document_number || "Numéro non renseigné"}</span>
                <span>{item.issuing_authority || "Autorité non renseignée"}</span>
                <span>Entrée en vigueur : {formatDate(item.effective_date)}</span>
              </div>
              <div className="call-admin-actions">
                {canManage && ["draft", "pending_review"].includes(item.status) && <button className="button button--quiet" type="button" onClick={() => { setEditingDocument(item); setModalOpen(true); }}><Pencil size={14} /> Modifier</button>}
                {actions(item).map(({ status, label, icon: Icon }) => (
                  <button className={`button ${status === "published" ? "button--primary" : "button--quiet"}`} type="button" key={status} disabled={busyDocument === item.id} onClick={() => void changeStatus(item, status)}><Icon size={14} /> {busyDocument === item.id ? "Mise à jour…" : label}</button>
                ))}
              </div>
            </article>
          ))}</div> : <EmptyState icon={FileStack} title="Aucun document correspondant" description="Créez un document ou modifiez les filtres." />
        )}
      </section>
      {modalOpen && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setModalOpen(false); }}>
          <section className="modal-card documents-form-modal" role="dialog" aria-modal="true" aria-labelledby="document-form-title">
            <div className="modal-card__header"><div><span className="panel-kicker">{editingDocument?.reference || "Référentiel officiel"}</span><h2 id="document-form-title">{editingDocument ? "Modifier le document" : "Nouveau document officiel"}</h2></div><button className="icon-button" type="button" aria-label="Fermer" disabled={busy} onClick={() => setModalOpen(false)}>×</button></div>
            <form className="modal-form" onSubmit={saveDocument}>
              <div className="field-grid field-grid--two">
                <label className="form-control-label">Type<select name="documentType" defaultValue={editingDocument?.document_type || "decision"}>{Object.entries(typeLabels).map(([type, label]) => <option value={type} key={type}>{label}</option>)}</select></label>
                <label className="form-control-label">Titre<input name="title" minLength={5} maxLength={180} defaultValue={editingDocument?.title} required /></label>
              </div>
              <div className="field-grid field-grid--two">
                <label className="form-control-label">Autorité émettrice<input name="issuingAuthority" maxLength={180} defaultValue={editingDocument?.issuing_authority} /></label>
                <label className="form-control-label">Numéro du document<input name="documentNumber" maxLength={80} defaultValue={editingDocument?.document_number} /></label>
              </div>
              <label className="form-control-label">Date d’entrée en vigueur<input name="effectiveDate" type="date" defaultValue={editingDocument?.effective_date || ""} /></label>
              <label className="form-control-label">Résumé public<textarea name="summary" rows={3} minLength={15} maxLength={500} defaultValue={editingDocument?.summary} required /></label>
              <label className="form-control-label">Texte officiel<textarea name="documentBody" rows={10} minLength={30} maxLength={12000} defaultValue={editingDocument?.document_body} required /></label>
              <label className="news-featured-control"><input type="checkbox" name="isFeatured" defaultChecked={Boolean(editingDocument?.is_featured)} /><span><strong>Mettre à la une</strong><small>Prioriser ce document sur le portail public.</small></span></label>
              <div className="modal-actions"><button className="button button--quiet" type="button" disabled={busy} onClick={() => setModalOpen(false)}>Annuler</button><button className="button button--primary" type="submit" disabled={busy}>{busy ? "Enregistrement…" : editingDocument ? "Enregistrer" : "Créer le brouillon"}<FileStack size={15} /></button></div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
