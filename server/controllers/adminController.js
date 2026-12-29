
const { prisma } = require("../config/prisma");

const handleError = (res, error, message) => {
  console.error(message, error);
  return res.status(500).json({ success: false, message });
};

// GET /api/admin/dashboard
const getDashboardStats = async (req, res) => {
  try {
    const [
      patients,
      doctors,
      pendingDoctors,
      verifiedDoctors,
      hospitals,
      pendingHospitals,
      verifiedHospitals,
      appointments,
      emergencies,
      ambulanceTrips,
      homeVisits,
    ] = await Promise.all([
      prisma.patientProfile.count(),
      prisma.doctorProfile.count(),
      prisma.doctorProfile.count({
        where: { verificationStatus: "PENDING" },
      }),
      prisma.doctorProfile.count({
        where: { verificationStatus: "VERIFIED" },
      }),
      prisma.hospital.count(),
      prisma.hospital.count({
        where: { verificationStatus: "PENDING" },
      }),
      prisma.hospital.count({
        where: { verificationStatus: "VERIFIED" },
      }),
      prisma.appointment.count(),
      prisma.emergencyRequest.count(),
      prisma.ambulanceTrip.count(),
      prisma.homeVisit.count(),
    ]);

    return res.json({
      success: true,
      dashboard: {
        patients,
        doctors,
        pendingDoctors,
        verifiedDoctors,
        hospitals,
        pendingHospitals,
        verifiedHospitals,
        appointments,
        emergencies,
        ambulanceTrips,
        homeVisits,
      },
    });
  } catch (error) {
    return handleError(res, error, "Unable to load admin dashboard.");
  }
};

// GET /api/admin/doctors?status=PENDING
const getDoctorsForReview = async (req, res) => {
  try {
    const status = String(req.query.status || "PENDING").toUpperCase();
    const allowed = ["PENDING", "VERIFIED", "REJECTED"];

    if (!allowed.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid verification status.",
      });
    }

    const doctors = await prisma.doctorProfile.findMany({
      where: { verificationStatus: status },
      include: {
        user: {
          select: { id: true, name: true, email: true, phone: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return res.json({ success: true, count: doctors.length, doctors });
  } catch (error) {
    return handleError(res, error, "Unable to retrieve doctors.");
  }
};

// PATCH /api/admin/doctors/:id/verification
const updateDoctorVerification = async (req, res) => {
  try {
    const { status } = req.body;
    const allowed = ["VERIFIED", "REJECTED", "PENDING"];

    if (!allowed.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be VERIFIED, REJECTED, or PENDING.",
      });
    }

    const doctor = await prisma.doctorProfile.findUnique({
      where: { id: req.params.id },
    });

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: "Doctor profile not found.",
      });
    }

    const updated = await prisma.doctorProfile.update({
      where: { id: doctor.id },
      data: { verificationStatus: status },
      include: {
        user: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user.userId,
        action: "DOCTOR_VERIFICATION_UPDATED",
        entity: "DoctorProfile",
        entityId: doctor.id,
        metadata: { status },
      },
    });

    return res.json({
      success: true,
      message: `Doctor status updated to ${status}.`,
      doctor: updated,
    });
  } catch (error) {
    return handleError(res, error, "Unable to update doctor verification.");
  }
};

