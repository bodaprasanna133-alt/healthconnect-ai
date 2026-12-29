const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");

const {
  createEmergencyRequest,
  getMyEmergencyRequests,
  selectEmergencyHospital,
  cancelEmergencyRequest,
  getEmergencyRequestById,
  updateEmergencyTriage,
  getHospitalEmergencyRequests,
  acceptEmergencyRequest,
  rejectEmergencyRequest,
  assignHospitalAmbulance,
  getEmergencyBedDiscovery,
  confirmEmergencyAdmission,
} = require("../controllers/emergencyController");
const { bookAmbulance } = require("../controllers/ambulanceController");

// Patient creates an emergency request
router.post(
  "/",
  authenticate,
  authorizeRoles("PATIENT"),
  createEmergencyRequest
);

// Patient gets own emergency requests
router.get(
  "/my",
  authenticate,
  authorizeRoles("PATIENT"),
  getMyEmergencyRequests
);

router.get(
  "/bed-discovery",
  authenticate,
  authorizeRoles("PATIENT"),
  getEmergencyBedDiscovery
);

// Hospital admin gets emergencies for their hospital (+ unassigned)
router.get(
  "/hospital",
  authenticate,
  authorizeRoles("HOSPITAL_ADMIN"),
  getHospitalEmergencyRequests
);

// Patient cancels an emergency request (lifecycle enforced)
router.patch(
  "/:id/cancel",
  authenticate,
  authorizeRoles("PATIENT"),
  cancelEmergencyRequest
);

// Hospital admin accepts an emergency request
router.patch(
  "/:id/accept",
  authenticate,
  authorizeRoles("HOSPITAL_ADMIN"),
  acceptEmergencyRequest
);

// Hospital admin rejects an emergency request
router.patch(
  "/:id/reject",
  authenticate,
  authorizeRoles("HOSPITAL_ADMIN"),
  rejectEmergencyRequest
);

// Hospital admin assigns hospital ambulance to an emergency request
router.post(
  "/:id/assign-ambulance",
  authenticate,
  authorizeRoles("HOSPITAL_ADMIN"),
  assignHospitalAmbulance
);

// Patient selects hospital / requests emergency bed
router.patch(
  "/:id/hospital",
  authenticate,
  authorizeRoles("PATIENT"),
  selectEmergencyHospital
);

router.post(
  "/:id/request-bed",
  authenticate,
  authorizeRoles("PATIENT"),
  selectEmergencyHospital
);

// Patient direct ambulance booking fallback
router.post(
  "/:id/ambulance",
  authenticate,
  authorizeRoles("PATIENT"),
  bookAmbulance
);

router.patch(
  "/:id/triage",
  authenticate,
  authorizeRoles("HOSPITAL_ADMIN"),
  updateEmergencyTriage
);

// Get single emergency request details (PATIENT, HOSPITAL_ADMIN, AMBULANCE_DRIVER, SYSTEM_ADMIN)
router.get(
  "/:id",
  authenticate,
  authorizeRoles("PATIENT", "HOSPITAL_ADMIN", "AMBULANCE_DRIVER", "SYSTEM_ADMIN"),
  getEmergencyRequestById
);

router.post(
  "/:id/confirm-admission",
  authenticate,
  authorizeRoles("HOSPITAL_ADMIN"),
  confirmEmergencyAdmission
);

module.exports = router;
