const { prisma } = require("../config/prisma");
const { emitTripStatusUpdate, emitUserEvent, getIO } = require("../config/socket");
const {
  notifyEligibleHospitals,
  determineRequiredWard,
  expireAndFallbackNotifications,
} = require("../services/emergencyNotificationService");

// POST /api/emergencies
// Creates an emergency request for the authenticated patient
const createEmergencyRequest = async (req, res) => {
  try {
    const {
      emergencyType,
      description,
      symptoms,
      priority,
      latitude,
      longitude,
      hospitalId,
      contactPhone,
    } = req.body;

    if (!emergencyType && !symptoms && !description) {
      return res.status(400).json({
        success: false,
        message: "Provide an emergency type, symptoms, or description",
      });
    }

    const patient = await prisma.patientProfile.findUnique({
      where: { userId: req.user.userId },
      include: { user: true },
    });

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found",
      });
    }

    // Optional initial hospital assignment
    let validatedHospitalId = null;
    if (hospitalId) {
      const hospital = await prisma.hospital.findFirst({
        where: {
          id: hospitalId,
          verificationStatus: "VERIFIED",
          emergencyAvailable: true,
        },
      });
      if (hospital) {
        validatedHospitalId = hospital.id;
      }
    }

    const combinedSymptoms = [
      emergencyType,
      symptoms,
      description,
      contactPhone ? `Contact: ${contactPhone}` : null,
    ]
      .filter(Boolean)
      .join(" - ");

    const emergency = await prisma.emergencyRequest.create({
      data: {
        patientId: patient.id,
        hospitalId: validatedHospitalId,
        symptoms: combinedSymptoms,
        priority: priority || "HIGH",
        status: validatedHospitalId ? "HOSPITAL_ASSIGNED" : "REQUESTED",
        ...(latitude != null && !isNaN(latitude) && {
          latitude: Number(latitude),
        }),
        ...(longitude != null && !isNaN(longitude) && {
          longitude: Number(longitude),
        }),
      },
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
      },
    });

    // Phase 13.3: Only notify hospitals when requestType === "BED_REQUEST"
    let hospitalNotifications = [];
    if (req.body?.requestType === "BED_REQUEST" && validatedHospitalId) {
      try {
        hospitalNotifications = await notifyEligibleHospitals(emergency, {
          emergencyType,
          patientUserId: req.user.userId,
        });
      } catch (notifyErr) {
        console.error("Hospital notification error (non-blocking):", notifyErr);
      }
    }

    // Automatic Hospital & Ambulance Matching (non-blocking if none available)
    let assignedTrip = null;
    try {
      let targetHospitalId = emergency.hospitalId;
      if (!targetHospitalId) {
        const candidateHospitals = await prisma.hospital.findMany({
          where: { verificationStatus: "VERIFIED", emergencyAvailable: true },
          select: { id: true, latitude: true, longitude: true },
        });
        if (candidateHospitals.length > 0) {
          if (emergency.latitude != null && emergency.longitude != null) {
            const pLat = Number(emergency.latitude);
            const pLng = Number(emergency.longitude);
            candidateHospitals.sort((a, b) => {
              const dA = a.latitude != null && a.longitude != null ? Math.hypot(Number(a.latitude) - pLat, Number(a.longitude) - pLng) : 9999;
              const dB = b.latitude != null && b.longitude != null ? Math.hypot(Number(b.latitude) - pLat, Number(b.longitude) - pLng) : 9999;
              return dA - dB;
            });
          }
          targetHospitalId = candidateHospitals[0].id;
        }
      }

      if (targetHospitalId) {
        const eligibleAmbulance = await prisma.ambulance.findFirst({
          where: {
            hospitalId: targetHospitalId,
            status: "AVAILABLE",
            driver: {
              verificationStatus: "VERIFIED",
              isOnline: true,
            },
          },
          include: {
            driver: { select: { id: true, userId: true } },
          },
        });

        if (eligibleAmbulance) {
          assignedTrip = await prisma.$transaction(async (tx) => {
            await tx.ambulance.update({
              where: { id: eligibleAmbulance.id },
              data: { status: "ON_TRIP" },
            });
            await tx.emergencyRequest.update({
              where: { id: emergency.id },
              data: { hospitalId: targetHospitalId, status: "AMBULANCE_ASSIGNED" },
            });
            return tx.ambulanceTrip.create({
              data: {
                emergencyRequestId: emergency.id,
                ambulanceId: eligibleAmbulance.id,
                status: "ASSIGNED",
              },
            });
          }, { timeout: 15000 });

          const { emitUserEvent, emitHospitalEmergencyUpdate } = require("../config/socket");
          if (eligibleAmbulance.driver?.userId) {
            emitUserEvent(eligibleAmbulance.driver.userId, "driver:dispatch_assigned", {
              tripId: assignedTrip.id,
              emergencyId: emergency.id,
            });
          }
          emitHospitalEmergencyUpdate(targetHospitalId, {
            emergencyId: emergency.id,
            status: "AMBULANCE_ASSIGNED",
            tripId: assignedTrip.id,
          });
        } else if (!emergency.hospitalId) {
          await prisma.emergencyRequest.update({
            where: { id: emergency.id },
            data: { hospitalId: targetHospitalId },
          });
        }
      }
    } catch (autoErr) {
      console.warn("Auto-dispatch skipped:", autoErr.message);
    }

    const finalEmergency = await prisma.emergencyRequest.findUnique({
      where: { id: emergency.id },
      include: {
        hospital: {
          select: { id: true, name: true, phone: true, address: true, city: true, emergencyAvailable: true },
        },
        ambulanceTrip: {
          include: {
            ambulance: {
              include: {
                driver: { include: { user: { select: { id: true, name: true, phone: true } } } },
              },
            },
          },
        },
      },
    });

    return res.status(201).json({
      success: true,
      message: assignedTrip
        ? "Emergency request created and ambulance automatically dispatched."
        : "Emergency request created successfully",
      emergency: finalEmergency || emergency,
      trip: assignedTrip,
    });
  } catch (error) {
    console.error("Create emergency request error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to create emergency request",
      error: error.message,
    });
  }
};

