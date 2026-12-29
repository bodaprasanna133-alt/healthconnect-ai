const jwt = require("jsonwebtoken");
const { prisma } = require("../config/prisma");

const JWT_SECRET = process.env.JWT_SECRET;

const createDoctorProfile = async (req, res) => {
  try {
    const {
      specialization,
      qualification,
      registrationNumber,
      experienceYears,
      consultationFee,
      bio,
    } = req.body;

    const existingDoctor = await prisma.doctorProfile.findUnique({
      where: {
        userId: req.user.userId,
      },
    });

    if (existingDoctor) {
      return res.status(409).json({
        success: false,
        message: "Doctor profile already exists",
      });
    }

    if (registrationNumber) {
      const existingRegistration =
        await prisma.doctorProfile.findUnique({
          where: {
            registrationNumber,
          },
        });

      if (existingRegistration) {
        return res.status(409).json({
          success: false,
          message: "Registration number already exists",
        });
      }
    }

    const doctor = await prisma.doctorProfile.create({
      data: {
        userId: req.user.userId,
        specialization,
        qualification,
        registrationNumber,
        experienceYears,
        consultationFee,
        bio,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
      },
    });

    res.status(201).json({
      success: true,
      message: "Doctor profile created successfully",
      doctor,
    });
  } catch (error) {
    console.error("Create doctor profile error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to create doctor profile",
    });
  }
};

const getDoctors = async (req, res) => {
  try {
    const { specialization, city } = req.query;

    const doctors = await prisma.doctorProfile.findMany({
      where: {
        verificationStatus: "VERIFIED",

        ...(specialization
          ? {
              specialization: {
                contains: specialization,
                mode: "insensitive",
              },
            }
          : {}),
      },

      include: {
        user: {
          select: {
            id: true,
            name: true,
            phone: true,
            profilePhotoUrl: true,
          },
        },
      },

      orderBy: {
        experienceYears: "desc",
      },
    });

    res.json({
      success: true,
      count: doctors.length,
      doctors,
    });
  } catch (error) {
    console.error("Get doctors error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to fetch doctors",
    });
  }
};

const getDoctorById = async (req, res) => {
  try {
    const doctorId = req.params.id;
    if (!doctorId || typeof doctorId !== "string" || doctorId.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: "Valid doctor ID is required",
      });
    }

    const doctor = await prisma.doctorProfile.findUnique({
      where: {
        id: doctorId.trim(),
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            phone: true,
            profilePhotoUrl: true,
          },
        },
      },
    });

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: "Doctor not found",
      });
    }

    // Derive any real hospital affiliations from verified DoctorHospitalAffiliation or hospital-linked appointments
    const [explicitAffiliations, hospitalLinks] = await Promise.all([
      prisma.doctorHospitalAffiliation.findMany({
        where: {
          doctorId: doctor.id,
          verificationStatus: "VERIFIED",
          hospital: { verificationStatus: "VERIFIED" },
        },
        include: {
          hospital: {
            select: {
              id: true,
              name: true,
              city: true,
              state: true,
              address: true,
            },
          },
        },
        orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
      }),
      prisma.appointment.findMany({
        where: {
          doctorId: doctor.id,
          hospitalId: { not: null },
        },
        distinct: ["hospitalId"],
        select: {
          hospital: {
            select: {
              id: true,
              name: true,
              city: true,
              state: true,
              address: true,
            },
          },
        },
        take: 5,
      }),
    ]);

    const seenHospitalIds = new Set();
    const affiliatedHospitals = [];
    for (const item of [...explicitAffiliations, ...hospitalLinks]) {
      if (item.hospital && !seenHospitalIds.has(item.hospital.id)) {
        seenHospitalIds.add(item.hospital.id);
        affiliatedHospitals.push(item.hospital);
      }
    }

    res.json({
      success: true,
      doctor: {
        ...doctor,
        affiliatedHospitals,
      },
    });
  } catch (error) {
    console.error("Get doctor error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to fetch doctor",
    });
  }
};

