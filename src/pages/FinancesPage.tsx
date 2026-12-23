import { ArrowDownToLine, CircleDollarSign, CreditCard, Plus, ReceiptText, WalletCards } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { ErrorState, InlineNotice, LoadingState, MetricCard, PageHeader, StatusBadge, TableFrame } from "../components/PortalUI";
import { getApiErrorMessage, useResource } from "../hooks/useResource";
import { api } from "../lib/api";

type Payment = {
  id: string;
  participant_name: string;
  participant_email: string;
  formation_title: string;
  amount_cents: number;
  currency: string;
  method: string;
  reference: string;
  status: string;
  received_at: string;
};

type PayableEnrollment = {
  id: string;
  participant_name: string;
  participant_email: string;
  formation_title: string;
  currency: string;
};

const paymentMethods = [
  ["cash", "Espèces"],
  ["bank_transfer", "Virement bancaire"],
  ["mobile_money", "Mobile money"],
  ["other", "Autre"],
];

function money(cents: number, currency: string) {
  return new Intl.NumberFormat("fr-CD", { style: "currency", currency, maximumFractionDigits: 0 }).format(cents / 100);
}

function methodName(method: string) {
  return paymentMethods.find(([value]) => value === method)?.[1] || method;
}

export default function FinancesPage() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [selectedEnrollmentId, setSelectedEnrollmentId] = useState("");
  const [notice, setNotice] = useState<{ kind: "success" | "error"; message: string } | null>(null);
  const { data: paymentData, loading, error, refresh } = useResource<{ payments: Payment[] }>("/api/finance/payments");
  const { data: enrollmentData } = useResource<{ enrollments: PayableEnrollment[] }>("/api/finance/enrollments");
  const totals = useMemo(() => {
    const values: Record<string, number> = {};
    for (const payment of paymentData?.payments || []) {
      if (payment.status === "paid") values[payment.currency] = (values[payment.currency] || 0) + payment.amount_cents;
    }
    return values;
  }, [paymentData]);

  async function recordPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    const enrollment = enrollmentData?.enrollments.find((item) => item.id === values.get("enrollmentId"));
    if (!enrollment) {
      setNotice({ kind: "error", message: "Sélectionnez une inscription valide." });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      await api("/api/finance/payments", {
        method: "POST",
        body: JSON.stringify({
          enrollmentId: enrollment.id,
          amountCents: Math.round(Number(values.get("amount")) * 100),
          currency: enrollment.currency,
          method: values.get("method"),
          reference: values.get("reference"),
        }),
      });
      form.reset();
      setSelectedEnrollmentId("");
      setDialogOpen(false);
      setNotice({ kind: "success", message: "Le paiement a été enregistré dans le registre financier." });
      refresh();
    } catch (cause) {
      setNotice({ kind: "error", message: getApiErrorMessage(cause) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Suivi financier"
        title="Finances"
        description="Consultez les paiements enregistrés et assurez leur traçabilité, avec un historique vérifiable."
        actions={<button className="button button--primary" type="button" onClick={() => setDialogOpen(true)} disabled={!enrollmentData?.enrollments.length}><Plus size={16} /> Enregistrer un paiement</button>}
      />
      {notice && <InlineNotice kind={notice.kind} message={notice.message} onClose={() => setNotice(null)} />}
      <section className="metrics-grid metrics-grid--three">
        {["CDF", "USD"].map((currency) => <MetricCard key={currency} label={`Total reçu · ${currency}`} value={money(totals[currency] || 0, currency)} note="Paiements confirmés dans le registre" icon={CircleDollarSign} tone={currency === "CDF" ? "navy" : "green"} />)}
        <MetricCard label="Transactions" value={paymentData?.payments.length || 0} note="Toutes devises confondues" icon={CreditCard} tone="gold" />
      </section>

      <section className="panel management-panel">
        <div className="management-toolbar">
          <div className="panel-heading"><div><span className="panel-kicker">Journal de caisse</span><h2>Historique des paiements</h2></div></div>
          <span className="table-count"><ReceiptText size={14} /> {paymentData?.payments.length || 0} mouvement(s)</span>
        </div>
        <div className="security-banner"><WalletCards size={17} /><span>Les montants sont enregistrés en centimes pour préserver la précision des calculs. Toute action est auditée.</span></div>
        {error && <ErrorState message={error} onRetry={refresh} />}
        {loading && !paymentData ? <LoadingState label="Chargement du journal financier…" /> : (
          <TableFrame minWidth={940}>
            <thead><tr><th>Bénéficiaire</th><th>Formation</th><th>Montant</th><th>Mode</th><th>Référence</th><th>Statut</th><th>Enregistré le</th></tr></thead>
            <tbody>{paymentData?.payments.map((payment) => (
              <tr key={payment.id}>
                <td><strong className="table-primary">{payment.participant_name}</strong><small className="table-subline">{payment.participant_email}</small></td>
                <td>{payment.formation_title}</td>
                <td><strong className="table-primary">{money(payment.amount_cents, payment.currency)}</strong></td>
                <td>{methodName(payment.method)}</td>
                <td className="table-muted">{payment.reference || "—"}</td>
                <td><StatusBadge status={payment.status} /></td>
                <td className="table-muted">{new Intl.DateTimeFormat("fr-CD", { dateStyle: "medium" }).format(new Date(payment.received_at))}</td>
              </tr>
            ))}</tbody>
          </TableFrame>
        )}
        {!loading && !error && !paymentData?.payments.length && (
          <div className="empty-state"><div className="empty-state__icon"><CircleDollarSign size={21} /></div><h3>Aucun paiement enregistré</h3><p>Lorsque vous enregistrerez un premier paiement, il apparaîtra dans cet historique avec sa référence et sa date.</p></div>
        )}
        <div className="table-footer"><span>Registre financier confidentiel</span><span>Accès réservé aux rôles autorisés</span></div>
      </section>

      {dialogOpen && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialogOpen(false); }}>
          <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="record-payment-title">
            <div className="modal-card__header"><div><span className="panel-kicker">Registre financier</span><h2 id="record-payment-title">Enregistrer un paiement</h2></div><button className="icon-button" type="button" aria-label="Fermer" onClick={() => setDialogOpen(false)}>×</button></div>
            {enrollmentData?.enrollments.length ? (
              <form className="modal-form" onSubmit={recordPayment}>
                <label className="form-control-label">Inscription concernée
                  <select name="enrollmentId" required value={selectedEnrollmentId} onChange={(event) => setSelectedEnrollmentId(event.target.value)}>
                    <option value="">Choisir un participant</option>
                    {enrollmentData.enrollments.map((enrollment) => <option key={enrollment.id} value={enrollment.id}>{enrollment.participant_name} · {enrollment.formation_title}</option>)}
                  </select>
                </label>
                <div className="field-grid field-grid--two">
                  <label className="form-control-label">Montant reçu<input name="amount" type="number" min="0.01" step="0.01" required /></label>
                  <label className="form-control-label">Devise<input value={enrollmentData.enrollments.find((item) => item.id === selectedEnrollmentId)?.currency || "—"} readOnly /></label>
                </div>
                <div className="field-grid field-grid--two">
                  <label className="form-control-label">Mode de paiement<select name="method">{paymentMethods.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                  <label className="form-control-label">Référence<input name="reference" maxLength={120} placeholder="N° reçu / transaction" /></label>
                </div>
                <div className="modal-actions"><button className="button button--quiet" type="button" onClick={() => setDialogOpen(false)}>Annuler</button><button className="button button--primary" type="submit" disabled={busy}>{busy ? "Enregistrement…" : "Confirmer le paiement"}<ArrowDownToLine size={15} /></button></div>
              </form>
            ) : <div className="empty-state"><div className="empty-state__icon"><ReceiptText size={21} /></div><h3>Aucune inscription à facturer</h3><p>Enregistrez d’abord les inscriptions aux formations avant de rattacher un paiement.</p></div>}
          </section>
        </div>
      )}
    </>
  );
}