// GET /api/admin/hospitals?status=PENDING
const getHospitalsForReview = async (req, res) => {
  try {
    const rawStatus = req.query.status ? String(req.query.status).toUpperCase() : "ALL";
    const allowed = ["ALL", "PENDING", "VERIFIED", "REJECTED"];

    if (!allowed.includes(rawStatus)) {
      return res.status(400).json({
        success: false,
        message: "Invalid verification status.",
      });
    }

    const where = rawStatus === "ALL" ? {} : { verificationStatus: rawStatus };

    const hospitals = await prisma.hospital.findMany({
      where,
      include: {
        admins: {
          include: {
            user: {
              select: { id: true, name: true, email: true, phone: true },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const hospitalIds = hospitals.map((h) => h.id);
    const allBeds = hospitalIds.length
      ? await prisma.hospitalBed.findMany({
          where: { hospitalId: { in: hospitalIds } },
          select: { hospitalId: true, ward: true, status: true },
        })
      : [];

    const bedsByHospital = new Map();
    for (const b of allBeds) {
      if (!bedsByHospital.has(b.hospitalId)) {
        bedsByHospital.set(b.hospitalId, []);
      }
      bedsByHospital.get(b.hospitalId).push(b);
    }

    const enrichedHospitals = hospitals.map((h) => {
      const hBeds = bedsByHospital.get(h.id) || [];
      const wardCounts = {};
      for (const b of hBeds) {
        if (!wardCounts[b.ward]) {
          wardCounts[b.ward] = { total: 0, available: 0, occupied: 0, maintenance: 0 };
        }
        wardCounts[b.ward].total += 1;
        if (b.status === "AVAILABLE") wardCounts[b.ward].available += 1;
        else if (b.status === "OCCUPIED" || b.status === "RESERVED") wardCounts[b.ward].occupied += 1;
        else if (b.status === "MAINTENANCE") wardCounts[b.ward].maintenance += 1;
      }
      return {
        ...h,
        totalBeds: hBeds.length,
        wardCounts,
      };
    });

    return res.json({ success: true, count: enrichedHospitals.length, hospitals: enrichedHospitals });
  } catch (error) {
    console.error("getHospitalsForReview error:", error);
    return handleError(res, error, "Unable to retrieve hospitals.");
  }
};

// PATCH /api/admin/hospitals/:id/verification
const updateHospitalVerification = async (req, res) => {
  try {
    const { status } = req.body;
    const allowed = ["VERIFIED", "REJECTED", "PENDING"];

    if (!allowed.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be VERIFIED, REJECTED, or PENDING.",
      });
    }

    const hospital = await prisma.hospital.findUnique({
      where: { id: req.params.id },
    });

    if (!hospital) {
      return res.status(404).json({
        success: false,
        message: "Hospital not found.",
      });
    }

    const updated = await prisma.hospital.update({
      where: { id: hospital.id },
      data: { verificationStatus: status },
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user.userId,
        action: "HOSPITAL_VERIFICATION_UPDATED",
        entity: "Hospital",
        entityId: hospital.id,
        metadata: { status },
      },
    });

    return res.json({
      success: true,
      message: `Hospital status updated to ${status}.`,
      hospital: updated,
    });
  } catch (error) {
    return handleError(res, error, "Unable to update hospital verification.");
  }
};

// POST /api/admin/hospital-schemes
const createHospitalScheme = async (req, res) => {
  try {
    const { hospitalId, schemeId, treatmentId, notes } = req.body;

    if (
      typeof hospitalId !== "string" ||
      typeof schemeId !== "string" ||
      !hospitalId.trim() ||
      !schemeId.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Hospital ID and scheme ID are required.",
      });
    }

    const [hospital, scheme] = await Promise.all([
      prisma.hospital.findUnique({ where: { id: hospitalId } }),
      prisma.scheme.findUnique({ where: { id: schemeId } }),
    ]);

    if (!hospital || !scheme) {
      return res.status(404).json({
        success: false,
        message: "Hospital or scheme not found.",
      });
    }

    if (treatmentId) {
      const treatment = await prisma.treatment.findFirst({
        where: { id: treatmentId, hospitalId },
      });

      if (!treatment) {
        return res.status(400).json({
          success: false,
          message: "Treatment does not belong to this hospital.",
        });
      }
    }

    const hospitalScheme = await prisma.hospitalScheme.create({
      data: {
        hospitalId,
        schemeId,
        treatmentId: treatmentId || null,
        notes: typeof notes === "string" ? notes.trim() || null : null,
      },
      include: {
        hospital: { select: { id: true, name: true } },
        scheme: true,
        treatment: true,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user.userId,
        action: "HOSPITAL_SCHEME_CREATED",
        entity: "HospitalScheme",
        entityId: hospitalScheme.id,
        metadata: { hospitalId, schemeId, treatmentId: treatmentId || null },
      },
    });

    return res.status(201).json({
      success: true,
      message: "Hospital scheme added.",
      hospitalScheme,
    });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "This hospital-scheme-treatment combination already exists.",
      });
    }
    return handleError(res, error, "Unable to create hospital scheme.");
  }
};

// GET /api/admin/audit-logs
const getAuditLogs = async (req, res) => {
  try {
    const logs = await prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return res.json({ success: true, count: logs.length, logs });
  } catch (error) {
    return handleError(res, error, "Unable to retrieve audit logs.");
  }
};

module.exports = {
  getDashboardStats,
  getDoctorsForReview,
  updateDoctorVerification,
  getHospitalsForReview,
  updateHospitalVerification,
  createHospitalScheme,
  getAuditLogs,
};
