const { prisma } = require("../config/prisma");

const geocodeCacheAttempted = new Set();

/**
 * Geocode a hospital's registered address using OpenStreetMap Nominatim
 * only when coordinates are missing in the database. Never fabricates coordinates.
 */
async function ensureHospitalCoordinates(hospital) {
  if (hospital.latitude != null && hospital.longitude != null) {
    return {
      latitude: Number(hospital.latitude),
      longitude: Number(hospital.longitude),
      coordinateSource: "database",
    };
  }

  if (geocodeCacheAttempted.has(hospital.id)) {
    return { latitude: null, longitude: null, coordinateSource: null };
  }
  geocodeCacheAttempted.add(hospital.id);

  const queryParts = [
    hospital.address,
    hospital.city,
    hospital.state,
    hospital.pincode,
    "India",
  ].filter(Boolean);

  if (queryParts.length < 2) {
    return { latitude: null, longitude: null, coordinateSource: null };
  }

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
      queryParts.join(", ")
    )}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);

    const response = await fetch(url, {
      headers: {
        "User-Agent": "HealthConnect-AI/1.0 (Hospital Directory Geocoding)",
        Accept: "application/json",
      },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!response.ok) {
      return { latitude: null, longitude: null, coordinateSource: null };
    }

    const matches = await response.json();
    const top = Array.isArray(matches) ? matches[0] : null;
    const lat = top ? parseFloat(top.lat) : NaN;
    const lng = top ? parseFloat(top.lon) : NaN;

    if (!isNaN(lat) && !isNaN(lng) && isFinite(lat) && isFinite(lng)) {
      await prisma.hospital.update({
        where: { id: hospital.id },
        data: {
          latitude: lat,
          longitude: lng,
        },
      });
      return {
        latitude: lat,
        longitude: lng,
        coordinateSource: "geocoded",
      };
    }
  } catch (geoErr) {
    console.warn(`Geocoding skipped/failed for hospital ${hospital.id}:`, geoErr.message);
  }

  return { latitude: null, longitude: null, coordinateSource: null };
}

// GET /api/hospitals
// Query params: search, city, specialty, treatment, emergencyOnly
const getHospitals = async (req, res) => {
  try {
    const search = String(req.query.search || "").trim();
    const city = String(req.query.city || "").trim();
    const specialty = String(req.query.specialty || "").trim();
    const treatment = String(req.query.treatment || "").trim();
    const emergencyOnly = req.query.emergencyOnly === "true";

    // Validate parameter lengths
    if (
      search.length > 100 ||
      city.length > 100 ||
      specialty.length > 100 ||
      treatment.length > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Search parameters must be 100 characters or fewer.",
      });
    }

    const where = {
      verificationStatus: "VERIFIED",
    };

    if (city) {
      where.city = {
        contains: city,
        mode: "insensitive",
      };
    }

    if (emergencyOnly) {
      where.emergencyAvailable = true;
    }

    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { address: { contains: search, mode: "insensitive" } },
        { city: { contains: search, mode: "insensitive" } },
        { state: { contains: search, mode: "insensitive" } },
      ];
    }

    // Filter by specialty (treatment category) or treatment procedure name
    if (specialty || treatment) {
      const treatmentConditions = {};
      if (specialty) {
        treatmentConditions.category = {
          contains: specialty,
          mode: "insensitive",
        };
      }
      if (treatment) {
        treatmentConditions.name = {
          contains: treatment,
          mode: "insensitive",
        };
      }
      where.treatments = {
        some: treatmentConditions,
      };
    }

    const hospitals = await prisma.hospital.findMany({
      where,
      include: {
        treatments: {
          select: {
            id: true,
            name: true,
            category: true,
            minCost: true,
            maxCost: true,
          },
          orderBy: { name: "asc" },
        },
        hospitalSchemes: {
          include: {
            scheme: {
              select: {
                id: true,
                name: true,
                code: true,
                authority: true,
              },
            },
          },
        },
      },
      orderBy: [{ emergencyAvailable: "desc" }, { name: "asc" }],
      take: 100,
    });

    // Extract dynamic filters across all verified facilities for client dropdowns
    const allVerifiedHospitals = await prisma.hospital.findMany({
      where: { verificationStatus: "VERIFIED" },
      select: {
        city: true,
        treatments: {
          select: { category: true },
        },
      },
    });

    const availableCities = [
      ...new Set(allVerifiedHospitals.map((h) => h.city).filter(Boolean)),
    ].sort();

    const availableSpecialties = [
      ...new Set(
        allVerifiedHospitals.flatMap((h) =>
          h.treatments.map((t) => t.category).filter(Boolean)
        )
      ),
    ].sort();

    const results = await Promise.all(
      hospitals.map(async (h) => {
        const specialties = [
          ...new Set(h.treatments.map((t) => t.category).filter(Boolean)),
        ];

        const acceptedSchemes = [
          ...new Map(
            h.hospitalSchemes.map((hs) => [
              hs.scheme.id,
              {
                id: hs.scheme.id,
                name: hs.scheme.name,
                code: hs.scheme.code,
                authority: hs.scheme.authority,
              },
            ])
          ).values(),
        ];

        const coords = await ensureHospitalCoordinates(h);

        return {
          id: h.id,
          name: h.name,
          registrationNumber: h.registrationNumber,
          address: h.address,
          city: h.city,
          state: h.state,
          pincode: h.pincode,
          phone: h.phone,
          latitude: coords.latitude,
          longitude: coords.longitude,
          coordinateSource: coords.coordinateSource,
          emergencyAvailable: h.emergencyAvailable,
          verificationStatus: h.verificationStatus,
          isDemoListing: true,
          specialties,
          treatmentsCount: h.treatments.length,
          schemesCount: acceptedSchemes.length,
          acceptedSchemes,
          sampleTreatments: h.treatments.slice(0, 4).map((t) => ({
            id: t.id,
            name: t.name,
            category: t.category,
            minCost: t.minCost != null ? Number(t.minCost) : null,
            maxCost: t.maxCost != null ? Number(t.maxCost) : null,
          })),
          createdAt: h.createdAt,
          updatedAt: h.updatedAt,
        };
      })
    );

    res.json({
      success: true,
      count: results.length,
      hospitals: results,
      filters: {
        availableCities,
        availableSpecialties,
      },
      note: "Prototype listings: Hospital details, emergency capabilities, and pricing are demonstration records and not official medical representations.",
    });
  } catch (error) {
    console.error("Get hospitals error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to fetch hospitals.",
    });
  }
};

