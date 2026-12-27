import assert from "node:assert/strict";
import test from "node:test";
import {
  createEnrollmentConfirmationPdf,
  createEnrollmentRegisterPdf,
} from "./executive-report.mjs";

test("generates a valid professional enrollment confirmation PDF", async () => {
  const pdf = await createEnrollmentConfirmationPdf({
    reference: "TEST1234",
    createdAt: new Date().toISOString(),
    name: "Étudiant Test",
    formationTitle: "Formation Test",
    selectedModule: "Word",
    moduleCategory: "Bureautique",
    location: "UNIKIN",
    deliveryMode: "in_person",
    scheduleText: "À confirmer",
    durationText: "À confirmer",
    registrationFeeCents: 500000,
    feeCents: 500000,
    currency: "CDF",
  });
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  assert.equal(pdf.includes(Buffer.from("%%EOF")), true);
  assert.ok(pdf.length > 100000);
});

test("generates a valid enrollment register PDF grouped by formation", async () => {
  const pdf = await createEnrollmentRegisterPdf({
    generatedAt: new Date().toISOString(),
    enrollments: [{
      participant_name: "Étudiant Test",
      participant_email: "test@example.org",
      participant_phone: "+243900000001",
      selected_module: "Word",
      status: "pending",
      created_at: new Date().toISOString(),
      formation_code: "FASEG-INFO-01",
      formation_title: "Formation Test",
    }],
  });
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  assert.equal(pdf.includes(Buffer.from("%%EOF")), true);
  assert.ok(pdf.length > 100000);
});
