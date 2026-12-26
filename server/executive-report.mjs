import PDFDocument from "pdfkit";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectDirectory = resolve(fileURLToPath(new URL("..", import.meta.url)));
const logos = {
  delegation: resolve(projectDirectory, "public/assets/images/delegation.png"),
  university: resolve(projectDirectory, "public/assets/images/unikin.png"),
  ministry: resolve(projectDirectory, "public/assets/images/ministere.jpg"),
};
const colors = {
  navy: "#14243f",
  gold: "#bd9854",
  ink: "#27364d",
  muted: "#718096",
  line: "#e5e9ef",
  paper: "#f7f8fa",
  white: "#ffffff",
  green: "#52836b",
  blue: "#607fa7",
  red: "#a7655e",
};

const pageWidth = 595.28;
const pageHeight = 841.89;

function monthLabel(month) {
  return new Intl.DateTimeFormat("fr-CD", { month: "short", timeZone: "UTC" })
    .format(new Date(`${month}-01T00:00:00.000Z`))
    .replace(/\.$/, "");
}

function drawSectionLabel(document, label, x, y) {
  document
    .font("Helvetica-Bold")
    .fontSize(7)
    .fillColor(colors.gold)
    .text(label.toUpperCase(), x, y, { characterSpacing: 1.1 });
}

function drawWatermarks(document) {
  document.save();
  document.opacity(0.045);
  document.image(logos.delegation, 213, 287, { fit: [168, 168] });
  document.opacity(0.035);
  document.image(logos.university, 47, 475, { fit: [77, 77] });
  document.image(logos.ministry, 465, 475, { fit: [77, 77] });
  document.restore();
}

function drawInstitutionHeader(document, generatedAt) {
  document.rect(0, 0, pageWidth, 145).fill(colors.navy);
  document.rect(0, 143, pageWidth, 2).fill(colors.gold);

  const logoPositions = [
    [40, logos.delegation],
    [87, logos.university],
    [134, logos.ministry],
  ];
  for (const [x, imagePath] of logoPositions) {
    document.roundedRect(x, 24, 39, 39, 8).fill(colors.white);
    document.image(imagePath, x + 3, 27, { fit: [33, 33] });
  }

  document
    .font("Helvetica-Bold")
    .fontSize(8)
    .fillColor("#f1dba9")
    .text("DÉLÉGATION FACULTAIRE · FASEG", 190, 29, { width: 235 });
  document
    .font("Helvetica")
    .fontSize(7.5)
    .fillColor("#e4e9f0")
    .text("Université de Kinshasa · Ministère de l’Entrepreneuriat", 190, 44, { width: 245 });

  document
    .font("Helvetica-Bold")
    .fontSize(6.5)
    .fillColor("#e5c783")
    .text("DOCUMENT DE SYNTHÈSE", 430, 30, { width: 125, align: "right", characterSpacing: 1 });
  document
    .font("Helvetica")
    .fontSize(7)
    .fillColor("#cbd3df")
    .text("ÉDITION INSTITUTIONNELLE", 430, 44, { width: 125, align: "right" });

  document
    .font("Helvetica-Bold")
    .fontSize(8)
    .fillColor("#e5c783")
    .text("PILOTAGE · ENTREPRENEURIAT", 42, 83, { characterSpacing: 1.4 });
  document
    .font("Helvetica-Bold")
    .fontSize(23)
    .fillColor(colors.white)
    .text("Rapport exécutif", 40, 99);
  document
    .font("Helvetica")
    .fontSize(9)
    .fillColor("#d8deea")
    .text("FASEG Entrepreneuriat · bilan agrégé de la plateforme", 42, 128);

  const date = new Intl.DateTimeFormat("fr-CD", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Kinshasa",
  }).format(generatedAt);
  const time = new Intl.DateTimeFormat("fr-CD", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Kinshasa",
  }).format(generatedAt);
  document
    .font("Helvetica")
    .fontSize(7)
    .fillColor(colors.muted)
    .text(`Arrêté au ${date} · ${time} (Kinshasa)`, 42, 164);
}

