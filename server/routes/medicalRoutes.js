const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");

const {
  createMedicalRecord,
  getMyMedicalRecords,
  createMedicalReport,
  getMyMedicalReports,
  uploadReportMiddleware,
  uploadMedicalReport,
  getReportFile,
  getReportAnalysis,
  retryReportAnalysis,
  getMyPrescriptions,
  createPrescription,
  getPatientClinicalSummary,
  getMedicinesList,
} = require("../controllers/medicalController");

router.use(authenticate);

// Patient medical records & timeline
router.post(
  "/records",
  authorizeRoles("PATIENT"),
  createMedicalRecord
);
router.get(
  "/records",
  authorizeRoles("PATIENT"),
  getMyMedicalRecords
);

// Patient report metadata (legacy JSON endpoint)
router.post(
  "/reports",
  authorizeRoles("PATIENT"),
  createMedicalReport
);

// Patient report physical file upload & intelligence extraction
router.post(
  "/reports/upload",
  authorizeRoles("PATIENT"),
  uploadReportMiddleware,
  uploadMedicalReport
);

// Get list of patient reports with analysis summaries
router.get(
  "/reports",
  authorizeRoles("PATIENT"),
  getMyMedicalReports
);

// Secure streaming of report file with role-based checks (patient owner, authorized doctor, admin)
router.get(
  "/reports/:id/file",
  getReportFile
);

// Retrieve detailed report analysis & AI explanation
router.get(
  "/reports/:id/analysis",
  getReportAnalysis
);

// Re-run report intelligence analysis
router.post(
  "/reports/:id/retry",
  authorizeRoles("PATIENT"),
  retryReportAnalysis
);

// Prescriptions: patients view; doctors create
router.get(
  "/prescriptions",
  authorizeRoles("PATIENT"),
  getMyPrescriptions
);
router.post(
  "/prescriptions",
  authorizeRoles("DOCTOR"),
  createPrescription
);

// Doctor views patient clinical history, vitals, and reports
router.get(
  "/patient/:patientId/summary",
  authorizeRoles("DOCTOR"),
  getPatientClinicalSummary
);

// Medicines catalog for prescribing and cost lookup
router.get(
  "/medicines",
  getMedicinesList
);

module.exports = router;
