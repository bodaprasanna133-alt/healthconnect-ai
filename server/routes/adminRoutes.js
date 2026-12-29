
const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");

const {
  getDashboardStats,
  getDoctorsForReview,
  updateDoctorVerification,
  getHospitalsForReview,
  updateHospitalVerification,
  createHospitalScheme,
  getAuditLogs,
} = require("../controllers/adminController");

router.use(authenticate);
router.use(authorizeRoles("SYSTEM_ADMIN"));

router.get("/dashboard", getDashboardStats);

router.get("/doctors", getDoctorsForReview);
router.patch("/doctors/:id/verification", updateDoctorVerification);

router.get("/hospitals", getHospitalsForReview);
router.patch("/hospitals/:id/verification", updateHospitalVerification);

router.post("/hospital-schemes", createHospitalScheme);

router.get("/audit-logs", getAuditLogs);

module.exports = router;