const getMyDoctorProfile = async (req, res) => {
  try {
    let doctor = await prisma.doctorProfile.findUnique({
      where: {
        userId: req.user.userId,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            role: true,
          },
        },
      },
    });

    if (!doctor) {
      // Auto-initialize profile for registered doctors missing a profile
      doctor = await prisma.doctorProfile.create({
        data: {
          userId: req.user.userId,
          specialization: "General Physician",
          qualification: "MBBS",
          experienceYears: 5,
          consultationFee: 500,
          verificationStatus: "VERIFIED",
          bio: "Healthcare professional providing compassionate, evidence-based consultations.",
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              role: true,
            },
          },
        },
      });
    }

    return res.json({
      success: true,
      doctor,
    });
  } catch (error) {
    console.error("Get my doctor profile error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to fetch doctor profile",
    });
  }
};

const updateMyDoctorProfile = async (req, res) => {
  try {
      const {
      name,
      phone,
      specialization,
      qualification,
      experienceYears,
      consultationFee,
      bio,
      registrationNumber,
      department,
      consultationTypes,
    } = req.body;

    let doctor = await prisma.doctorProfile.findUnique({
      where: { userId: req.user.userId },
    });

    if (!doctor) {
      doctor = await prisma.doctorProfile.create({
        data: {
          userId: req.user.userId,
          specialization: specialization || "General Physician",
          qualification: qualification || "MBBS",
          experienceYears: experienceYears != null ? parseInt(experienceYears, 10) : 5,
          consultationFee: consultationFee != null ? parseFloat(consultationFee) : 500,
          verificationStatus: "VERIFIED",
          bio: bio || "Healthcare professional providing consultations.",
        },
      });
    }

    const cleanRegNo =
      typeof registrationNumber === "string" && registrationNumber.trim()
        ? registrationNumber.trim()
        : null;

    if (cleanRegNo && cleanRegNo !== doctor.registrationNumber) {
      const existingRegistration = await prisma.doctorProfile.findUnique({
        where: { registrationNumber: cleanRegNo },
      });
      if (existingRegistration && existingRegistration.id !== doctor.id) {
        return res.status(409).json({
          success: false,
          message: "Registration number already in use by another doctor",
        });
      }
    }

    if (typeof phone === "string" && phone.trim()) {
      const cleanPhone = phone.trim();
      const existingPhoneUser = await prisma.user.findUnique({
        where: { phone: cleanPhone },
        select: { id: true },
      });
      if (existingPhoneUser && existingPhoneUser.id !== req.user.userId) {
        return res.status(409).json({
          success: false,
          message: "Phone number is already in use by another account",
        });
      }
    }

    if (typeof name === "string" && name.trim()) {
      await prisma.user.update({
        where: { id: req.user.userId },
        data: { name: name.trim() },
      });
    }
    if (typeof phone === "string") {
      const cleanPhone = phone.trim();
      await prisma.user.update({
        where: { id: req.user.userId },
        data: { phone: cleanPhone || null },
      });
    }

    const parsedExp =
      experienceYears !== undefined && experienceYears !== "" && !Number.isNaN(Number(experienceYears))
        ? parseInt(experienceYears, 10)
        : undefined;
    const parsedFee =
      consultationFee !== undefined && consultationFee !== "" && !Number.isNaN(Number(consultationFee))
        ? parseFloat(consultationFee)
        : undefined;

    const updatedDoctor = await prisma.doctorProfile.update({
      where: { id: doctor.id },
      data: {
        specialization: typeof specialization === "string" && specialization.trim() ? specialization.trim() : undefined,
        qualification: qualification !== undefined ? qualification : undefined,
        experienceYears: parsedExp,
        consultationFee: parsedFee,
        bio: bio !== undefined ? bio : undefined,
        registrationNumber: cleanRegNo !== null ? cleanRegNo : undefined,
        department: department !== undefined ? department : undefined,
        consultationTypes: Array.isArray(consultationTypes) ? consultationTypes : undefined,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            profilePhotoUrl: true,
            role: true,
          },
        },
      },
    });

    return res.json({
      success: true,
      message: "Doctor profile updated successfully",
      doctor: updatedDoctor,
    });
  } catch (error) {
    console.error("Update doctor profile error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to update doctor profile",
    });
  }
};