// GET /api/emergencies/my
// Retrieves all emergency requests for the authenticated patient
const getMyEmergencyRequests = async (req, res) => {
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

    const emergencies = await prisma.emergencyRequest.findMany({
      where: { patientId: patient.id },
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
        hospitalNotifications: {
          include: {
            hospital: {
              select: {
                id: true,
                name: true,
                city: true,
                phone: true,
              },
            },
          },
          orderBy: { createdAt: "asc" },
        },
        ambulanceTrip: {
          include: {
            ambulance: {
              include: {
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
            locations: {
              orderBy: { recordedAt: "desc" },
              take: 1,
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return res.json({
      success: true,
      count: emergencies.length,
      emergencies,
    });
  } catch (error) {
    console.error("Get emergency requests error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to fetch emergency requests",
    });
  }
};

// PATCH /api/emergencies/:id/hospital
// Allows patient to select or update the receiving hospital
const selectEmergencyHospital = async (req, res) => {
  try {
    const { hospitalId } = req.body;

    if (!hospitalId) {
      return res.status(400).json({
        success: false,
        message: "Hospital ID is required",
      });
    }

    const patient = await prisma.patientProfile.findUnique({
      where: { userId: req.user.userId },
    });

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found",
      });
    }

    const emergency = await prisma.emergencyRequest.findFirst({
      where: {
        id: req.params.id,
        patientId: patient.id,
      },
    });

    if (!emergency) {
      return res.status(404).json({
        success: false,
        message: "Emergency request not found",
      });
    }

    if (["COMPLETED", "RESOLVED", "CANCELLED", "HOSPITAL_ACCEPTED"].includes(emergency.status)) {
      return res.status(409).json({
        success: false,
        message: `Cannot submit a new bed request for an emergency that is already ${emergency.status.toLowerCase()}`,
      });
    }

    const existingActiveNotif = await prisma.emergencyHospitalNotification.findFirst({
      where: {
        emergencyRequestId: emergency.id,
        status: { in: ["PENDING", "ACCEPTED"] },
      },
    });
    if (existingActiveNotif) {
      return res.status(409).json({
        success: false,
        message:
          existingActiveNotif.status === "ACCEPTED"
            ? "A hospital has already accepted this emergency bed request."
            : "An active bed request is already pending for this emergency.",
      });
    }

    const hospital = await prisma.hospital.findFirst({
      where: {
        id: hospitalId,
        verificationStatus: "VERIFIED",
        bedInventoryStatus: "VERIFIED",
        emergencyAvailable: true,
      },
    });

    if (!hospital) {
      return res.status(404).json({
        success: false,
        message: "Verified emergency-capable hospital not found",
      });
    }

    const nextStatus = emergency.status === "REQUESTED" ? "HOSPITAL_ASSIGNED" : emergency.status;

    const updated = await prisma.emergencyRequest.update({
      where: { id: emergency.id },
      data: {
        hospitalId: null,
        requestType: "BED_REQUEST",
        status: "REQUESTED",
      },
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
      },
    });

    const requiredWard = req.body?.ward
      ? String(req.body.ward).toUpperCase()
      : determineRequiredWard(null, updated.symptoms, updated.priority);

    const notifications = await notifyEligibleHospitals(updated, {
      emergencyType: requiredWard,
      patientUserId: req.user.userId,
    });

    return res.json({
      success: true,
      message: "Hospital linked to emergency request",
      emergency: updated,
      hospital: updated.hospital,
    });
  } catch (error) {
    console.error("Select emergency hospital error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to select hospital",
    });
  }
};

// PATCH /api/emergencies/:id/cancel
// Patient cancellation with strict lifecycle enforcement
const cancelEmergencyRequest = async (req, res) => {
  try {
    const { reason } = req.body || {};
    if (!reason || !String(reason).trim()) {
      return res.status(400).json({
        success: false,
        message: "Cancellation reason is required.",
      });
    }
    const trimmedReason = String(reason).trim();

    const patient = await prisma.patientProfile.findUnique({
      where: { userId: req.user.userId },
    });

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found",
      });
    }

    const emergency = await prisma.emergencyRequest.findFirst({
      where: {
        id: req.params.id,
        patientId: patient.id,
      },
      include: {
        ambulanceTrip: true,
      },
    });

    if (!emergency) {
      return res.status(404).json({
        success: false,
        message: "Emergency request not found or does not belong to you",
      });
    }

    // Lifecycle check: prevent cancelling already completed, resolved, or cancelled requests
    if (["COMPLETED", "RESOLVED", "CANCELLED"].includes(emergency.status)) {
      return res.status(400).json({
        success: false,
        message: `This request is already ${emergency.status.toLowerCase()} and cannot be cancelled`,
      });
    }

    // Prevent cancellation after patient is admitted (OCCUPIED bed)
    const occupiedBed = await prisma.hospitalBed.findFirst({
      where: {
        emergencyId: emergency.id,
        patientId: patient.id,
        status: "OCCUPIED",
      },
    });
    if (occupiedBed) {
      return res.status(400).json({
        success: false,
        message: "Cannot cancel emergency after patient has been admitted.",
      });
    }

    // If an ambulance has already arrived or picked up the patient, require hospital-side resolution
    if (
      emergency.ambulanceTrip &&
      ["ARRIVED", "PATIENT_PICKED_UP", "COMPLETED"].includes(emergency.ambulanceTrip.status)
    ) {
      return res.status(400).json({
        success: false,
        message: "Cannot cancel request once ambulance has arrived or picked up the patient",
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      // Atomic guard: prevent simultaneous acceptance and cancellation
      const claim = await tx.emergencyRequest.updateMany({
        where: {
          id: emergency.id,
          status: { notIn: ["COMPLETED", "RESOLVED", "CANCELLED"] },
        },
        data: {
          status: "CANCELLED",
          symptoms: `${emergency.symptoms || ""} [Cancellation Reason: ${trimmedReason}]`.trim(),
        },
      });

      if (claim.count === 0) {
        throw new Error("CANNOT_CANCEL");
      }

      // 1. Cancel all PENDING hospital notifications
      await tx.emergencyHospitalNotification.updateMany({
        where: {
          emergencyRequestId: emergency.id,
          status: "PENDING",
        },
        data: { status: "CANCELLED" },
      });

      // 2. Release only beds RESERVED for this exact emergency and patient (never OCCUPIED)
      const releasedBeds = await tx.hospitalBed.updateMany({
        where: {
          emergencyId: emergency.id,
          patientId: patient.id,
          status: "RESERVED",
        },
        data: {
          status: "AVAILABLE",
          emergencyId: null,
          patientId: null,
          patientName: null,
          reservedUntil: null,
        },
      });

      // 3. Handle ambulance trip according to its actual state
      let tripCancelled = false;
      let tripCancellationRequested = false;
      if (emergency.ambulanceTrip && emergency.ambulanceTrip.status !== "CANCELLED") {
        if (emergency.ambulanceTrip.status === "ASSIGNED") {
          await tx.ambulanceTrip.update({
            where: { id: emergency.ambulanceTrip.id },
            data: {
              status: "CANCELLED",
              completedAt: new Date(),
            },
          });

          await tx.ambulance.update({
            where: { id: emergency.ambulanceTrip.ambulanceId },
            data: { status: "AVAILABLE" },
          });
          tripCancelled = true;
        } else {
          // DISPATCHED or EN_ROUTE: require driver acknowledgement before releasing ambulance
          await tx.ambulanceTrip.update({
            where: { id: emergency.ambulanceTrip.id },
            data: { status: "CANCELLATION_REQUESTED" },
          });
          tripCancellationRequested = true;
        }
      }

      await tx.auditLog.create({
        data: {
          userId: req.user.userId,
          action: "EMERGENCY_CANCELLED",
          entity: "EmergencyRequest",
          entityId: emergency.id,
          metadata: {
            reason: trimmedReason,
            releasedBedCount: releasedBeds.count,
            tripCancelled,
            tripCancellationRequested,
          },
        },
      });

      const cancelledEmergency = await tx.emergencyRequest.findUnique({
        where: { id: emergency.id },
        include: {
          hospital: true,
          ambulanceTrip: true,
        },
      });

      return {
        emergency: cancelledEmergency,
        releasedBedCount: releasedBeds.count,
        tripCancelled,
        tripCancellationRequested,
      };
    });

    if ((result.tripCancelled || result.tripCancellationRequested) && emergency.ambulanceTrip) {
      emitTripStatusUpdate(emergency.ambulanceTrip.id, {
        tripId: emergency.ambulanceTrip.id,
        status: result.tripCancellationRequested ? "CANCELLATION_REQUESTED" : "CANCELLED",
        message: result.tripCancellationRequested
          ? "Patient requested cancellation; driver acknowledgement required"
          : "Trip was cancelled by patient",
      });
    }

    const io = getIO();
    if (io && emergency.hospitalId) {
      io.to(`hospital:${emergency.hospitalId}`).emit("emergency:update", {
        emergencyId: emergency.id,
        status: "CANCELLED",
        releasedBedCount: result.releasedBedCount,
      });
    }

    emitUserEvent(req.user.userId, "emergency:update", {
      emergencyId: emergency.id,
      status: "CANCELLED",
    });

    return res.json({
      success: true,
      message: "Emergency request has been cancelled",
      emergency: result.emergency,
      releasedBedCount: result.releasedBedCount,
    });
  } catch (error) {
    if (error.message === "CANNOT_CANCEL") {
      return res.status(409).json({
        success: false,
        message: "Emergency request could not be cancelled due to a concurrent state change.",
      });
    }
    console.error("Cancel emergency request error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to cancel emergency request",
      error: error.message,
    });
  }
};

