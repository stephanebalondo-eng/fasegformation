import { Archive, BadgeCheck, Check, Clock3, Eye, Search, Store, UsersRound, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { EmptyState, ErrorState, InlineNotice, LoadingState, MetricCard, PageHeader, StatusBadge, TableFrame } from "../components/PortalUI";
import { getApiErrorMessage, useResource } from "../hooks/useResource";
import { api } from "../lib/api";
import { BOKOLA_MANAGE_ROLES, hasRole } from "../lib/roles";

type BokolaStatus = "pending" | "verified" | "archived";
type BokolaRegistration = {
  id: string;
  reference: string;
  nom: string;
  postnom: string;
  prenom: string;
  matricule: string;
  academic_level: string;
  promotion: string;
  email: string;
  phone: string;
  whatsapp_phone: string;
  business_name: string;
  activity_category: string;
  activity_description: string;
  products_services: string;
  location_on_campus: string;
  operating_days: string;
  start_year: number;
  status: BokolaStatus;
  verified_by_name: string | null;
  verified_at: string | null;
  created_at: string;
};

const statusLabels: Record<BokolaStatus, string> = {
  pending: "À vérifier",
  verified: "Vérifiée",
  archived: "Archivée",
};

const activityLabels: Record<string, string> = {
  alimentation: "Alimentation & boissons",
  vetements: "Vêtements & accessoires",
  informatique: "Informatique & numérique",
  beaute: "Beauté & soins",
  papeterie: "Papeterie & fournitures",
  artisanat: "Artisanat",
  services: "Services",
  autre: "Autre activité",
};

const levelLabels: Record<string, string> = {
  licence1: "Licence 1",
  licence2: "Licence 2",
  licence3: "Licence 3",
  master1: "Master 1",
  master2: "Master 2",
  autre: "Autre niveau",
};

function formatDate(value: string | null) {
  if (!value) return "Date non renseignée";
  return new Intl.DateTimeFormat("fr-CD", { day: "2-digit", month: "short", year: "numeric" })
    .format(new Date(value));
}

export default function BokolaBusinessPage() {
  const { user } = useAuth();
  const { data, loading, error, refresh } = useResource<{ registrations: BokolaRegistration[] }>("/api/bokola-business");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [selected, setSelected] = useState<BokolaRegistration | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; message: string } | null>(null);
  const canManage = hasRole(user?.role, BOKOLA_MANAGE_ROLES);
  const registrations = data?.registrations ?? [];

  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("fr");
    return registrations.filter((item) =>
      (!normalized || [
        item.reference,
        item.nom,
        item.postnom,
        item.prenom,
        item.matricule,
        item.business_name,
        item.phone,
      ].some((value) => value.toLocaleLowerCase("fr").includes(normalized)))
      && (statusFilter === "all" || item.status === statusFilter)
      && (categoryFilter === "all" || item.activity_category === categoryFilter),
    );
  }, [registrations, query, statusFilter, categoryFilter]);

  async function changeStatus(item: BokolaRegistration, status: BokolaStatus) {
    if (!canManage) return;
    setBusyId(item.id);
    setNotice(null);
    try {
      await api(`/api/bokola-business/${item.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setNotice({ kind: "success", message: `Fiche ${statusLabels[status].toLocaleLowerCase("fr")}.` });
      refresh();
      setSelected((current) => current?.id === item.id ? { ...current, status } : current);
    } catch (cause) {
      setNotice({ kind: "error", message: getApiErrorMessage(cause) });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Recensement entrepreneurial"
        title="Bokola Business"
        description="Consultez les étudiants entrepreneurs de la faculté, vérifiez leurs fiches et suivez les activités commerciales enregistrées."
      />
      {notice && <InlineNotice kind={notice.kind} message={notice.message} onClose={() => setNotice(null)} />}
      <section className="metrics-grid bokola-admin-metrics">
        <MetricCard label="Fiches enregistrées" value={registrations.length} note="Étudiants recensés" icon={UsersRound} tone="navy" />
        <MetricCard label="À vérifier" value={registrations.filter((item) => item.status === "pending").length} note="Demandes en attente" icon={Clock3} tone="gold" />
        <MetricCard label="Vérifiées" value={registrations.filter((item) => item.status === "verified").length} note="Fiches validées" icon={BadgeCheck} tone="green" />
        <MetricCard label="Archivées" value={registrations.filter((item) => item.status === "archived").length} note="Historique" icon={Archive} tone="blue" />
      </section>
      <section className="panel bokola-admin-panel">
        <div className="bokola-admin-toolbar">
          <div><span className="panel-kicker">Registre étudiant</span><h2>Activités commerciales</h2></div>
          <span>{filtered.length} fiche(s)</span>
        </div>
        <div className="bokola-admin-filters">
          <label><Search size={15} /><span className="visually-hidden">Rechercher</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nom, matricule, commerce, téléphone…" /></label>
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">Tous les statuts</option>{Object.entries(statusLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select>
          <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="all">Toutes les activités</option>{Object.entries(activityLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select>
        </div>
        {error && <ErrorState message={error} onRetry={refresh} />}
        {loading && !data ? <LoadingState label="Chargement du registre Bokola Business…" /> : error && !data ? null : (
          filtered.length ? (
            <TableFrame minWidth={920}>
              <thead><tr><th>Étudiant</th><th>Commerce</th><th>Académique</th><th>Contact</th><th>Statut</th><th>Enregistrée</th><th>Actions</th></tr></thead>
              <tbody>{filtered.map((item) => (
                <tr key={item.id}>
                  <td><strong className="table-primary">{item.nom} {item.postnom} {item.prenom}</strong><small className="table-subline">{item.matricule}</small></td>
                  <td><strong className="table-primary">{item.business_name}</strong><small className="table-subline">{activityLabels[item.activity_category] || item.activity_category}</small></td>
                  <td>{levelLabels[item.academic_level] || item.academic_level}<small className="table-subline">{item.promotion}</small></td>
                  <td>{item.phone}<small className="table-subline">{item.email || "E-mail non renseigné"}</small></td>
                  <td><StatusBadge status={item.status} label={statusLabels[item.status]} /></td>
                  <td className="table-muted">{formatDate(item.created_at)}</td>
                  <td>
                    <div className="bokola-table-actions">
                      <button type="button" aria-label={`Voir ${item.business_name}`} onClick={() => setSelected(item)}><Eye size={15} /></button>
                      {canManage && item.status !== "verified" && <button type="button" aria-label={`Vérifier ${item.business_name}`} disabled={busyId === item.id} onClick={() => void changeStatus(item, "verified")}><Check size={15} /></button>}
                      {canManage && item.status !== "archived" && <button type="button" aria-label={`Archiver ${item.business_name}`} disabled={busyId === item.id} onClick={() => void changeStatus(item, "archived")}><Archive size={15} /></button>}
                    </div>
                  </td>
                </tr>
              ))}</tbody>
            </TableFrame>
          ) : <EmptyState icon={Store} title="Aucune fiche Bokola Business" description="Les inscriptions apparaîtront ici dès qu’un étudiant enregistrera son activité." />
        )}
      </section>

      {selected && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
          <section className="modal-card bokola-detail-modal" role="dialog" aria-modal="true" aria-labelledby="bokola-detail-title">
            <div className="modal-card__header">
              <div><span className="panel-kicker">{selected.reference}</span><h2 id="bokola-detail-title">{selected.business_name}</h2></div>
              <button className="icon-button" type="button" aria-label="Fermer" onClick={() => setSelected(null)}><X size={18} /></button>
            </div>
            <div className="bokola-detail">
              <div><span>Étudiant</span><strong>{selected.nom} {selected.postnom} {selected.prenom}</strong><small>{selected.matricule} · {levelLabels[selected.academic_level]} · {selected.promotion}</small></div>
              <div><span>Contact</span><strong>{selected.phone}</strong><small>{selected.email || "E-mail non renseigné"} · WhatsApp : {selected.whatsapp_phone || "non renseigné"}</small></div>
              <div><span>Activité</span><strong>{activityLabels[selected.activity_category] || selected.activity_category}</strong><small>Démarrée en {selected.start_year}</small></div>
              <div><span>Lieu et horaires</span><strong>{selected.location_on_campus}</strong><small>{selected.operating_days}</small></div>
              <div className="bokola-detail__wide"><span>Description</span><p>{selected.activity_description}</p></div>
              <div className="bokola-detail__wide"><span>Produits / services</span><p>{selected.products_services}</p></div>
              {selected.verified_by_name && <div><span>Vérifiée par</span><strong>{selected.verified_by_name}</strong><small>{formatDate(selected.verified_at)}</small></div>}
            </div>
            {canManage && (
              <div className="modal-actions">
                {selected.status !== "verified" && <button className="button button--primary" type="button" disabled={busyId === selected.id} onClick={() => void changeStatus(selected, "verified")}><Check size={15} /> Vérifier la fiche</button>}
                {selected.status !== "archived" && <button className="button button--quiet" type="button" disabled={busyId === selected.id} onClick={() => void changeStatus(selected, "archived")}><Archive size={15} /> Archiver</button>}
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}