// GET /api/hospitals/:id
const getHospitalById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id || typeof id !== "string") {
      return res.status(400).json({
        success: false,
        message: "Invalid hospital identifier.",
      });
    }

    const hospital = await prisma.hospital.findFirst({
      where: {
        id,
        verificationStatus: "VERIFIED",
      },
      include: {
        treatments: {
          include: {
            hospitalSchemes: {
              include: {
                scheme: {
                  select: {
                    id: true,
                    name: true,
                    code: true,
                    authority: true,
                  },
                },
              },
            },
          },
          orderBy: [{ category: "asc" }, { name: "asc" }],
        },
        hospitalSchemes: {
          include: {
            scheme: true,
            treatment: {
              select: {
                id: true,
                name: true,
                category: true,
              },
            },
          },
        },
      },
    });

    if (!hospital) {
      return res.status(404).json({
        success: false,
        message: "Verified hospital facility not found.",
      });
    }

    const specialties = [
      ...new Set(hospital.treatments.map((t) => t.category).filter(Boolean)),
    ];

    const formattedTreatments = hospital.treatments.map((t) => {
      const min = t.minCost != null ? Number(t.minCost) : null;
      const max = t.maxCost != null ? Number(t.maxCost) : null;
      let pricingStatus = "NOT_DISCLOSED";
      if (min != null && max != null) {
        pricingStatus = "RANGE_AVAILABLE";
      } else if (min != null || max != null) {
        pricingStatus = "PARTIAL_ESTIMATE";
      }

      return {
        id: t.id,
        name: t.name,
        category: t.category,
        description: t.description,
        minCost: min,
        maxCost: max,
        currency: "INR",
        currencySymbol: "₹",
        pricingStatus,
        priceSource: "Hospital Tariff Disclosures (Demo Data)",
        updatedAt: t.updatedAt,
        acceptedSchemes: t.hospitalSchemes.map((hs) => ({
          id: hs.scheme.id,
          name: hs.scheme.name,
          code: hs.scheme.code,
          authority: hs.scheme.authority,
        })),
      };
    });

    const formattedSchemes = hospital.hospitalSchemes.map((hs) => ({
      id: hs.id,
      schemeId: hs.scheme.id,
      name: hs.scheme.name,
      code: hs.scheme.code,
      authority: hs.scheme.authority,
      description: hs.scheme.description,
      treatment: hs.treatment
        ? {
            id: hs.treatment.id,
            name: hs.treatment.name,
            category: hs.treatment.category,
          }
        : null,
      coverageScope: hs.treatment
        ? `Specific to ${hs.treatment.name}`
        : "Hospital-wide / General Inpatient Packages",
      notes: hs.notes,
      isDemoPartnership: true,
    }));

    const coords = await ensureHospitalCoordinates(hospital);

    res.json({
      success: true,
      hospital: {
        id: hospital.id,
        name: hospital.name,
        registrationNumber: hospital.registrationNumber,
        address: hospital.address,
        city: hospital.city,
        state: hospital.state,
        pincode: hospital.pincode,
        phone: hospital.phone,
        latitude: coords.latitude,
        longitude: coords.longitude,
        coordinateSource: coords.coordinateSource,
        emergencyAvailable: hospital.emergencyAvailable,
        verificationStatus: hospital.verificationStatus,
        isDemoListing: true,
        specialties,
        treatments: formattedTreatments,
        hospitalSchemes: formattedSchemes,
        createdAt: hospital.createdAt,
        updatedAt: hospital.updatedAt,
      },
      note: "Prototype listing: Information provided is for demonstration purposes only. Not an official insurance quotation or hospital agreement.",
    });
  } catch (error) {
    console.error("Get hospital error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to fetch hospital details.",
    });
  }
};

