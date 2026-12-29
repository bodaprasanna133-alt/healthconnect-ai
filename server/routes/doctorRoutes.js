const express = require("express");

const {
  createDoctorProfile,
  getDoctors,
  getDoctorById,
  getMyDoctorProfile,
  updateMyDoctorProfile,
  uploadDoctorPhoto,
  removeDoctorPhoto,
  getDoctorDashboardStats,
  setActiveHospital,
  requestHospitalAffiliation,
  seedClinicDemoData,
  getMyAdmittedPatients,
} = require("../controllers/doctorController");

const authenticate = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");
const { uploadProfilePhoto } = require("../middleware/profileUploadMiddleware");

const router = express.Router();

// Doctor dashboard metrics
router.get(
  "/dashboard/stats",
  authenticate,
  authorizeRoles("DOCTOR"),
  getDoctorDashboardStats
);

// Doctor seeds demo clinical queue
router.post(
  "/seed-demo-data",
  authenticate,
  authorizeRoles("DOCTOR"),
  seedClinicDemoData
);

// Doctor switches active verified hospital affiliation
router.patch(
  "/active-hospital",
  authenticate,
  authorizeRoles("DOCTOR"),
  setActiveHospital
);

// Doctor requests hospital affiliation (creates PENDING record)
router.post(
  "/affiliations/request",
  authenticate,
  authorizeRoles("DOCTOR"),
  requestHospitalAffiliation
);

router.get(
  "/me/admitted-patients",
  authenticate,
  authorizeRoles("DOCTOR"),
  getMyAdmittedPatients
);

// Doctor views own profile
router.get(
  "/profile/me",
  authenticate,
  authorizeRoles("DOCTOR"),
  getMyDoctorProfile
);

// Doctor updates own profile
router.patch(
  "/profile/me",
  authenticate,
  authorizeRoles("DOCTOR"),
  updateMyDoctorProfile
);

router.put(
  "/profile/me",
  authenticate,
  authorizeRoles("DOCTOR"),
  updateMyDoctorProfile
);

router.post(
  "/profile/photo",
  authenticate,
  authorizeRoles("DOCTOR"),
  uploadProfilePhoto.single("photo"),
  uploadDoctorPhoto
);

router.delete(
  "/profile/photo",
  authenticate,
  authorizeRoles("DOCTOR"),
  removeDoctorPhoto
);

// Doctor creates own profile
router.post(
  "/profile",
  authenticate,
  authorizeRoles("DOCTOR"),
  createDoctorProfile
);

// Patient/other authenticated users can find doctors
router.get(
  "/",
  authenticate,
  getDoctors
);

// Doctor details
router.get(
  "/:id",
  authenticate,
  getDoctorById
);

module.exports = router;