function drawMetricCard(document, x, y, width, label, value, note, accent) {
  document.roundedRect(x, y, width, 69, 9).fillAndStroke(colors.white, colors.line);
  document.roundedRect(x, y, 3, 69, 1.5).fill(accent);
  document
    .font("Helvetica-Bold")
    .fontSize(6.5)
    .fillColor(colors.muted)
    .text(label, x + 12, y + 12, { width: width - 20, characterSpacing: 0.5 });
  document
    .font("Helvetica-Bold")
    .fontSize(22)
    .fillColor(colors.navy)
    .text(String(value), x + 12, y + 27, { width: width - 20 });
  document
    .font("Helvetica")
    .fontSize(6.5)
    .fillColor(colors.muted)
    .text(note, x + 12, y + 54, { width: width - 20 });
}

function drawTrend(document, trend, x, y, width, height) {
  document.roundedRect(x, y, width, height, 10).fillAndStroke(colors.white, colors.line);
  drawSectionLabel(document, "Tendance des inscriptions · 6 derniers mois", x + 16, y + 17);
  document
    .font("Helvetica")
    .fontSize(7)
    .fillColor(colors.muted)
    .text("Évolution mensuelle des demandes enregistrées", x + 16, y + 31);

  const chartLeft = x + 27;
  const chartTop = y + 51;
  const chartWidth = width - 54;
  const chartHeight = height - 78;
  const baseline = chartTop + chartHeight;
  const maximum = Math.max(1, ...trend.map((item) => item.count));
  const slot = chartWidth / Math.max(trend.length, 1);
  document.moveTo(chartLeft, baseline).lineTo(chartLeft + chartWidth, baseline).lineWidth(0.7).strokeColor(colors.line).stroke();

  trend.forEach((item, index) => {
    const barWidth = Math.min(26, slot * 0.42);
    const barHeight = item.count ? Math.max(4, (item.count / maximum) * (chartHeight - 12)) : 2;
    const barX = chartLeft + slot * index + (slot - barWidth) / 2;
    const barY = baseline - barHeight;
    document.roundedRect(barX, barY, barWidth, barHeight, 3).fill(item.count ? colors.gold : "#e8ecf1");
    document
      .font("Helvetica-Bold")
      .fontSize(7)
      .fillColor(colors.ink)
      .text(String(item.count), barX - 8, Math.max(chartTop, barY - 12), { width: barWidth + 16, align: "center" });
    document
      .font("Helvetica")
      .fontSize(6.5)
      .fillColor(colors.muted)
      .text(monthLabel(item.month), chartLeft + slot * index, baseline + 5, { width: slot, align: "center" });
  });
}

function drawStatusPanel(document, summary, x, y, width, height) {
  document.roundedRect(x, y, width, height, 10).fillAndStroke(colors.white, colors.line);
  drawSectionLabel(document, "État des inscriptions", x + 15, y + 18);

  const statuses = [
    { label: "Confirmées", value: summary.confirmedEnrollments, color: colors.green },
    { label: "En attente", value: summary.pendingEnrollments, color: colors.gold },
    { label: "Annulées", value: summary.cancelledEnrollments, color: colors.red },
  ];
  const total = statuses.reduce((sum, status) => sum + status.value, 0);
  statuses.forEach((status, index) => {
    const rowY = y + 38 + index * 22;
    document.circle(x + 19, rowY + 4, 3).fill(status.color);
    document.font("Helvetica").fontSize(7.5).fillColor(colors.ink).text(status.label, x + 29, rowY, { width: width - 72 });
    document.font("Helvetica-Bold").fontSize(8).fillColor(colors.navy).text(String(status.value), x + width - 39, rowY, { width: 24, align: "right" });
    const trackX = x + 29;
    const trackY = rowY + 11;
    const trackWidth = width - 77;
    document.roundedRect(trackX, trackY, trackWidth, 3, 1.5).fill("#edf0f4");
    if (status.value > 0 && total > 0) {
      document.roundedRect(trackX, trackY, Math.max(3, (status.value / total) * trackWidth), 3, 1.5).fill(status.color);
    }
  });
}