// GET /api/emergencies/:id
// Get single emergency with strict role authorization
const getEmergencyRequestById = async (req, res) => {
  try {
    const { id } = req.params;

    const emergency = await prisma.emergencyRequest.findUnique({
      where: { id },
      include: {
        patient: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                phone: true,
                email: true,
                phoneVerified: true,
                profilePhotoUrl: true,
              },
            },
          },
        },
        hospital: {
          select: {
            id: true,
            name: true,
            phone: true,
            address: true,
            city: true,
            state: true,
            emergencyAvailable: true,
          },
        },
        ambulanceTrip: {
          include: {
            ambulance: {
              include: {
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
            locations: {
              orderBy: { recordedAt: "desc" },
              take: 5,
            },
          },
        },
      },
    });

    if (!emergency) {
      return res.status(404).json({
        success: false,
        message: "Emergency request not found",
      });
    }

    // Role-based authorization:
    if (req.user.role === "PATIENT") {
      if (emergency.patient.userId !== req.user.userId) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized to view this emergency request",
        });
      }
    } else if (req.user.role === "HOSPITAL_ADMIN") {
      const adminProfile = await prisma.hospitalAdminProfile.findUnique({
        where: { userId: req.user.userId },
      });
      if (!adminProfile) {
        return res.status(403).json({
          success: false,
          message: "Hospital admin profile not found",
        });
      }
      if (emergency.hospitalId && emergency.hospitalId !== adminProfile.hospitalId) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized to view emergency requests for other hospitals",
        });
      }
    } else if (req.user.role === "AMBULANCE_DRIVER") {
      const trip = emergency.ambulanceTrip;
      if (!trip || !trip.ambulance.driver || trip.ambulance.driver.userId !== req.user.userId) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized to view this emergency request",
        });
      }
    } else if (req.user.role !== "SYSTEM_ADMIN") {
      return res.status(403).json({
        success: false,
        message: "Unauthorized access",
      });
    }

    return res.json({
      success: true,
      emergency,
    });
  } catch (error) {
    console.error("Get emergency request by ID error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to fetch emergency request",
      error: error.message,
    });
  }
};

// GET /api/emergencies/hospital
// Hospital Admin: Fetch emergency requests relevant to the administrator's authorized hospital
const getHospitalEmergencyRequests = async (req, res) => {
  try {
    const adminProfile = await prisma.hospitalAdminProfile.findUnique({
      where: { userId: req.user.userId },
      include: { hospital: true },
    });

    if (!adminProfile || !adminProfile.hospitalId) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized as a hospital administrator",
      });
    }

    // Fetch requests explicitly assigned to this hospital or notified to this hospital
    const emergencies = await prisma.emergencyRequest.findMany({
      where: {
        OR: [
          { hospitalId: adminProfile.hospitalId },
          {
            hospitalNotifications: {
              some: { hospitalId: adminProfile.hospitalId },
            },
          },
        ],
      },
      include: {
        hospitalNotifications: {
          where: { hospitalId: adminProfile.hospitalId },
        },
        patient: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                phone: true,
                email: true,
                phoneVerified: true,
                profilePhotoUrl: true,
              },
            },
          },
        },
        hospital: {
          select: {
            id: true,
            name: true,
            phone: true,
            city: true,
          },
        },
        ambulanceTrip: {
          include: {
            ambulance: {
              include: {
                driver: {
                  include: {
                    user: {
                      select: {
                        name: true,
                        phone: true,
                      },
                    },
                  },
                },
              },
            },
            locations: {
              orderBy: { recordedAt: "desc" },
              take: 1,
            },
          },
        },
      },
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
      take: 100,
    });

    return res.json({
      success: true,
      hospital: {
        id: adminProfile.hospital.id,
        name: adminProfile.hospital.name,
        city: adminProfile.hospital.city,
      },
      count: emergencies.length,
      emergencies,
    });
  } catch (error) {
    console.error("Get hospital emergency requests error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to fetch hospital emergency requests",
      error: error.message,
    });
  }
};

