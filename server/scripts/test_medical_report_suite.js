const fs = require("fs");
const path = require("path");
const jwt = require("jsonwebtoken");
const { prisma } = require("../config/prisma");
const {
  extractTextFromDocument,
  extractClinicalMeasurements,
  generateReportExplanation,
} = require("../services/reportIntelligenceService");

const JWT_SECRET = process.env.JWT_SECRET || "healthconnect_super_secret_change_this";

async function runTestSuite() {
  console.log("==========================================================");
  console.log("HEALTHCONNECT AI - MEDICAL REPORT INTELLIGENCE TEST SUITE");
  console.log("==========================================================");

  let passed = 0;
  let failed = 0;

  function assert(condition, testName, details = "") {
    if (condition) {
      console.log(`✅ [PASS] ${testName}`);
      passed++;
    } else {
      console.error(`❌ [FAIL] ${testName}: ${details}`);
      failed++;
    }
  }

  try {
    // 1. Fetch test users from database
    const patientUser = await prisma.user.findFirst({
      where: { role: "PATIENT" },
      include: { patientProfile: true },
    });
    const doctorUser = await prisma.user.findFirst({
      where: { role: "DOCTOR" },
      include: { doctorProfile: true },
    });

    assert(Boolean(patientUser && patientUser.patientProfile), "Patient profile exists in database");
    assert(Boolean(doctorUser && doctorUser.doctorProfile), "Doctor profile exists in database");

    if (!patientUser || !doctorUser) {
      console.error("Cannot proceed without test patient and doctor.");
      return;
    }

    // 2. Generate valid JWT tokens
    const patientToken = jwt.sign(
      { userId: patientUser.id, role: patientUser.role, email: patientUser.email },
      JWT_SECRET,
      { expiresIn: "1h" }
    );
    const doctorToken = jwt.sign(
      { userId: doctorUser.id, role: doctorUser.role, email: doctorUser.email },
      JWT_SECRET,
      { expiresIn: "1h" }
    );

    assert(Boolean(patientToken), "Generated patient JWT auth token");
    assert(Boolean(doctorToken), "Generated doctor JWT auth token");

    // 3. Test Clinical Lab Parameter Extraction & Status Classification
    const sampleOcrText = `
    METROPOLIS CLINICAL LABORATORIES
    Patient: Ramesh Kumar  Age: 46 Y / Male
    Ref By: Dr. Rahul Sharma   Date: 21-Oct-2026
    ----------------------------------------------------------
    INVESTIGATION              RESULT    UNITS      REFERENCE
    ----------------------------------------------------------
    Hemoglobin                 11.2      g/dL       13.0 - 17.0
    Total Leucocyte Count      12,400    /cumm      4,000 - 11,000
    Platelet Count             142,000   /cumm      150,000 - 450,000
    Fasting Blood Sugar        135       mg/dL      70 - 99
    Serum Creatinine           1.6       mg/dL      0.7 - 1.3
    Total Cholesterol          245       mg/dL      < 200
    Serum Triglycerides        195       mg/dL      < 150
    TSH                        5.8       uIU/mL     0.4 - 4.5
    Serum Calcium              9.4       mg/dL      8.5 - 10.5
    ----------------------------------------------------------
    `;

    const extracted = extractClinicalMeasurements(sampleOcrText);
    assert(extracted.totalExtracted >= 8, `Extracted ${extracted.totalExtracted} clinical measurements`);

    const hb = extracted.measurements.find((m) => m.parameter === "Hemoglobin");
    assert(hb && hb.value === 11.2 && hb.status === "LOW", "Hemoglobin extracted as 11.2 g/dL flagged LOW");

    const wbc = extracted.measurements.find((m) => m.parameter.includes("WBC"));
    assert(wbc && wbc.value === 12400 && wbc.status === "ELEVATED", "WBC extracted as 12400 /cumm flagged ELEVATED");

    const ca = extracted.measurements.find((m) => m.parameter === "Serum Calcium");
    assert(ca && ca.value === 9.4 && ca.status === "NORMAL", "Calcium extracted as 9.4 mg/dL flagged NORMAL");

    // 4. Test Plain-Language AI / Deterministic Explanation Generation
    const explanation = await generateReportExplanation(extracted, "Comprehensive Pathology Panel");
    assert(typeof explanation.summary === "string" && explanation.summary.length > 50, "Generated structured medical explanation");
    assert(Boolean(explanation.disclaimer && explanation.disclaimer.includes("decision support")), "Mandatory medical disclaimer present in explanation");
    assert(Boolean(explanation.notice), "Transparency notice about AI/Clinical engine present");

    // 5. Test Live HTTP API Endpoints against running local server (port 5000)
    const baseUrl = "http://localhost:5000";

    // 5a. Test Health Check
    const healthRes = await fetch(`${baseUrl}/api/health`);
    const healthData = await healthRes.json();
    assert(healthData.success === true, "Backend server health endpoint responding");

    // 5b. Test Upload Medical Report via Native FormData with real valid PDF
    const validPdfPath = path.join(__dirname, "../uploads/reports/cmv9ncq4b0000kwueqra7eqkk.pdf");
    const validPdfBuffer = fs.readFileSync(validPdfPath);

    const formData = new FormData();
    const fileBlob = new Blob([validPdfBuffer], { type: "application/pdf" });
    formData.append("file", fileBlob, "blood_chemistry_panel.pdf");
    formData.append("title", "Comprehensive Blood Chemistry Panel");
    formData.append("reportType", "Blood Test");

    const uploadRes = await fetch(`${baseUrl}/api/medical/reports/upload`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${patientToken}`,
      },
      body: formData,
    });

    const uploadData = await uploadRes.json();
    assert(uploadRes.status === 201 && uploadData.success === true, "Patient successfully uploaded report file via multipart POST");
    assert(Boolean(uploadData.report?.id), `Report created with ID: ${uploadData.report?.id}`);
    assert(Boolean(uploadData.timelineRecordId), "Automated health timeline checkpoint created");
    assert(uploadData.analysis?.extractedFacts?.totalExtracted >= 1, "Extracted verified lab measurements during upload");

    const createdReportId = uploadData.report?.id;

    // 5c. Test File Type Validation (Reject invalid formats like .exe or .txt)
    const invalidForm = new FormData();
    const exeBlob = new Blob(["MZ...fake executable content"], { type: "application/x-msdownload" });
    invalidForm.append("file", exeBlob, "malicious_script.exe");
    invalidForm.append("title", "Fake Report");

    const invalidRes = await fetch(`${baseUrl}/api/medical/reports/upload`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${patientToken}`,
      },
      body: invalidForm,
    });
    const invalidData = await invalidRes.json();
    assert(invalidRes.status === 400 && invalidData.success === false, "Unsupported file format (.exe) strictly rejected with 400 Bad Request");

    // 5d. Test Patient Report Listing with Analysis Summary
    const listRes = await fetch(`${baseUrl}/api/medical/reports`, {
      headers: { Authorization: `Bearer ${patientToken}` },
    });
    const listData = await listRes.json();
    assert(listData.success === true && Array.isArray(listData.reports), "Patient retrieved report history with analysis summaries");
    const foundReport = listData.reports.find((r) => r.id === createdReportId);
    assert(Boolean(foundReport), "Uploaded report exists in patient's report history list");
    assert(Boolean(foundReport?.analysisSummary), "Report summary badge data attached to report");

    // 5e. Test Patient Ownership: Retrieve Analysis
    const analysisRes = await fetch(`${baseUrl}/api/medical/reports/${createdReportId}/analysis`, {
      headers: { Authorization: `Bearer ${patientToken}` },
    });
    const analysisJson = await analysisRes.json();
    assert(analysisJson.success === true && analysisJson.analysis, "Patient can view their own report analysis");
    assert(analysisJson.analysis.extractedFacts.totalExtracted >= 1, "Analysis contains extracted clinical facts");
    assert(Boolean(analysisJson.analysis.aiInterpretation.summary), "Analysis contains plain-language explanation");

    // 5f. Test Retry Report Analysis
    const retryRes = await fetch(`${baseUrl}/api/medical/reports/${createdReportId}/retry`, {
      method: "POST",
      headers: { Authorization: `Bearer ${patientToken}` },
    });
    const retryJson = await retryRes.json();
    assert(retryJson.success === true && retryJson.analysis, "Patient can re-run/retry report analysis");

    // 5g. Test Doctor Role-Based Access: Unauthorized Doctor check
    // Create an unlinked second patient to test unauthorized access
    const secondPatient = await prisma.patientProfile.findFirst({
      where: { id: { not: patientUser.patientProfile.id } },
    });

    if (secondPatient) {
      // Find a report belonging to secondPatient
      const otherReport = await prisma.medicalReport.findFirst({
        where: { patientId: secondPatient.id },
      });
      if (otherReport) {
        // Ensure doctor has no appointment with secondPatient
        await prisma.appointment.deleteMany({
          where: { doctorId: doctorUser.doctorProfile.id, patientId: secondPatient.id },
        });
        await prisma.consent.deleteMany({
          where: { patientId: secondPatient.id },
        });

        const unauthRes = await fetch(`${baseUrl}/api/medical/reports/${otherReport.id}/analysis`, {
          headers: { Authorization: `Bearer ${doctorToken}` },
        });
        assert(unauthRes.status === 403, "Doctor without appointment or consent is rejected with 403 Forbidden");
      } else {
        console.log("ℹ️ No reports for second patient; skipped unauth doctor test");
      }
    }

    // 5h. Test Authorized Doctor Access (Ensure appointment exists with patient)
    let testAppt = await prisma.appointment.findFirst({
      where: { doctorId: doctorUser.doctorProfile.id, patientId: patientUser.patientProfile.id },
    });
    if (!testAppt) {
      testAppt = await prisma.appointment.create({
        data: {
          doctorId: doctorUser.doctorProfile.id,
          patientId: patientUser.patientProfile.id,
          appointmentAt: new Date(Date.now() + 86400000),
          reason: "Consultation on test blood report",
          status: "CONFIRMED",
        },
      });
    }

    const authDoctorRes = await fetch(`${baseUrl}/api/medical/reports/${createdReportId}/analysis`, {
      headers: { Authorization: `Bearer ${doctorToken}` },
    });
    const authDoctorData = await authDoctorRes.json();
    assert(authDoctorRes.status === 200 && authDoctorData.success === true, "Authorized doctor can view patient report analysis");

    // 5i. Test Secure Streaming of Report File for Authorized Doctor
    const fileStreamRes = await fetch(`${baseUrl}/api/medical/reports/${createdReportId}/file`, {
      headers: { Authorization: `Bearer ${doctorToken}` },
    });
    assert(fileStreamRes.status === 200, "Authorized doctor can securely stream physical report document");

    // 5j. Test Doctor Patient Clinical Summary Endpoint
    const summaryRes = await fetch(`${baseUrl}/api/medical/patient/${patientUser.patientProfile.id}/summary`, {
      headers: { Authorization: `Bearer ${doctorToken}` },
    });
    const summaryData = await summaryRes.json();
    assert(summaryData.success === true && Array.isArray(summaryData.patient?.medicalReports), "Doctor clinical summary retrieves patient reports with analysis summaries");

    console.log("==========================================================");
    console.log(`TEST SUITE COMPLETE: ${passed} Passed, ${failed} Failed`);
    console.log("==========================================================");
  } catch (err) {
    console.error("Test Suite execution exception:", err);
  } finally {
    await prisma.$disconnect();
  }
}

runTestSuite();