function truncateLabel(value, maxLength = 27) {
  return value.length > maxLength ? `${value.slice(0, maxLength - 1)}…` : value;
}

function drawModulePanel(document, modules, x, y, width, height) {
  document.roundedRect(x, y, width, height, 10).fillAndStroke(colors.white, colors.line);
  drawSectionLabel(document, "Modules les plus choisis", x + 15, y + 18);
  if (!modules.length) {
    document.font("Helvetica").fontSize(8).fillColor(colors.muted).text("Aucun choix de module enregistré.", x + 15, y + 49, { width: width - 30 });
    return;
  }

  const maximum = Math.max(1, ...modules.map((item) => item.count));
  modules.slice(0, 4).forEach((item, index) => {
    const rowY = y + 34 + index * 20;
    document.font("Helvetica").fontSize(7).fillColor(colors.ink).text(truncateLabel(item.module), x + 15, rowY, { width: width - 53 });
    document.font("Helvetica-Bold").fontSize(7).fillColor(colors.navy).text(String(item.count), x + width - 29, rowY, { width: 14, align: "right" });
    const trackX = x + 15;
    const trackY = rowY + 10;
    const trackWidth = width - 30;
    document.roundedRect(trackX, trackY, trackWidth, 3, 1.5).fill("#edf0f4");
    document.roundedRect(trackX, trackY, Math.max(3, (item.count / maximum) * trackWidth), 3, 1.5).fill(colors.blue);
  });
}

function drawSignatureBlock(document, x, y, width, name, title, label = "APPROBATION") {
  document.roundedRect(x, y, width, 137, 10).fillAndStroke(colors.white, colors.line);
  document
    .font("Helvetica-Bold")
    .fontSize(6.5)
    .fillColor(colors.gold)
    .text(label, x + 15, y + 16, { characterSpacing: 1 });
  document
    .font("Helvetica-Bold")
    .fontSize(10)
    .fillColor(colors.navy)
    .text(name, x + 15, y + 34, { width: width - 30 });
  document
    .font("Helvetica")
    .fontSize(7.5)
    .fillColor(colors.muted)
    .text(title, x + 15, y + 49, { width: width - 30 });
  document.moveTo(x + 15, y + 103).lineTo(x + width - 15, y + 103).lineWidth(0.8).strokeColor("#9da7b5").stroke();
  document
    .font("Helvetica")
    .fontSize(6.5)
    .fillColor(colors.muted)
    .text("Signature manuscrite et date", x + 15, y + 111, { width: width - 30, align: "center" });
}