// PATCH /api/emergencies/:id/accept
// Hospital Admin: Accept an incoming emergency request
const acceptEmergencyRequest = async (req, res) => {
  try {
    const adminProfile = await prisma.hospitalAdminProfile.findUnique({
      where: { userId: req.user.userId },
    });

    if (!adminProfile || !adminProfile.hospitalId) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized as a hospital administrator",
      });
    }

    const emergency = await prisma.emergencyRequest.findUnique({
      where: { id: req.params.id },
    });

    if (!emergency) {
      return res.status(404).json({
        success: false,
        message: "Emergency request not found",
      });
    }

    // Security check: if hospitalId is set, must match admin's hospital
    if (emergency.hospitalId && emergency.hospitalId !== adminProfile.hospitalId) {
      return res.status(409).json({
        success: false,
        message: "Emergency request has already been accepted by another hospital",
      });
    }

    if (emergency.status === "HOSPITAL_ACCEPTED") {
      return res.status(409).json({
        success: false,
        message: "Emergency request has already been accepted",
      });
    }

    if (emergency.status === "COMPLETED" || emergency.status === "RESOLVED" || emergency.status === "CANCELLED") {
      return res.status(400).json({
        success: false,
        message: `Request is already ${emergency.status.toLowerCase()}`,
      });
    }

    const { bedId } = req.body || {};

    const result = await prisma.$transaction(async (tx) => {
      // Recheck hospital eligibility inside transaction
      const hospital = await tx.hospital.findUnique({
        where: { id: adminProfile.hospitalId },
        select: { id: true, name: true, verificationStatus: true, bedInventoryStatus: true, emergencyAvailable: true },
      });
      if (!hospital || hospital.verificationStatus !== "VERIFIED") {
        throw new Error("HOSPITAL_NOT_VERIFIED");
      }
      if (hospital.bedInventoryStatus !== "VERIFIED") {
        throw new Error("INVENTORY_NOT_VERIFIED");
      }

      // Recheck bed availability inside transaction (strict ward match; never treat ICU as CCU)
      const myNotif = await tx.emergencyHospitalNotification.findUnique({
        where: {
          emergencyRequestId_hospitalId: {
            emergencyRequestId: emergency.id,
            hospitalId: adminProfile.hospitalId,
          },
        },
      });
      const requiredWard =
        myNotif?.requiredWard ||
        determineRequiredWard(null, emergency.symptoms, emergency.priority);

      const patientRec = await tx.patientProfile.findUnique({
        where: { id: emergency.patientId },
        include: { user: { select: { name: true } } },
      });

      let reservedBed = null;
      let targetBedId = bedId;
      if (!targetBedId) {
        const directBed = await tx.hospitalBed.findFirst({
          where: {
            hospitalId: adminProfile.hospitalId,
            ward: requiredWard,
            status: "AVAILABLE",
          },
          orderBy: { createdAt: "asc" },
        });
        if (directBed) {
          targetBedId = directBed.id;
        } else if (requiredWard !== "CCU" && requiredWard !== "ICU") {
          const fallbackBed = await tx.hospitalBed.findFirst({
            where: {
              hospitalId: adminProfile.hospitalId,
              ward: "EMERGENCY",
              status: "AVAILABLE",
            },
            orderBy: { createdAt: "asc" },
          });
          targetBedId = fallbackBed?.id || null;
        }
      }

      if (!targetBedId) {
        throw new Error("BED_NOT_AVAILABLE");
      }

      const bedClaim = await tx.hospitalBed.updateMany({
        where: {
          id: targetBedId,
          hospitalId: adminProfile.hospitalId,
          status: "AVAILABLE",
        },
        data: {
          status: "RESERVED",
          emergencyId: emergency.id,
          patientId: emergency.patientId,
          patientName: patientRec?.user?.name || "Emergency Patient",
          reservedUntil: new Date(Date.now() + 30 * 60 * 1000),
        },
      });

      if (bedClaim.count === 0) {
        throw new Error("BED_NOT_AVAILABLE");
      }

      reservedBed = await tx.hospitalBed.findUnique({ where: { id: targetBedId } });

      // Atomically claim the emergency so only one hospital can be confirmed
      const emergencyClaim = await tx.emergencyRequest.updateMany({
        where: {
          id: emergency.id,
          status: { notIn: ["HOSPITAL_ACCEPTED", "COMPLETED", "RESOLVED", "CANCELLED"] },
          OR: [{ hospitalId: null }, { hospitalId: adminProfile.hospitalId }],
        },
        data: {
          hospitalId: adminProfile.hospitalId,
          status: "HOSPITAL_ACCEPTED",
        },
      });

      if (emergencyClaim.count === 0) {
        throw new Error("ALREADY_ACCEPTED");
      }

      // Update notification for this hospital to ACCEPTED, and cancel other PENDING notifications
      await tx.emergencyHospitalNotification.upsert({
        where: {
          emergencyRequestId_hospitalId: {
            emergencyRequestId: emergency.id,
            hospitalId: adminProfile.hospitalId,
          },
        },
        update: {
          status: "ACCEPTED",
          respondedByUserId: req.user.userId,
          respondedAt: new Date(),
        },
        create: {
          emergencyRequestId: emergency.id,
          hospitalId: adminProfile.hospitalId,
          status: "ACCEPTED",
          triagePriority: emergency.priority,
          respondedByUserId: req.user.userId,
          respondedAt: new Date(),
        },
      });

      const otherPendingNotifs = await tx.emergencyHospitalNotification.findMany({
        where: {
          emergencyRequestId: emergency.id,
          hospitalId: { not: adminProfile.hospitalId },
          status: "PENDING",
        },
        select: { hospitalId: true },
      });

      await tx.emergencyHospitalNotification.updateMany({
        where: {
          emergencyRequestId: emergency.id,
          hospitalId: { not: adminProfile.hospitalId },
          status: "PENDING",
        },
        data: { status: "CANCELLED" },
      });

      const otherHospitalIds = otherPendingNotifs.map((n) => n.hospitalId);

      await tx.auditLog.create({
        data: {
          userId: req.user.userId,
          action: "EMERGENCY_HOSPITAL_ACCEPTED",
          entity: "EmergencyRequest",
          entityId: emergency.id,
          metadata: {
            hospitalId: adminProfile.hospitalId,
            hospitalName: hospital.name,
            bedId: reservedBed?.id || null,
          },
        },
      });

      const updatedEmergency = await tx.emergencyRequest.update({
        where: { id: emergency.id },
        data: {
          hospitalId: adminProfile.hospitalId,
          status: "HOSPITAL_ASSIGNED",
        },
        include: {
          hospital: true,
          patient: {
            include: { user: true },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user.userId,
          action: reservedBed ? "EMERGENCY_ACCEPTED_BED_RESERVED" : "EMERGENCY_ACCEPTED",
          entity: "EmergencyRequest",
          entityId: emergency.id,
          metadata: {
            hospitalId: adminProfile.hospitalId,
            bedId: reservedBed?.id || null,
            bedNumber: reservedBed?.bedNumber || null,
          },
        },
      });

      return { updatedEmergency, reservedBed };
    }, { timeout: 15000 });

    const { emitUserEvent } = require("../config/socket");
    if (result.updatedEmergency.patient?.userId) {
      emitUserEvent(result.updatedEmergency.patient.userId, "emergency:hospital_confirmed", {
        emergencyId: result.updatedEmergency.id,
        hospitalName: result.updatedEmergency.hospital?.name,
        bedNumber: result.reservedBed?.bedNumber || null,
        ward: result.reservedBed?.ward || null,
      });
    }

    return res.json({
      success: true,
      message: result.reservedBed
        ? `Emergency accepted and bed ${result.reservedBed.bedNumber} reserved.`
        : "Emergency request accepted by hospital",
      emergency: result.updatedEmergency,
      reservedBed: result.reservedBed,
    });
  } catch (error) {
    if (error.message === "HOSPITAL_NOT_VERIFIED") return res.status(403).json({ success: false, message: "Hospital must be verified before reserving beds." });
    if (error.message === "INVENTORY_NOT_VERIFIED") return res.status(403).json({ success: false, message: "Hospital bed inventory must be verified before reserving beds." });
    if (error.message === "BED_NOT_FOUND") return res.status(404).json({ success: false, message: "Selected bed not found for your hospital." });
    if (error.message === "BED_NOT_AVAILABLE") return res.status(409).json({ success: false, message: "Selected bed is no longer available." });
    console.error("Accept emergency request error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to accept emergency request",
      error: error.message,
    });
  }
};

