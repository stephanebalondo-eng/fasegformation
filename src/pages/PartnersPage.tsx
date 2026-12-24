import {
  Archive,
  ArrowUpRight,
  Building2,
  Check,
  Clock3,
  FileCheck2,
  Handshake,
  Mail,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  RotateCcw,
  Search,
  XCircle,
} from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { useAuth } from "../auth/AuthContext";
import { EmptyState, ErrorState, InlineNotice, LoadingState, MetricCard, PageHeader, StatusBadge } from "../components/PortalUI";
import { getApiErrorMessage, useResource } from "../hooks/useResource";
import { api } from "../lib/api";
import { PARTNER_APPROVAL_ROLES, PARTNER_MANAGE_ROLES, hasRole } from "../lib/roles";

type PartnerType = "public_institution" | "private_company" | "university" | "ngo" | "association" | "international_organization" | "other";
type PartnerStatus = "prospect" | "in_discussion" | "agreement_pending" | "active" | "closed" | "archived";
type Partner = {
  id: string;
  reference: string;
  organization: string;
  partner_type: PartnerType;
  country: string;
  website: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  scope: string;
  notes: string;
  status: PartnerStatus;
  last_contact_on: string | null;
  next_follow_up_on: string | null;
};

const typeLabels: Record<PartnerType, string> = {
  public_institution: "Institution publique",
  private_company: "Entreprise privée",
  university: "Université",
  ngo: "ONG",
  association: "Association",
  international_organization: "Organisation internationale",
  other: "Autre",
};

const statusLabels: Record<PartnerStatus, string> = {
  prospect: "Prospect",
  in_discussion: "En discussion",
  agreement_pending: "Accord en préparation",
  active: "Partenaire actif",
  closed: "Clôturé",
  archived: "Archivé",
};

function localDateValue(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("fr-CD", { day: "2-digit", month: "short", year: "numeric" })
    .format(new Date(`${value}T00:00:00`));
}

function transitionFor(partner: Partner, isLeadership: boolean, canManage: boolean) {
  if (!canManage) return [];
  switch (partner.status) {
    case "prospect":
      return [
        { status: "in_discussion" as const, label: "Ouvrir la discussion", icon: MessageCircle },
        { status: "closed" as const, label: "Clôturer", icon: XCircle },
      ];
    case "in_discussion":
      return [
        { status: "agreement_pending" as const, label: "Préparer un accord", icon: FileCheck2 },
        { status: "prospect" as const, label: "Retourner en prospection", icon: RotateCcw },
        { status: "closed" as const, label: "Clôturer", icon: XCircle },
      ];
    case "agreement_pending":
      return [
        ...(isLeadership ? [{ status: "active" as const, label: "Activer le partenariat", icon: Check }] : []),
        { status: "in_discussion" as const, label: "Reprendre la discussion", icon: MessageCircle },
        { status: "closed" as const, label: "Clôturer", icon: XCircle },
      ];
    case "active":
      return [{ status: "closed" as const, label: "Clôturer le partenariat", icon: XCircle }];
    case "closed":
      return isLeadership ? [{ status: "archived" as const, label: "Archiver", icon: Archive }] : [];
    default:
      return [];
  }
}