export function createExecutiveReportPdf(report) {
  return new Promise((resolveBuffer, reject) => {
    const document = new PDFDocument({
      size: "A4",
      layout: "portrait",
      margin: 0,
      compress: true,
      info: {
        Title: "Rapport exécutif — FASEG Entrepreneuriat",
        Subject: "Synthèse institutionnelle agrégée",
        Author: "Délégation facultaire FASEG · Université de Kinshasa",
        Creator: "Portail FASEG Entrepreneuriat",
      },
    });
    const chunks = [];
    document.on("data", (chunk) => chunks.push(chunk));
    document.once("error", reject);
    document.once("end", () => resolveBuffer(Buffer.concat(chunks)));

    try {
      document.rect(0, 0, pageWidth, pageHeight).fill(colors.paper);
      drawWatermarks(document);
      drawInstitutionHeader(document, new Date(report.generatedAt));

      drawSectionLabel(document, "Indicateurs clés", 40, 190);
      const metrics = [
        { label: "FORMATIONS", value: report.summary.formations, note: "non archivées", accent: colors.navy },
        { label: "PUBLIÉES", value: report.summary.publishedFormations, note: "visibles au public", accent: colors.blue },
        { label: "INSCRIPTIONS", value: report.summary.totalEnrollments, note: "tous statuts confondus", accent: colors.gold },
        { label: "CONFIRMÉES", value: report.summary.confirmedEnrollments, note: `${report.summary.pendingEnrollments} en attente`, accent: colors.green },
      ];
      const margin = 40;
      const gap = 9;
      const cardWidth = (pageWidth - margin * 2 - gap * (metrics.length - 1)) / metrics.length;
      metrics.forEach((metric, index) => {
        drawMetricCard(document, margin + index * (cardWidth + gap), 202, cardWidth, metric.label, metric.value, metric.note, metric.accent);
      });

      drawTrend(document, report.enrollmentTrend, 40, 288, pageWidth - 80, 149);

      const panelGap = 12;
      const panelWidth = (pageWidth - 80 - panelGap) / 2;
      drawStatusPanel(document, report.summary, 40, 451, panelWidth, 119);
      drawModulePanel(document, report.popularModules, 40 + panelWidth + panelGap, 451, panelWidth, 119);

      drawSectionLabel(document, "Visa des responsables", 40, 595);
      const signatureGap = 12;
      const signatureWidth = (pageWidth - 80 - signatureGap) / 2;
      drawSignatureBlock(document, 40, 608, signatureWidth, "Stéphane Akelawa Balondo", "Ministre de l’Entrepreneuriat");
      drawSignatureBlock(document, 40 + signatureWidth + signatureGap, 608, signatureWidth, "Ntuangia Nshisha Grace", "Vice-ministre de l’Entrepreneuriat");

      document.moveTo(40, 774).lineTo(pageWidth - 40, 774).lineWidth(0.7).strokeColor(colors.line).stroke();
      document
        .font("Helvetica-Bold")
        .fontSize(6)
        .fillColor(colors.muted)
        .text("SYNTHÈSE AGRÉGÉE · AUCUNE DONNÉE NOMINATIVE OU FINANCIÈRE", 40, 786, { width: 360, characterSpacing: 0.35 });
      document
        .font("Helvetica")
        .fontSize(6)
        .fillColor(colors.muted)
        .text("Document préparé pour signature manuscrite · non signé électroniquement", 40, 798, { width: 430 });
      document
        .font("Helvetica-Bold")
        .fontSize(7)
        .fillColor(colors.navy)
        .text("FASEG · UNIKIN", pageWidth - 125, 786, { width: 85, align: "right" });

      document.end();
    } catch (error) {
      document.destroy();
      reject(error);
    }
  });
}

function enrollmentGuidance(moduleName, category) {
  const guidance = {
    word: "Identifiez le document que vous souhaitez produire ou améliorer (rapport, CV ou courrier) afin d’orienter les exercices.",
    excel: "Réfléchissez à un tableau ou à un calcul que vous souhaitez apprendre à organiser.",
    powerpoint: "Choisissez un sujet court que vous aimeriez présenter pour orienter les exercices visuels.",
    algorithmique: "Pensez à un problème concret que vous aimeriez apprendre à décomposer en étapes logiques.",
    "programmation web": "Esquissez une idée de page ou de site que vous aimeriez apprendre à construire.",
    "vb.net": "Notez un petit problème que vous aimeriez résoudre avec un programme.",
    "bases de données": "Pensez aux informations que vous souhaitez structurer, rechercher ou suivre.",
  };
  return guidance[moduleName.toLocaleLowerCase("fr")]
    || `Préparez un objectif concret lié au domaine « ${category} » afin que l’équipe puisse orienter votre parcours.`;
}

function enrollmentDateLabel(date) {
  return new Intl.DateTimeFormat("fr-CD", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "Africa/Kinshasa",
  }).format(date);
}

function formatCdf(cents, currency) {
  return `${new Intl.NumberFormat("fr-CD", { maximumFractionDigits: 0 }).format(cents / 100)} ${currency}`;
}

