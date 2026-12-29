const express = require("express");

const {
  createHomeVisit,
  getMyHomeVisits,
  getDoctorHomeVisits,
  updateHomeVisitStatus,
} = require("../controllers/homeVisitController");

const authenticate = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");

const router = express.Router();

router.post(
  "/",
  authenticate,
  authorizeRoles("PATIENT"),
  createHomeVisit
);

router.get(
  "/my",
  authenticate,
  authorizeRoles("PATIENT"),
  getMyHomeVisits
);

router.get(
  "/doctor",
  authenticate,
  authorizeRoles("DOCTOR"),
  getDoctorHomeVisits
);

router.patch(
  "/:id/status",
  authenticate,
  authorizeRoles("DOCTOR"),
  updateHomeVisitStatus
);

module.exports = router;