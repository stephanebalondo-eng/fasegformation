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

function drawRegisterHeader(document, generatedAt, pageNumber) {
  document.rect(0, 0, pageWidth, 102).fill(colors.navy);
  document.rect(0, 100, pageWidth, 2).fill(colors.gold);
  document.roundedRect(42, 22, 43, 43, 8).fill(colors.white);
  document.image(logos.ministry, 47, 27, { fit: [33, 33] });
  document
    .font("Helvetica-Bold")
    .fontSize(8)
    .fillColor("#f1dba9")
    .text("DÉLÉGATION FACULTAIRE · FASEG", 105, 27, { width: 280, characterSpacing: 0.5 });
  document
    .font("Helvetica")
    .fontSize(7)
    .fillColor("#dce3ec")
    .text("Université de Kinshasa · Ministère de l’Entrepreneuriat", 105, 42, { width: 280 });
  document
    .font("Helvetica-Bold")
    .fontSize(6.5)
    .fillColor("#e5c783")
    .text("REGISTRE OFFICIEL", 430, 27, { width: 125, align: "right", characterSpacing: 1 });
  document
    .font("Helvetica")
    .fontSize(6.5)
    .fillColor("#cbd3df")
    .text(`PAGE ${pageNumber}`, 430, 42, { width: 125, align: "right" });

  document
    .font("Helvetica-Bold")
    .fontSize(20)
    .fillColor(colors.navy)
    .text("Registre des inscriptions", 42, 124, { width: 511 });
  document
    .font("Helvetica")
    .fontSize(7.5)
    .fillColor(colors.muted)
    .text(`Édition du ${enrollmentDateLabel(generatedAt)} · Kinshasa`, 42, 151, { width: 511 });
  document.moveTo(42, 170).lineTo(553, 170).lineWidth(1).strokeColor(colors.gold).stroke();
}

function drawRegisterFooter(document, pageNumber) {
  document.moveTo(42, 817).lineTo(pageWidth - 42, 817).lineWidth(0.7).strokeColor(colors.line).stroke();
  document
    .font("Helvetica")
    .fontSize(6.2)
    .fillColor(colors.muted)
    .text("Document institutionnel · données issues du registre FASEG", 42, 825, { width: 360 });
  document
    .font("Helvetica-Bold")
    .fontSize(6.2)
    .fillColor(colors.navy)
    .text(`PAGE ${pageNumber}`, 470, 825, { width: 85, align: "right" });
}

function drawRegisterTableHeader(document, y) {
  const columns = [
    { x: 42, width: 30, label: "N°" },
    { x: 72, width: 178, label: "PARTICIPANT" },
    { x: 250, width: 142, label: "CONTACT" },
    { x: 392, width: 82, label: "STATUT" },
    { x: 474, width: 79, label: "DATE" },
  ];
  document.rect(42, y, 511, 25).fill(colors.navy);
  columns.forEach((column) => {
    document
      .font("Helvetica-Bold")
      .fontSize(6.3)
      .fillColor(colors.white)
      .text(column.label, column.x + 7, y + 9, {
        width: column.width - 14,
        align: column.label === "N°" ? "center" : "left",
        characterSpacing: 0.45,
      });
  });
  return y + 25;
}

function drawRegisterTableRow(document, y, index, enrollment, isAlternate) {
  const rowHeight = 38;
  document.rect(42, y, 511, rowHeight).fill(isAlternate ? "#f3f5f8" : colors.white);
  document.rect(42, y + rowHeight - 0.5, 511, 0.5).fill(colors.line);
  document
    .font("Helvetica")
    .fontSize(7)
    .fillColor(colors.muted)
    .text(String(index).padStart(2, "0"), 49, y + 14, { width: 16, align: "center" });
  document
    .font("Helvetica-Bold")
    .fontSize(7.5)
    .fillColor(colors.navy)
    .text(enrollment.participant_name, 79, y + 8, { width: 164, height: 12, ellipsis: true });
  document
    .font("Helvetica")
    .fontSize(6.7)
    .fillColor(colors.muted)
    .text(enrollment.participant_email, 79, y + 22, { width: 164, height: 10, ellipsis: true });
  document
    .font("Helvetica")
    .fontSize(7)
    .fillColor(colors.ink)
    .text(enrollment.participant_phone || "—", 257, y + 8, { width: 128, height: 11, ellipsis: true });
  document
    .font("Helvetica")
    .fontSize(6.7)
    .fillColor(colors.muted)
    .text(enrollment.participant_email, 257, y + 22, { width: 128, height: 10, ellipsis: true });
  const statusLabels = { pending: "EN ATTENTE", confirmed: "CONFIRMÉE", cancelled: "ANNULÉE" };
  document
    .font("Helvetica-Bold")
    .fontSize(6.3)
    .fillColor(enrollment.status === "confirmed" ? colors.green : enrollment.status === "cancelled" ? colors.red : colors.gold)
    .text(statusLabels[enrollment.status] || enrollment.status.toUpperCase(), 399, y + 14, { width: 68, align: "center" });
  document
    .font("Helvetica")
    .fontSize(6.8)
    .fillColor(colors.ink)
    .text(enrollmentDateLabel(new Date(enrollment.created_at)), 481, y + 11, { width: 65, align: "center", height: 18, ellipsis: true });
  return y + rowHeight;
}

