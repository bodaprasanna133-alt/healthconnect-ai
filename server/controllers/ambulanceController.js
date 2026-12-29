const { prisma } = require("../config/prisma");
const {
  emitTripLocationUpdate,
  emitTripStatusUpdate,
} = require("../config/socket");

/**
 * GET /api/ambulances or /api/ambulances/available
 * Retrieves all available ambulances (or filtered by hospital/type).
 */
const getAvailableAmbulances = async (req, res) => {
  try {
    const { hospitalId, type, status } = req.query;

    const where = {};

    if (status) {
      where.status = status;
    } else {
      where.status = "AVAILABLE";
    }

    if (hospitalId) {
      where.hospitalId = hospitalId;
    }

    if (type) {
      where.ambulanceType = {
        contains: type,
        mode: "insensitive",
      };
    }

    const ambulances = await prisma.ambulance.findMany({
      where,
      include: {
        hospital: {
          select: {
            id: true,
            name: true,
            phone: true,
            address: true,
            city: true,
            emergencyAvailable: true,
          },
        },
        driver: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                phone: true,
                email: true,
              },
            },
          },
        },
      },
      orderBy: [
        { status: "asc" },
        { vehicleNo: "asc" },
      ],
    });

    return res.json({
      success: true,
      count: ambulances.length,
      ambulances,
    });
  } catch (error) {
    console.error("Get ambulances error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to fetch ambulances",
      error: error.message,
    });
  }
};

/**
 * POST /api/ambulances/book or POST /api/emergencies/:id/ambulance
 * Books an ambulance for an emergency request.
 * Enforces patient ownership and prevents double-booking.
 */