// PATCH /api/emergencies/:id/reject
// Hospital Admin: Reject an incoming emergency request
const rejectEmergencyRequest = async (req, res) => {
  try {
    const { reason } = req.body || {};

    if (!reason || !String(reason).trim()) {
      return res.status(400).json({
        success: false,
        message: "Rejection reason is required.",
      });
    }

    const adminProfile = await prisma.hospitalAdminProfile.findUnique({
      where: { userId: req.user.userId },
      include: { hospital: { select: { id: true, name: true } } },
    });

    if (!adminProfile || !adminProfile.hospitalId) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized as a hospital administrator",
      });
    }

    const emergency = await prisma.emergencyRequest.findUnique({
      where: { id: req.params.id },
      include: {
        ambulanceTrip: true,
        patient: { select: { userId: true } },
      },
    });

    if (!emergency) {
      return res.status(404).json({
        success: false,
        message: "Emergency request not found",
      });
    }

    const myNotification = await prisma.emergencyHospitalNotification.findUnique({
      where: {
        emergencyRequestId_hospitalId: {
          emergencyRequestId: emergency.id,
          hospitalId: adminProfile.hospitalId,
        },
      },
    });

    if (
      !myNotification &&
      emergency.hospitalId &&
      emergency.hospitalId !== adminProfile.hospitalId
    ) {
      return res.status(403).json({
        success: false,
        message: "Cannot reject emergency request belonging to another hospital",
      });
    }

    if (emergency.ambulanceTrip && emergency.ambulanceTrip.status !== "CANCELLED") {
      return res.status(400).json({
        success: false,
        message: "Cannot reject emergency with an active ambulance trip. Cancel trip first.",
      });
    }

    const trimmedReason = String(reason).trim();

    const updated = await prisma.$transaction(async (tx) => {
      await tx.emergencyHospitalNotification.upsert({
        where: {
          emergencyRequestId_hospitalId: {
            emergencyRequestId: emergency.id,
            hospitalId: adminProfile.hospitalId,
          },
        },
        update: {
          status: "REJECTED",
          rejectionReason: trimmedReason,
          respondedByUserId: req.user.userId,
          respondedAt: new Date(),
        },
        create: {
          emergencyRequestId: emergency.id,
          hospitalId: adminProfile.hospitalId,
          status: "REJECTED",
          triagePriority: emergency.priority,
          rejectionReason: trimmedReason,
          respondedByUserId: req.user.userId,
          respondedAt: new Date(),
        },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user.userId,
          action: "EMERGENCY_HOSPITAL_REJECTED",
          entity: "EmergencyRequest",
          entityId: emergency.id,
          metadata: {
            hospitalId: adminProfile.hospitalId,
            hospitalName: adminProfile.hospital?.name || null,
            reason: trimmedReason,
          },
        },
      });

      // Do NOT cancel the patient's emergency when a hospital rejects
      return tx.emergencyRequest.update({
        where: { id: emergency.id },
        data: {
          hospitalId: emergency.hospitalId === adminProfile.hospitalId ? null : emergency.hospitalId,
          status: "REQUESTED",
        },
      });
    });

    // Continue with alternative eligible hospitals if no PENDING notifications remain
    const pendingCount = await prisma.emergencyHospitalNotification.count({
      where: { emergencyRequestId: emergency.id, status: "PENDING" },
    });
    if (pendingCount === 0) {
      await notifyEligibleHospitals(updated, {
        patientUserId: emergency.patient?.userId || null,
      });
    }

    if (emergency.patient?.userId) {
      emitUserEvent(emergency.patient.userId, "emergency:notifications-updated", {
        emergencyId: emergency.id,
      });
    }

    return res.json({
      success: true,
      message: "Emergency request rejected by hospital",
      emergency: updated,
    });
  } catch (error) {
    console.error("Reject emergency request error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to reject emergency request",
      error: error.message,
    });
  }
};

