const { prisma } = require("../config/prisma");
const {
  OTP_EXPIRY_MINUTES,
  OTP_MAX_ATTEMPTS,
  normalizePhone,
  generateOtpCode,
  hashOtp,
  verifyOtpHash,
  getCooldownRemainingSeconds,
} = require("../services/otpService");
const { sendSms } = require("../services/smsService");

const getPatientProfile = async (req, res) => {
  try {
    const patient = await prisma.patientProfile.findUnique({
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
            phoneVerified: true,
            phoneVerifiedAt: true,
            profilePhotoUrl: true,
            role: true,
          },
        },
      },
    });

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found",
      });
    }

    return res.json({
      success: true,
      patient,
    });
  } catch (error) {
    console.error("Get patient profile error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch patient profile",
    });
  }
};

const updatePatientProfile = async (req, res) => {
  try {
    const {
      name,
      phone,
      dateOfBirth,
      gender,
      bloodGroup,
      address,
      city,
      state,
      emergencyContactName,
      emergencyContactPhone,
    } = req.body;

    const currentUser = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: { phone: true },
    });

    const userUpdateData = {};
    if (typeof name === "string" && name.trim()) {
      userUpdateData.name = name.trim();
    }
    if (phone !== undefined) {
      const normalized = phone ? normalizePhone(String(phone)) : null;
      if (phone && !normalized) {
        return res.status(400).json({
          success: false,
          message: "Please enter a valid 10-digit Indian or E.164 phone number.",
        });
      }
      if (normalized !== currentUser?.phone) {
        if (normalized) {
          const existingPhone = await prisma.user.findUnique({
            where: { phone: normalized },
            select: { id: true },
          });
          if (existingPhone && existingPhone.id !== req.user.userId) {
            return res.status(409).json({
              success: false,
              message: "This phone number is already linked to another account.",
            });
          }
        }
        userUpdateData.phone = normalized;
        userUpdateData.phoneVerified = false;
        userUpdateData.phoneVerifiedAt = null;
      }
    }

    if (Object.keys(userUpdateData).length > 0) {
      await prisma.user.update({
        where: { id: req.user.userId },
        data: userUpdateData,
      });
    }

    let formattedEmergencyContact = undefined;
    if (emergencyContactPhone || emergencyContactName) {
      formattedEmergencyContact = emergencyContactName
        ? `${emergencyContactName} (${emergencyContactPhone || "No Phone"})`
        : emergencyContactPhone;
    } else if (req.body.emergencyContact !== undefined) {
      formattedEmergencyContact = req.body.emergencyContact;
    }

    let parsedDob = undefined;
    if (dateOfBirth) {
      const d = new Date(dateOfBirth);
      if (isNaN(d.getTime())) {
        return res.status(400).json({
          success: false,
          message: "Please enter a valid date of birth.",
        });
      }
      parsedDob = d;
    }

    let normalizedGender = undefined;
    if (typeof gender === "string" && gender.trim()) {
      const g = gender.trim().toUpperCase();
      if (g === "MALE" || g === "FEMALE" || g === "OTHER") {
        normalizedGender = g;
      } else if (g === "PREFER NOT TO SAY") {
        normalizedGender = "OTHER";
      }
    }

    const patient = await prisma.patientProfile.upsert({
      where: {
        userId: req.user.userId,
      },
      update: {
        dateOfBirth: parsedDob,
        gender: normalizedGender,
        bloodGroup: bloodGroup || undefined,
        address: address || undefined,
        city: city || undefined,
        state: state || undefined,
        emergencyContact: formattedEmergencyContact || undefined,
      },
      create: {
        userId: req.user.userId,
        dateOfBirth: parsedDob ?? null,
        gender: normalizedGender ?? null,
        bloodGroup: bloodGroup || null,
        address: address || null,
        city: city || null,
        state: state || null,
        emergencyContact: formattedEmergencyContact || null,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            phoneVerified: true,
            phoneVerifiedAt: true,
            profilePhotoUrl: true,
            role: true,
          },
        },
      },
    });

    return res.json({
      success: true,
      message: "Patient profile updated successfully",
      patient,
    });
  } catch (error) {
    console.error("Update patient profile error:", error);

    return res.status(500).json({
      success: false,
      message: error?.message
        ? `Unable to update patient profile: ${error.message}`
        : "Unable to update patient profile",
    });
  }
};

const uploadPatientPhoto = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid JPEG, PNG, or WebP image.",
      });
    }

    const profilePhotoUrl = `/uploads/profiles/${req.file.filename}`;
    await prisma.user.update({
      where: { id: req.user.userId },
      data: { profilePhotoUrl },
    });

    return res.json({
      success: true,
      message: "Profile photograph updated.",
      profilePhotoUrl,
    });
  } catch (error) {
    console.error("Upload patient photo error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to upload profile photograph.",
    });
  }
};

