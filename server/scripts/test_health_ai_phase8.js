/**
 * HealthConnect AI — Phase 8 Comprehensive Health AI Regression Suite
 * Tests:
 *   A. Interactive Health Chat (knowledge, BP, reports, comparisons, out-of-scope, privacy)
 *   B. Symptom Screening (emergency red flags, typos, negations, routine, urgent, empty)
 *   C. Medical Report Intelligence (PDF, image OCR, units, ranges, sex-specific, invalid, empty, unreadable, duplicate, isolation)
 *   D. AI Health Screening & Clinical Risk (14 biomarkers, tested count, normal/abnormal, missing, insufficient data, incompatible units, no invented findings)
 *   E. Longitudinal Trends & Timeline (0 reports, 1 report, multiple dated reports, chronological order, trend delta, incompatible units)
 *   F. Frontend UI & Security Static Verification (routes, components, 375px overflow guards, no leaked secrets)
 *
 * Uses isolated temporary test users and cleans up all test artifacts afterward.
 */

require("dotenv").config({ path: require("path").resolve(__dirname, "../../.env") });
const fs = require("fs");
const path = require("path");
const jwt = require("jsonwebtoken");
const { prisma } = require("../config/prisma");
const {
  extractClinicalMeasurements,
} = require("../services/reportIntelligenceService");
const {
  computeHealthIndicators,
  computeLongitudinalTrends,
} = require("../services/screeningIntelligenceService");

const BASE_URL = "http://localhost:5000/api";
const JWT_SECRET = process.env.JWT_SECRET || "healthconnect_super_secret_change_this";
const UPLOAD_DIR = path.join(__dirname, "../uploads/reports");

let passed = 0;
let failed = 0;
const createdUserIds = [];
const createdFiles = [];

function assert(condition, label, details = "") {
  if (condition) {
    passed++;
    console.log(`  [PASS] ${label}`);
  } else {
    failed++;
    console.error(`  [FAIL] ${label}${details ? ` -> ${details}` : ""}`);
  }
}

function makeToken(user) {
  return jwt.sign(
    { userId: user.id, role: user.role, email: user.email },
    JWT_SECRET,
    { expiresIn: "1h" }
  );
}

/**
 * Build a minimal, valid single-page PDF buffer containing the given text lines.
 */
function buildSyntheticPdfBuffer(lines) {
  const escapedLines = lines.map((l) =>
    String(l).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)")
  );
  let textOps = "BT\n/F1 11 Tf\n50 750 Td\n14 TL\n";
  escapedLines.forEach((line, i) => {
    textOps += i === 0 ? `(${line}) Tj\n` : `T* (${line}) Tj\n`;
  });
  textOps += "ET\n";

  const objs = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
    `4 0 obj\n<< /Length ${Buffer.byteLength(textOps, "utf8")} >>\nstream\n${textOps}endstream\nendobj\n`,
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const obj of objs) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, "utf8");
}

// Valid 1x1 transparent PNG (unreadable/blank image for OCR negative test)
const BLANK_1X1_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64"
);