// POST /api/emergencies/:id/assign-ambulance
// Hospital Admin: Assign an ambulance and authorized driver to an accepted emergency
const assignHospitalAmbulance = async (req, res) => {
  try {
    const { ambulanceId } = req.body;

    if (!ambulanceId) {
      return res.status(400).json({
        success: false,
        message: "Ambulance ID is required",
      });
    }

    const adminProfile = await prisma.hospitalAdminProfile.findUnique({
      where: { userId: req.user.userId },
    });

    if (!adminProfile || !adminProfile.hospitalId) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized as a hospital administrator",
      });
    }

    const emergency = await prisma.emergencyRequest.findUnique({
      where: { id: req.params.id },
      include: { ambulanceTrip: true },
    });

    if (!emergency) {
      return res.status(404).json({
        success: false,
        message: "Emergency request not found",
      });
    }

    // Verify hospital ownership
    if (emergency.hospitalId && emergency.hospitalId !== adminProfile.hospitalId) {
      return res.status(403).json({
        success: false,
        message: "Cannot assign ambulance to a request assigned to another hospital",
      });
    }

    if (emergency.status === "COMPLETED" || emergency.status === "RESOLVED" || emergency.status === "CANCELLED") {
      return res.status(400).json({
        success: false,
        message: `Cannot assign ambulance to a ${emergency.status.toLowerCase()} request`,
      });
    }

    if (emergency.ambulanceTrip && emergency.ambulanceTrip.status !== "CANCELLED") {
      return res.status(409).json({
        success: false,
        message: "An active ambulance trip already exists for this emergency request",
        trip: emergency.ambulanceTrip,
      });
    }

    // Validate ambulance is available (supports cross-hospital dispatch)
    const ambulance = await prisma.ambulance.findUnique({
      where: { id: ambulanceId },
      include: {
        driver: {
          include: { user: true },
        },
      },
    });

    if (!ambulance) {
      return res.status(404).json({
        success: false,
        message: "Ambulance not found",
      });
    }

    if (ambulance.status !== "AVAILABLE") {
      return res.status(400).json({
        success: false,
        message: `Ambulance ${ambulance.vehicleNo} is not available (Current status: ${ambulance.status})`,
      });
    }

    if (!ambulance.driverId || !ambulance.driver || ambulance.driver.user?.role !== "AMBULANCE_DRIVER") {
      return res.status(400).json({
        success: false,
        message: `Ambulance ${ambulance.vehicleNo} does not have an authorized driver assigned. Please assign a verified driver in Fleet & Ambulances first.`,
      });
    }

    if (ambulance.driver.verificationStatus !== "VERIFIED") {
      return res.status(400).json({
        success: false,
        message: `Assigned driver for ${ambulance.vehicleNo} is not verified (${ambulance.driver.verificationStatus}).`,
      });
    }

    // Transaction: mark ambulance ON_TRIP, create trip, update emergency status
    const createdTrip = await prisma.$transaction(async (tx) => {
      await tx.ambulance.update({
        where: { id: ambulance.id },
        data: { status: "ON_TRIP" },
      });

      const trip = await tx.ambulanceTrip.create({
        data: {
          ambulanceId: ambulance.id,
          emergencyRequestId: emergency.id,
          startedAt: new Date(),
          status: "ASSIGNED",
        },
        include: {
          ambulance: {
            include: {
              hospital: true,
              driver: {
                include: {
                  user: {
                    select: { id: true, name: true, phone: true },
                  },
                },
              },
            },
          },
          emergencyRequest: true,
        },
      });

      // Initial location seed if coordinates present
      if (ambulance.latitude && ambulance.longitude) {
        await tx.ambulanceLocation.create({
          data: {
            tripId: trip.id,
            latitude: ambulance.latitude,
            longitude: ambulance.longitude,
          },
        });
      }

      // Update emergency status
      await tx.emergencyRequest.update({
        where: { id: emergency.id },
        data: {
          hospitalId: adminProfile.hospitalId,
          status: "AMBULANCE_ASSIGNED",
        },
      });

      return trip;
    }, { timeout: 15000 });

    const { emitUserEvent, emitHospitalEmergencyUpdate } = require("../config/socket");
    if (ambulance.driver?.userId) {
      emitUserEvent(ambulance.driver.userId, "driver:dispatch_assigned", {
        tripId: createdTrip.id,
        emergencyId: emergency.id,
      });
    }
    emitHospitalEmergencyUpdate(adminProfile.hospitalId, {
      emergencyId: emergency.id,
      status: "AMBULANCE_ASSIGNED",
      tripId: createdTrip.id,
    });

    emitTripStatusUpdate(createdTrip.id, {
      tripId: createdTrip.id,
      status: "ASSIGNED",
      trip: createdTrip,
    });

    return res.status(201).json({
      success: true,
      message: `Ambulance ${ambulance.vehicleNo} successfully assigned to emergency`,
      trip: createdTrip,
    });
  } catch (error) {
    console.error("Assign hospital ambulance error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to assign ambulance",
      error: error.message,
    });
  }
};

const updateEmergencyTriage = async (req, res) => {
  try {
    const { id } = req.params;
    const { severity, action, reason } = req.body;
    const allowedSeverities = ["CRITICAL", "URGENT", "MODERATE", "LOW"];

    if (action !== "CONFIRM" && (!reason || !String(reason).trim())) {
      return res.status(400).json({
        success: false,
        message: "A clinical reason is required when changing or escalating triage priority.",
      });
    }

    const adminProfile = await prisma.hospitalAdminProfile.findUnique({
      where: { userId: req.user.userId },
      include: { user: { select: { name: true } } },
    });
    if (!adminProfile) {
      return res.status(403).json({ success: false, message: "Hospital admin profile not found." });
    }

    const emergency = await prisma.emergencyRequest.findUnique({ where: { id } });
    if (!emergency) {
      return res.status(404).json({ success: false, message: "Emergency request not found." });
    }
    if (emergency.hospitalId && emergency.hospitalId !== adminProfile.hospitalId) {
      return res.status(403).json({ success: false, message: "Not authorized for another hospital's emergency." });
    }

    let nextPriority = emergency.priority;
    if (severity && allowedSeverities.includes(String(severity).toUpperCase())) {
      nextPriority = String(severity).toUpperCase();
    } else if (action === "ESCALATE") {
      nextPriority = "CRITICAL";
    }

    const previousPriority = emergency.priority;

    const updated = await prisma.$transaction(async (tx) => {
      const em = await tx.emergencyRequest.update({
        where: { id },
        data: {
          priority: nextPriority,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user.userId,
          action: `TRIAGE_REVIEW_${String(action || "UPDATE").toUpperCase()}`,
          entity: "EmergencyRequest",
          entityId: id,
          metadata: {
            previousPriority,
            newPriority: nextPriority,
            action: String(action || "UPDATE").toUpperCase(),
            reason: reason ? String(reason).trim() : null,
            reviewerName: adminProfile.user?.name || "Hospital Admin",
            hospitalId: adminProfile.hospitalId,
          },
        },
      });

      return em;
    });

    return res.json({
      success: true,
      message: action === "CONFIRM" ? "Triage priority confirmed." : `Triage priority updated to ${nextPriority}.`,
      emergency: updated,
    });
  } catch (error) {
    console.error("Update emergency triage error:", error);
    return res.status(500).json({ success: false, message: "Unable to update triage priority." });
  }
};

