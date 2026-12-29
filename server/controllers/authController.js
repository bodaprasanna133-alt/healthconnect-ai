const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { prisma } = require("../config/prisma");

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  throw new Error("JWT_SECRET is missing from .env");
};

const generateToken = (user, activeHospitalId = null) => {
  return jwt.sign(
    {
      userId: user.id,
      role: user.role,
      ...(activeHospitalId ? { activeHospitalId } : {}),
    },
    JWT_SECRET,
    {
      expiresIn: "7d",
    }
  );
};

async function getDoctorAffiliationContext(userId, requestedHospitalId = null, strict = false) {
  const doctor = await prisma.doctorProfile.findUnique({
    where: { userId },
    select: {
      id: true,
      verificationStatus: true,
      affiliations: {
        where: {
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
      },
    },
  });

  const affiliations = (doctor?.affiliations || []).map((a) => ({
    id: a.id,
    hospitalId: a.hospitalId,
    isPrimary: a.isPrimary,
    department: a.department,
    verificationStatus: a.verificationStatus,
    hospital: a.hospital,
  }));

  if (requestedHospitalId) {
    const matched = affiliations.find((a) => a.hospitalId === requestedHospitalId);
    if (!matched && strict) {
      return {
        errorStatus: 403,
        errorMessage: "You do not have a verified affiliation with the selected hospital.",
        affiliations,
        activeHospital: null,
      };
    }
    if (matched) {
      return {
        affiliations,
        activeHospital: matched.hospital,
        doctorVerificationStatus: doctor?.verificationStatus || null,
      };
    }
  }

  return {
    affiliations,
    activeHospital: affiliations[0]?.hospital || null,
    doctorVerificationStatus: doctor?.verificationStatus || null,
  };
}

const register = async (req, res) => {
  try {
    const {
      name,
      email,
      phone,
      password,
      role,
    } = req.body;

    if (!name || !email || !password || !role) {
      return res.status(400).json({
        success: false,
        message: "Name, email, password and role are required",
      });
    }

    const allowedRoles = [
      "PATIENT",
      "DOCTOR",
      "HOSPITAL_ADMIN",
      "AMBULANCE_DRIVER",
      "SYSTEM_ADMIN",
    ];

    if (!allowedRoles.includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user role",
      });
    }

    const existingUser = await prisma.user.findUnique({
      where: {
        email,
      },
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
    }

    if (phone) {
      const existingPhone = await prisma.user.findUnique({
        where: {
          phone,
        },
      });

      if (existingPhone) {
        return res.status(409).json({
          success: false,
          message: "An account with this phone number already exists",
        });
      }
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const user = await prisma.user.create({
      data: {
        name,
        email,
        phone: phone || null,
        passwordHash,
        role,
      },
    });

    if (role === "PATIENT") {
      await prisma.patientProfile.create({
        data: {
          userId: user.id,
        },
      });
    } else if (role === "DOCTOR") {
      const doctorProfile = await prisma.doctorProfile.create({
        data: {
          userId: user.id,
          registrationNumber: req.body.registrationNumber ? String(req.body.registrationNumber).trim() : null,
          specialization: req.body.specialization || "General Physician",
          qualification: req.body.qualification || "MBBS",
          department: req.body.department ? String(req.body.department).trim() : null,
          experienceYears: req.body.experienceYears ? parseInt(req.body.experienceYears, 10) : 5,
          consultationFee: req.body.consultationFee ? parseFloat(req.body.consultationFee) : 500,
          verificationStatus: "VERIFIED",
          bio: req.body.bio || "Healthcare professional providing clinical consultations.",
        },
      });

      if (req.body.hospitalId) {
        const hospital = await prisma.hospital.findUnique({
          where: { id: String(req.body.hospitalId) },
          select: { id: true },
        });
        if (hospital) {
          await prisma.doctorHospitalAffiliation.create({
            data: {
              doctorId: doctorProfile.id,
              hospitalId: hospital.id,
              department: req.body.department ? String(req.body.department).trim() : null,
              verificationStatus: "PENDING",
            },
          });
        }
      }
    } else if (role === "AMBULANCE_DRIVER") {
      await prisma.ambulanceDriver.create({
        data: {
          userId: user.id,
          hospitalId: req.body.hospitalId ? String(req.body.hospitalId) : null,
          licenseNo: req.body.licenseNo ? String(req.body.licenseNo).trim() : `DL-${Date.now().toString().slice(-6)}`,
          licenseExpiry: req.body.licenseExpiry ? new Date(req.body.licenseExpiry) : null,
          experienceYears: req.body.experienceYears ? parseInt(req.body.experienceYears, 10) : null,
          verificationStatus: "PENDING",
        },
      });
    }

    const safeUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
    };

    const token = generateToken(user);

    return res.status(201).json({
      success: true,
      message: "Registration successful",
      token,
      user: safeUser,
    });
  } catch (error) {
    console.error("Registration error:", error);

    return res.status(500).json({
      success: false,
      message: "Registration failed",
    });
  }
};

const login = async (req, res) => {
  try {
    const {
      email,
      password,
    } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required",
      });
    }

    const user = await prisma.user.findUnique({
      where: {
        email,
      },
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: "Your account is inactive",
      });
    }

    const passwordMatch = await bcrypt.compare(
      password,
      user.passwordHash
    );

    if (!passwordMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    let doctorContext = { affiliations: [], activeHospital: null, doctorVerificationStatus: null };
    if (user.role === "DOCTOR") {
      doctorContext = await getDoctorAffiliationContext(
        user.id,
        req.body.hospitalId || null,
        Boolean(req.body.hospitalId)
      );
      if (doctorContext.errorStatus) {
        return res.status(doctorContext.errorStatus).json({
          success: false,
          message: doctorContext.errorMessage,
        });
      }
    }

    const token = generateToken(user, doctorContext.activeHospital?.id || null);

    return res.json({
      success: true,
      message: "Login successful",
      token,
      requiresHospitalSelection:
        user.role === "DOCTOR" &&
        doctorContext.affiliations.length > 1 &&
        !req.body.hospitalId,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        profilePhotoUrl: user.profilePhotoUrl,
        role: user.role,
        ...(user.role === "DOCTOR"
          ? {
              activeHospital: doctorContext.activeHospital,
              affiliations: doctorContext.affiliations,
              doctorVerificationStatus: doctorContext.doctorVerificationStatus,
            }
          : {}),
      },
    });
  } catch (error) {
    console.error("Login error:", error);

    return res.status(500).json({
      success: false,
      message: "Login failed",
    });
  }
};

const getMe = async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: {
        id: req.user.userId,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        profilePhotoUrl: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    let doctorExtra = {};
    if (user.role === "DOCTOR") {
      const doctorContext = await getDoctorAffiliationContext(
        user.id,
        req.user.activeHospitalId || null,
        false
      );
      doctorExtra = {
        activeHospital: doctorContext.activeHospital,
        affiliations: doctorContext.affiliations,
        doctorVerificationStatus: doctorContext.doctorVerificationStatus,
      };
    }

    return res.json({
      success: true,
      user: {
        ...user,
        ...doctorExtra,
      },
    });
  } catch (error) {
    console.error("Get current user error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch user",
    });
  }
};

module.exports = {
  register,
  login,
  getMe,
};