const getHospitalAdminOverview = async (req, res) => {
  try {
    const adminProfile = await prisma.hospitalAdminProfile.findUnique({
      where: { userId: req.user.userId },
      include: { hospital: true },
    });
    if (!adminProfile) {
      return res.status(403).json({ success: false, message: "Hospital admin profile not found." });
    }

    const hospitalId = adminProfile.hospitalId;

    const [emergencies, ambulances, affiliations, admins, auditLogs] = await Promise.all([
      prisma.emergencyRequest.findMany({
        where: { OR: [{ hospitalId }, { hospitalId: null }] },
        select: { id: true, status: true, priority: true, createdAt: true },
      }),
      prisma.ambulance.findMany({
        where: { hospitalId },
        include: {
          trips: {
            where: { status: { notIn: ["COMPLETED", "CANCELLED"] } },
            select: { id: true, status: true },
          },
        },
        orderBy: { vehicleNo: "asc" },
      }),
      prisma.doctorHospitalAffiliation.findMany({
        where: { hospitalId },
        include: {
          doctor: {
            include: {
              user: { select: { id: true, name: true, phone: true, email: true, profilePhotoUrl: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.hospitalAdminProfile.findMany({
        where: { hospitalId },
        include: { user: { select: { id: true, name: true, email: true, phone: true } } },
      }),
      prisma.auditLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
    ]);

    const totalEmergencies = emergencies.length;
    const pendingTriage = emergencies.filter((e) => e.status === "REQUESTED" || e.status === "HOSPITAL_ASSIGNED").length;
    const dispatched = emergencies.filter((e) => e.status === "AMBULANCE_ASSIGNED").length;
    const completed = emergencies.filter((e) => e.status === "COMPLETED" || e.status === "RESOLVED").length;

    const priorityBreakdown = {
      CRITICAL: emergencies.filter((e) => e.priority === "CRITICAL").length,
      URGENT: emergencies.filter((e) => e.priority === "URGENT").length,
      MODERATE: emergencies.filter((e) => e.priority === "MODERATE").length,
      LOW: emergencies.filter((e) => e.priority === "LOW").length,
    };

    return res.json({
      success: true,
      hospital: adminProfile.hospital,
      metrics: {
        totalEmergencies,
        pendingTriage,
        dispatched,
        completed,
        completionRate: totalEmergencies > 0 ? Math.round((completed / totalEmergencies) * 100) : 0,
        availableAmbulances: ambulances.filter((a) => a.status === "AVAILABLE").length,
        totalAmbulances: ambulances.length,
        enRouteAmbulances: ambulances.filter((a) => a.trips.length > 0).length,
        priorityBreakdown,
      },
      staff: {
        doctors: affiliations
          .filter((a) => a.verificationStatus === "VERIFIED")
          .map((a) => ({
            affiliationId: a.id,
            id: a.doctor.id,
            name: a.doctor.user?.name,
            email: a.doctor.user?.email,
            phone: a.doctor.user?.phone,
            profilePhotoUrl: a.doctor.profilePhotoUrl || a.doctor.user?.profilePhotoUrl || null,
            specialization: a.doctor.specialization,
            qualification: a.doctor.qualification,
            registrationNumber: a.doctor.registrationNumber,
            experienceYears: a.doctor.experienceYears,
            department: a.department || a.doctor.department,
            isPrimary: a.isPrimary,
            verificationStatus: a.verificationStatus,
          })),
        pendingDoctors: affiliations
          .filter((a) => a.verificationStatus === "PENDING")
          .map((a) => ({
            affiliationId: a.id,
            id: a.doctor.id,
            name: a.doctor.user?.name,
            email: a.doctor.user?.email,
            phone: a.doctor.user?.phone,
            profilePhotoUrl: a.doctor.profilePhotoUrl || a.doctor.user?.profilePhotoUrl || null,
            specialization: a.doctor.specialization,
            qualification: a.doctor.qualification,
            registrationNumber: a.doctor.registrationNumber,
            experienceYears: a.doctor.experienceYears,
            department: a.department || a.doctor.department,
            verificationStatus: a.verificationStatus,
            createdAt: a.createdAt,
          })),
        rejectedDoctors: affiliations
          .filter((a) => a.verificationStatus === "REJECTED")
          .map((a) => ({
            affiliationId: a.id,
            id: a.doctor.id,
            name: a.doctor.user?.name,
            email: a.doctor.user?.email,
            phone: a.doctor.user?.phone,
            specialization: a.doctor.specialization,
            qualification: a.doctor.qualification,
            department: a.department || a.doctor.department,
            verificationStatus: a.verificationStatus,
            updatedAt: a.updatedAt,
          })),
        admins: admins.map((a) => ({
          id: a.id,
          name: a.user?.name,
          email: a.user?.email,
          phone: a.user?.phone,
        })),
      },
      auditLogs,
    });
  } catch (error) {
    console.error("Get hospital admin overview error:", error);
    return res.status(500).json({ success: false, message: "Unable to load hospital overview." });
  }
};

const updateHospitalAdminProfile = async (req, res) => {
  try {
    const adminProfile = await prisma.hospitalAdminProfile.findUnique({
      where: { userId: req.user.userId },
    });
    if (!adminProfile) {
      return res.status(403).json({ success: false, message: "Hospital admin profile not found." });
    }

    const { phone, address, city, state, pincode, emergencyAvailable } = req.body;
    const updated = await prisma.hospital.update({
      where: { id: adminProfile.hospitalId },
      data: {
        ...(phone !== undefined ? { phone: phone || null } : {}),
        ...(address !== undefined ? { address: address || null } : {}),
        ...(city !== undefined ? { city: city || null } : {}),
        ...(state !== undefined ? { state: state || null } : {}),
        ...(pincode !== undefined ? { pincode: pincode || null } : {}),
        ...(typeof emergencyAvailable === "boolean" ? { emergencyAvailable } : {}),
      },
    });

    return res.json({ success: true, message: "Hospital profile updated.", hospital: updated });
  } catch (error) {
    console.error("Update hospital admin profile error:", error);
    return res.status(500).json({ success: false, message: "Unable to update hospital profile." });
  }
};

const addHospitalAmbulance = async (req, res) => {
  try {
    const adminProfile = await prisma.hospitalAdminProfile.findUnique({
      where: { userId: req.user.userId },
    });
    if (!adminProfile) {
      return res.status(403).json({ success: false, message: "Hospital admin profile not found." });
    }

    const { vehicleNo, vehicleType, ambulanceType, status } = req.body;
    if (!vehicleNo || !String(vehicleNo).trim()) {
      return res.status(400).json({ success: false, message: "Vehicle registration number is required." });
    }

    const created = await prisma.ambulance.create({
      data: {
        hospital: { connect: { id: adminProfile.hospitalId } },
        vehicleNo: String(vehicleNo).trim().toUpperCase(),
        ambulanceType: ambulanceType || vehicleType || "BLS",
        status: status || "AVAILABLE",
      },
    });

    return res.status(201).json({ success: true, message: "Ambulance added to fleet.", ambulance: created });
  } catch (error) {
    console.error("Add hospital ambulance error:", error);
    return res.status(500).json({ success: false, message: error?.code === "P2002" ? "Vehicle number already exists." : "Unable to add ambulance." });
  }
};

const updateHospitalAmbulance = async (req, res) => {
  try {
    const adminProfile = await prisma.hospitalAdminProfile.findUnique({
      where: { userId: req.user.userId },
    });
    if (!adminProfile) {
      return res.status(403).json({ success: false, message: "Hospital admin profile not found." });
    }

    const amb = await prisma.ambulance.findUnique({
      where: { id: req.params.ambulanceId },
      include: {
        trips: {
          where: { status: { notIn: ["COMPLETED", "CANCELLED"] } },
          select: { id: true },
        },
      },
    });
    if (!amb || amb.hospitalId !== adminProfile.hospitalId) {
      return res.status(404).json({ success: false, message: "Ambulance not found for your hospital." });
    }

    const { status, isAvailable, vehicleType, ambulanceType } = req.body;
    const nextStatus = status || (typeof isAvailable === "boolean" ? (isAvailable ? "AVAILABLE" : "MAINTENANCE") : undefined);

    if (amb.status === "ON_TRIP" || (nextStatus === "AVAILABLE" && amb.trips.length > 0)) {
      return res.status(409).json({
        success: false,
        message: "Cannot change ambulance status while it is ON_TRIP or assigned to an active emergency.",
      });
    }

    const updated = await prisma.ambulance.update({
      where: { id: amb.id },
      data: {
        ...(nextStatus ? { status: nextStatus } : {}),
        ...(ambulanceType || vehicleType ? { ambulanceType: ambulanceType || vehicleType } : {}),
      },
    });

    return res.json({ success: true, message: "Ambulance updated.", ambulance: updated });
  } catch (error) {
    console.error("Update hospital ambulance error:", error);
    return res.status(500).json({ success: false, message: "Unable to update ambulance." });
  }
};

function evaluateClinicalTriage(vitals) {
  const redFlags = [];
  let level = 5;

  const spo2 = vitals.spo2 != null && vitals.spo2 !== "" ? Number(vitals.spo2) : null;
  const bpSys = vitals.bpSystolic != null && vitals.bpSystolic !== "" ? Number(vitals.bpSystolic) : null;
  const hr = vitals.heartRate != null && vitals.heartRate !== "" ? Number(vitals.heartRate) : null;
  const rr = vitals.respiratoryRate != null && vitals.respiratoryRate !== "" ? Number(vitals.respiratoryRate) : null;
  const temp = vitals.temperature != null && vitals.temperature !== "" ? Number(vitals.temperature) : null;
  const pain = vitals.painScore != null && vitals.painScore !== "" ? Number(vitals.painScore) : null;
  const avpu = String(vitals.consciousnessLevel || "").toUpperCase();
  const symText = String(vitals.symptoms || "").toLowerCase();

  if (avpu === "UNRESPONSIVE" || avpu === "U") {
    redFlags.push("Unresponsive consciousness level");
    level = Math.min(level, 1);
  } else if (avpu === "PAIN" || avpu === "P") {
    redFlags.push("Responds only to pain");
    level = Math.min(level, 2);
  }

  if (spo2 !== null && spo2 < 90) {
    redFlags.push(`Critical hypoxia (SpO2 ${spo2}%)`);
    level = Math.min(level, 1);
  } else if (spo2 !== null && spo2 < 94) {
    redFlags.push(`Low oxygen saturation (SpO2 ${spo2}%)`);
    level = Math.min(level, 2);
  }

  if (bpSys !== null && bpSys < 90) {
    redFlags.push(`Hypotension (SBP ${bpSys} mmHg)`);
    level = Math.min(level, 1);
  } else if (bpSys !== null && bpSys >= 180) {
    redFlags.push(`Severe hypertension (SBP ${bpSys} mmHg)`);
    level = Math.min(level, 2);
  }

  if (hr !== null && (hr > 130 || hr < 45)) {
    redFlags.push(`Critical heart rate (${hr} bpm)`);
    level = Math.min(level, 1);
  } else if (hr !== null && (hr > 110 || hr < 55)) {
    redFlags.push(`Abnormal heart rate (${hr} bpm)`);
    level = Math.min(level, 2);
  }

  if (rr !== null && (rr > 28 || rr < 10)) {
    redFlags.push(`Critical respiratory rate (${rr}/min)`);
    level = Math.min(level, 1);
  }

  if (temp !== null && temp >= 39.5) {
    redFlags.push(`High fever (${temp}°C)`);
    level = Math.min(level, 2);
  }

  if (pain !== null && pain >= 8) {
    redFlags.push(`Severe pain (${pain}/10)`);
    level = Math.min(level, 2);
  } else if (pain !== null && pain >= 5) {
    level = Math.min(level, 3);
  }

  if (/(chest pain|chest pressure|shortness of breath|difficulty breathing|seizure|uncontrolled bleeding|stroke|facial droop|speech difficulty)/.test(symText)) {
    redFlags.push("Critical symptom red flag reported");
    level = Math.min(level, 2);
  } else if (symText.trim().length > 0 && level > 3) {
    level = 3;
  }

  return { recommendedLevel: level, redFlags };
}

function mapLevelToPriority(level) {
  if (level <= 1) return "CRITICAL";
  if (level === 2) return "URGENT";
  if (level === 3) return "MODERATE";
  return "LOW";
}

const createTriageAssessment = async (req, res) => {
  try {
    const adminProfile = await prisma.hospitalAdminProfile.findUnique({
      where: { userId: req.user.userId },
      include: { user: { select: { id: true, name: true } } },
    });
    if (!adminProfile) {
      return res.status(403).json({ success: false, message: "Hospital admin profile not found." });
    }

    const emergency = await prisma.emergencyRequest.findUnique({ where: { id: req.params.emergencyId } });
    if (!emergency) {
      return res.status(404).json({ success: false, message: "Emergency request not found." });
    }
    if (emergency.hospitalId && emergency.hospitalId !== adminProfile.hospitalId) {
      return res.status(403).json({ success: false, message: "Not authorized for another hospital's emergency." });
    }

    const { recommendedLevel, redFlags } = evaluateClinicalTriage(req.body);
    const assignedLevel = req.body.assignedLevel ? Number(req.body.assignedLevel) : recommendedLevel;
    const overrideReason = req.body.overrideReason ? String(req.body.overrideReason).trim() : null;

    if (assignedLevel !== recommendedLevel && !overrideReason) {
      return res.status(400).json({
        success: false,
        message: "A clinical reason is required when overriding the recommended triage level.",
      });
    }

    const assessment = await prisma.$transaction(async (tx) => {
      const created = await tx.clinicalTriageAssessment.create({
        data: {
          emergencyId: emergency.id,
          hospitalId: adminProfile.hospitalId,
          assessorId: req.user.userId,
          assessorName: adminProfile.user?.name || "Hospital Clinician",
          bpSystolic: req.body.bpSystolic ? Number(req.body.bpSystolic) : null,
          bpDiastolic: req.body.bpDiastolic ? Number(req.body.bpDiastolic) : null,
          heartRate: req.body.heartRate ? Number(req.body.heartRate) : null,
          spo2: req.body.spo2 ? Number(req.body.spo2) : null,
          respiratoryRate: req.body.respiratoryRate ? Number(req.body.respiratoryRate) : null,
          temperature: req.body.temperature ? Number(req.body.temperature) : null,
          consciousnessLevel: req.body.consciousnessLevel || null,
          painScore: req.body.painScore ? Number(req.body.painScore) : null,
          symptoms: req.body.symptoms || emergency.symptoms || null,
          symptomDuration: req.body.symptomDuration || null,
          medicalHistory: req.body.medicalHistory || null,
          allergies: req.body.allergies || null,
          currentMedications: req.body.currentMedications || null,
          pregnancyStatus: req.body.pregnancyStatus || null,
          observations: req.body.observations || null,
          redFlags,
          recommendedLevel,
          assignedLevel,
          overrideReason,
          confirmedAt: new Date(),
        },
      });

      await tx.emergencyRequest.update({
        where: { id: emergency.id },
        data: { priority: mapLevelToPriority(assignedLevel) },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user.userId,
          action: "CLINICAL_TRIAGE_ASSESSED",
          entity: "EmergencyRequest",
          entityId: emergency.id,
          metadata: { recommendedLevel, assignedLevel, redFlags, overrideReason },
        },
      });

      return created;
    }, { timeout: 15000 });

    return res.status(201).json({
      success: true,
      message: `Clinical triage recorded (Level ${assignedLevel}).`,
      assessment,
    });
  } catch (error) {
    console.error("Create triage assessment error:", error);
    return res.status(500).json({ success: false, message: "Unable to record clinical triage assessment." });
  }
};

const getTriageAssessments = async (req, res) => {
  try {
    const adminProfile = await prisma.hospitalAdminProfile.findUnique({ where: { userId: req.user.userId } });
    if (!adminProfile) {
      return res.status(403).json({ success: false, message: "Hospital admin profile not found." });
    }

    const [assessments, allocatedBed, reviewHistory] = await Promise.all([
      prisma.clinicalTriageAssessment.findMany({
        where: { emergencyId: req.params.emergencyId },
        orderBy: { createdAt: "desc" },
      }),
      prisma.hospitalBed.findFirst({
        where: { hospitalId: adminProfile.hospitalId, emergencyId: req.params.emergencyId },
      }),
      prisma.auditLog.findMany({
        where: {
          entity: "EmergencyRequest",
          entityId: req.params.emergencyId,
          action: { startsWith: "TRIAGE_REVIEW_" },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return res.json({ success: true, assessments, allocatedBed, reviewHistory });
  } catch (error) {
    console.error("Get triage assessments error:", error);
    return res.status(500).json({ success: false, message: "Unable to fetch triage assessments." });
  }
};

const getHospitalBeds = async (req, res) => {
  try {
    const adminProfile = await prisma.hospitalAdminProfile.findUnique({ where: { userId: req.user.userId } });
    if (!adminProfile) {
      return res.status(403).json({ success: false, message: "Hospital admin profile not found." });
    }

    // Automatically release expired reservations (never touches OCCUPIED beds)
    await prisma.hospitalBed.updateMany({
      where: {
        hospitalId: adminProfile.hospitalId,
        status: "RESERVED",
        reservedUntil: { lt: new Date() },
      },
      data: {
        status: "AVAILABLE",
        patientId: null,
        patientName: null,
        reservedUntil: null,
      },
    });

    const beds = await prisma.hospitalBed.findMany({
      where: { hospitalId: adminProfile.hospitalId },
      orderBy: [{ ward: "asc" }, { bedNumber: "asc" }],
    });

    return res.json({ success: true, beds });
  } catch (error) {
    console.error("Get hospital beds error:", error);
    return res.status(500).json({ success: false, message: "Unable to load hospital beds." });
  }
};

const createHospitalBed = async (req, res) => {
  try {
    const adminProfile = await prisma.hospitalAdminProfile.findUnique({ where: { userId: req.user.userId } });
    if (!adminProfile) {
      return res.status(403).json({ success: false, message: "Hospital admin profile not found." });
    }

    const { ward, bedNumber, oxygenSupported } = req.body;
    if (!ward || !bedNumber || !String(bedNumber).trim()) {
      return res.status(400).json({ success: false, message: "Ward and bed number are required." });
    }

    const bed = await prisma.hospitalBed.create({
      data: {
        hospitalId: adminProfile.hospitalId,
        ward: String(ward).toUpperCase(),
        bedNumber: String(bedNumber).trim().toUpperCase(),
        oxygenSupported: Boolean(oxygenSupported),
        status: "AVAILABLE",
      },
    });

    return res.status(201).json({ success: true, message: "Bed added to ward.", bed });
  } catch (error) {
    console.error("Create hospital bed error:", error);
    return res.status(500).json({
      success: false,
      message: error?.code === "P2002" ? "Bed number already exists in this hospital." : "Unable to create bed.",
    });
  }
};

const updateHospitalBed = async (req, res) => {
  try {
    const adminProfile = await prisma.hospitalAdminProfile.findUnique({ where: { userId: req.user.userId } });
    if (!adminProfile) {
      return res.status(403).json({ success: false, message: "Hospital admin profile not found." });
    }

    const { status, patientName, emergencyId, ward, bedNumber, oxygenSupported, reservedUntil } = req.body;
    const nextStatus = status ? String(status).toUpperCase() : undefined;

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.hospitalBed.findUnique({ where: { id: req.params.bedId } });
      if (!existing || existing.hospitalId !== adminProfile.hospitalId) {
        throw new Error("BED_NOT_FOUND");
      }

      if (
        (nextStatus === "OCCUPIED" || nextStatus === "RESERVED") &&
        (existing.status === "OCCUPIED" || (existing.status === "RESERVED" && (!existing.reservedUntil || new Date(existing.reservedUntil) > new Date()))) &&
        existing.emergencyId !== emergencyId
      ) {
        throw new Error("BED_ALREADY_OCCUPIED");
      }

      const resolvedStatus = nextStatus || existing.status;
      const bed = await tx.hospitalBed.update({
        where: { id: existing.id },
        data: {
          status: resolvedStatus,
          ...(ward ? { ward: String(ward).toUpperCase() } : {}),
          ...(bedNumber ? { bedNumber: String(bedNumber).trim().toUpperCase() } : {}),
          ...(typeof oxygenSupported === "boolean" ? { oxygenSupported } : {}),
          patientName: resolvedStatus === "AVAILABLE" || resolvedStatus === "MAINTENANCE" ? null : (patientName || existing.patientName || "Assigned Patient"),
          emergencyId: resolvedStatus === "AVAILABLE" || resolvedStatus === "MAINTENANCE" ? null : (emergencyId || existing.emergencyId || null),
          admittedAt: resolvedStatus === "OCCUPIED" ? new Date() : resolvedStatus === "AVAILABLE" ? null : existing.admittedAt,
          reservedUntil:
            resolvedStatus === "RESERVED"
              ? reservedUntil
                ? new Date(reservedUntil)
                : new Date(Date.now() + 30 * 60 * 1000)
              : null,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user.userId,
          action: `BED_${nextStatus}`,
          entity: "HospitalBed",
          entityId: bed.id,
          metadata: { bedNumber: bed.bedNumber, ward: bed.ward, patientName: bed.patientName, emergencyId: bed.emergencyId },
        },
      });

      return bed;
    });

    return res.json({ success: true, message: `Bed ${updated.bedNumber} marked ${updated.status}.`, bed: updated });
  } catch (error) {
    if (error.message === "BED_NOT_FOUND") {
      return res.status(404).json({ success: false, message: "Bed not found for your hospital." });
    }
    if (error.message === "BED_ALREADY_OCCUPIED") {
      return res.status(409).json({ success: false, message: "Bed is already occupied by another patient." });
    }
    console.error("Update hospital bed error:", error);
    return res.status(500).json({ success: false, message: "Unable to update bed." });
  }
};

const searchDoctorsForHospital = async (req, res) => {
  try {
    const q = String(req.query.q || "").trim();
    if (!q) {
      return res.json({ success: true, doctors: [] });
    }

    const doctors = await prisma.doctorProfile.findMany({
      where: {
        OR: [
          { registrationNumber: { contains: q, mode: "insensitive" } },
          { user: { email: { contains: q, mode: "insensitive" } } },
          { user: { phone: { contains: q, mode: "insensitive" } } },
          { user: { name: { contains: q, mode: "insensitive" } } },
        ],
      },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true, profilePhotoUrl: true } },
      },
      take: 10,
    });

    return res.json({ success: true, doctors });
  } catch (error) {
    console.error("Search doctors for hospital error:", error);
    return res.status(500).json({ success: false, message: "Unable to search doctors." });
  }
};

const addHospitalStaff = async (req, res) => {
  try {
    const adminProfile = await prisma.hospitalAdminProfile.findUnique({ where: { userId: req.user.userId } });
    if (!adminProfile) {
      return res.status(403).json({ success: false, message: "Hospital admin profile not found." });
    }

    const { doctorId, department, isPrimary } = req.body;
    if (!doctorId) {
      return res.status(400).json({ success: false, message: "Doctor ID is required." });
    }

    const existing = await prisma.doctorHospitalAffiliation.findUnique({
      where: { doctorId_hospitalId: { doctorId, hospitalId: adminProfile.hospitalId } },
    });
    if (existing) {
      return res.status(409).json({ success: false, message: "Doctor is already affiliated with this hospital." });
    }

    const affiliation = await prisma.doctorHospitalAffiliation.create({
      data: {
        doctorId,
        hospitalId: adminProfile.hospitalId,
        department: department || null,
        isPrimary: Boolean(isPrimary),
        verificationStatus: "VERIFIED",
      },
    });

    return res.status(201).json({ success: true, message: "Doctor added to hospital staff.", affiliation });
  } catch (error) {
    console.error("Add hospital staff error:", error);
    return res.status(500).json({ success: false, message: "Unable to add doctor to hospital staff." });
  }
};

const removeHospitalStaff = async (req, res) => {
  try {
    const adminProfile = await prisma.hospitalAdminProfile.findUnique({ where: { userId: req.user.userId } });
    if (!adminProfile) {
      return res.status(403).json({ success: false, message: "Hospital admin profile not found." });
    }

    await prisma.doctorHospitalAffiliation.deleteMany({
      where: { doctorId: req.params.doctorId, hospitalId: adminProfile.hospitalId },
    });

    return res.json({ success: true, message: "Doctor affiliation removed." });
  } catch (error) {
    console.error("Remove hospital staff error:", error);
    return res.status(500).json({ success: false, message: "Unable to remove doctor affiliation." });
  }
};

const searchPatientsForHospital = async (req, res) => {
  try {
    const q = String(req.query.q || "").trim();
    if (!q) {
      return res.json({ success: true, patients: [] });
    }

    const patients = await prisma.patientProfile.findMany({
      where: {
        OR: [
          { id: { contains: q, mode: "insensitive" } },
          { user: { name: { contains: q, mode: "insensitive" } } },
          { user: { phone: { contains: q, mode: "insensitive" } } },
          { user: { email: { contains: q, mode: "insensitive" } } },
        ],
      },
      include: {
        user: { select: { id: true, name: true, phone: true, email: true } },
      },
      take: 10,
    });

    return res.json({ success: true, patients });
  } catch (error) {
    console.error("Search patients for hospital error:", error);
    return res.status(500).json({ success: false, message: "Unable to search patients." });
  }
};

const admitPatientToBed = async (req, res) => {
  try {
    const adminProfile = await prisma.hospitalAdminProfile.findUnique({ where: { userId: req.user.userId } });
    if (!adminProfile) {
      return res.status(403).json({ success: false, message: "Hospital admin profile not found." });
    }

    const { patientId, patientName, admittingDoctorId, admittingDoctor, department, admissionReason, admittedAt } = req.body;
    if (!patientId || !patientName) {
      return res.status(400).json({ success: false, message: "Registered patient selection is required." });
    }
    if (!admittingDoctorId) {
      return res.status(400).json({ success: false, message: "Please select an affiliated doctor for this admission." });
    }

    const bed = await prisma.$transaction(async (tx) => {
      const targetBed = await tx.hospitalBed.findUnique({ where: { id: req.params.bedId } });
      if (!targetBed || targetBed.hospitalId !== adminProfile.hospitalId) {
        throw new Error("BED_NOT_FOUND");
      }
      if (targetBed.status !== "AVAILABLE") {
        throw new Error("BED_NOT_AVAILABLE");
      }

      const affiliation = await tx.doctorHospitalAffiliation.findFirst({
        where: {
          doctorId: admittingDoctorId,
          hospitalId: adminProfile.hospitalId,
          verificationStatus: "VERIFIED",
        },
        include: { doctor: { include: { user: { select: { name: true } } } } },
      });
      if (!affiliation) {
        throw new Error("DOCTOR_NOT_AFFILIATED");
      }

      const existingAdmission = await tx.hospitalBed.findFirst({
        where: { hospitalId: adminProfile.hospitalId, patientId, status: "OCCUPIED" },
      });
      if (existingAdmission) {
        throw new Error("DUPLICATE_ADMISSION");
      }

      const resolvedDoctorName = affiliation.doctor?.user?.name || admittingDoctor || "Affiliated Doctor";

      const updated = await tx.hospitalBed.update({
        where: { id: targetBed.id },
        data: {
          status: "OCCUPIED",
          patientId,
          patientName: String(patientName).trim(),
          admittingDoctorId: affiliation.doctorId,
          admittingDoctor: resolvedDoctorName,
          department: department ? String(department).trim() : (affiliation.department || targetBed.ward),
          admissionReason: admissionReason ? String(admissionReason).trim() : null,
          admittedAt: admittedAt ? new Date(admittedAt) : new Date(),
        },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user.userId,
          action: "BED_PATIENT_ADMITTED",
          entity: "HospitalBed",
          entityId: updated.id,
          metadata: {
            bedNumber: updated.bedNumber,
            ward: updated.ward,
            patientId,
            patientName: updated.patientName,
            admittingDoctor: updated.admittingDoctor,
            department: updated.department,
            admissionReason: updated.admissionReason,
          },
        },
      });

      return updated;
    }, { timeout: 15000 });

    return res.json({ success: true, message: `Patient admitted to bed ${bed.bedNumber}.`, bed });
  } catch (error) {
    if (error.message === "BED_NOT_FOUND") return res.status(404).json({ success: false, message: "Bed not found." });
    if (error.message === "BED_NOT_AVAILABLE") return res.status(409).json({ success: false, message: "Bed is not available." });
    if (error.message === "DOCTOR_NOT_AFFILIATED") return res.status(403).json({ success: false, message: "Selected doctor is not verified/affiliated with this hospital." });
    if (error.message === "DUPLICATE_ADMISSION") return res.status(409).json({ success: false, message: "Patient already has an active bed admission." });
    console.error("Admit patient to bed error:", error);
    return res.status(500).json({ success: false, message: "Unable to admit patient to bed." });
  }
};

const transferPatientBed = async (req, res) => {
  try {
    const adminProfile = await prisma.hospitalAdminProfile.findUnique({ where: { userId: req.user.userId } });
    if (!adminProfile) {
      return res.status(403).json({ success: false, message: "Hospital admin profile not found." });
    }

    const { targetBedId, reason } = req.body;
    if (!targetBedId) {
      return res.status(400).json({ success: false, message: "Target bed is required." });
    }

    const result = await prisma.$transaction(async (tx) => {
      const sourceBed = await tx.hospitalBed.findUnique({ where: { id: req.params.bedId } });
      const targetBed = await tx.hospitalBed.findUnique({ where: { id: targetBedId } });

      if (!sourceBed || sourceBed.hospitalId !== adminProfile.hospitalId || !targetBed || targetBed.hospitalId !== adminProfile.hospitalId) {
        throw new Error("BED_NOT_FOUND");
      }
      if (sourceBed.status !== "OCCUPIED" || !sourceBed.patientId) {
        throw new Error("SOURCE_NOT_OCCUPIED");
      }
      if (targetBed.status !== "AVAILABLE") {
        throw new Error("TARGET_NOT_AVAILABLE");
      }

      const updatedTarget = await tx.hospitalBed.update({
        where: { id: targetBed.id },
        data: {
          status: "OCCUPIED",
          patientId: sourceBed.patientId,
          patientName: sourceBed.patientName,
          admittingDoctorId: sourceBed.admittingDoctorId,
          admittingDoctor: sourceBed.admittingDoctor,
          department: targetBed.ward,
          admissionReason: sourceBed.admissionReason,
          emergencyId: sourceBed.emergencyId,
          admittedAt: sourceBed.admittedAt || new Date(),
        },
      });

      await tx.hospitalBed.update({
        where: { id: sourceBed.id },
        data: {
          status: "AVAILABLE",
          patientId: null,
          patientName: null,
          admittingDoctorId: null,
          admittingDoctor: null,
          department: null,
          admissionReason: null,
          emergencyId: null,
          admittedAt: null,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user.userId,
          action: "BED_PATIENT_TRANSFERRED",
          entity: "HospitalBed",
          entityId: updatedTarget.id,
          metadata: {
            fromBed: sourceBed.bedNumber,
            toBed: updatedTarget.bedNumber,
            patientId: updatedTarget.patientId,
            patientName: updatedTarget.patientName,
            reason: reason || null,
          },
        },
      });

      return updatedTarget;
    }, { timeout: 15000 });

    return res.json({ success: true, message: `Patient transferred to bed ${result.bedNumber}.`, bed: result });
  } catch (error) {
    if (error.message === "BED_NOT_FOUND") return res.status(404).json({ success: false, message: "Bed not found." });
    if (error.message === "SOURCE_NOT_OCCUPIED") return res.status(400).json({ success: false, message: "Source bed has no admitted patient." });
    if (error.message === "TARGET_NOT_AVAILABLE") return res.status(409).json({ success: false, message: "Target bed is not available." });
    console.error("Transfer patient bed error:", error);
    return res.status(500).json({ success: false, message: "Unable to transfer patient." });
  }
};

const dischargePatientFromBed = async (req, res) => {
  try {
    const adminProfile = await prisma.hospitalAdminProfile.findUnique({ where: { userId: req.user.userId } });
    if (!adminProfile) {
      return res.status(403).json({ success: false, message: "Hospital admin profile not found." });
    }

    const { dischargeSummary, diagnosisSummary, dischargingDoctor } = req.body;

    const updated = await prisma.$transaction(async (tx) => {
      const bed = await tx.hospitalBed.findUnique({ where: { id: req.params.bedId } });
      if (!bed || bed.hospitalId !== adminProfile.hospitalId) {
        throw new Error("BED_NOT_FOUND");
      }

      const cleared = await tx.hospitalBed.update({
        where: { id: bed.id },
        data: {
          status: "AVAILABLE",
          patientId: null,
          patientName: null,
          admittingDoctorId: null,
          admittingDoctor: null,
          department: null,
          admissionReason: null,
          emergencyId: null,
          admittedAt: null,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user.userId,
          action: "BED_PATIENT_DISCHARGED",
          entity: "HospitalBed",
          entityId: cleared.id,
          metadata: {
            bedNumber: bed.bedNumber,
            ward: bed.ward,
            patientId: bed.patientId,
            patientName: bed.patientName,
            dischargingDoctor: dischargingDoctor || null,
            diagnosisSummary: diagnosisSummary || null,
            dischargeSummary: dischargeSummary || null,
            dischargedAt: new Date().toISOString(),
          },
        },
      });

      return cleared;
    }, { timeout: 15000 });

    return res.json({ success: true, message: `Patient discharged. Bed ${updated.bedNumber} is now AVAILABLE.`, bed: updated });
  } catch (error) {
    if (error.message === "BED_NOT_FOUND") return res.status(404).json({ success: false, message: "Bed not found." });
    console.error("Discharge patient error:", error);
    return res.status(500).json({ success: false, message: "Unable to discharge patient." });
  }
};

const reviewDoctorAffiliation = async (req, res) => {
  try {
    const adminProfile = await prisma.hospitalAdminProfile.findUnique({ where: { userId: req.user.userId } });
    if (!adminProfile) {
      return res.status(403).json({ success: false, message: "Hospital admin profile not found." });
    }

    const { decision, reason } = req.body;
    const action = String(decision || "").toUpperCase();
    if (action !== "APPROVE" && action !== "REJECT") {
      return res.status(400).json({ success: false, message: "Decision must be APPROVE or REJECT." });
    }
    if (action === "REJECT" && (!reason || !String(reason).trim())) {
      return res.status(400).json({ success: false, message: "A rejection reason is required." });
    }

    const affiliation = await prisma.doctorHospitalAffiliation.findUnique({
      where: { id: req.params.affiliationId },
    });
    if (!affiliation || affiliation.hospitalId !== adminProfile.hospitalId) {
      return res.status(404).json({ success: false, message: "Affiliation request not found for your hospital." });
    }

    const existingHospital = await prisma.hospital.findUnique({
      where: { id: req.params.hospitalId },
      select: { id: true, name: true, bedInventoryStatus: true },
    });
    if (!existingHospital) {
      return res.status(404).json({ success: false, message: "Hospital not found." });
    }
    if (action === "APPROVE") {
      if (existingHospital.bedInventoryStatus === "VERIFIED") {
        return res.status(400).json({ success: false, message: "Bed inventory is already approved." });
      }
      const bedCount = await prisma.hospitalBed.count({ where: { hospitalId: existingHospital.id } });
      if (bedCount === 0) {
        return res.status(400).json({ success: false, message: "Cannot approve empty bed inventory. Hospital must configure at least one bed." });
      }
    }

    const nextStatus = action === "APPROVE" ? "VERIFIED" : "REJECTED";
    const updated = await prisma.$transaction(async (tx) => {
      const aff = await tx.doctorHospitalAffiliation.update({
        where: { id: affiliation.id },
        data: { verificationStatus: nextStatus },
      });

      await tx.auditLog.create({
        data: {
          userId: req.user.userId,
          action: `AFFILIATION_${nextStatus}`,
          entity: "DoctorHospitalAffiliation",
          entityId: aff.id,
          metadata: {
            doctorId: aff.doctorId,
            hospitalId: aff.hospitalId,
            reason: reason ? String(reason).trim() : null,
          },
        },
      });

      return aff;
    }, { timeout: 15000 });

    return res.json({
      success: true,
      message: action === "APPROVE" ? "Doctor affiliation verified and approved." : "Doctor affiliation rejected.",
      affiliation: updated,
    });
  } catch (error) {
    console.error("Review doctor affiliation error:", error);
    return res.status(500).json({ success: false, message: "Unable to review doctor affiliation." });
  }
};

const getHospitalDrivers = async (req, res) => {
  try {
    const adminProfile = await prisma.hospitalAdminProfile.findUnique({ where: { userId: req.user.userId } });
    if (!adminProfile) {
      return res.status(403).json({ success: false, message: "Hospital admin profile not found." });
    }

    const [ownDrivers, sharedDrivers] = await Promise.all([
      prisma.ambulanceDriver.findMany({
        where: { hospitalId: adminProfile.hospitalId },
        include: {
          user: { select: { id: true, name: true, email: true, phone: true, profilePhotoUrl: true } },
          ambulances: { select: { id: true, vehicleNo: true, ambulanceType: true, status: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.ambulanceDriver.findMany({
        where: { verificationStatus: "VERIFIED", hospitalId: { not: adminProfile.hospitalId } },
        include: {
          user: { select: { id: true, name: true, profilePhotoUrl: true } },
          ambulances: { select: { id: true, vehicleNo: true, ambulanceType: true, status: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
    ]);

    return res.json({ success: true, drivers: ownDrivers, sharedDrivers });
  } catch (error) {
    console.error("Get hospital drivers error:", error);
    return res.status(500).json({ success: false, message: "Unable to load hospital drivers." });
  }
};

const reviewHospitalDriver = async (req, res) => {
  try {
    const adminProfile = await prisma.hospitalAdminProfile.findUnique({ where: { userId: req.user.userId } });
    if (!adminProfile) {
      return res.status(403).json({ success: false, message: "Hospital admin profile not found." });
    }

    const { decision, reason } = req.body;
    const action = String(decision || "").toUpperCase();
    if (action !== "APPROVE" && action !== "REJECT") {
      return res.status(400).json({ success: false, message: "Decision must be APPROVE or REJECT." });
    }
    if (action === "REJECT" && (!reason || !String(reason).trim())) {
      return res.status(400).json({ success: false, message: "Rejection reason is required." });
    }

    const driver = await prisma.ambulanceDriver.findUnique({ where: { id: req.params.driverId } });
    if (!driver || driver.hospitalId !== adminProfile.hospitalId) {
      return res.status(404).json({ success: false, message: "Driver not found for your hospital." });
    }

    const nextStatus = action === "APPROVE" ? "VERIFIED" : "REJECTED";
    const updated = await prisma.ambulanceDriver.update({
      where: { id: driver.id },
      data: {
        verificationStatus: nextStatus,
        rejectionReason: action === "REJECT" ? String(reason).trim() : null,
      },
    });

    return res.json({
      success: true,
      message: action === "APPROVE" ? "Driver verified." : "Driver rejected.",
      driver: updated,
    });
  } catch (error) {
    console.error("Review hospital driver error:", error);
    return res.status(500).json({ success: false, message: "Unable to review driver." });
  }
};

const assignDriverToAmbulance = async (req, res) => {
  try {
    const adminProfile = await prisma.hospitalAdminProfile.findUnique({ where: { userId: req.user.userId } });
    if (!adminProfile) {
      return res.status(403).json({ success: false, message: "Hospital admin profile not found." });
    }

    const amb = await prisma.ambulance.findUnique({ where: { id: req.params.ambulanceId } });
    if (!amb || amb.hospitalId !== adminProfile.hospitalId) {
      return res.status(404).json({ success: false, message: "Ambulance not found for your hospital." });
    }

    const { driverId } = req.body;
    if (driverId) {
      const driver = await prisma.ambulanceDriver.findUnique({
        where: { id: driverId },
        include: { user: { select: { role: true } } },
      });
      if (!driver || driver.user?.role !== "AMBULANCE_DRIVER" || driver.verificationStatus !== "VERIFIED") {
        return res.status(400).json({ success: false, message: "Only verified AMBULANCE_DRIVER accounts can be assigned." });
      }
      const otherAmb = await prisma.ambulance.findFirst({
        where: { driverId, id: { not: amb.id }, status: { not: "OFFLINE" } },
        select: { vehicleNo: true },
      });
      if (otherAmb) {
        return res.status(409).json({
          success: false,
          message: `Driver is already assigned to active ambulance ${otherAmb.vehicleNo}.`,
        });
      }
    }

    const updated = await prisma.ambulance.update({
      where: { id: amb.id },
      data: { driverId: driverId || null },
    });

    return res.json({
      success: true,
      message: driverId ? "Driver assigned to ambulance." : "Driver unassigned from ambulance.",
      ambulance: updated,
    });
  } catch (error) {
    console.error("Assign driver to ambulance error:", error);
    return res.status(500).json({ success: false, message: "Unable to assign driver." });
  }
};

const submitBedInventoryForApproval = async (req, res) => {
  try {
    const adminProfile = await prisma.hospitalAdminProfile.findUnique({ where: { userId: req.user.userId } });
    if (!adminProfile) {
      return res.status(403).json({ success: false, message: "Hospital admin profile not found." });
    }

    const bedCount = await prisma.hospitalBed.count({ where: { hospitalId: adminProfile.hospitalId } });
    if (bedCount === 0) {
      return res.status(400).json({ success: false, message: "Add at least one bed before submitting inventory for approval." });
    }

    const hospital = await prisma.hospital.update({
      where: { id: adminProfile.hospitalId },
      data: { bedInventoryStatus: "PENDING", bedInventoryRejectionReason: null },
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user.userId,
        action: "BED_INVENTORY_SUBMITTED",
        entity: "Hospital",
        entityId: hospital.id,
        metadata: { hospitalName: hospital.name, bedCount },
      },
    });

    return res.json({
      success: true,
      message: "Bed inventory submitted for platform verification.",
      bedInventoryStatus: hospital.bedInventoryStatus,
    });
  } catch (error) {
    console.error("Submit bed inventory error:", error);
    return res.status(500).json({ success: false, message: "Unable to submit bed inventory." });
  }
};

const reviewHospitalBedInventory = async (req, res) => {
  try {
    const { decision, reason } = req.body;
    const action = String(decision || "").toUpperCase();
    if (action !== "APPROVE" && action !== "REJECT") {
      return res.status(400).json({ success: false, message: "Decision must be APPROVE or REJECT." });
    }
    if (action === "REJECT" && (!reason || !String(reason).trim())) {
      return res.status(400).json({ success: false, message: "Rejection reason is required." });
    }

    const existingHospital = await prisma.hospital.findUnique({
      where: { id: req.params.hospitalId },
      select: { id: true, name: true, bedInventoryStatus: true },
    });
    if (!existingHospital) {
      return res.status(404).json({ success: false, message: "Hospital not found." });
    }
    if (action === "APPROVE") {
      if (existingHospital.bedInventoryStatus === "VERIFIED") {
        return res.status(400).json({ success: false, message: "Bed inventory is already approved." });
      }
      const bedCount = await prisma.hospitalBed.count({ where: { hospitalId: existingHospital.id } });
      if (bedCount === 0) {
        return res.status(400).json({ success: false, message: "Cannot approve empty bed inventory. Hospital must configure at least one bed." });
      }
    }

    const nextStatus = action === "APPROVE" ? "VERIFIED" : "REJECTED";
    const hospital = await prisma.hospital.update({
      where: { id: req.params.hospitalId },
      data: {
        bedInventoryStatus: nextStatus,
        bedInventoryRejectionReason: action === "REJECT" ? String(reason).trim() : null,
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user?.userId || null,
        action: `BED_INVENTORY_${nextStatus}`,
        entity: "Hospital",
        entityId: hospital.id,
        metadata: {
          hospitalName: hospital.name,
          reason: action === "REJECT" ? String(reason).trim() : null,
        },
      },
    });

    return res.json({
      success: true,
      message: `Hospital bed inventory ${nextStatus.toLowerCase()}.`,
      hospital,
    });
  } catch (error) {
    console.error("Review bed inventory error:", error);
    return res.status(500).json({ success: false, message: "Unable to review hospital bed inventory." });
  }
};

const getHospitalCapacity = async (req, res) => {
  try {
    const hospital = await prisma.hospital.findUnique({
      where: { id: req.params.id },
      select: {
        id: true,
        name: true,
        city: true,
        verificationStatus: true,
        bedInventoryStatus: true,
        emergencyAvailable: true,
        updatedAt: true,
      },
    });

    if (!hospital || hospital.verificationStatus !== "VERIFIED") {
      return res.status(404).json({ success: false, message: "Verified hospital not found." });
    }

    if (hospital.bedInventoryStatus !== "VERIFIED") {
      return res.json({
        success: true,
        hospital,
        published: false,
        message: "Inventory awaiting approval.",
        capacity: null,
      });
    }

    const beds = await prisma.hospitalBed.findMany({
      where: { hospitalId: hospital.id },
      select: { ward: true, status: true, oxygenSupported: true, updatedAt: true },
    });

    const wards = {};
    for (const b of beds) {
      if (!wards[b.ward]) wards[b.ward] = { total: 0, available: 0, occupied: 0, maintenance: 0 };
      wards[b.ward].total += 1;
      if (b.status === "AVAILABLE") wards[b.ward].available += 1;
      else if (b.status === "OCCUPIED" || b.status === "RESERVED") wards[b.ward].occupied += 1;
      else if (b.status === "MAINTENANCE") wards[b.ward].maintenance += 1;
    }

    return res.json({
      success: true,
      hospital,
      published: true,
      capacity: {
        totalBeds: beds.length,
        availableBeds: beds.filter((b) => b.status === "AVAILABLE").length,
        occupiedBeds: beds.filter((b) => b.status === "OCCUPIED" || b.status === "RESERVED").length,
        maintenanceBeds: beds.filter((b) => b.status === "MAINTENANCE").length,
        icuAvailable: wards.ICU?.available || 0,
        ccuAvailable: wards.CCU?.available || wards.CRITICAL_CARE?.available || 0,
        emergencyAvailable: wards.EMERGENCY?.available || 0,
        wards,
      },
    });
  } catch (error) {
    console.error("Get hospital capacity error:", error);
    return res.status(500).json({ success: false, message: "Unable to load hospital capacity." });
  }
};

const getSystemBedInventories = async (req, res) => {
  try {
    const [hospitals, beds] = await Promise.all([
      prisma.hospital.findMany({
        select: {
          id: true,
          name: true,
          city: true,
          verificationStatus: true,
          bedInventoryStatus: true,
          bedInventoryRejectionReason: true,
          updatedAt: true,
        },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.hospitalBed.findMany({
        select: { hospitalId: true, ward: true, status: true },
      }),
    ]);

    const inventories = hospitals.map((h) => {
      const hBeds = beds.filter((b) => b.hospitalId === h.id);
      return {
        ...h,
        totalBeds: hBeds.length,
        availableBeds: hBeds.filter((b) => b.status === "AVAILABLE").length,
        occupiedBeds: hBeds.filter((b) => b.status === "OCCUPIED").length,
        reservedBeds: hBeds.filter((b) => b.status === "RESERVED").length,
        maintenanceBeds: hBeds.filter((b) => b.status === "MAINTENANCE").length,
      };
    });

    return res.json({ success: true, inventories });
  } catch (error) {
    console.error("Get system bed inventories error:", error);
    return res.status(500).json({ success: false, message: "Unable to load hospital bed inventories." });
  }
};

module.exports = {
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
};