const bookAmbulance = async (req, res) => {
  try {
    const emergencyRequestId = req.params.id || req.body.emergencyRequestId;
    const { ambulanceId } = req.body;

    if (!emergencyRequestId) {
      return res.status(400).json({
        success: false,
        message: "Emergency request ID is required",
      });
    }

    // Identify patient
    const patient = await prisma.patientProfile.findUnique({
      where: { userId: req.user.userId },
    });

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found",
      });
    }

    // Verify emergency request exists and belongs to patient
    const emergency = await prisma.emergencyRequest.findFirst({
      where: {
        id: emergencyRequestId,
        patientId: patient.id,
      },
    });

    if (!emergency) {
      return res.status(404).json({
        success: false,
        message: "Emergency request not found or does not belong to you",
      });
    }

    // Check if an ambulance is already booked for this emergency
    const existingTrip = await prisma.ambulanceTrip.findUnique({
      where: { emergencyRequestId: emergency.id },
      include: {
        ambulance: {
          include: {
            hospital: {
              select: {
                id: true,
                name: true,
                phone: true,
                address: true,
              },
            },
            driver: {
              include: {
                user: {
                  select: {
                    id: true,
                    name: true,
                    phone: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (existingTrip) {
      return res.status(409).json({
        success: false,
        message: "An ambulance is already booked for this emergency request",
        trip: existingTrip,
      });
    }

    let selectedAmbulance = null;

    if (ambulanceId) {
      selectedAmbulance = await prisma.ambulance.findFirst({
        where: {
          id: ambulanceId,
          status: "AVAILABLE",
        },
        include: {
          hospital: true,
          driver: {
            include: { user: true },
          },
        },
      });

      if (!selectedAmbulance) {
        return res.status(400).json({
          success: false,
          message: "The selected ambulance is not currently available",
        });
      }
    } else {
      // Auto-assign: prefer ambulance from the hospital assigned to the emergency if set
      if (emergency.hospitalId) {
        selectedAmbulance = await prisma.ambulance.findFirst({
          where: {
            hospitalId: emergency.hospitalId,
            status: "AVAILABLE",
          },
          include: {
            hospital: true,
            driver: {
              include: { user: true },
            },
          },
        });
      }

      // If no hospital-specific ambulance found, pick any available ambulance
      if (!selectedAmbulance) {
        selectedAmbulance = await prisma.ambulance.findFirst({
          where: { status: "AVAILABLE" },
          include: {
            hospital: true,
            driver: {
              include: { user: true },
            },
          },
        });
      }

      if (!selectedAmbulance) {
        return res.status(404).json({
          success: false,
          message: "No ambulances are currently available. Please dial 112 immediately.",
        });
      }
    }

    // Atomic transaction: mark ambulance ON_TRIP, create trip, update emergency status
    const createdTrip = await prisma.$transaction(async (tx) => {
      await tx.ambulance.update({
        where: { id: selectedAmbulance.id },
        data: { status: "ON_TRIP" },
      });

      const trip = await tx.ambulanceTrip.create({
        data: {
          ambulanceId: selectedAmbulance.id,
          emergencyRequestId: emergency.id,
          startedAt: new Date(),
          status: "ASSIGNED",
        },
        include: {
          ambulance: {
            include: {
              hospital: {
                select: {
                  id: true,
                  name: true,
                  phone: true,
                  address: true,
                  city: true,
                },
              },
              driver: {
                include: {
                  user: {
                    select: {
                      id: true,
                      name: true,
                      phone: true,
                    },
                  },
                },
              },
            },
          },
          emergencyRequest: {
            select: {
              id: true,
              symptoms: true,
              priority: true,
              status: true,
              latitude: true,
              longitude: true,
            },
          },
        },
      });

      // Record initial location if coordinates exist on the ambulance
      if (selectedAmbulance.latitude && selectedAmbulance.longitude) {
        await tx.ambulanceLocation.create({
          data: {
            tripId: trip.id,
            latitude: selectedAmbulance.latitude,
            longitude: selectedAmbulance.longitude,
          },
        });
      }

      // Update emergency request status
      await tx.emergencyRequest.update({
        where: { id: emergency.id },
        data: { status: "AMBULANCE_ASSIGNED" },
      });

      return trip;
    });

    return res.status(201).json({
      success: true,
      message: "Ambulance booked successfully",
      trip: createdTrip,
    });
  } catch (error) {
    console.error("Book ambulance error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to book ambulance",
      error: error.message,
    });
  }
};

/**
 * GET /api/ambulances/my or /api/ambulances/my-trips
 * Retrieves all ambulance trips for the authenticated patient.
 */
const getMyAmbulanceTrips = async (req, res) => {
  try {
    const patient = await prisma.patientProfile.findUnique({
      where: { userId: req.user.userId },
    });

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found",
      });
    }

    const trips = await prisma.ambulanceTrip.findMany({
      where: {
        emergencyRequest: {
          patientId: patient.id,
        },
      },
      include: {
        ambulance: {
          include: {
            hospital: {
              select: {
                id: true,
                name: true,
                phone: true,
                address: true,
                city: true,
              },
            },
            driver: {
              include: {
                user: {
                  select: {
                    id: true,
                    name: true,
                    phone: true,
                  },
                },
              },
            },
          },
        },
        emergencyRequest: true,
        locations: {
          orderBy: { recordedAt: "desc" },
          take: 5,
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return res.json({
      success: true,
      count: trips.length,
      trips,
    });
  } catch (error) {
    console.error("Get my ambulance trips error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to fetch ambulance trips",
      error: error.message,
    });
  }
};

/**
 * GET /api/ambulances/trips/:id
 * Retrieves details for a specific trip, with ownership verification.
 */
const getTripById = async (req, res) => {
  try {
    const trip = await prisma.ambulanceTrip.findUnique({
      where: { id: req.params.id },
      include: {
        ambulance: {
          include: {
            hospital: {
              select: {
                id: true,
                name: true,
                phone: true,
                address: true,
                city: true,
              },
            },
            driver: {
              include: {
                user: {
                  select: {
                    id: true,
                    name: true,
                    phone: true,
                  },
                },
              },
            },
          },
        },
        emergencyRequest: {
          include: {
            patient: {
              include: {
                user: {
                  select: {
                    id: true,
                    name: true,
                    phone: true,
                  },
                },
              },
            },
          },
        },
        locations: {
          orderBy: { recordedAt: "asc" },
        },
      },
    });

    if (!trip) {
      return res.status(404).json({
        success: false,
        message: "Ambulance trip not found",
      });
    }

    // Role-based authorization check
    if (req.user.role === "PATIENT") {
      if (trip.emergencyRequest.patient.userId !== req.user.userId) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized to view this ambulance trip",
        });
      }
    } else if (req.user.role === "AMBULANCE_DRIVER") {
      if (!trip.ambulance.driver || trip.ambulance.driver.userId !== req.user.userId) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized to view this ambulance trip",
        });
      }
    } else if (req.user.role === "HOSPITAL_ADMIN") {
      const adminProfile = await prisma.hospitalAdminProfile.findUnique({
        where: { userId: req.user.userId },
      });
      if (adminProfile && trip.ambulance.hospitalId && adminProfile.hospitalId !== trip.ambulance.hospitalId) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized to view this ambulance trip",
        });
      }
    } else if (req.user.role !== "SYSTEM_ADMIN") {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to view this ambulance trip",
      });
    }

    return res.json({
      success: true,
      trip,
    });
  } catch (error) {
    console.error("Get trip by ID error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to fetch ambulance trip details",
      error: error.message,
    });
  }
};