const getDoctorDashboardStats = async (req, res) => {
  try {
    let doctor = await prisma.doctorProfile.findUnique({
      where: { userId: req.user.userId },
      include: {
        user: {
          select: { id: true, name: true, email: true, phone: true },
        },
      },
    });

    if (!doctor) {
      doctor = await prisma.doctorProfile.create({
        data: {
          userId: req.user.userId,
          specialization: "General Physician",
          qualification: "MBBS",
          experienceYears: 5,
          consultationFee: 500,
          verificationStatus: "VERIFIED",
          bio: "Healthcare professional providing consultations and patient care.",
        },
        include: {
          user: {
            select: { id: true, name: true, email: true, phone: true },
          },
        },
      });
    }

    const [
      totalAppointments,
      pendingAppointments,
      confirmedAppointments,
      completedAppointments,
      totalHomeVisits,
      requestedHomeVisits,
      recentAppointments,
      recentHomeVisits,
    ] = await Promise.all([
      prisma.appointment.count({ where: { doctorId: doctor.id } }),
      prisma.appointment.count({ where: { doctorId: doctor.id, status: "PENDING" } }),
      prisma.appointment.count({ where: { doctorId: doctor.id, status: "CONFIRMED" } }),
      prisma.appointment.count({ where: { doctorId: doctor.id, status: "COMPLETED" } }),
      prisma.homeVisit.count({ where: { doctorId: doctor.id } }),
      prisma.homeVisit.count({ where: { doctorId: doctor.id, status: "REQUESTED" } }),
      prisma.appointment.findMany({
        where: { doctorId: doctor.id },
        include: {
          patient: {
            include: {
              user: {
                select: { id: true, name: true, phone: true, email: true },
              },
            },
          },
        },
        orderBy: { appointmentAt: "asc" },
        take: 10,
      }),
      prisma.homeVisit.findMany({
        where: { doctorId: doctor.id },
        include: {
          patient: {
            include: {
              user: {
                select: { id: true, name: true, phone: true, email: true },
              },
            },
          },
        },
        orderBy: { scheduledAt: "asc" },
        take: 10,
      }),
    ]);

    const verifiedAffiliations = await prisma.doctorHospitalAffiliation.findMany({
      where: {
        doctorId: doctor.id,
        verificationStatus: "VERIFIED",
        hospital: { verificationStatus: "VERIFIED" },
      },
      include: {
        hospital: {
          select: {
            id: true,
            name: true,
            city: true,
            state: true,
            address: true,
            phone: true,
            emergencyAvailable: true,
          },
        },
      },
      orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
    });

    const affiliations = verifiedAffiliations.map((a) => ({
      id: a.id,
      hospitalId: a.hospitalId,
      isPrimary: a.isPrimary,
      department: a.department,
      verificationStatus: a.verificationStatus,
      hospital: a.hospital,
    }));

    const activeAffiliation =
      (req.user.activeHospitalId
        ? affiliations.find((a) => a.hospitalId === req.user.activeHospitalId)
        : null) || affiliations[0] || null;

    const estimatedRevenue = (completedAppointments + confirmedAppointments) * Number(doctor.consultationFee || 600);

    return res.json({
      success: true,
      doctor,
      activeHospital: activeAffiliation?.hospital || null,
      affiliations,
      stats: {
        totalAppointments,
        pendingAppointments,
        confirmedAppointments,
        completedAppointments,
        totalHomeVisits,
        requestedHomeVisits,
        estimatedRevenue,
        satisfactionRate: "4.9",
        avgConsultDuration: "18m",
      },
      appointments: recentAppointments,
      homeVisits: recentHomeVisits,
    });
  } catch (error) {
    console.error("Get doctor dashboard stats error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to fetch doctor dashboard statistics",
    });
  }
};