export function createEnrollmentConfirmationPdf(enrollment) {
  return new Promise((resolveBuffer, reject) => {
    const document = new PDFDocument({
      size: "A4",
      layout: "portrait",
      margin: 0,
      compress: true,
      info: {
        Title: `Confirmation de préinscription ${enrollment.reference} — FASEG`,
        Subject: "Accusé de réception d’une demande de préinscription",
        Author: "Délégation facultaire FASEG · Université de Kinshasa",
        Creator: "Portail FASEG Entrepreneuriat",
      },
    });
    const chunks = [];
    document.on("data", (chunk) => chunks.push(chunk));
    document.once("error", reject);
    document.once("end", () => resolveBuffer(Buffer.concat(chunks)));

    try {
      document.rect(0, 0, pageWidth, pageHeight).fill(colors.paper);
      drawWatermarks(document);
      document.rect(0, 0, pageWidth, 145).fill(colors.navy);
      document.rect(0, 143, pageWidth, 2).fill(colors.gold);

      const logoPositions = [
        [40, logos.delegation],
        [87, logos.university],
        [134, logos.ministry],
      ];
      for (const [x, imagePath] of logoPositions) {
        document.roundedRect(x, 24, 39, 39, 8).fill(colors.white);
        document.image(imagePath, x + 3, 27, { fit: [33, 33] });
      }

      document.font("Helvetica-Bold").fontSize(8).fillColor("#f1dba9")
        .text("DÉLÉGATION FACULTAIRE · FASEG", 190, 29, { width: 235 });
      document.font("Helvetica").fontSize(7.5).fillColor("#e4e9f0")
        .text("Université de Kinshasa · Ministère de l’Entrepreneuriat", 190, 44, { width: 245 });
      document.font("Helvetica-Bold").fontSize(6.5).fillColor("#e5c783")
        .text("ACCUSÉ DE RÉCEPTION", 430, 30, { width: 125, align: "right", characterSpacing: 1 });
      document.font("Helvetica").fontSize(7).fillColor("#cbd3df")
        .text("PRÉINSCRIPTION · FASEG", 430, 44, { width: 125, align: "right" });
      document.font("Helvetica-Bold").fontSize(21).fillColor(colors.white)
        .text("Confirmation de préinscription", 42, 85, { width: 510 });
      document.font("Helvetica").fontSize(8.5).fillColor("#d8deea")
        .text("Votre demande a été reçue par la Délégation facultaire FASEG.", 42, 119, { width: 500 });

      document.font("Helvetica").fontSize(7.5).fillColor(colors.muted)
        .text(`Émis le ${enrollmentDateLabel(new Date(enrollment.createdAt))} · Kinshasa`, 42, 160);
      document.roundedRect(42, 178, 511, 35, 8).fillAndStroke(colors.white, colors.line);
      document.font("Helvetica-Bold").fontSize(6.5).fillColor(colors.gold)
        .text("RÉFÉRENCE DE SUIVI", 55, 188, { characterSpacing: 0.9 });
      document.font("Helvetica-Bold").fontSize(13).fillColor(colors.navy)
        .text(enrollment.reference, 398, 187, { width: 140, align: "right", characterSpacing: 1.3 });

      document.font("Helvetica-Bold").fontSize(10.5).fillColor(colors.navy)
        .text(`Bonjour ${enrollment.name},`, 42, 226, { width: 510, height: 15, ellipsis: true });
      document.font("Helvetica").fontSize(8).fillColor(colors.ink)
        .text("Nous accusons réception de votre demande de préinscription. Cette confirmation atteste uniquement la réception de votre demande ; elle ne vaut ni admission définitive, ni réservation de place, ni preuve de paiement.", 42, 245, { width: 511, height: 31, lineGap: 2 });

      document.roundedRect(42, 289, 511, 96, 9).fillAndStroke(colors.white, colors.line);
      drawSectionLabel(document, "Parcours choisi", 57, 303);
      document.font("Helvetica-Bold").fontSize(11).fillColor(colors.navy)
        .text(enrollment.formationTitle, 57, 319, { width: 480, height: 29, ellipsis: true, lineGap: 1 });
      document.font("Helvetica-Bold").fontSize(8.5).fillColor(colors.ink)
        .text(`Module : ${enrollment.selectedModule}`, 57, 350, { width: 480, height: 12, ellipsis: true });
      document.font("Helvetica").fontSize(7.5).fillColor(colors.muted)
        .text(`Domaine : ${enrollment.moduleCategory}`, 57, 366, { width: 480, height: 11, ellipsis: true });

      document.roundedRect(42, 397, 511, 76, 9).fillAndStroke("#fbfaf6", "#eee7d6");
      drawSectionLabel(document, "Votre orientation", 57, 411);
      document.font("Helvetica").fontSize(8).fillColor(colors.ink)
        .text(enrollmentGuidance(enrollment.selectedModule, enrollment.moduleCategory), 57, 429, { width: 480, height: 32, lineGap: 2 });

      document.roundedRect(42, 485, 511, 107, 9).fillAndStroke(colors.white, colors.line);
      drawSectionLabel(document, "Prochaines étapes", 57, 499);
      const deliveryLabels = { in_person: "Présentiel", online: "En ligne", hybrid: "Hybride" };
      const nextSteps = [
        `Lieu et modalité : ${enrollment.location || "à confirmer"} · ${deliveryLabels[enrollment.deliveryMode] || "à confirmer"}.`,
        `Calendrier : ${enrollment.scheduleText || "communiqué par l’équipe après la préinscription."}`,
        `Durée : ${enrollment.durationText || "communiquée par l’équipe après la préinscription."}`,
        "Aucun paiement n’est demandé sur ce formulaire ; attendez les instructions officielles de l’équipe.",
      ];
      nextSteps.forEach((text, index) => {
        const y = 518 + index * 16;
        document.circle(60, y + 4, 2).fill(index === 3 ? colors.gold : colors.blue);
        document.font(index === 3 ? "Helvetica-Bold" : "Helvetica").fontSize(7.2).fillColor(colors.ink)
          .text(text, 69, y, { width: 468, height: 14, ellipsis: true });
      });

      document.roundedRect(42, 604, 511, 38, 8).fill("#f1f4f8");
      const registrationFee = enrollment.registrationFeeCents > 0
        ? formatCdf(enrollment.registrationFeeCents, enrollment.currency)
        : "à confirmer";
      const trainingFee = enrollment.feeCents > 0
        ? formatCdf(enrollment.feeCents, enrollment.currency)
        : "à confirmer";
      document.font("Helvetica-Bold").fontSize(6.5).fillColor(colors.muted)
        .text("MODALITÉS FINANCIÈRES INDICATIVES", 55, 612, { characterSpacing: 0.5 });
      document.font("Helvetica").fontSize(7.2).fillColor(colors.ink)
        .text(`Inscription : ${registrationFee}  ·  Formation : ${trainingFee}`, 55, 625, { width: 480, ellipsis: true });

      drawSectionLabel(document, "Emplacements de signatures manuscrites · à renseigner", 42, 657);
      const signatureGap = 12;
      const signatureWidth = (pageWidth - 84 - signatureGap) / 2;
      drawSignatureBlock(document, 42, 670, signatureWidth, "Stéphane Akelawa Balondo", "Ministre de l’Entrepreneuriat", "VISA À APPOSER");
      drawSignatureBlock(document, 42 + signatureWidth + signatureGap, 670, signatureWidth, "Ntuangia Nshisha Grace", "Vice-ministre de l’Entrepreneuriat", "VISA À APPOSER");

      document.moveTo(42, 817).lineTo(pageWidth - 42, 817).lineWidth(0.7).strokeColor(colors.line).stroke();
      document.font("Helvetica").fontSize(6.2).fillColor(colors.muted)
        .text("Document préparé par l’équipe FASEG · blocs de signature non signés électroniquement · conservez votre référence.", 42, 825, { width: 511 });

      document.end();
    } catch (error) {
      document.destroy();
      reject(error);
    }
  });
}
