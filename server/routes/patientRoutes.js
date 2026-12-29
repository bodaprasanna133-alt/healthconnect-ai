const express = require("express");

const {
  getPatientProfile,
  updatePatientProfile,
  uploadPatientPhoto,
  removePatientPhoto,
  sendPatientPhoneOtp,
  verifyPatientPhoneOtp,
} = require("../controllers/patientController");

const authenticate = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");
const { uploadProfilePhoto } = require("../middleware/profileUploadMiddleware");

const router = express.Router();

router.get(
  "/profile",
  authenticate,
  authorizeRoles("PATIENT"),
  getPatientProfile
);

router.patch(
  "/profile",
  authenticate,
  authorizeRoles("PATIENT"),
  updatePatientProfile
);

router.post(
  "/profile/photo",
  authenticate,
  authorizeRoles("PATIENT"),
  uploadProfilePhoto.single("photo"),
  uploadPatientPhoto
);

router.delete(
  "/profile/photo",
  authenticate,
  authorizeRoles("PATIENT"),
  removePatientPhoto
);

router.post(
  "/phone/send-otp",
  authenticate,
  authorizeRoles("PATIENT"),
  sendPatientPhoneOtp
);

router.post(
  "/phone/verify-otp",
  authenticate,
  authorizeRoles("PATIENT"),
  verifyPatientPhoneOtp
);

module.exports = router;