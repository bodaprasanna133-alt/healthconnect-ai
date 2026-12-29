const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");

const {
  getAiStatus,
  chatHealthcareAssistant,
  screenSymptoms,
  getRiskHistory,
  getMyMedicalReports,
  getScreeningDashboard,
  runPatientScreening,
  getScreeningTrends,
  getDoctorPatientScreening,
  getEmergencyGuidance,
  synthesizeSpeech,
} = require("../controllers/healthAiController");

router.use(authenticate);

// Doctor & Admin Access to patient clinical screening (requires consent or appointment authorization handled in controller)
router.get(
  "/patient/:patientId/screening",
  authorizeRoles("DOCTOR", "SYSTEM_ADMIN"),
  getDoctorPatientScreening
);

// Patient-only Routes
router.get("/status", authorizeRoles("PATIENT"), getAiStatus);
router.post("/chat", authorizeRoles("PATIENT"), chatHealthcareAssistant);
router.post("/symptom-screening", authorizeRoles("PATIENT"), screenSymptoms);
router.get("/risk-history", authorizeRoles("PATIENT"), getRiskHistory);
router.get("/my-reports", authorizeRoles("PATIENT"), getMyMedicalReports);

// AI Health Screening & Risk Assessment
router.get("/screening/dashboard", authorizeRoles("PATIENT"), getScreeningDashboard);
router.post("/screening/run", authorizeRoles("PATIENT"), runPatientScreening);
router.get("/screening/trends", authorizeRoles("PATIENT"), getScreeningTrends);

router.post("/emergency-guidance", authorizeRoles("PATIENT"), getEmergencyGuidance);
router.post("/tts", authorizeRoles("PATIENT"), synthesizeSpeech);

module.exports = router;