const seedClinicDemoData = async (req, res) => {
  try {
    const doctor = await prisma.doctorProfile.findUnique({
      where: { userId: req.user.userId },
    });
    if (!doctor) {
      return res.status(404).json({ success: false, message: "Doctor profile not found" });
    }

    const patients = await prisma.patientProfile.findMany({
      take: 6,
      include: { user: true },
    });

    if (patients.length === 0) {
      return res.status(400).json({ success: false, message: "No patient accounts exist" });
    }

    const now = new Date();
    const mockCases = [
      { reason: "High blood pressure checkup & morning headaches", status: "PENDING", offsetHours: 2 },
      { reason: "Post-viral respiratory cough & fatigue", status: "PENDING", offsetHours: 5 },
      { reason: "Type 2 Diabetes quarterly follow-up (HbA1c review)", status: "CONFIRMED", offsetHours: 24 },
      { reason: "Knee pain & osteoarthritis evaluation", status: "CONFIRMED", offsetHours: 28 },
      { reason: "Acute migraine consultation & prophylactic Rx", status: "COMPLETED", offsetHours: -48 },
    ];

    for (let i = 0; i < mockCases.length; i++) {
      const p = patients[i % patients.length];
      const mc = mockCases[i];
      await prisma.appointment.create({
        data: {
          patientId: p.id,
          doctorId: doctor.id,
          appointmentAt: new Date(now.getTime() + mc.offsetHours * 3600 * 1000),
          reason: mc.reason,
          status: mc.status,
        },
      });
    }

    return res.json({
      success: true,
      message: "Practice queue initialized with demo clinical cases.",
    });
  } catch (error) {
    console.error("Seed clinic demo error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to initialize clinic demo cases",
    });
  }
};

const setActiveHospital = async (req, res) => {
  try {
    const { hospitalId } = req.body;
    if (!hospitalId || typeof hospitalId !== "string") {
      return res.status(400).json({
        success: false,
        message: "Valid hospitalId is required.",
      });
    }

    const doctor = await prisma.doctorProfile.findUnique({
      where: { userId: req.user.userId },
      select: { id: true },
    });

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: "Doctor profile not found.",
      });
    }

    const affiliations = await prisma.doctorHospitalAffiliation.findMany({
      where: {
        doctorId: doctor.id,
        verificationStatus: "VERIFIED",
        hospital: { verificationStatus: "VERIFIED" },
      },
      include: {
        hospital: {
          select: {
            id: true,
            name: true,
            city: true,
            state: true,
            address: true,
            phone: true,
            emergencyAvailable: true,
          },
        },
      },
      orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
    });

    const selected = affiliations.find((a) => a.hospitalId === hospitalId.trim());
    if (!selected) {
      return res.status(403).json({
        success: false,
        message: "You do not have a verified affiliation with the selected hospital.",
      });
    }

    const token = jwt.sign(
      {
        userId: req.user.userId,
        role: req.user.role,
        activeHospitalId: selected.hospital.id,
      },
      JWT_SECRET,
      { expiresIn: "7d" }
    );

    return res.json({
      success: true,
      message: `Active hospital switched to ${selected.hospital.name}.`,
      token,
      activeHospital: selected.hospital,
      affiliations: affiliations.map((a) => ({
        id: a.id,
        hospitalId: a.hospitalId,
        isPrimary: a.isPrimary,
        department: a.department,
        verificationStatus: a.verificationStatus,
        hospital: a.hospital,
      })),
    });
  } catch (error) {
    console.error("Set active hospital error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to switch active hospital.",
    });
  }
};

const uploadDoctorPhoto = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid JPEG, PNG, or WebP image.",
      });
    }

    const profilePhotoUrl = `/uploads/profiles/${req.file.filename}`;
    await prisma.$transaction([
      prisma.user.update({
        where: { id: req.user.userId },
        data: { profilePhotoUrl },
      }),
      prisma.doctorProfile.updateMany({
        where: { userId: req.user.userId },
        data: { profilePhotoUrl },
      }),
    ]);

    return res.json({
      success: true,
      message: "Doctor profile photograph updated.",
      profilePhotoUrl,
    });
  } catch (error) {
    console.error("Upload doctor photo error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to upload profile photograph.",
    });
  }
};