const getEmergencyBedDiscovery = async (req, res) => {
  try {
    const patient = await prisma.patientProfile.findUnique({ where: { userId: req.user.userId } });
    if (!patient) {
      return res.status(404).json({ success: false, message: "Patient profile not found." });
    }

    const activeEmergency = req.query.emergencyId
      ? await prisma.emergencyRequest.findFirst({
          where: {
            id: String(req.query.emergencyId),
            patientId: patient.id,
            status: { notIn: ["COMPLETED", "RESOLVED", "CANCELLED"] },
          },
        })
      : await prisma.emergencyRequest.findFirst({
          where: {
            patientId: patient.id,
            status: { notIn: ["COMPLETED", "RESOLVED", "CANCELLED"] },
          },
          orderBy: { createdAt: "desc" },
        });

    if (!activeEmergency) {
      return res.status(403).json({
        success: false,
        message: "Active Emergency Mode session is required to access emergency bed discovery.",
      });
    }

    const latestTriage = await prisma.clinicalTriageAssessment.findFirst({
      where: { emergencyId: activeEmergency.id },
      orderBy: { createdAt: "desc" },
    });

    const symText = `${activeEmergency.symptoms || ""} ${activeEmergency.description || ""} ${latestTriage?.symptoms || ""}`.toLowerCase();
    const isCardiac = /(chest pain|chest pressure|heart|cardiac|mi|angina)/.test(symText);
    const isCritical = activeEmergency.priority === "CRITICAL" || (latestTriage && latestTriage.assignedLevel <= 2);
    const requiredWard = isCardiac ? "CCU" : isCritical ? "ICU" : "EMERGENCY";

    const pLat = req.query.lat ? Number(req.query.lat) : activeEmergency.latitude != null ? Number(activeEmergency.latitude) : null;
    const pLng = req.query.lng ? Number(req.query.lng) : activeEmergency.longitude != null ? Number(activeEmergency.longitude) : null;
    const wardFilter = req.query.ward ? String(req.query.ward).toUpperCase() : null;

    const hospitals = await prisma.hospital.findMany({
      where: {
        verificationStatus: "VERIFIED",
        bedInventoryStatus: "VERIFIED",
        emergencyAvailable: true,
      },
      select: {
        id: true,
        name: true,
        address: true,
        city: true,
        phone: true,
        latitude: true,
        longitude: true,
        emergencyAvailable: true,
        verificationStatus: true,
        bedInventoryStatus: true,
        updatedAt: true,
      },
    });

    const hospitalIds = hospitals.map((h) => h.id);
    const beds = hospitalIds.length
      ? await prisma.hospitalBed.findMany({
          where: { hospitalId: { in: hospitalIds } },
          select: { hospitalId: true, ward: true, status: true, updatedAt: true },
        })
      : [];

    const results = hospitals
      .map((h) => {
        const hBeds = beds.filter((b) => b.hospitalId === h.id);
        const wards = {};
        for (const b of hBeds) {
          if (!wards[b.ward]) wards[b.ward] = { total: 0, available: 0, occupied: 0, reserved: 0, maintenance: 0 };
          wards[b.ward].total += 1;
          if (b.status === "AVAILABLE") wards[b.ward].available += 1;
          else if (b.status === "OCCUPIED") wards[b.ward].occupied += 1;
          else if (b.status === "RESERVED") wards[b.ward].reserved += 1;
          else if (b.status === "MAINTENANCE") wards[b.ward].maintenance += 1;
        }

        let distanceKm = null;
        if (pLat != null && pLng != null && h.latitude != null && h.longitude != null) {
          const toRad = (v) => (v * Math.PI) / 180;
          const R = 6371;
          const dLat = toRad(Number(h.latitude) - pLat);
          const dLon = toRad(Number(h.longitude) - pLng);
          const a =
            Math.sin(dLat / 2) ** 2 +
            Math.cos(toRad(pLat)) * Math.cos(toRad(Number(h.latitude))) * Math.sin(dLon / 2) ** 2;
          distanceKm = Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
        }

        const reqAvail = h.wards?.[requiredWard]?.available || 0;
        const icuAvail = h.wards?.ICU?.available || 0;
        const emAvail = h.wards?.EMERGENCY?.available || 0;
        const hasRequiredBed = reqAvail > 0;
        const hasFallbackCapacity = !hasRequiredBed && (requiredWard === "CCU" ? icuAvail > 0 : emAvail > 0);
        const suitabilityReason = hasRequiredBed
          ? `Clinically suitable: ${reqAvail} available ${requiredWard} bed(s)`
          : hasFallbackCapacity
          ? `Fallback capacity only (clinician review required — no ${requiredWard} beds confirmed)`
          : `No ${requiredWard} beds currently confirmed`;
        const estimatedTravelMinutes = distanceKm != null ? Math.max(5, Math.round((distanceKm / 30) * 60)) : null;

        return {
          ...h,
          distanceKm,
          estimatedTravelMinutes,
          etaIsApproximate: estimatedTravelMinutes != null,
          hasRequiredBed,
          hasFallbackCapacity,
          suitabilityReason,
          totalBeds: hBeds.length,
          availableBeds: hBeds.filter((b) => b.status === "AVAILABLE").length,
          wards,
        };
      })
      .filter((h) => (!wardFilter || (h.wards[wardFilter]?.available || 0) > 0))
      .sort((a, b) => {
        if (a.hasRequiredBed !== b.hasRequiredBed) return a.hasRequiredBed ? -1 : 1;
        if (a.distanceKm != null && b.distanceKm != null) return a.distanceKm - b.distanceKm;
        if (a.distanceKm != null) return -1;
        if (b.distanceKm != null) return 1;
        return b.availableBeds - a.availableBeds;
      });

    const reservedBed = await prisma.hospitalBed.findFirst({
      where: {
        emergencyId: activeEmergency.id,
        OR: [
          { status: "OCCUPIED" },
          { status: "RESERVED", reservedUntil: null },
          { status: "RESERVED", reservedUntil: { gt: new Date() } },
        ],
      },
      select: { id: true, bedNumber: true, ward: true, status: true, reservedUntil: true, hospitalId: true },
    });

    console.info("[EmergencyBedDiscovery]", {
      emergencyId: activeEmergency.id,
      requiredWard,
      wardFilter: wardFilter || "ALL",
      approvedHospitalsCount: results.length,
    });

    return res.json({
      success: true,
      emergencyId: activeEmergency.id,
      emergencyStatus: activeEmergency.status,
      requiredWard,
      triageSummary: latestTriage
        ? { assignedLevel: latestTriage.assignedLevel, redFlags: latestTriage.redFlags }
        : null,
      reservedBed,
      hospitals: results,
      lastUpdated: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Emergency bed discovery error:", error);
    return res.status(500).json({ success: false, message: "Unable to load emergency bed discovery." });
  }
};

const confirmEmergencyAdmission = async (req, res) => {
  try {
    const adminProfile = await prisma.hospitalAdminProfile.findUnique({
      where: { userId: req.user.userId },
      include: { hospital: { select: { id: true, name: true } } },
    });

    if (!adminProfile || !adminProfile.hospitalId) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized as a hospital administrator",
      });
    }

    const { bedId, admittingDoctorId, admissionReason } = req.body || {};
    if (!bedId || !admittingDoctorId) {
      return res.status(400).json({
        success: false,
        message: "bedId and admittingDoctorId are required.",
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      const emergency = await tx.emergencyRequest.findUnique({
        where: { id: req.params.id },
        include: {
          patient: { include: { user: { select: { id: true, name: true } } } },
          ambulanceTrip: true,
        },
      });

      if (!emergency) {
        throw new Error("EMERGENCY_NOT_FOUND");
      }
      if (emergency.hospitalId !== adminProfile.hospitalId) {
        throw new Error("WRONG_HOSPITAL");
      }
      if (["COMPLETED", "RESOLVED", "CANCELLED"].includes(emergency.status)) {
        throw new Error("DUPLICATE_ADMISSION");
      }

      if (
        emergency.ambulanceTrip &&
        !["ARRIVED", "COMPLETED"].includes(emergency.ambulanceTrip.status)
      ) {
        throw new Error("AMBULANCE_NOT_ARRIVED");
      }

      const affiliation = await tx.doctorHospitalAffiliation.findFirst({
        where: {
          doctorId: admittingDoctorId,
          hospitalId: adminProfile.hospitalId,
          verificationStatus: "VERIFIED",
        },
        include: { doctor: { include: { user: { select: { id: true, name: true } } } } },
      });
      if (!affiliation) {
        throw new Error("DOCTOR_NOT_AFFILIATED");
      }

      const bedClaim = await tx.hospitalBed.updateMany({
        where: {
          id: bedId,
          hospitalId: adminProfile.hospitalId,
          status: "RESERVED",
          emergencyId: emergency.id,
          patientId: emergency.patientId,
        },
        data: {
          status: "OCCUPIED",
          admittingDoctorId: affiliation.doctorId,
          admittingDoctor: affiliation.doctor?.user?.name || "Affiliated Doctor",
          department: affiliation.department || "EMERGENCY",
          admissionReason: admissionReason ? String(admissionReason).trim() : emergency.symptoms,
          admittedAt: new Date(),
        },
      });

      if (bedClaim.count === 0) {
        throw new Error("BED_NOT_RESERVED_FOR_EMERGENCY");
      }

      const updatedBed = await tx.hospitalBed.findUnique({ where: { id: bedId } });

      const updatedEmergency = await tx.emergencyRequest.update({
        where: { id: emergency.id },
        data: { status: "COMPLETED" },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user.userId,
          action: "EMERGENCY_ADMISSION_CONFIRMED",
          entity: "EmergencyRequest",
          entityId: emergency.id,
          metadata: {
            hospitalId: adminProfile.hospitalId,
            bedId: updatedBed.id,
            bedNumber: updatedBed.bedNumber,
            admittingDoctorId: affiliation.doctorId,
            patientId: emergency.patientId,
          },
        },
      });

      return {
        emergency: updatedEmergency,
        bed: updatedBed,
        patientUserId: emergency.patient?.user?.id || null,
        doctorUserId: affiliation.doctor?.user?.id || null,
      };
    });

    if (result.patientUserId) {
      emitUserEvent(result.patientUserId, "emergency:update", {
        emergencyId: result.emergency.id,
        status: result.emergency.status,
        bed: result.bed,
      });
    }
    if (result.doctorUserId) {
      emitUserEvent(result.doctorUserId, "emergency:update", {
        emergencyId: result.emergency.id,
        bed: result.bed,
      });
    }

    return res.json({
      success: true,
      message: "Emergency admission confirmed.",
      emergency: result.emergency,
      bed: result.bed,
    });
  } catch (error) {
    if (error.message === "EMERGENCY_NOT_FOUND") {
      return res.status(404).json({ success: false, message: "Emergency request not found." });
    }
    if (error.message === "WRONG_HOSPITAL") {
      return res.status(403).json({ success: false, message: "Emergency is not assigned to your hospital." });
    }
    if (error.message === "DUPLICATE_ADMISSION") {
      return res.status(409).json({ success: false, message: "Patient is already admitted for this emergency." });
    }
    if (error.message === "AMBULANCE_NOT_ARRIVED") {
      return res.status(400).json({ success: false, message: "Ambulance arrival must be confirmed first." });
    }
    if (error.message === "DOCTOR_NOT_AFFILIATED") {
      return res.status(400).json({ success: false, message: "Admitting doctor is not verified for this hospital." });
    }
    if (error.message === "BED_NOT_RESERVED_FOR_EMERGENCY") {
      return res.status(400).json({ success: false, message: "Bed is not reserved for this emergency and patient." });
    }
    console.error("Confirm emergency admission error:", error);
    return res.status(500).json({ success: false, message: "Unable to confirm emergency admission." });
  }
};

module.exports = {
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
};