/**
 * PATCH /api/ambulances/trips/:id/status
 * Updates trip status (DRIVER, HOSPITAL_ADMIN, SYSTEM_ADMIN).
 */
const updateTripStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const allowedStatuses = [
      "ASSIGNED",
      "DISPATCHED",
      "EN_ROUTE",
      "ARRIVED",
      "PATIENT_PICKED_UP",
      "COMPLETED",
      "CANCELLED",
    ];

    if (!status || !allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status. Allowed values: ${allowedStatuses.join(", ")}`,
      });
    }

    const trip = await prisma.ambulanceTrip.findUnique({
      where: { id: req.params.id },
      include: {
        ambulance: {
          include: { driver: true },
        },
      },
    });

    if (!trip) {
      return res.status(404).json({
        success: false,
        message: "Ambulance trip not found",
      });
    }

    // Check if trip is already in terminal state
    if (trip.status === "COMPLETED" || trip.status === "CANCELLED") {
      return res.status(400).json({
        success: false,
        message: `Cannot change status of a ${trip.status.toLowerCase()} trip`,
      });
    }

    // Enforce strict state machine transitions
    // Valid: ASSIGNED -> DISPATCHED -> EN_ROUTE -> ARRIVED -> PATIENT_PICKED_UP -> COMPLETED
    // At any point before completion, CANCELLED is allowed.
    const validTransitions = {
      ASSIGNED: ["DISPATCHED", "CANCELLED"],
      DISPATCHED: ["EN_ROUTE", "CANCELLED"],
      EN_ROUTE: ["ARRIVED", "CANCELLED"],
      ARRIVED: ["PATIENT_PICKED_UP", "CANCELLED"],
      PATIENT_PICKED_UP: ["COMPLETED", "CANCELLED"],
    };

    if (
      req.user.role !== "SYSTEM_ADMIN" &&
      status !== trip.status &&
      (!validTransitions[trip.status] || !validTransitions[trip.status].includes(status))
    ) {
      return res.status(400).json({
        success: false,
        message: `Invalid state transition from ${trip.status} to ${status}. Expected next state: ${(validTransitions[trip.status] || []).join(" or ")}`,
      });
    }

    // If caller is driver, verify ownership
    if (req.user.role === "AMBULANCE_DRIVER") {
      if (!trip.ambulance.driver || trip.ambulance.driver.userId !== req.user.userId) {
        return res.status(403).json({
          success: false,
          message: "You can only update trips assigned to your vehicle",
        });
      }
    } else if (req.user.role === "HOSPITAL_ADMIN") {
      const adminProfile = await prisma.hospitalAdminProfile.findUnique({
        where: { userId: req.user.userId },
      });
      if (adminProfile && trip.ambulance.hospitalId && adminProfile.hospitalId !== trip.ambulance.hospitalId) {
        return res.status(403).json({
          success: false,
          message: "You can only update trips for your hospital",
        });
      }
    } else if (req.user.role !== "SYSTEM_ADMIN") {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to update trip status",
      });
    }

    const isEnding = status === "COMPLETED" || status === "CANCELLED";

    const updatedTrip = await prisma.$transaction(async (tx) => {
      const updated = await tx.ambulanceTrip.update({
        where: { id: trip.id },
        data: {
          status,
          ...(isEnding && { completedAt: new Date() }),
        },
        include: {
          ambulance: true,
          emergencyRequest: true,
        },
      });

      if (isEnding) {
        // Free the ambulance back to AVAILABLE
        await tx.ambulance.update({
          where: { id: trip.ambulanceId },
          data: { status: "AVAILABLE" },
        });

        // Update emergency request status
        await tx.emergencyRequest.update({
          where: { id: trip.emergencyRequestId },
          data: {
            status: status === "COMPLETED" ? "RESOLVED" : "CANCELLED",
          },
        });
      }

      return updated;
    });

    // Real-time notification via Socket.IO
    emitTripStatusUpdate(trip.id, {
      tripId: trip.id,
      status,
      trip: updatedTrip,
    });

    return res.json({
      success: true,
      message: `Trip status updated to ${status}`,
      trip: updatedTrip,
    });
  } catch (error) {
    console.error("Update trip status error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to update trip status",
      error: error.message,
    });
  }
};

/**
 * POST /api/ambulances/trips/:id/location
 * Records new GPS coordinates for the trip and ambulance.
 */
const updateTripLocation = async (req, res) => {
  try {
    const { latitude, longitude } = req.body;

    const latNum = Number(latitude);
    const lngNum = Number(longitude);
    if (
      latitude == null ||
      longitude == null ||
      !Number.isFinite(latNum) ||
      !Number.isFinite(lngNum) ||
      latNum < -90 ||
      latNum > 90 ||
      lngNum < -180 ||
      lngNum > 180
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid latitude (-90..90) and longitude (-180..180) are required",
      });
    }

    const trip = await prisma.ambulanceTrip.findUnique({
      where: { id: req.params.id },
      include: {
        ambulance: {
          include: { driver: true },
        },
      },
    });

    if (!trip) {
      return res.status(404).json({
        success: false,
        message: "Ambulance trip not found",
      });
    }

    if (trip.status === "COMPLETED" || trip.status === "CANCELLED") {
      return res.status(400).json({
        success: false,
        message: `Cannot record location for a ${trip.status.toLowerCase()} trip`,
      });
    }

    if (req.user.role === "AMBULANCE_DRIVER") {
      if (!trip.ambulance.driver || trip.ambulance.driver.userId !== req.user.userId) {
        return res.status(403).json({
          success: false,
          message: "You can only update locations for your assigned vehicle",
        });
      }
    } else if (req.user.role !== "SYSTEM_ADMIN") {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to record location updates for this trip",
      });
    }

    const [location] = await prisma.$transaction([
      prisma.ambulanceLocation.create({
        data: {
          tripId: trip.id,
          latitude: Number(latitude),
          longitude: Number(longitude),
        },
      }),
      prisma.ambulance.update({
        where: { id: trip.ambulanceId },
        data: {
          latitude: Number(latitude),
          longitude: Number(longitude),
        },
      }),
    ]);

    // Real-time broadcast via Socket.IO
    emitTripLocationUpdate(trip.id, {
      tripId: trip.id,
      location,
    });

    return res.status(201).json({
      success: true,
      message: "Trip location updated",
      location,
    });
  } catch (error) {
    console.error("Update trip location error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to record location",
      error: error.message,
    });
  }
};

/**
 * GET /api/ambulances/driver/active-trip
 * Retrieves active trip for the logged-in ambulance driver.
 */
const getDriverActiveTrip = async (req, res) => {
  try {
    const driver = await prisma.ambulanceDriver.findUnique({
      where: { userId: req.user.userId },
      include: { ambulances: true },
    });

    if (!driver) {
      return res.status(404).json({
        success: false,
        message: "Ambulance driver profile not found",
      });
    }

    const ambulanceIds = driver.ambulances.map((a) => a.id);

    const activeTrip = await prisma.ambulanceTrip.findFirst({
      where: {
        ambulanceId: { in: ambulanceIds },
        status: { notIn: ["COMPLETED", "CANCELLED"] },
      },
      include: {
        ambulance: {
          include: {
            hospital: {
              select: {
                id: true,
                name: true,
                phone: true,
                address: true,
                city: true,
              },
            },
          },
        },
        emergencyRequest: {
          include: {
            patient: {
              include: {
                user: {
                  select: { id: true, name: true, phone: true },
                },
              },
            },
          },
        },
        locations: {
          orderBy: { recordedAt: "desc" },
          take: 5,
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return res.json({
      success: true,
      trip: activeTrip,
    });
  } catch (error) {
    console.error("Get driver active trip error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve driver trip",
      error: error.message,
    });
  }
};

/**
 * GET /api/ambulances/hospital
 * Retrieves all ambulances for the authenticated hospital admin's hospital.
 */
const getHospitalAmbulances = async (req, res) => {
  try {
    const adminProfile = await prisma.hospitalAdminProfile.findUnique({
      where: { userId: req.user.userId },
      include: { hospital: true },
    });

    if (!adminProfile || !adminProfile.hospitalId) {
      return res.status(403).json({
        success: false,
        message: "You are not associated with any hospital admin profile",
      });
    }

    const ambulances = await prisma.ambulance.findMany({
      where: { hospitalId: adminProfile.hospitalId },
      include: {
        driver: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                phone: true,
                email: true,
              },
            },
          },
        },
        trips: {
          where: { status: { notIn: ["COMPLETED", "CANCELLED"] } },
          take: 1,
          orderBy: { createdAt: "desc" },
          include: {
            emergencyRequest: {
              select: {
                id: true,
                symptoms: true,
                priority: true,
                status: true,
              },
            },
          },
        },
      },
      orderBy: [
        { status: "asc" },
        { vehicleNo: "asc" },
      ],
    });

    return res.json({
      success: true,
      hospital: adminProfile.hospital,
      count: ambulances.length,
      ambulances,
    });
  } catch (error) {
    console.error("Get hospital ambulances error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve hospital ambulances",
      error: error.message,
    });
  }
};

/**
 * GET /api/ambulances/driver/profile
 * Returns the authenticated ambulance driver's user + assigned ambulance details.
 */
const getDriverProfile = async (req, res) => {
  try {
    const driver = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        profilePhotoUrl: true,
        createdAt: true,
      },
    });
    if (!driver) {
      return res.status(404).json({ success: false, message: "Driver account not found." });
    }

    const activeTrip = await prisma.ambulanceTrip.findFirst({
      where: {
        ambulance: { driver: { userId: req.user.userId } },
        status: { notIn: ["COMPLETED", "CANCELLED"] },
      },
      include: {
        ambulance: { select: { id: true, vehicleNo: true, ambulanceType: true, hospital: { select: { name: true, city: true } } } },
      },
      orderBy: { createdAt: "desc" },
    });

    return res.json({
      success: true,
      driver,
      assignedAmbulance: activeTrip?.ambulance || null,
    });
  } catch (error) {
    console.error("Get driver profile error:", error);
    return res.status(500).json({ success: false, message: "Unable to load driver profile." });
  }
};

/**
 * PATCH /api/ambulances/driver/profile
 * Updates the authenticated ambulance driver's name and phone number.
 */
const updateDriverProfile = async (req, res) => {
  try {
    const { name, phone } = req.body;
    const data = {};
    if (typeof name === "string" && name.trim()) {
      data.name = name.trim();
    }
    if (typeof phone === "string") {
      data.phone = phone.trim() || null;
    }

    const updated = await prisma.user.update({
      where: { id: req.user.userId },
      data,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        profilePhotoUrl: true,
      },
    });

    return res.json({
      success: true,
      message: "Driver profile updated successfully.",
      driver: updated,
    });
  } catch (error) {
    console.error("Update driver profile error:", error);
    return res.status(500).json({ success: false, message: "Unable to update driver profile." });
  }
};

const toggleDriverAvailability = async (req, res) => {
  try {
    const isOnline = Boolean(req.body?.isOnline);
    const driver = await prisma.ambulanceDriver.findUnique({
      where: { userId: req.user.userId },
      select: { id: true, verificationStatus: true },
    });
    if (!driver) {
      return res.status(404).json({ success: false, message: "Ambulance driver profile not found." });
    }
    if (isOnline && driver.verificationStatus !== "VERIFIED") {
      return res.status(403).json({
        success: false,
        message: `Driver account is ${driver.verificationStatus}. Hospital verification is required before going online.`,
      });
    }
    const updated = await prisma.ambulanceDriver.update({
      where: { userId: req.user.userId },
      data: { isOnline },
    });
    return res.json({ success: true, isOnline: updated.isOnline, driver: updated });
  } catch (error) {
    console.error("Toggle driver availability error:", error);
    return res.status(500).json({ success: false, message: "Unable to update availability." });
  }
};

const acknowledgeTripCancellation = async (req, res) => {
  try {
    const driverProfile = await prisma.ambulanceDriver.findUnique({
      where: { userId: req.user.userId },
    });

    if (!driverProfile) {
      return res.status(403).json({
        success: false,
        message: "Driver profile not found",
      });
    }

    const trip = await prisma.ambulanceTrip.findUnique({
      where: { id: req.params.id },
      include: { ambulance: true },
    });

    if (!trip) {
      return res.status(404).json({ success: false, message: "Trip not found" });
    }

    if (trip.ambulance?.driverId !== driverProfile.id) {
      return res.status(403).json({
        success: false,
        message: "You can only acknowledge cancellation for your own assigned trip",
      });
    }

    if (trip.status !== "CANCELLATION_REQUESTED") {
      return res.status(400).json({
        success: false,
        message: `Trip is in ${trip.status} status and does not have a pending cancellation request`,
      });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const claim = await tx.ambulanceTrip.updateMany({
        where: { id: trip.id, status: "CANCELLATION_REQUESTED" },
        data: {
          status: "CANCELLED",
          completedAt: new Date(),
        },
      });

      if (claim.count === 0) {
        throw new Error("ALREADY_ACKNOWLEDGED");
      }

      await tx.ambulance.update({
        where: { id: trip.ambulanceId },
        data: { status: "AVAILABLE" },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user.userId,
          action: "AMBULANCE_CANCELLATION_ACKNOWLEDGED",
          entity: "AmbulanceTrip",
          entityId: trip.id,
          metadata: {
            ambulanceId: trip.ambulanceId,
            emergencyRequestId: trip.emergencyRequestId,
          },
        },
      });

      return tx.ambulanceTrip.findUnique({ where: { id: trip.id } });
    });

    emitTripStatusUpdate(trip.id, {
      tripId: trip.id,
      status: "CANCELLED",
      message: "Driver acknowledged cancellation; ambulance is now available",
    });

    return res.json({
      success: true,
      message: "Cancellation acknowledged and ambulance released.",
      trip: updated,
    });
  } catch (error) {
    if (error.message === "ALREADY_ACKNOWLEDGED") {
      return res.status(409).json({
        success: false,
        message: "Cancellation has already been acknowledged.",
      });
    }
    console.error("Acknowledge trip cancellation error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to acknowledge trip cancellation",
    });
  }
};

module.exports = {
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
};