export function createEnrollmentRegisterPdf(report) {
  return new Promise((resolveBuffer, reject) => {
    const document = new PDFDocument({
      size: "A4",
      layout: "portrait",
      margin: 0,
      compress: true,
      info: {
        Title: "Registre des inscriptions — FASEG",
        Subject: "Liste institutionnelle des inscriptions classées par formation et module",
        Author: "Délégation facultaire FASEG · Université de Kinshasa",
        Creator: "Portail FASEG Entrepreneuriat",
      },
    });
    const chunks = [];
    document.on("data", (chunk) => chunks.push(chunk));
    document.once("error", reject);
    document.once("end", () => resolveBuffer(Buffer.concat(chunks)));

    try {
      const grouped = new Map();
      report.enrollments.forEach((enrollment) => {
        const formationKey = `${enrollment.formation_code} · ${enrollment.formation_title}`;
        if (!grouped.has(formationKey)) grouped.set(formationKey, new Map());
        const modules = grouped.get(formationKey);
        const moduleName = enrollment.selected_module || "Module non renseigné";
        if (!modules.has(moduleName)) modules.set(moduleName, []);
        modules.get(moduleName).push(enrollment);
      });

      let pageNumber = 1;
      let y = 0;
      document.rect(0, 0, pageWidth, pageHeight).fill(colors.paper);
      drawRegisterHeader(document, new Date(report.generatedAt), pageNumber);
      y = 192;

      document
        .font("Helvetica-Bold")
        .fontSize(7)
        .fillColor(colors.navy)
        .text(`${report.enrollments.length} inscription(s) · ${grouped.size} formation(s)`, 42, y, { width: 511 });
      y += 28;

      let rowIndex = 0;
      grouped.forEach((modules, formationTitle) => {
        if (y > 720) {
          drawRegisterFooter(document, pageNumber);
          document.addPage();
          pageNumber += 1;
          document.rect(0, 0, pageWidth, pageHeight).fill(colors.paper);
          drawRegisterHeader(document, new Date(report.generatedAt), pageNumber);
          y = 192;
        }

        document.rect(42, y, 511, 32).fill(colors.navy);
        document
          .font("Helvetica-Bold")
          .fontSize(8.5)
          .fillColor(colors.white)
          .text(formationTitle, 55, y + 11, { width: 485, height: 13, ellipsis: true });
        y += 42;

        modules.forEach((enrollments, moduleName) => {
          if (y > 690) {
            drawRegisterFooter(document, pageNumber);
            document.addPage();
            pageNumber += 1;
            document.rect(0, 0, pageWidth, pageHeight).fill(colors.paper);
            drawRegisterHeader(document, new Date(report.generatedAt), pageNumber);
            y = 192;
          }
          document
            .font("Helvetica-Bold")
            .fontSize(7.5)
            .fillColor(colors.gold)
            .text(`MODULE · ${moduleName.toUpperCase()}`, 42, y, { width: 511, characterSpacing: 0.5 });
          y += 18;
          y = drawRegisterTableHeader(document, y);
          enrollments.forEach((enrollment, index) => {
            if (y + 38 > 805) {
              drawRegisterFooter(document, pageNumber);
              document.addPage();
              pageNumber += 1;
              document.rect(0, 0, pageWidth, pageHeight).fill(colors.paper);
              drawRegisterHeader(document, new Date(report.generatedAt), pageNumber);
              y = 192;
              y = drawRegisterTableHeader(document, y);
            }
            rowIndex += 1;
            y = drawRegisterTableRow(document, y, rowIndex, enrollment, index % 2 === 1);
          });
          y += 18;
        });
      });

      drawRegisterFooter(document, pageNumber);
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

function drawLetterWatermark(document) {
  document.save();
  document.translate(pageWidth / 2, 420);
  document.rotate(-18);
  document.opacity(0.055);
  document.image(logos.ministry, -108, -108, { fit: [216, 216] });
  document.restore();
}

function drawLetterHeader(document) {
  document.rect(0, 0, pageWidth, 92).fill(colors.navy);
  document.rect(0, 90, pageWidth, 2).fill(colors.gold);

  const logoPositions = [
    [42, logos.delegation],
    [88, logos.university],
    [134, logos.ministry],
  ];
  logoPositions.forEach(([x, imagePath]) => {
    document.roundedRect(x, 20, 40, 40, 7).fill(colors.white);
    document.image(imagePath, x + 4, 24, { fit: [32, 32] });
  });

  document
    .font("Helvetica-Bold")
    .fontSize(8)
    .fillColor("#f1dba9")
    .text("DÉLÉGATION FACULTAIRE · FASEG", 190, 25, { width: 245, characterSpacing: 0.5 });
  document
    .font("Helvetica")
    .fontSize(7)
    .fillColor("#dce3ec")
    .text("Université de Kinshasa · Ministère de l’Entrepreneuriat", 190, 40, { width: 245 });
  document
    .font("Helvetica-Bold")
    .fontSize(6.5)
    .fillColor("#e5c783")
    .text("COURRIER OFFICIEL", 430, 25, { width: 125, align: "right", characterSpacing: 1 });
  document
    .font("Helvetica")
    .fontSize(6.5)
    .fillColor("#cbd3df")
    .text("ACCUSÉ DE RÉCEPTION", 430, 40, { width: 125, align: "right" });
}

function drawLetterFooter(document, reference) {
  document.moveTo(42, 817).lineTo(pageWidth - 42, 817).lineWidth(0.7).strokeColor(colors.line).stroke();
  document
    .font("Helvetica")
    .fontSize(6.2)
    .fillColor(colors.muted)
    .text(`FASEG · Délégation facultaire · Référence ${reference}`, 42, 825, { width: 345 });
  document
    .font("Helvetica-Bold")
    .fontSize(6.2)
    .fillColor(colors.navy)
    .text("FASEG ENTREPRENEURIAT", 430, 825, { width: 125, align: "right" });
}

function drawLetterInfoRow(document, x, y, width, label, value) {
  const rowHeight = 28;
  document.rect(x, y, width, rowHeight).fillAndStroke(colors.white, colors.line);
  document
    .font("Helvetica-Bold")
    .fontSize(6.5)
    .fillColor(colors.muted)
    .text(label.toUpperCase(), x + 12, y + 10, { width: 112, characterSpacing: 0.45 });
  document
    .font("Helvetica-Bold")
    .fontSize(8.2)
    .fillColor(colors.navy)
    .text(value, x + 132, y + 9, { width: width - 144, height: 14, ellipsis: true });
  return y + rowHeight;
}

export function createEnrollmentConfirmationPdf(enrollment) {
  return new Promise((resolveBuffer, reject) => {
    const document = new PDFDocument({
      size: "A4",
      layout: "portrait",
      margin: 0,
      compress: true,
      info: {
        Title: `Accusé de réception ${enrollment.reference} — FASEG`,
        Subject: "Courrier officiel d’accusé de réception d’une demande de préinscription",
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
      drawLetterWatermark(document);
      drawLetterHeader(document);

      document
        .font("Helvetica")
        .fontSize(7.5)
        .fillColor(colors.muted)
        .text(`Kinshasa, le ${enrollmentDateLabel(new Date(enrollment.createdAt))}`, 42, 116, { width: 250 });
      document
        .font("Helvetica-Bold")
        .fontSize(8)
        .fillColor(colors.navy)
        .text(`Réf. FASEG/PRÉ/${enrollment.reference}`, 370, 116, { width: 185, align: "right" });

      document
        .font("Helvetica-Bold")
        .fontSize(15)
        .fillColor(colors.navy)
        .text("OBJET : ACCUSÉ DE RÉCEPTION DE VOTRE DEMANDE DE PRÉINSCRIPTION", 42, 150, { width: 511, lineGap: 2 });
      document.moveTo(42, 184).lineTo(553, 184).lineWidth(1.2).strokeColor(colors.gold).stroke();

      document
        .font("Helvetica")
        .fontSize(9)
        .fillColor(colors.ink)
        .text("Madame, Monsieur,", 42, 203, { width: 511 });
      document
        .font("Helvetica")
        .fontSize(9)
        .fillColor(colors.ink)
        .text(
          "Nous accusons réception de votre demande de préinscription auprès de la Délégation facultaire FASEG. Votre dossier a été enregistré dans le registre institutionnel sous la référence indiquée ci-dessous.",
          42,
          224,
          { width: 511, lineGap: 3, paragraphGap: 8 },
        );
      document
        .font("Helvetica")
        .fontSize(9)
        .fillColor(colors.ink)
        .text(
          "La présente lettre confirme uniquement la réception de votre demande. Elle ne vaut ni admission définitive, ni réservation de place, ni preuve de paiement.",
          42,
          270,
          { width: 511, lineGap: 3, paragraphGap: 8 },
        );

      drawSectionLabel(document, "Détails de la demande", 42, 317);
      let tableY = 332;
      tableY = drawLetterInfoRow(document, 42, tableY, 511, "Formation", enrollment.formationTitle);
      tableY = drawLetterInfoRow(document, 42, tableY, 511, "Module choisi", enrollment.selectedModule);
      tableY = drawLetterInfoRow(document, 42, tableY, 511, "Domaine", enrollment.moduleCategory);
      tableY = drawLetterInfoRow(document, 42, tableY, 511, "Référence", enrollment.reference);
      tableY = drawLetterInfoRow(document, 42, tableY, 511, "Date d’enregistrement", enrollmentDateLabel(new Date(enrollment.createdAt)));

      document
        .font("Helvetica-Bold")
        .fontSize(8)
        .fillColor(colors.navy)
        .text("SUITE À DONNER", 42, tableY + 20);
      document
        .font("Helvetica")
        .fontSize(8.5)
        .fillColor(colors.ink)
        .text(
          "L’équipe vous contactera pour confirmer le calendrier, la modalité d’apprentissage et les conditions administratives applicables. Vous recevrez les instructions officielles avant tout paiement.",
          42,
          tableY + 38,
          { width: 511, lineGap: 3 },
        );

      const deliveryLabels = { in_person: "Présentiel", online: "En ligne", hybrid: "Hybride" };
      const nextSteps = [
        `Lieu et modalité : ${enrollment.location || "à confirmer"} · ${deliveryLabels[enrollment.deliveryMode] || "à confirmer"}.`,
        `Calendrier : ${enrollment.scheduleText || "communiqué par l’équipe après la préinscription."}`,
        `Durée : ${enrollment.durationText || "communiquée par l’équipe après la préinscription."}`,
      ];
      nextSteps.forEach((text, index) => {
        const y = tableY + 84 + index * 17;
        document.circle(46, y + 4, 2).fill(colors.gold);
        document
          .font("Helvetica")
          .fontSize(7.5)
          .fillColor(colors.ink)
          .text(text, 55, y, { width: 498, height: 14, ellipsis: true });
      });

      const registrationFee = enrollment.registrationFeeCents > 0
        ? formatCdf(enrollment.registrationFeeCents, enrollment.currency)
        : "à confirmer";
      const trainingFee = enrollment.feeCents > 0
        ? formatCdf(enrollment.feeCents, enrollment.currency)
        : "à confirmer";
      document
        .font("Helvetica-Bold")
        .fontSize(7)
        .fillColor(colors.navy)
        .text(`Frais indicatifs · Inscription : ${registrationFee} · Formation : ${trainingFee}`, 42, tableY + 141, { width: 511 });

      const signatureGap = 12;
      const signatureWidth = (pageWidth - 84 - signatureGap) / 2;
      drawSignatureBlock(document, 42, 670, signatureWidth, "Stéphane Akelawa Balondo", "Ministre de l’Entrepreneuriat", "VISA ADMINISTRATIF");
      drawSignatureBlock(document, 42 + signatureWidth + signatureGap, 670, signatureWidth, "Ntuangia Nshisha Grace", "Vice-ministre de l’Entrepreneuriat", "VISA ADMINISTRATIF");
      drawLetterFooter(document, enrollment.reference);

      document.end();
    } catch (error) {
      document.destroy();
      reject(error);
    }
  });
}
