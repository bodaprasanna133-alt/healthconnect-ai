const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");

const {
  getAvailableAmbulances,
  bookAmbulance,
  getMyAmbulanceTrips,
  getTripById,
  updateTripStatus,
  updateTripLocation,
  getDriverActiveTrip,
  getHospitalAmbulances,
  getDriverProfile,
  updateDriverProfile,
  toggleDriverAvailability,
  acknowledgeTripCancellation,
} = require("../controllers/ambulanceController");

// Public / Authenticated ambulance directory
router.get("/available", authenticate, getAvailableAmbulances);
router.get("/", authenticate, getAvailableAmbulances);

// Hospital admin fleet overview
router.get(
  "/hospital",
  authenticate,
  authorizeRoles("HOSPITAL_ADMIN"),
  getHospitalAmbulances
);

// Driver active trip lookup
router.get(
  "/driver/active-trip",
  authenticate,
  authorizeRoles("AMBULANCE_DRIVER"),
  getDriverActiveTrip
);

router.get(
  "/driver/profile",
  authenticate,
  authorizeRoles("AMBULANCE_DRIVER"),
  getDriverProfile
);

router.patch(
  "/driver/profile",
  authenticate,
  authorizeRoles("AMBULANCE_DRIVER"),
  updateDriverProfile
);

router.patch(
  "/driver/availability",
  authenticate,
  authorizeRoles("AMBULANCE_DRIVER"),
  toggleDriverAvailability
);

// Patient booking and history
router.post(
  "/book",
  authenticate,
  authorizeRoles("PATIENT"),
  bookAmbulance
);

router.get(
  "/my",
  authenticate,
  authorizeRoles("PATIENT"),
  getMyAmbulanceTrips
);

router.get(
  "/my-trips",
  authenticate,
  authorizeRoles("PATIENT"),
  getMyAmbulanceTrips
);

// Specific trip lookup
router.get(
  "/trips/:id",
  authenticate,
  authorizeRoles("PATIENT", "AMBULANCE_DRIVER", "SYSTEM_ADMIN", "HOSPITAL_ADMIN"),
  getTripById
);

// Driver / Admin status and location updates
router.patch(
  "/trips/:id/status",
  authenticate,
  authorizeRoles("AMBULANCE_DRIVER", "HOSPITAL_ADMIN", "SYSTEM_ADMIN"),
  updateTripStatus
);

router.post(
  "/trips/:id/location",
  authenticate,
  authorizeRoles("AMBULANCE_DRIVER", "SYSTEM_ADMIN"),
  updateTripLocation
);

router.patch(
  "/trips/:id/location",
  authenticate,
  authorizeRoles("AMBULANCE_DRIVER", "SYSTEM_ADMIN"),
  updateTripLocation
);

router.post(
  "/trips/:id/acknowledge-cancellation",
  authenticate,
  authorizeRoles("AMBULANCE_DRIVER"),
  acknowledgeTripCancellation
);

module.exports = router;
