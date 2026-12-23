import { ArrowDownToLine, BookOpenCheck, CircleDollarSign, FileBarChart2, ShieldCheck, UsersRound } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { ErrorState, InlineNotice, PageHeader } from "../components/PortalUI";
import { getApiErrorMessage } from "../hooks/useResource";
import { downloadReport } from "../lib/api";
import { ACCESS_MANAGE_ROLES, FINANCE_ROLES, PEDAGOGICAL_ROLES, hasRole } from "../lib/roles";

const reports = [
  { id: "formations", title: "Catalogue pédagogique", description: "Formations, calendrier, capacité, statut et nombre d’inscriptions.", icon: BookOpenCheck, detail: "CSV · Données pédagogiques" },
  { id: "inscriptions", title: "Suivi des inscriptions", description: "Participants, formation choisie, statut et date de demande.", icon: UsersRound, detail: "CSV · Données nominatives" },
  { id: "finances", title: "Journal financier", description: "Mouvements enregistrés, modes de paiement et références.", icon: CircleDollarSign, detail: "CSV · Accès Trésorerie / Ministère" },
  { id: "acces", title: "Comptes administratifs", description: "Statut des demandes et rôles attribués aux membres.", icon: ShieldCheck, detail: "CSV · Accès restreint" },
];

export default function ReportsPage() {
  const { user } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const canViewFinance = hasRole(user?.role, FINANCE_ROLES);
  const canViewAccess = hasRole(user?.role, ACCESS_MANAGE_ROLES);
  const canViewEnrollments = hasRole(user?.role, PEDAGOGICAL_ROLES);
  const availableReports = reports.filter((report) =>
    (report.id !== "finances" || canViewFinance) &&
    (report.id !== "acces" || canViewAccess) &&
    (report.id !== "inscriptions" || canViewEnrollments),
  );

  async function exportReport(report: string) {
    setBusy(report);
    setError(null);
    setNotice(null);
    try {
      await downloadReport(report);
      setNotice("Votre export a été généré à partir des données enregistrées.");
    } catch (cause) {
      setError(getApiErrorMessage(cause));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <PageHeader eyebrow="Analyse & pilotage" title="Rapports" description="Exportez des fichiers CSV propres à partir des registres du portail. Les informations visibles respectent votre rôle." />
      {error && <ErrorState message={error} />}
      {notice && <InlineNotice message={notice} onClose={() => setNotice(null)} />}
      <section className="reports-grid">
        {availableReports.map((report, index) => {
          const Icon = report.icon;
          return (
            <article className="report-card" key={report.id} style={{ animationDelay: `${index * 65}ms` }}>
              <div className="report-card__top"><span className="report-card__icon"><Icon size={20} /></span><span className="report-card__format">CSV</span></div>
              <span className="panel-kicker">{report.detail}</span>
              <h2>{report.title}</h2>
              <p>{report.description}</p>
              <button className="button button--quiet" type="button" disabled={busy !== null} onClick={() => void exportReport(report.id)}>
                <ArrowDownToLine size={15} /> {busy === report.id ? "Préparation…" : "Télécharger le rapport"}
              </button>
            </article>
          );
        })}
      </section>
      <div className="report-footnote"><FileBarChart2 size={16} /><span>Les exports reflètent l’état du registre au moment du téléchargement. Les cellules CSV sont neutralisées contre les formules exécutables.</span></div>
    </>
  );
}