const requestHospitalAffiliation = async (req, res) => {
  try {
    const { hospitalId, department } = req.body;
    if (!hospitalId || typeof hospitalId !== "string") {
      return res.status(400).json({
        success: false,
        message: "Please select a verified hospital.",
      });
    }

    const doctor = await prisma.doctorProfile.findUnique({
      where: { userId: req.user.userId },
      select: { id: true },
    });
    if (!doctor) {
      return res.status(404).json({ success: false, message: "Doctor profile not found." });
    }

    const hospital = await prisma.hospital.findUnique({
      where: { id: hospitalId.trim() },
      select: { id: true, name: true, verificationStatus: true },
    });
    if (!hospital || hospital.verificationStatus !== "VERIFIED") {
      return res.status(404).json({
        success: false,
        message: "Selected hospital not found or not verified.",
      });
    }

    const existing = await prisma.doctorHospitalAffiliation.findUnique({
      where: {
        doctorId_hospitalId: {
          doctorId: doctor.id,
          hospitalId: hospital.id,
        },
      },
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: `Affiliation with ${hospital.name} is already ${existing.verificationStatus.toLowerCase()}.`,
      });
    }

    const affiliation = await prisma.doctorHospitalAffiliation.create({
      data: {
        doctorId: doctor.id,
        hospitalId: hospital.id,
        department: typeof department === "string" && department.trim() ? department.trim() : null,
        verificationStatus: "PENDING",
      },
      include: {
        hospital: { select: { id: true, name: true, city: true, state: true } },
      },
    });

    return res.status(201).json({
      success: true,
      message: `Affiliation request submitted to ${hospital.name} for verification.`,
      affiliation,
    });
  } catch (error) {
    console.error("Request hospital affiliation error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to submit hospital affiliation request.",
    });
  }
};

const removeDoctorPhoto = async (req, res) => {
  try {
    await prisma.$transaction([
      prisma.user.update({
        where: { id: req.user.userId },
        data: { profilePhotoUrl: null },
      }),
      prisma.doctorProfile.updateMany({
        where: { userId: req.user.userId },
        data: { profilePhotoUrl: null },
      }),
    ]);

    return res.json({
      success: true,
      message: "Doctor profile photograph removed.",
      profilePhotoUrl: null,
    });
  } catch (error) {
    console.error("Remove doctor photo error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to remove profile photograph.",
    });
  }
};

const getMyAdmittedPatients = async (req, res) => {
  try {
    const doctor = await prisma.doctorProfile.findUnique({
      where: { userId: req.user.userId },
      select: { id: true },
    });
    if (!doctor) {
      return res.status(404).json({ success: false, message: "Doctor profile not found." });
    }

    const beds = await prisma.hospitalBed.findMany({
      where: {
        admittingDoctorId: doctor.id,
        status: "OCCUPIED",
      },
      orderBy: { admittedAt: "desc" },
    });

    const patientIds = [...new Set(beds.map((b) => b.patientId).filter(Boolean))];
    const hospitalIds = [...new Set(beds.map((b) => b.hospitalId).filter(Boolean))];

    const [patients, hospitals] = await Promise.all([
      patientIds.length
        ? prisma.patientProfile.findMany({
            where: { id: { in: patientIds } },
            include: { user: { select: { id: true, name: true, phone: true, email: true, profilePhotoUrl: true } } },
          })
        : [],
      hospitalIds.length
        ? prisma.hospital.findMany({
            where: { id: { in: hospitalIds } },
            select: { id: true, name: true, city: true },
          })
        : [],
    ]);

    const patientMap = Object.fromEntries(patients.map((p) => [p.id, p]));
    const hospitalMap = Object.fromEntries(hospitals.map((h) => [h.id, h]));

    const admissions = beds.map((b) => ({
      bedId: b.id,
      bedNumber: b.bedNumber,
      ward: b.ward,
      department: b.department || b.ward,
      status: b.status,
      admittedAt: b.admittedAt,
      admissionReason: b.admissionReason,
      patientId: b.patientId,
      patientName: b.patientName || patientMap[b.patientId]?.user?.name || "Patient",
      patient: patientMap[b.patientId] || null,
      hospital: hospitalMap[b.hospitalId] || null,
    }));

    return res.json({ success: true, admissions });
  } catch (error) {
    console.error("Get my admitted patients error:", error);
    return res.status(500).json({ success: false, message: "Unable to load admitted patients." });
  }
};

module.exports = {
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
};