export default function PartnersPage() {
  const { user } = useAuth();
  const { data, loading, error, refresh } = useResource<{ partners: Partner[] }>("/api/partners");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [followUpOnly, setFollowUpOnly] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPartner, setEditingPartner] = useState<Partner | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyPartner, setBusyPartner] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; message: string } | null>(null);
  const partners = data?.partners ?? [];
  const canManage = hasRole(user?.role, PARTNER_MANAGE_ROLES);
  const isLeadership = hasRole(user?.role, PARTNER_APPROVAL_ROLES);
  const today = localDateValue(new Date());
  const prospectCount = partners.filter((partner) => ["prospect", "in_discussion"].includes(partner.status)).length;
  const agreementCount = partners.filter((partner) => partner.status === "agreement_pending").length;
  const activeCount = partners.filter((partner) => partner.status === "active").length;
  const followUpCount = partners.filter((partner) =>
    !["closed", "archived"].includes(partner.status) && partner.next_follow_up_on && partner.next_follow_up_on <= today,
  ).length;

  const filteredPartners = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("fr");
    return partners.filter((partner) => {
      const matchesQuery = !normalizedQuery || [
        partner.reference,
        partner.organization,
        partner.contact_name,
        partner.contact_email,
        partner.scope,
        partner.country,
      ].some((value) => value.toLocaleLowerCase("fr").includes(normalizedQuery));
      const isDue = !["closed", "archived"].includes(partner.status)
        && Boolean(partner.next_follow_up_on && partner.next_follow_up_on <= today);
      return matchesQuery
        && (statusFilter === "all" || partner.status === statusFilter)
        && (typeFilter === "all" || partner.partner_type === typeFilter)
        && (!followUpOnly || isDue);
    });
  }, [partners, query, statusFilter, typeFilter, followUpOnly, today]);

  function openCreate() {
    setEditingPartner(null);
    setModalOpen(true);
  }

  function openEdit(partner: Partner) {
    setEditingPartner(partner);
    setModalOpen(true);
  }

  async function savePartner(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    const lastContactOn = String(values.get("lastContactOn") || "") || null;
    const nextFollowUpOn = String(values.get("nextFollowUpOn") || "") || null;
    if (lastContactOn && nextFollowUpOn && nextFollowUpOn < lastContactOn) {
      setNotice({ kind: "error", message: "La date de relance doit être postérieure ou égale au dernier contact." });
      return;
    }

    setBusy(true);
    setNotice(null);
    try {
      const body = JSON.stringify({
        organization: values.get("organization"),
        partnerType: values.get("partnerType"),
        country: values.get("country"),
        website: values.get("website"),
        contactName: values.get("contactName"),
        contactEmail: values.get("contactEmail"),
        contactPhone: values.get("contactPhone"),
        scope: values.get("scope"),
        notes: values.get("notes"),
        lastContactOn,
        nextFollowUpOn,
      });
      if (editingPartner) {
        await api(`/api/partners/${editingPartner.id}`, { method: "PATCH", body });
      } else {
        await api("/api/partners", { method: "POST", body });
      }
      setModalOpen(false);
      setEditingPartner(null);
      setNotice({ kind: "success", message: editingPartner ? "Le dossier partenaire a été mis à jour." : "Le prospect a été enregistré." });
      refresh();
    } catch (cause) {
      setNotice({ kind: "error", message: getApiErrorMessage(cause) });
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(partner: Partner, status: PartnerStatus) {
    if (!transitionFor(partner, isLeadership, canManage).some((action) => action.status === status)) return;
    if (["closed", "archived"].includes(status) && !window.confirm(`${status === "closed" ? "Clôturer" : "Archiver"} le dossier de « ${partner.organization} » ?`)) return;
    setBusyPartner(partner.id);
    setNotice(null);
    try {
      await api(`/api/partners/${partner.id}/status`, { method: "PATCH", body: JSON.stringify({ status }) });
      setNotice({ kind: "success", message: `Partenariat : ${statusLabels[status].toLocaleLowerCase("fr")}.` });
      refresh();
    } catch (cause) {
      setNotice({ kind: "error", message: getApiErrorMessage(cause) });
    } finally {
      setBusyPartner(null);
    }
  }

  function partnerActions(partner: Partner) {
    const actions = transitionFor(partner, isLeadership, canManage);
    const canEdit = canManage && !["closed", "archived"].includes(partner.status);
    if (!actions.length && !canEdit) return null;
    return (
      <div className="partner-actions">
        {canEdit && <button className="button button--quiet" type="button" onClick={() => openEdit(partner)}><Pencil size={14} /> Modifier</button>}
        {actions.map(({ status, label, icon: Icon }) => (
          <button
            className={`button ${status === "active" ? "button--primary" : "button--quiet"}`}
            type="button"
            key={status}
            disabled={busyPartner === partner.id}
            onClick={() => void changeStatus(partner, status)}
          >
            <Icon size={14} /> {busyPartner === partner.id ? "Mise à jour…" : label}
          </button>
        ))}
      </div>
    );
  }

  function renderPartner(partner: Partner) {
    const followUpDue = !["closed", "archived"].includes(partner.status)
      && Boolean(partner.next_follow_up_on && partner.next_follow_up_on <= today);
    return (
      <article className="partner-card" key={partner.id}>
        <div className="partner-card__heading">
          <div className="partner-card__identity">
            <span className="partner-card__icon"><Building2 size={18} /></span>
            <div className="partner-card__title">
              <span className="partner-card__reference">{partner.reference}</span>
              <h3>{partner.organization}</h3>
              <span className="partner-card__type">{typeLabels[partner.partner_type]}</span>
            </div>
          </div>
          <div className="partner-card__status"><StatusBadge status={partner.status} label={statusLabels[partner.status]} />{followUpDue && <span className="partner-follow-up-badge">À relancer</span>}</div>
        </div>
        <p className="partner-card__scope">{partner.scope}</p>
        {partner.notes && <p className="partner-card__notes">{partner.notes}</p>}
        <div className="partner-card__contact">
          {partner.contact_name && <strong>{partner.contact_name}</strong>}
          {partner.contact_email && <a href={`mailto:${partner.contact_email}`}><Mail size={14} /> {partner.contact_email}</a>}
          {partner.contact_phone && <a href={`tel:${partner.contact_phone}`}><Phone size={14} /> {partner.contact_phone}</a>}
          {partner.country && <span><MapPin size={14} /> {partner.country}</span>}
          {partner.website && <a href={partner.website} target="_blank" rel="noreferrer"><ArrowUpRight size={14} /> Site web</a>}
        </div>
        <div className="partner-card__follow-up">
          <span><Clock3 size={14} /> Dernier contact : {partner.last_contact_on ? formatDate(partner.last_contact_on) : "Non renseigné"}</span>
          <span className={followUpDue ? "is-overdue" : ""}><Clock3 size={14} /> Relance : {partner.next_follow_up_on ? formatDate(partner.next_follow_up_on) : "Non planifiée"}</span>
        </div>
        {partnerActions(partner)}
      </article>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="Coopération institutionnelle"
        title="Partenaires"
        description="Suivez les relations institutionnelles, les accords en préparation et les prochaines actions de coopération."
        actions={canManage ? <button className="button button--primary" type="button" onClick={openCreate}><Handshake size={16} /> Nouveau partenaire</button> : undefined}
      />
      {notice && <InlineNotice kind={notice.kind} message={notice.message} onClose={() => setNotice(null)} />}
      <div className="security-banner partner-privacy-note"><Building2 size={16} /><span>Registre confidentiel : les coordonnées professionnelles sont visibles uniquement par la direction, le cabinet et la communication.</span></div>

      <section className="metrics-grid partner-metrics" aria-label="Synthèse des partenariats">
        <MetricCard label="Prospects actifs" value={prospectCount} note="À qualifier ou discuter" icon={Search} tone="gold" />
        <MetricCard label="Accords en préparation" value={agreementCount} note="En attente de décision" icon={FileCheck2} tone="blue" />
        <MetricCard label="Partenaires actifs" value={activeCount} note="Coopérations confirmées" icon={Handshake} tone="green" />
        <MetricCard label="Relances dues" value={followUpCount} note="Action à planifier" icon={Clock3} tone="navy" />
      </section>

      <section className="panel management-panel partner-panel">
        <div className="partner-toolbar">
          <div className="panel-heading"><div><span className="panel-kicker">Suivi des relations</span><h2>Registre des partenaires</h2></div></div>
          <button className={`partner-follow-up-filter${followUpOnly ? " is-active" : ""}`} type="button" aria-pressed={followUpOnly} onClick={() => setFollowUpOnly((value) => !value)}><Clock3 size={14} /> Relances dues</button>
        </div>
        <div className="partner-filters">
          <label className="partner-search"><Search size={16} /><span className="visually-hidden">Rechercher un partenaire</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Organisation, contact, domaine…" /></label>
          <label className="filter-control"><span className="visually-hidden">Filtrer par statut</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">Tous les statuts</option>{Object.entries(statusLabels).map(([status, label]) => <option value={status} key={status}>{label}</option>)}</select></label>
          <label className="filter-control"><span className="visually-hidden">Filtrer par type</span><select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}><option value="all">Tous les types</option>{Object.entries(typeLabels).map(([type, label]) => <option value={type} key={type}>{label}</option>)}</select></label>
        </div>
        {error && <ErrorState message={error} onRetry={refresh} />}
        {loading && !data ? <LoadingState label="Chargement du registre…" /> : error && !data ? null : (
          filteredPartners.length
            ? <div className="partner-list">{filteredPartners.map(renderPartner)}</div>
            : <EmptyState
                icon={Handshake}
                title="Aucun partenaire correspondant"
                description={partners.length ? "Aucun dossier ne correspond aux filtres sélectionnés." : "Le registre est prêt à accueillir les organismes qui souhaitent coopérer avec la délégation."}
                action={canManage && !partners.length ? <button className="button button--quiet" type="button" onClick={openCreate}><Handshake size={15} /> Ajouter un prospect</button> : undefined}
              />
        )}
        <div className="table-footer"><span>{filteredPartners.length} dossier(s) affiché(s)</span><span>Seules les coordonnées professionnelles nécessaires sont demandées.</span></div>
      </section>

      {modalOpen && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setModalOpen(false); }}>
          <section className="modal-card partner-modal" role="dialog" aria-modal="true" aria-labelledby="partner-form-title">
            <div className="modal-card__header"><div><span className="panel-kicker">{editingPartner ? editingPartner.reference : "Registre de coopération"}</span><h2 id="partner-form-title">{editingPartner ? "Modifier le dossier" : "Ajouter un prospect"}</h2></div><button className="icon-button" type="button" aria-label="Fermer" disabled={busy} onClick={() => setModalOpen(false)}>×</button></div>
            <form className="modal-form" onSubmit={savePartner}>
              <div className="field-grid field-grid--two">
                <label className="form-control-label">Organisation<input name="organization" minLength={2} maxLength={180} defaultValue={editingPartner?.organization} required placeholder="Nom officiel de l’organisme" /></label>
                <label className="form-control-label">Type d’organisation<select name="partnerType" defaultValue={editingPartner?.partner_type || "public_institution"}>{Object.entries(typeLabels).map(([type, label]) => <option value={type} key={type}>{label}</option>)}</select></label>
              </div>
              <div className="field-grid field-grid--two">
                <label className="form-control-label">Pays<input name="country" maxLength={120} defaultValue={editingPartner?.country} placeholder="Ex. République démocratique du Congo" /></label>
                <label className="form-control-label">Site web professionnel<input name="website" type="url" maxLength={512} defaultValue={editingPartner?.website} placeholder="https://exemple.org" /></label>
              </div>
              <label className="form-control-label">Objet de la coopération<textarea name="scope" rows={3} minLength={5} maxLength={2000} defaultValue={editingPartner?.scope} required placeholder="Domaine, intérêt mutuel ou contribution attendue" /></label>
              <div className="field-grid field-grid--three">
                <label className="form-control-label">Contact professionnel<input name="contactName" maxLength={120} defaultValue={editingPartner?.contact_name} placeholder="Nom du référent" /></label>
                <label className="form-control-label">E-mail professionnel<input name="contactEmail" type="email" maxLength={254} defaultValue={editingPartner?.contact_email} placeholder="contact@organisation.org" /></label>
                <label className="form-control-label">Téléphone professionnel<input name="contactPhone" type="tel" maxLength={40} defaultValue={editingPartner?.contact_phone} placeholder="+243…" /></label>
              </div>
              <div className="field-grid field-grid--two">
                <label className="form-control-label">Dernier contact<input name="lastContactOn" type="date" defaultValue={editingPartner?.last_contact_on || ""} /></label>
                <label className="form-control-label">Prochaine relance<input name="nextFollowUpOn" type="date" defaultValue={editingPartner?.next_follow_up_on || ""} /></label>
              </div>
              <label className="form-control-label">Notes de suivi<textarea name="notes" rows={3} maxLength={4000} defaultValue={editingPartner?.notes} placeholder="Informations utiles pour la coordination (sans données sensibles)" /></label>
              <div className="modal-actions"><button className="button button--quiet" type="button" disabled={busy} onClick={() => setModalOpen(false)}>Annuler</button><button className="button button--primary" type="submit" disabled={busy}>{busy ? "Enregistrement…" : editingPartner ? "Enregistrer les modifications" : "Enregistrer le prospect"}<Handshake size={15} /></button></div>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
