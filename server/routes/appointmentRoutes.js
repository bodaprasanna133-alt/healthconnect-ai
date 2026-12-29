const express = require("express");

const {
  createAppointment,
  getMyAppointments,
  getDoctorAppointments,
  getAppointmentById,
  updateAppointmentStatus,
  cancelAppointment,
  sendCompletionOtp,
  verifyCompletionOtp,
} = require("../controllers/appointmentController");

const authenticate = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");

const router = express.Router();

router.post(
  "/",
  authenticate,
  authorizeRoles("PATIENT", "DOCTOR"),
  createAppointment
);

router.get(
  "/my",
  authenticate,
  authorizeRoles("PATIENT"),
  getMyAppointments
);

router.get(
  "/doctor",
  authenticate,
  authorizeRoles("DOCTOR"),
  getDoctorAppointments
);

router.get(
  "/:id",
  authenticate,
  authorizeRoles("PATIENT", "DOCTOR", "SYSTEM_ADMIN"),
  getAppointmentById
);

router.patch(
  "/:id/cancel",
  authenticate,
  authorizeRoles("PATIENT"),
  cancelAppointment
);

router.patch(
  "/:id/status",
  authenticate,
  authorizeRoles("DOCTOR"),
  updateAppointmentStatus
);

router.post(
  "/:id/completion-otp/send",
  authenticate,
  authorizeRoles("DOCTOR", "PATIENT"),
  sendCompletionOtp
);

router.post(
  "/:id/completion-otp/verify",
  authenticate,
  authorizeRoles("DOCTOR"),
  verifyCompletionOtp
);

module.exports = router;