async function runPhase8Tests() {
  console.log("=================================================================");
  console.log("HEALTHCONNECT AI — PHASE 8 AUTOMATED REGRESSION TEST SUITE");
  console.log("=================================================================");

  try {
    // Check server health
    const healthRes = await fetch(`${BASE_URL}/health`);
    const healthJson = await healthRes.json();
    assert(healthRes.status === 200 && healthJson.success === true, "Backend /api/health responds 200 OK");

    // Create two isolated temporary patients
    const stamp = Date.now();
    const patientA = await prisma.user.create({
      data: {
        name: "Phase8 Demo Patient A",
        email: `phase8.patientA.${stamp}@test.local`,
        passwordHash: "not-used-jwt-direct",
        role: "PATIENT",
        patientProfile: {
          create: {
            gender: "FEMALE",
            bloodGroup: "O+",
          },
        },
      },
      include: { patientProfile: true },
    });
    createdUserIds.push(patientA.id);

    const patientB = await prisma.user.create({
      data: {
        name: "Phase8 Demo Patient B",
        email: `phase8.patientB.${stamp}@test.local`,
        passwordHash: "not-used-jwt-direct",
        role: "PATIENT",
        patientProfile: {
          create: {
            gender: "MALE",
            bloodGroup: "A+",
          },
        },
      },
      include: { patientProfile: true },
    });
    createdUserIds.push(patientB.id);

    const tokenA = makeToken(patientA);
    const tokenB = makeToken(patientB);

    const doctorUser = await prisma.user.findFirst({
      where: { role: "DOCTOR" },
      include: { doctorProfile: true },
    });
    const doctorToken = doctorUser ? makeToken(doctorUser) : null;

    // -------------------------------------------------------------------------
    // A. CHAT TESTS (with 0 reports first, then with reports)
    // -------------------------------------------------------------------------
    console.log("\n[A] Interactive Health Chat Tests");

    const statusRes = await fetch(`${BASE_URL}/health-ai/status`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const statusJson = await statusRes.json();
    assert(statusRes.status === 200 && statusJson.success === true, "GET /health-ai/status returns 200 OK");
    assert(statusJson.isClinicallyValidated === false, "Status explicitly states isClinicallyValidated: false");

    // A1. Empty message
    const emptyChatRes = await fetch(`${BASE_URL}/health-ai/chat`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}`, "Content-Type": "application/json" },
      body: JSON.stringify({ message: "   " }),
    });
    assert(emptyChatRes.status === 400, "Empty chat message rejected with 400 Bad Request");

    // A2. HbA1c question
    const hba1cRes = await fetch(`${BASE_URL}/health-ai/chat`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}`, "Content-Type": "application/json" },
      body: JSON.stringify({ message: "What is HbA1c, and why is it tested?" }),
    });
    const hba1cJson = await hba1cRes.json();
    assert(
      hba1cRes.status === 200 &&
        /hba1c/i.test(hba1cJson.response) &&
        /2 to 3 months/i.test(hba1cJson.response) &&
        /5\.7%/i.test(hba1cJson.response),
      "Chat explains HbA1c and why it is tested"
    );

    // A3. Blood pressure 140/90 question
    const bpRes = await fetch(`${BASE_URL}/health-ai/chat`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}`, "Content-Type": "application/json" },
      body: JSON.stringify({ message: "My blood pressure is 140/90 mmHg. What does it mean?" }),
    });
    const bpJson = await bpRes.json();
    assert(
      bpRes.status === 200 &&
        /systolic/i.test(bpJson.response) &&
        /diastolic/i.test(bpJson.response) &&
        /140\/90/i.test(bpJson.response) &&
        /single.*does not diagnose|does not diagnose/i.test(bpJson.response) &&
        /repeat|re-check/i.test(bpJson.response),
      "Chat explains 140/90 mmHg systolic/diastolic, repeat check, and no single-reading diagnosis"
    );

    // A4. CBC vs Lipid Profile comparison
    const cbcLipidRes = await fetch(`${BASE_URL}/health-ai/chat`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}`, "Content-Type": "application/json" },
      body: JSON.stringify({ message: "What is the difference between CBC and lipid profile?" }),
    });
    const cbcLipidJson = await cbcLipidRes.json();
    assert(
      cbcLipidRes.status === 200 &&
        /complete blood count/i.test(cbcLipidJson.response) &&
        /lipid profile/i.test(cbcLipidJson.response) &&
        /cholesterol/i.test(cbcLipidJson.response) &&
        /hemoglobin/i.test(cbcLipidJson.response),
      "Chat explains difference between CBC and Lipid Profile (covers both tests)"
    );

    // A5. No reports available
    const noRepChatRes = await fetch(`${BASE_URL}/health-ai/chat`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}`, "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Explain my uploaded lab reports." }),
    });
    const noRepChatJson = await noRepChatRes.json();
    assert(
      noRepChatRes.status === 200 &&
        /no uploaded lab reports|do not have any uploaded/i.test(noRepChatJson.response) &&
        !/HealthConnect AI Knowledge & Assistant Guide/i.test(noRepChatJson.response),
      "Chat with 0 reports clearly reports missing reports instead of returning generic guide"
    );

    // A6. Unsupported weather question
    const weatherRes = await fetch(`${BASE_URL}/health-ai/chat`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}`, "Content-Type": "application/json" },
      body: JSON.stringify({ message: "What is the weather today?" }),
    });
    const weatherJson = await weatherRes.json();
    assert(
      weatherRes.status === 200 &&
        /cannot answer|healthcare information/i.test(weatherJson.response) &&
        !/HealthConnect AI Knowledge & Assistant Guide/i.test(weatherJson.response),
      "Chat politely refuses unsupported weather question"
    );

    // A7. AI provider unavailable honesty
    if (!process.env.GEMINI_API_KEY && !process.env.OPENAI_API_KEY) {
      assert(
        hba1cJson.isAiGenerated === false &&
          hba1cJson.aiProviderConfigured === false &&
          hba1cJson.provider === "none",
        "When AI provider keys are absent, chat honestly reports provider: 'none' and isAiGenerated: false"
      );
    } else {
      assert(true, "External AI key configured in environment; skipped unconfigured-provider assertion");
    }

    // A8. Unauthenticated & Role Authorization
    const unauthChatRes = await fetch(`${BASE_URL}/health-ai/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "What is HbA1c?" }),
    });
    assert(unauthChatRes.status === 401, "Unauthenticated user blocked from /health-ai/chat (401)");

    if (doctorToken) {
      const docChatRes = await fetch(`${BASE_URL}/health-ai/chat`, {
        method: "POST",
        headers: { Authorization: `Bearer ${doctorToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ message: "What is HbA1c?" }),
      });
      assert(docChatRes.status === 403, "Doctor role blocked from patient-only /health-ai/chat (403)");
    }

    // -------------------------------------------------------------------------
    // B. SYMPTOM SCREENING TESTS
    // -------------------------------------------------------------------------
    console.log("\n[B] Symptom Screening & Emergency Red-Flag Tests");

    const symptomCases = [
      {
        name: "CRITICAL: New chest pressure with shortness of breath",
        input: "New chest pressure with shortness of breath.",
        expectedUrgency: "EMERGENCY",
        mustHave112: true,
      },
      {
        name: "New chest pressure",
        input: "New chest pressure since 20 minutes ago",
        expectedUrgency: "EMERGENCY",
        mustHave112: true,
      },
      {
        name: "Shortness of breath",
        input: "Sudden shortness of breath while resting",
        expectedUrgency: "EMERGENCY",
        mustHave112: true,
      },
      {
        name: "Sudden one-sided weakness & facial drooping",
        input: "Sudden facial drooping and one-sided weakness in left arm",
        expectedUrgency: "EMERGENCY",
        mustHave112: true,
      },
      {
        name: "Sudden speech difficulty",
        input: "Sudden speech difficulty and slurred words",
        expectedUrgency: "EMERGENCY",
        mustHave112: true,
      },
      {
        name: "Severe bleeding",
        input: "Severe uncontrolled bleeding from arm wound",
        expectedUrgency: "EMERGENCY",
        mustHave112: true,
      },
      {
        name: "Seizure",
        input: "Person just had a seizure and is shaking",
        expectedUrgency: "EMERGENCY",
        mustHave112: true,
      },
      {
        name: "Severe allergic reaction with breathing difficulty",
        input: "Severe allergic reaction with swelling of tongue and trouble breathing",
        expectedUrgency: "EMERGENCY",
        mustHave112: true,
      },
      {
        name: "Loss of consciousness",
        input: "Sudden loss of consciousness and unresponsive",
        expectedUrgency: "EMERGENCY",
        mustHave112: true,
      },
      {
        name: "Spelling variations & punctuation",
        input: "chest presure!! and shorness of breth, dificulty brething",
        expectedUrgency: "EMERGENCY",
        mustHave112: true,
      },
      {
        name: "Mild headache and low-grade fever (must NOT be emergency)",
        input: "Mild headache and low-grade fever since yesterday",
        expectedUrgency: "ROUTINE",
        mustHave112: false,
      },
      {
        name: "Negated red flags with mild sore throat (false-positive check)",
        input: "Mild sore throat, no chest pain, no shortness of breath",
        expectedUrgency: "ROUTINE",
        mustHave112: false,
      },
    ];

    for (const tc of symptomCases) {
      const res = await fetch(`${BASE_URL}/health-ai/symptom-screening`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenA}`, "Content-Type": "application/json" },
        body: JSON.stringify({ symptoms: tc.input }),
      });
      const json = await res.json();
      const a = json.assessment || {};
      const okUrgency = a.urgency === tc.expectedUrgency;
      const okScore = tc.expectedUrgency === "EMERGENCY" ? Number(a.riskScore) >= 90 : true;
      const ok112 = tc.mustHave112 ? /112/.test(a.explanation || "") && a.emergencyNumber === "112" : true;
      const noWait = tc.expectedUrgency === "EMERGENCY" ? !/wait for.*worsen|wait to see/i.test(a.explanation || "") : true;
      const noFakeAmb = !/ambulance has been dispatched/i.test(a.explanation || "");
      const triageDisclaimer = /automated triage/i.test(a.explanation || "") && a.isMedicalDiagnosis === false && a.isClinicallyValidated === false;

      assert(
        res.status === 201 && okUrgency && okScore && ok112 && noWait && noFakeAmb && triageDisclaimer,
        tc.name,
        `got urgency=${a.urgency}, score=${a.riskScore}`
      );
    }

    const emptySympRes = await fetch(`${BASE_URL}/health-ai/symptom-screening`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}`, "Content-Type": "application/json" },
      body: JSON.stringify({ symptoms: " " }),
    });
    assert(emptySympRes.status === 400, "Empty symptom input rejected with 400 Bad Request");

    // -------------------------------------------------------------------------
    // C. MEDICAL REPORT INTELLIGENCE TESTS
    // -------------------------------------------------------------------------
    console.log("\n[C] Medical Report Intelligence Tests");

    // C0. Empty screening state for Patient A before any report upload
    const emptyDashRes = await fetch(`${BASE_URL}/health-ai/screening/dashboard`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const emptyDashJson = await emptyDashRes.json();
    assert(
      emptyDashRes.status === 200 &&
        emptyDashJson.screening?.totalReportsAnalyzed === 0 &&
        emptyDashJson.screening?.indicators?.length === 14 &&
        emptyDashJson.screening?.indicatorMetrics?.testedCount === 0 &&
        emptyDashJson.screening?.trends?.length === 0,
      "Empty patient state: 0 reports, 0/14 tested biomarkers, 0 trends"
    );

    // C1. Valid PDF upload (DEMO DATA Report 1 - dated 2026-01-15)
    const demoPdf1 = buildSyntheticPdfBuffer([
      "DEMO DATA - SYNTHETIC LABORATORY REPORT (NOT REAL PATIENT DATA)",
      "Report Date: 2026-01-15   Sex: Female",
      "Hemoglobin: 12.5 g/dL (12.0 - 15.5)",
      "Total Leucocyte Count (WBC): 6,800 /cumm (4,000 - 11,000)",
      "Platelet Count: 250,000 /cumm (150,000 - 450,000)",
      "Fasting Blood Sugar: 112 mg/dL (70 - 99)",
      "HbA1c: 6.1 % (< 5.7)",
      "Serum Creatinine: 0.9 mg/dL (0.6 - 1.1)",
      "Total Cholesterol: 185 mg/dL (< 200)",
      "TSH: 2.3 uIU/mL (0.4 - 4.5)",
    ]);

    const fd1 = new FormData();
    fd1.append("file", new Blob([demoPdf1], { type: "application/pdf" }), "demo_lab_jan.pdf");
    fd1.append("title", "DEMO DATA Jan 2026 Metabolic & CBC");
    fd1.append("reportType", "Blood Test");
    fd1.append("reportDate", "2026-01-15T10:00:00.000Z");

    const up1Res = await fetch(`${BASE_URL}/medical/reports/upload`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` },
      body: fd1,
    });
    const up1Json = await up1Res.json();
    if (up1Json.report?.id) {
      createdFiles.push(
        path.join(UPLOAD_DIR, `${up1Json.report.id}.pdf`),
        path.join(UPLOAD_DIR, `${up1Json.report.id}_analysis.json`)
      );
    }

    assert(up1Res.status === 201 && up1Json.success === true, "Valid PDF uploaded and processed (201)");
    const m1 = up1Json.analysis?.extractedFacts?.measurements || [];
    const hbA = m1.find((m) => m.parameter === "Hemoglobin");
    const fbsA = m1.find((m) => m.parameter.includes("Fasting Blood Glucose"));
    const hba1cA = m1.find((m) => m.parameter.includes("HbA1c"));
    assert(
      m1.length === 8 &&
        hbA?.value === 12.5 &&
        hbA?.status === "NORMAL" &&
        fbsA?.value === 112 &&
        fbsA?.status === "ELEVATED" &&
        hba1cA?.value === 6.1 &&
        hba1cA?.status === "ELEVATED",
      "Extracted 8 measurements accurately with female sex-specific Hemoglobin (12.5 NORMAL) & flagged glucose/HbA1c"
    );

    // Sex-specific comparison check (unit check): 12.5 g/dL for Male should be LOW
    const maleParsed = extractClinicalMeasurements("Hemoglobin: 12.5 g/dL", { patientGender: "MALE" });
    const maleHb = maleParsed.measurements.find((m) => m.parameter === "Hemoglobin");
    assert(maleHb?.status === "LOW", "Sex-specific guideline: 12.5 g/dL Hemoglobin classified LOW for Male vs NORMAL for Female");

    // C2. Duplicate upload detection
    const fdDup = new FormData();
    fdDup.append("file", new Blob([demoPdf1], { type: "application/pdf" }), "demo_lab_jan_copy.pdf");
    fdDup.append("title", "DEMO DATA Jan 2026 Duplicate");
    fdDup.append("reportType", "Blood Test");
    fdDup.append("reportDate", "2026-01-15T10:00:00.000Z");
    const dupRes = await fetch(`${BASE_URL}/medical/reports/upload`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` },
      body: fdDup,
    });
    const dupJson = await dupRes.json();
    if (dupJson.report?.id) {
      createdFiles.push(
        path.join(UPLOAD_DIR, `${dupJson.report.id}.pdf`),
        path.join(UPLOAD_DIR, `${dupJson.report.id}_analysis.json`)
      );
    }
    assert(
      dupRes.status === 201 && dupJson.isDuplicate === true && dupJson.duplicateOfReportId === up1Json.report?.id,
      "Duplicate upload accurately detected and flagged with duplicateOfReportId"
    );

    // C3. Valid Image Upload & OCR Extraction (using existing synthetic report2.jfif)
    const sampleImgPath = path.join(UPLOAD_DIR, "cmxfpeb8m000nisue9c6f3p7x.jfif");
    if (fs.existsSync(sampleImgPath)) {
      const imgBuf = fs.readFileSync(sampleImgPath);
      const fdImg = new FormData();
      fdImg.append("file", new Blob([imgBuf], { type: "image/jpeg" }), "demo_ocr_report.jpg");
      fdImg.append("title", "DEMO DATA OCR Image Report");
      fdImg.append("reportType", "Blood Test");
      fdImg.append("reportDate", "2026-02-01T10:00:00.000Z");
      const imgRes = await fetch(`${BASE_URL}/medical/reports/upload`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenA}` },
        body: fdImg,
      });
      const imgJson = await imgRes.json();
      if (imgJson.report?.id) {
        createdFiles.push(
          path.join(UPLOAD_DIR, `${imgJson.report.id}.jpg`),
          path.join(UPLOAD_DIR, `${imgJson.report.id}_analysis.json`)
        );
      }
      const ocrMeasurements = imgJson.analysis?.extractedFacts?.measurements || [];
      const ocrWbc = ocrMeasurements.find((m) => m.parameter.includes("WBC"));
      assert(
        imgRes.status === 201 &&
          imgJson.analysis?.extraction?.method === "tesseract_ocr" &&
          ocrMeasurements.length >= 4 &&
          ocrWbc?.value === 6800 &&
          ocrWbc?.status === "NORMAL",
        "Image OCR extracted measurements and normalized thousand-scale WBC (6.8 10^3/uL -> 6800 /cumm NORMAL)"
      );
    }

    // C4. Invalid file type
    const fdInvalid = new FormData();
    fdInvalid.append("file", new Blob(["MZ_FAKE_EXE"], { type: "application/x-msdownload" }), "bad.exe");
    const invalidRes = await fetch(`${BASE_URL}/medical/reports/upload`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` },
      body: fdInvalid,
    });
    assert(invalidRes.status === 400, "Invalid file (.exe) rejected with 400 Bad Request");

    // C5. Empty 0-byte file
    const fdEmpty = new FormData();
    fdEmpty.append("file", new Blob([], { type: "application/pdf" }), "empty.pdf");
    const emptyFileRes = await fetch(`${BASE_URL}/medical/reports/upload`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` },
      body: fdEmpty,
    });
    assert(emptyFileRes.status === 400, "Empty 0-byte PDF file rejected with 400 Bad Request");

    // C6. Unreadable document (corrupt PDF + blank image)
    const fdCorrupt = new FormData();
    fdCorrupt.append("file", new Blob(["NOT_A_VALID_PDF_STREAM_12345"], { type: "application/pdf" }), "corrupt.pdf");
    fdCorrupt.append("title", "Corrupt Unreadable PDF");
    const corruptRes = await fetch(`${BASE_URL}/medical/reports/upload`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` },
      body: fdCorrupt,
    });
    const corruptJson = await corruptRes.json();
    if (corruptJson.report?.id) {
      createdFiles.push(
        path.join(UPLOAD_DIR, `${corruptJson.report.id}.pdf`),
        path.join(UPLOAD_DIR, `${corruptJson.report.id}_analysis.json`)
      );
    }
    assert(
      corruptRes.status === 201 &&
        corruptJson.analysis?.extraction?.hasReadableText === false &&
        corruptJson.analysis?.extractedFacts?.totalExtracted === 0 &&
        corruptJson.analysis?.status === "PARTIAL_EXTRACTION",
      "Unreadable/corrupt PDF handled safely with 0 fabricated measurements and PARTIAL_EXTRACTION"
    );

    const fdBlankImg = new FormData();
    fdBlankImg.append("file", new Blob([BLANK_1X1_PNG], { type: "image/png" }), "blank.png");
    fdBlankImg.append("title", "Blank Unreadable Image");
    const blankImgRes = await fetch(`${BASE_URL}/medical/reports/upload`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` },
      body: fdBlankImg,
    });
    const blankImgJson = await blankImgRes.json();
    if (blankImgJson.report?.id) {
      createdFiles.push(
        path.join(UPLOAD_DIR, `${blankImgJson.report.id}.png`),
        path.join(UPLOAD_DIR, `${blankImgJson.report.id}_analysis.json`)
      );
    }
    assert(
      blankImgRes.status === 201 &&
        blankImgJson.analysis?.extractedFacts?.totalExtracted === 0,
      "Unreadable blank PNG handled safely with 0 fabricated measurements"
    );

    // C7. Chat "Explain my uploaded lab reports." for Patient A & Patient isolation for Patient B
    const repChatARes = await fetch(`${BASE_URL}/health-ai/chat`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}`, "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Explain my uploaded lab reports." }),
    });
    const repChatAJson = await repChatARes.json();
    assert(
      repChatARes.status === 200 &&
        /Fasting Blood Glucose/i.test(repChatAJson.response) &&
        /112/.test(repChatAJson.response) &&
        /HbA1c/i.test(repChatAJson.response) &&
        repChatAJson.reportsReferenced > 0,
      "Chat retrieves Patient A's actual extracted lab measurements"
    );

    // Patient B tries to access Patient A's report file & analysis -> 403 Forbidden
    const isoAnalysisRes = await fetch(`${BASE_URL}/medical/reports/${up1Json.report.id}/analysis`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    const isoFileRes = await fetch(`${BASE_URL}/medical/reports/${up1Json.report.id}/file`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert(
      isoAnalysisRes.status === 403 && isoFileRes.status === 403,
      "Patient B blocked (403 Forbidden) from accessing Patient A's report analysis and file"
    );

    // Patient B asking chat about uploaded reports must NOT see Patient A's reports
    const repChatBRes = await fetch(`${BASE_URL}/health-ai/chat`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenB}`, "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Explain my uploaded lab reports." }),
    });
    const repChatBJson = await repChatBRes.json();
    assert(
      repChatBRes.status === 200 &&
        !/DEMO DATA Jan 2026/i.test(repChatBJson.response) &&
        /no uploaded lab reports/i.test(repChatBJson.response),
      "Patient privacy enforced in chat: Patient B sees no reports from Patient A"
    );

    // -------------------------------------------------------------------------
    // D & E. SCREENING & LONGITUDINAL TRENDS TESTS (Dated Report 2 + Unit Mismatch)
    // -------------------------------------------------------------------------
    console.log("\n[D & E] 14-Biomarker Screening & Longitudinal Trends Tests");

    // Upload a second dated report for Patient A (2026-03-10) to test chronological trends
    const demoPdf2 = buildSyntheticPdfBuffer([
      "DEMO DATA - FOLLOW-UP LAB REPORT",
      "Report Date: 2026-03-10   Sex: Female",
      "Fasting Blood Sugar: 96 mg/dL (70 - 99)",
      "HbA1c: 5.8 % (< 5.7)",
      "Total Cholesterol: 175 mg/dL (< 200)",
    ]);
    const fd2 = new FormData();
    fd2.append("file", new Blob([demoPdf2], { type: "application/pdf" }), "demo_lab_mar.pdf");
    fd2.append("title", "DEMO DATA Mar 2026 Follow-up");
    fd2.append("reportType", "Blood Test");
    fd2.append("reportDate", "2026-03-10T10:00:00.000Z");

    const up2Res = await fetch(`${BASE_URL}/medical/reports/upload`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` },
      body: fd2,
    });
    const up2Json = await up2Res.json();
    if (up2Json.report?.id) {
      createdFiles.push(
        path.join(UPLOAD_DIR, `${up2Json.report.id}.pdf`),
        path.join(UPLOAD_DIR, `${up2Json.report.id}_analysis.json`)
      );
    }
    assert(up2Res.status === 201, "Second dated report uploaded (2026-03-10)");

    // Run screening engine for Patient A
    const runScreenRes = await fetch(`${BASE_URL}/health-ai/screening/run`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const runScreenJson = await runScreenRes.json();
    assert(runScreenRes.status === 200 && runScreenJson.assessments?.length === 5, "Screening run generates 5 organ panel assessments");

    const cardio = runScreenJson.assessments.find((a) => a.riskType === "CARDIOMETABOLIC");
    const hepatic = runScreenJson.assessments.find((a) => a.riskType === "HEPATIC");
    const hema = runScreenJson.assessments.find((a) => a.riskType === "HEMATOLOGIC");
    assert(
      cardio?.riskLevel === "MODERATE" && cardio?.contributingFactors?.length >= 1,
      "Cardiometabolic panel reflects elevated HbA1c (5.8%) with contributing factors"
    );
    assert(
      hepatic?.riskLevel === "INSUFFICIENT_DATA" && hepatic?.riskScore === null,
      "Unmeasured Hepatic panel displays INSUFFICIENT_DATA with null score"
    );
    assert(
      hema?.riskLevel === "LOW" && hema?.contributingFactors?.length === 0,
      "Hematologic panel is LOW (HbA1c 5.8% did NOT falsely trigger Hemoglobin anemia)"
    );

    // Fetch screening dashboard
    const dashRes = await fetch(`${BASE_URL}/health-ai/screening/dashboard`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const dashJson = await dashRes.json();
    const indicators = dashJson.screening?.indicators || [];
    const testedInds = indicators.filter((i) => i.status !== "UNAVAILABLE");
    const missingInds = indicators.filter((i) => i.status === "UNAVAILABLE");
    assert(
      indicators.length === 14 &&
        testedInds.length === 8 &&
        missingInds.length === 6 &&
        missingInds.every((i) => i.displayStatus === "NOT TESTED" && i.latestValue === null),
      "14 biomarkers tracked: 8 tested accurately, 6 missing remain NOT TESTED without invented values"
    );
    assert(
      dashJson.screening?.latestAssessments?.CARDIOMETABOLIC?.riskLevel === "MODERATE" &&
        Boolean(dashJson.screening?.lastAssessedAt),
      "Dashboard exposes flattened latestAssessments.riskLevel and lastAssessedAt for UI"
    );

    // Fetch longitudinal trends
    const trendsRes = await fetch(`${BASE_URL}/health-ai/screening/trends`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const trendsJson = await trendsRes.json();
    const fbsTrend = (trendsJson.trends || []).find((t) => t.parameter.includes("Fasting Blood Glucose"));
    assert(
      fbsTrend &&
        fbsTrend.isCompatible === true &&
        fbsTrend.trendDirection === "DECREASING" &&
        fbsTrend.delta === -16 &&
        new Date(fbsTrend.history[0].date) <= new Date(fbsTrend.history[fbsTrend.history.length - 1].date),
      "Longitudinal trend orders reports chronologically and calculates Fasting Glucose delta (-16 mg/dL, DECREASING)"
    );

    // Unit-incompatibility checks (unit test on service functions)
    const incompatParsed = extractClinicalMeasurements("Fasting Blood Sugar: 5.4 mmol/L");
    const incompatFbs = incompatParsed.measurements[0];
    assert(
      incompatFbs?.unit === "mmol/L" &&
        incompatFbs?.unitCompatible === false &&
        incompatFbs?.status === "INCOMPATIBLE_UNIT",
      "Incompatible unit (5.4 mmol/L Glucose) preserved and marked INCOMPATIBLE_UNIT instead of false LOW"
    );

    const incompatIndicators = computeHealthIndicators([
      { parameter: "Fasting Blood Glucose (FBS)", value: 5.4, unit: "mmol/L", unitCompatible: false, status: "INCOMPATIBLE_UNIT", date: "2026-02-01" },
    ]);
    const fbsInd = incompatIndicators.indicators.find((i) => i.key === "fasting_glucose");
    assert(fbsInd?.unitCompatible === false && fbsInd?.status === "INCOMPATIBLE_UNIT", "Indicator marks incompatible unit safely");

    const mixedTrends = computeLongitudinalTrends([
      { parameter: "Fasting Blood Glucose (FBS)", value: 112, unit: "mg/dL", status: "ELEVATED", date: "2026-01-15" },
      { parameter: "Fasting Blood Glucose (FBS)", value: 5.4, unit: "mmol/L", status: "INCOMPATIBLE_UNIT", date: "2026-02-15" },
    ]);
    assert(
      mixedTrends[0]?.isCompatible === false &&
        mixedTrends[0]?.comparisonBlocked === true &&
        mixedTrends[0]?.delta === null &&
        mixedTrends[0]?.trendDirection === "INCOMPATIBLE_UNITS",
      "Longitudinal trends block numerical comparison across incompatible units (mg/dL vs mmol/L)"
    );

    // -------------------------------------------------------------------------
    // F. UI STRUCTURE, RESPONSIVENESS & SECURITY STATIC CHECKS
    // -------------------------------------------------------------------------
    console.log("\n[F] UI Structure, 375px Responsiveness & Security Static Checks");

    const haiJsx = fs.readFileSync(
      path.join(__dirname, "../../client/src/components/pages/patient/HealthAiAssistant.jsx"),
      "utf8"
    );
    const haiCss = fs.readFileSync(
      path.join(__dirname, "../../client/src/components/pages/patient/HealthAiAssistant.css"),
      "utf8"
    );

    assert(
      haiJsx.includes("Ask Health AI") &&
        haiJsx.includes("Check My Symptoms") &&
        haiJsx.includes("Understand My Health") &&
        haiJsx.includes("Track My Health"),
      "Redesigned Health AI UI contains all 4 primary actions"
    );
    assert(
      haiJsx.includes("Tell us what symptoms you are experiencing.") &&
        haiJsx.includes("Check Symptoms") &&
        haiJsx.includes("Assessment Urgency") &&
        haiJsx.includes("Important Warning Signs") &&
        haiJsx.includes("Recommended Next Action"),
      "Symptom screener UI includes required prompt, button, and result sections"
    );
    assert(
      haiCss.includes("overflow-x: hidden") &&
        haiCss.includes("@media (max-width: 640px)") &&
        haiCss.includes("overflow-x: auto"),
      "HealthAiAssistant.css includes mobile overflow-x guards and responsive breakpoints"
    );

    // Ensure no API keys or secrets appear in client/src
    const clientSrcDir = path.join(__dirname, "../../client/src");
    const clientFiles = [];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else clientFiles.push(full);
      }
    };
    walk(clientSrcDir);
    const secretLeak = clientFiles.some((f) => {
      const content = fs.readFileSync(f, "utf8");
      return /AIzaSy[0-9A-Za-z_-]{20,}|sk-[A-Za-z0-9]{20,}/.test(content);
    });
    assert(!secretLeak, "No Gemini or OpenAI API keys exposed in client/src");

    console.log("\n=================================================================");
    console.log(`PHASE 8 TEST SUITE COMPLETE: ${passed} Passed, ${failed} Failed`);
    console.log("=================================================================");
    if (failed > 0) process.exitCode = 1;
  } catch (err) {
    console.error("Phase 8 Test Suite crashed:", err);
    process.exitCode = 1;
  } finally {
    // Cleanup temporary test users (cascades to profiles, reports, records, risk assessments)
    for (const uid of createdUserIds) {
      try {
        await prisma.user.delete({ where: { id: uid } });
      } catch {}
    }
    for (const fp of createdFiles) {
      try {
        if (fs.existsSync(fp)) fs.unlinkSync(fp);
      } catch {}
    }
    await prisma.$disconnect();
  }
}

runPhase8Tests();
