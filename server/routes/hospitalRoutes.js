const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");

const {
  getHospitals,
  getHospitalById,
  getHospitalAdminOverview,
  updateHospitalAdminProfile,
  addHospitalAmbulance,
  updateHospitalAmbulance,
  createTriageAssessment,
  getTriageAssessments,
  getHospitalBeds,
  createHospitalBed,
  updateHospitalBed,
  searchDoctorsForHospital,
  addHospitalStaff,
  removeHospitalStaff,
  reviewDoctorAffiliation,
  searchPatientsForHospital,
  admitPatientToBed,
  transferPatientBed,
  dischargePatientFromBed,
  getHospitalDrivers,
  reviewHospitalDriver,
  assignDriverToAmbulance,
  submitBedInventoryForApproval,
  reviewHospitalBedInventory,
  getHospitalCapacity,
  getSystemBedInventories,
} = require("../controllers/hospitalController");

router.get("/admin/overview", authenticate, authorizeRoles("HOSPITAL_ADMIN"), getHospitalAdminOverview);
router.patch("/admin/profile", authenticate, authorizeRoles("HOSPITAL_ADMIN"), updateHospitalAdminProfile);
router.post("/admin/ambulances", authenticate, authorizeRoles("HOSPITAL_ADMIN"), addHospitalAmbulance);
router.patch("/admin/ambulances/:ambulanceId", authenticate, authorizeRoles("HOSPITAL_ADMIN"), updateHospitalAmbulance);
router.post("/admin/emergencies/:emergencyId/triage-assessment", authenticate, authorizeRoles("HOSPITAL_ADMIN"), createTriageAssessment);
router.get("/admin/emergencies/:emergencyId/triage-assessments", authenticate, authorizeRoles("HOSPITAL_ADMIN"), getTriageAssessments);
router.get("/admin/beds", authenticate, authorizeRoles("HOSPITAL_ADMIN"), getHospitalBeds);
router.post("/admin/beds", authenticate, authorizeRoles("HOSPITAL_ADMIN"), createHospitalBed);
router.patch("/admin/beds/:bedId", authenticate, authorizeRoles("HOSPITAL_ADMIN"), updateHospitalBed);
router.get("/admin/doctors/search", authenticate, authorizeRoles("HOSPITAL_ADMIN"), searchDoctorsForHospital);
router.post("/admin/staff", authenticate, authorizeRoles("HOSPITAL_ADMIN"), addHospitalStaff);
router.delete("/admin/staff/:doctorId", authenticate, authorizeRoles("HOSPITAL_ADMIN"), removeHospitalStaff);
router.patch("/admin/affiliations/:affiliationId/review", authenticate, authorizeRoles("HOSPITAL_ADMIN"), reviewDoctorAffiliation);
router.get("/admin/patients/search", authenticate, authorizeRoles("HOSPITAL_ADMIN"), searchPatientsForHospital);
router.post("/admin/beds/:bedId/admit", authenticate, authorizeRoles("HOSPITAL_ADMIN"), admitPatientToBed);
router.post("/admin/beds/:bedId/transfer", authenticate, authorizeRoles("HOSPITAL_ADMIN"), transferPatientBed);
router.post("/admin/beds/:bedId/discharge", authenticate, authorizeRoles("HOSPITAL_ADMIN"), dischargePatientFromBed);
router.get("/admin/drivers", authenticate, authorizeRoles("HOSPITAL_ADMIN"), getHospitalDrivers);
router.patch("/admin/drivers/:driverId/review", authenticate, authorizeRoles("HOSPITAL_ADMIN"), reviewHospitalDriver);
router.patch("/admin/ambulances/:ambulanceId/assign-driver", authenticate, authorizeRoles("HOSPITAL_ADMIN"), assignDriverToAmbulance);
router.post("/admin/beds/submit-approval", authenticate, authorizeRoles("HOSPITAL_ADMIN"), submitBedInventoryForApproval);
router.get("/system/bed-inventories", authenticate, authorizeRoles("SYSTEM_ADMIN"), getSystemBedInventories);
router.patch("/system/hospitals/:hospitalId/bed-inventory/review", authenticate, authorizeRoles("SYSTEM_ADMIN"), reviewHospitalBedInventory);

router.get("/", getHospitals);
router.get("/:id/capacity", getHospitalCapacity);
router.get("/:id", getHospitalById);

module.exports = router;