const sendPatientPhoneOtp = async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: { id: true, phone: true },
    });

    const rawPhone = req.body.phone || user?.phone;
    const normalizedPhone = normalizePhone(String(rawPhone || ""));
    if (!normalizedPhone) {
      return res.status(400).json({
        success: false,
        message: "A valid phone number is required to send OTP.",
      });
    }

    const purpose = req.body.purpose === "APPOINTMENT_BOOKING" ? "APPOINTMENT_BOOKING" : "PHONE_VERIFY";

    const existing = await prisma.otpVerification.findFirst({
      where: { userId: req.user.userId, phone: normalizedPhone, purpose, verifiedAt: null },
      orderBy: { createdAt: "desc" },
    });

    const cooldown = getCooldownRemainingSeconds(existing?.lastSentAt);
    if (cooldown > 0) {
      return res.status(429).json({
        success: false,
        message: `Please wait ${cooldown}s before requesting another OTP.`,
        retryAfterSeconds: cooldown,
      });
    }

    const code = generateOtpCode();
    const contextKey = `patient:${req.user.userId}:${normalizedPhone}:${purpose}`;
    const codeHash = hashOtp(code, contextKey);
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

    await prisma.otpVerification.create({
      data: {
        userId: req.user.userId,
        phone: normalizedPhone,
        purpose,
        codeHash,
        expiresAt,
      },
    });

    const smsResult = await sendSms({
      to: normalizedPhone,
      message: `Your HealthConnect AI verification OTP is ${code}. Valid for ${OTP_EXPIRY_MINUTES} minutes. Do not share this code.`,
      devOtp: code,
    });

    return res.json({
      success: true,
      message: smsResult.sent
        ? `OTP sent to ${normalizedPhone}.`
        : smsResult.devMode
        ? `SMS provider not configured. Use the development testing OTP below.`
        : "OTP generated.",
      phone: normalizedPhone,
      expiresInMinutes: OTP_EXPIRY_MINUTES,
      smsSent: Boolean(smsResult.sent),
      devMode: Boolean(smsResult.devMode),
      ...(smsResult.devMode && smsResult.devOtp ? { devOtp: smsResult.devOtp } : {}),
    });
  } catch (error) {
    console.error("Send patient phone OTP error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to send verification OTP.",
    });
  }
};

const verifyPatientPhoneOtp = async (req, res) => {
  try {
    const { otp, phone, purpose: rawPurpose } = req.body;
    const normalizedPhone = normalizePhone(String(phone || ""));
    if (!normalizedPhone || !otp) {
      return res.status(400).json({
        success: false,
        message: "Phone number and 6-digit OTP are required.",
      });
    }

    const purpose = rawPurpose === "APPOINTMENT_BOOKING" ? "APPOINTMENT_BOOKING" : "PHONE_VERIFY";

    const record = await prisma.otpVerification.findFirst({
      where: { userId: req.user.userId, phone: normalizedPhone, purpose, verifiedAt: null },
      orderBy: { createdAt: "desc" },
    });

    if (!record) {
      return res.status(400).json({
        success: false,
        message: "No active OTP request found. Please request a new OTP.",
      });
    }

    if (new Date(record.expiresAt) < new Date()) {
      return res.status(400).json({
        success: false,
        message: "OTP has expired. Please request a new OTP.",
      });
    }

    if (record.attempts >= OTP_MAX_ATTEMPTS) {
      return res.status(429).json({
        success: false,
        message: "Maximum OTP verification attempts exceeded. Please request a new OTP.",
      });
    }

    const contextKey = `patient:${req.user.userId}:${normalizedPhone}:${purpose}`;
    const isValid = verifyOtpHash(String(otp), contextKey, record.codeHash);
    if (!isValid) {
      await prisma.otpVerification.update({
        where: { id: record.id },
        data: { attempts: { increment: 1 } },
      });
      return res.status(400).json({
        success: false,
        message: "Invalid OTP code. Please check and try again.",
      });
    }

    const now = new Date();
    await prisma.$transaction([
      prisma.otpVerification.update({
        where: { id: record.id },
        data: { verifiedAt: now },
      }),
      prisma.user.update({
        where: { id: req.user.userId },
        data: {
          phone: normalizedPhone,
          phoneVerified: true,
          phoneVerifiedAt: now,
        },
      }),
    ]);

    return res.json({
      success: true,
      message: "Phone number verified successfully.",
      phone: normalizedPhone,
      phoneVerified: true,
      phoneVerifiedAt: now,
    });
  } catch (error) {
    console.error("Verify patient phone OTP error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to verify OTP.",
    });
  }
};

const removePatientPhoto = async (req, res) => {
  try {
    await prisma.user.update({
      where: { id: req.user.userId },
      data: { profilePhotoUrl: null },
    });

    return res.json({
      success: true,
      message: "Profile photograph removed.",
      profilePhotoUrl: null,
    });
  } catch (error) {
    console.error("Remove patient photo error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to remove profile photograph.",
    });
  }
};

module.exports = {
  getPatientProfile,
  updatePatientProfile,
  uploadPatientPhoto,
  removePatientPhoto,
  sendPatientPhoneOtp,
  verifyPatientPhoneOtp,
};