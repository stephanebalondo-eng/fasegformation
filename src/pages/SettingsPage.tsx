import { Activity, ShieldCheck } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { ErrorState, LoadingState, PageHeader, StatusBadge } from "../components/PortalUI";
import { useResource } from "../hooks/useResource";

type SettingsData = {
  roles: { value: string; label: string }[];
  sessionHours: number;
  audit: { id: string; action: string; entity: string; created_at: string; prenom: string | null; nom: string | null }[];
};

const roleDescriptions: Record<string, string> = {
  ministre: "Pilotage global et attribution des responsabilités administratives.",
  vice_ministre: "Suivi opérationnel des formations et des inscriptions, sans accès financier ni gestion des comptes.",
  dircab: "Consultation du tableau de bord et de l’équipe, sans modification des accès ni données financières.",
  secretaire: "Suivi des dossiers, inscriptions et activités pédagogiques.",
  charge_formation: "Création et suivi des formations ainsi que traitement des inscriptions.",
  formateur: "Consultation des formations et des inscriptions liées aux activités pédagogiques.",
  communication: "Consultation du catalogue des formations, sans données personnelles ou financières.",
  tresorier: "Accès au journal financier et au suivi des paiements.",
  responsable_pedagogique: "Gestion des formations et du traitement des inscriptions.",
  responsable_technique: "Gestion technique du portail et des accès administratifs.",
};

export default function SettingsPage() {
  const { user } = useAuth();
  const { data, loading, error, refresh } = useResource<SettingsData>("/api/admin/settings");

  return (
    <>
      <PageHeader
        eyebrow="Configuration administrative"
        title="Paramètres"
        description="Consultez les rôles, les règles d’accès et la traçabilité administrative."
      />

      <section className="panel settings-panel roles-panel">
        <div className="panel-heading"><div><span className="panel-kicker">Gouvernance des accès</span><h2>Rôles disponibles</h2></div><ShieldCheck size={18} /></div>
        <p className="panel-description">Les rôles sont attribués ou modifiés uniquement par un ministre ou un responsable technique autorisé. Ils sont contrôlés par l’API avant chaque opération.</p>
        {loading && !data ? <LoadingState label="Chargement des règles…" /> : error ? <ErrorState message={error} onRetry={refresh} /> : (
          <div className="role-cards">
            {data?.roles.map((role) => (
              <article className="role-card" key={role.value}>
                <div><strong>{role.label}</strong>{role.value === user?.role && <StatusBadge status="active" />}</div>
                <p>{roleDescriptions[role.value]}</p>
              </article>
            ))}
          </div>
        )}
        {data && <div className="session-policy"><span>Durée maximale d’une session <strong>{data.sessionHours} h</strong></span><span>Validité du lien de réinitialisation <strong>selon la configuration Supabase</strong></span></div>}
      </section>

      <section className="panel settings-panel audit-panel">
        <div className="panel-heading"><div><span className="panel-kicker">Traçabilité</span><h2>Activité récente</h2></div><Activity size={18} /></div>
        {data?.audit.length ? (
          <div className="audit-list">
            {data.audit.map((event) => (
              <div className="audit-row" key={event.id}>
                <span className="audit-row__marker" />
                <span><strong>{event.action.replaceAll(".", " ")}</strong><small>{event.prenom} {event.nom} · {event.entity}</small></span>
                <time dateTime={event.created_at}>{new Intl.DateTimeFormat("fr-CD", { dateStyle: "medium", timeStyle: "short" }).format(new Date(event.created_at))}</time>
              </div>
            ))}
          </div>
        ) : !loading && <p className="panel-description">Aucune action administrative n’a encore été journalisée.</p>}
      </section>
    </>
  );
}
