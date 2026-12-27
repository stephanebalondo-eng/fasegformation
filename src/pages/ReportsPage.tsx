import { ArrowDownToLine, BookOpenCheck, CircleDollarSign, FileBarChart2, ShieldCheck, UsersRound } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { ErrorState, InlineNotice, PageHeader } from "../components/PortalUI";
import { getApiErrorMessage } from "../hooks/useResource";
import { downloadEnrollmentRegisterPdf, downloadExecutiveReport, downloadReport } from "../lib/api";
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
  const canGenerateExecutive = user?.role === "ministre" || user?.role === "vice_ministre";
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
      setNotice("Votre export est prêt à partir des données enregistrées.");
    } catch (cause) {
      setError(getApiErrorMessage(cause));
    } finally {
      setBusy(null);
    }
  }

  async function exportExecutiveReport() {
    setBusy("executive");
    setError(null);
    setNotice(null);
    try {
      await downloadExecutiveReport();
      setNotice("Le rapport PDF est prêt. Les emplacements de signature doivent être signés à la main.");
    } catch (cause) {
      setError(getApiErrorMessage(cause));
    } finally {
      setBusy(null);
    }
  }

  async function exportEnrollmentRegister() {
    setBusy("enrollment-register");
    setError(null);
    setNotice(null);
    try {
      await downloadEnrollmentRegisterPdf();
      setNotice("Le registre PDF est prêt, classé par formation et module.");
    } catch (cause) {
      setError(getApiErrorMessage(cause));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <PageHeader eyebrow="Analyse & pilotage" title="Rapports" description="Générez une synthèse institutionnelle PDF ou exportez les registres au format CSV. Les données respectent votre rôle." />
      {error && <ErrorState message={error} />}
      {notice && <InlineNotice message={notice} onClose={() => setNotice(null)} />}
      {canGenerateExecutive && (
        <section className="executive-report" aria-label="Rapport exécutif PDF">
          <div className="executive-report__identity">
            <span className="executive-report__icon"><FileBarChart2 size={21} /></span>
            <div>
              <span className="executive-report__eyebrow">ÉDITION INSTITUTIONNELLE · PDF</span>
              <h2>Bilan exécutif FASEG</h2>
              <p>Synthèse agrégée, logos institutionnels en filigrane et emplacements de signature du Ministre et de la Vice-ministre.</p>
            </div>
          </div>
          <div className="executive-report__action">
            <span className="executive-report__badge">PRÊT À SIGNER</span>
            <button className="button button--primary" type="button" disabled={busy !== null} onClick={() => void exportExecutiveReport()}>
              <ArrowDownToLine size={15} /> {busy === "executive" ? "Génération…" : "Générer le PDF"}
            </button>
          </div>
        </section>
      )}
      {canViewEnrollments && (
        <section className="executive-report" aria-label="Registre PDF des inscriptions">
          <div className="executive-report__identity">
            <span className="executive-report__icon"><UsersRound size={21} /></span>
            <div>
              <span className="executive-report__eyebrow">ÉDITION INSTITUTIONNELLE · PDF</span>
              <h2>Registre des inscriptions</h2>
              <p>Tableau professionnel classé par formation et module, avec coordonnées, statut et date de demande.</p>
            </div>
          </div>
          <div className="executive-report__action">
            <span className="executive-report__badge">TABLEAU OFFICIEL</span>
            <button className="button button--primary" type="button" disabled={busy !== null} onClick={() => void exportEnrollmentRegister()}>
              <ArrowDownToLine size={15} /> {busy === "enrollment-register" ? "Préparation…" : "Télécharger le registre PDF"}
            </button>
          </div>
        </section>
      )}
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
