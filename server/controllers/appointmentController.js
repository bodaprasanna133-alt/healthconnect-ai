const { prisma } = require("../config/prisma");
const {
  OTP_EXPIRY_MINUTES,
  OTP_MAX_ATTEMPTS,
  generateOtpCode,
  hashOtp,
  verifyOtpHash,
  getCooldownRemainingSeconds,
} = require("../services/otpService");
const { sendSms } = require("../services/smsService");
const { emitUserEvent } = require("../config/socket");

const createAppointment = async (req, res) => {
  try {
    const {
      doctorId,
      appointmentAt,
      reason,
      hospitalId,
      consultationType,
    } = req.body;

    let targetDoctorId = doctorId;
    if (req.user.role === "DOCTOR" && !targetDoctorId) {
      const myDoctor = await prisma.doctorProfile.findUnique({
        where: { userId: req.user.userId },
      });
      if (myDoctor) targetDoctorId = myDoctor.id;
    }

    if (!targetDoctorId || !appointmentAt) {
      return res.status(400).json({
        success: false,
        message: "Doctor and appointment time are required",
      });
    }

    const appointmentDate = new Date(appointmentAt);

    if (isNaN(appointmentDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: "Invalid appointment date",
      });
    }

    if (appointmentDate.getTime() < Date.now() - 60000) {
      return res.status(400).json({
        success: false,
        message: "Appointment date must be in the future",
      });
    }

    // Resolve doctor by DoctorProfile.id or fallback to DoctorProfile.userId
    let doctor = await prisma.doctorProfile.findUnique({
      where: {
        id: targetDoctorId,
      },
    });

    if (!doctor) {
      doctor = await prisma.doctorProfile.findUnique({
        where: {
          userId: targetDoctorId,
        },
      });
    }

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: "Doctor not found",
      });
    }

    // Ensure targetDoctorId is strictly DoctorProfile.id
    targetDoctorId = doctor.id;

    let patient = null;
    if (req.user.role === "PATIENT") {
      const patientUser = await prisma.user.findUnique({
        where: { id: req.user.userId },
        select: { phone: true, phoneVerified: true },
      });

      if (!patientUser?.phoneVerified || !patientUser?.phone) {
        return res.status(403).json({
          success: false,
          code: "PHONE_VERIFICATION_REQUIRED",
          message: "Please verify your phone number with OTP before confirming your appointment.",
        });
      }

      patient = await prisma.patientProfile.findUnique({
        where: {
          userId: req.user.userId,
        },
      });

      if (!patient) {
        patient = await prisma.patientProfile.create({
          data: {
            userId: req.user.userId,
          },
        });
      }
    } else if (req.user.role === "DOCTOR") {
      if (req.body.patientId) {
        patient = await prisma.patientProfile.findUnique({
          where: { id: req.body.patientId },
        });
        if (!patient) {
          patient = await prisma.patientProfile.findUnique({
            where: { userId: req.body.patientId },
          });
        }
      }
      if (!patient) {
        patient = await prisma.patientProfile.findFirst();
      }
      if (!patient) {
        return res.status(404).json({
          success: false,
          message: "No patient record available to assign consultation",
        });
      }
    }

    // Prevent doctor double booking
    const doctorConflict = await prisma.appointment.findFirst({
      where: {
        doctorId: targetDoctorId,
        appointmentAt: appointmentDate,
        status: {
          notIn: ["CANCELLED", "REJECTED"],
        },
      },
    });

    if (doctorConflict) {
      return res.status(409).json({
        success: false,
        message: "Doctor is already booked at this time",
      });
    }

    // Prevent patient double booking
    const patientConflict = await prisma.appointment.findFirst({
      where: {
        patientId: patient.id,
        appointmentAt: appointmentDate,
        status: {
          notIn: ["CANCELLED", "REJECTED"],
        },
      },
    });

    if (patientConflict) {
      return res.status(409).json({
        success: false,
        message: "You already have an appointment at this time",
      });
    }

    const normalizedType = ["HOSPITAL", "VIDEO", "HOME"].includes(String(consultationType || "").toUpperCase())
      ? String(consultationType).toUpperCase()
      : "HOSPITAL";

    const defaultStatus = req.user.role === "DOCTOR" ? (req.body.status || "CONFIRMED") : "PENDING";

    const appointment = await prisma.appointment.create({
      data: {
        patientId: patient.id,
        doctorId: targetDoctorId,
        hospitalId: hospitalId || (req.user.role === "DOCTOR" ? req.user.activeHospitalId || null : null),
        appointmentAt: appointmentDate,
        reason: reason || null,
        consultationType: normalizedType,
        status: defaultStatus,
      },
      include: {
        doctor: {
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
        },
        patient: {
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
        hospital: {
          select: {
            id: true,
            name: true,
            city: true,
          },
        },
      },
    });

    return res.status(201).json({
      success: true,
      message: "Appointment booked successfully",
      appointment,
    });
  } catch (error) {
    console.error("Create appointment error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to book appointment",
      error: error.message,
    });
  }
};

const getMyAppointments = async (req, res) => {
  try {
    let patient = await prisma.patientProfile.findUnique({
      where: {
        userId: req.user.userId,
      },
    });

    if (!patient) {
      patient = await prisma.patientProfile.create({
        data: {
          userId: req.user.userId,
        },
      });
    }

    const appointments = await prisma.appointment.findMany({
      where: {
        patientId: patient.id,
      },
      include: {
        doctor: {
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
        },
        hospital: {
          select: {
            id: true,
            name: true,
            city: true,
          },
        },
      },
      orderBy: {
        appointmentAt: "asc",
      },
    });

    return res.json({
      success: true,
      count: appointments.length,
      appointments,
    });
  } catch (error) {
    console.error("Get patient appointments error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch appointments",
    });
  }
};

const getDoctorAppointments = async (req, res) => {
  try {
    let doctor = await prisma.doctorProfile.findUnique({
      where: {
        userId: req.user.userId,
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
        },
      });
    }

    const appointments = await prisma.appointment.findMany({
      where: {
        doctorId: doctor.id,
      },
      include: {
        patient: {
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
        hospital: {
          select: {
            id: true,
            name: true,
            city: true,
          },
        },
      },
      orderBy: {
        appointmentAt: "asc",
      },
    });

    return res.json({
      success: true,
      count: appointments.length,
      appointments,
    });
  } catch (error) {
    console.error("Get doctor appointments error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch doctor appointments",
    });
  }
};

const getAppointmentById = async (req, res) => {
  try {
    const appointment = await prisma.appointment.findUnique({
      where: {
        id: req.params.id,
      },
      include: {
        doctor: {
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
        patient: {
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
        hospital: {
          select: {
            id: true,
            name: true,
            city: true,
            address: true,
            phone: true,
          },
        },
      },
    });

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: "Appointment not found",
      });
    }

    // Role-based authorization
    const isSystemAdmin = req.user.role === "SYSTEM_ADMIN";
    const isAssignedDoctor =
      req.user.role === "DOCTOR" && appointment.doctor?.userId === req.user.userId;
    const isOwningPatient =
      req.user.role === "PATIENT" && appointment.patient?.userId === req.user.userId;

    if (!isSystemAdmin && !isAssignedDoctor && !isOwningPatient) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to view this appointment",
      });
    }

    return res.json({
      success: true,
      appointment,
    });
  } catch (error) {
    console.error("Get appointment by id error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve appointment",
    });
  }
};

const updateAppointmentStatus = async (req, res) => {
  try {
    const { status } = req.body;

    const allowedStatuses = [
      "PENDING",
      "CONFIRMED",
      "COMPLETED",
      "CANCELLED",
      "REJECTED",
    ];

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid appointment status",
      });
    }

    const doctor = await prisma.doctorProfile.findUnique({
      where: {
        userId: req.user.userId,
      },
    });

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: "Doctor profile not found",
      });
    }

    const appointment = await prisma.appointment.findUnique({
      where: {
        id: req.params.id,
      },
    });

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: "Appointment not found",
      });
    }

    if (appointment.doctorId !== doctor.id) {
      return res.status(403).json({
        success: false,
        message: "You cannot modify this appointment",
      });
    }

    // Enforce status transitions
    if (appointment.status === "COMPLETED") {
      return res.status(400).json({
        success: false,
        message: "Cannot modify a completed appointment",
      });
    }

    if (appointment.status === "CANCELLED") {
      return res.status(400).json({
        success: false,
        message: "Cannot modify an appointment that was cancelled by the patient",
      });
    }

    if (status === "COMPLETED" && !appointment.completionVerifiedAt) {
      return res.status(400).json({
        success: false,
        code: "COMPLETION_OTP_REQUIRED",
        message: "Patient OTP verification is required to mark this consultation as completed.",
      });
    }

    const updatedAppointment = await prisma.appointment.update({
      where: {
        id: req.params.id,
      },
      data: {
        status,
      },
      include: {
        doctor: {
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
        },
        patient: {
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
    });

    return res.json({
      success: true,
      message: `Appointment ${status.toLowerCase()} successfully`,
      appointment: updatedAppointment,
    });
  } catch (error) {
    console.error("Update appointment status error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update appointment",
    });
  }
};

const cancelAppointment = async (req, res) => {
  try {
    const appointment = await prisma.appointment.findUnique({
      where: {
        id: req.params.id,
      },
    });

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: "Appointment not found",
      });
    }

    const patient = await prisma.patientProfile.findUnique({
      where: {
        userId: req.user.userId,
      },
    });

    if (!patient || appointment.patientId !== patient.id) {
      return res.status(403).json({
        success: false,
        message: "You cannot cancel this appointment",
      });
    }

    if (appointment.status === "COMPLETED") {
      return res.status(400).json({
        success: false,
        message: "Completed appointment cannot be cancelled",
      });
    }

    if (appointment.status === "CANCELLED") {
      return res.status(400).json({
        success: false,
        message: "Appointment is already cancelled",
      });
    }

    if (appointment.status === "REJECTED") {
      return res.status(400).json({
        success: false,
        message: "Cannot cancel a rejected appointment",
      });
    }

    const updatedAppointment = await prisma.appointment.update({
      where: {
        id: req.params.id,
      },
      data: {
        status: "CANCELLED",
      },
    });

    return res.json({
      success: true,
      message: "Appointment cancelled successfully",
      appointment: updatedAppointment,
    });
  } catch (error) {
    console.error("Cancel appointment error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to cancel appointment",
    });
  }
};

const sendCompletionOtp = async (req, res) => {
  try {
    const appointment = await prisma.appointment.findUnique({
      where: { id: req.params.id },
      include: {
        doctor: { select: { id: true, userId: true } },
        patient: {
          include: {
            user: { select: { id: true, name: true, phone: true, phoneVerified: true } },
          },
        },
      },
    });

    if (!appointment) {
      return res.status(404).json({ success: false, message: "Appointment not found." });
    }

    const isAuthorizedDoctor =
      req.user.role === "DOCTOR" && appointment.doctor?.userId === req.user.userId;
    const isAuthorizedPatient =
      req.user.role === "PATIENT" && appointment.patient?.userId === req.user.userId;

    if (!isAuthorizedDoctor && !isAuthorizedPatient) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to generate completion OTP for this appointment.",
      });
    }

    if (appointment.status !== "CONFIRMED") {
      return res.status(400).json({
        success: false,
        message: "Completion OTP can only be generated for confirmed consultations.",
      });
    }

    const code = generateOtpCode();
    const contextKey = `appt-complete:${appointment.id}`;
    const completionOtpHash = hashOtp(code, contextKey);
    const completionOtpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

    await prisma.appointment.update({
      where: { id: appointment.id },
      data: {
        completionOtpHash,
        completionOtpExpiresAt,
        completionOtpAttempts: 0,
        completionOtpLastSentAt: new Date(),
        completionStatus: "OTP_SENT",
      },
    });

    if (appointment.patient?.userId) {
      emitUserEvent(appointment.patient.userId, "appointment:completion_requested", {
        appointmentId: appointment.id,
        completionStatus: "OTP_SENT",
        completionOtpExpiresAt: completionOtpExpiresAt.toISOString(),
        devOtp: code,
      });
    }

    const canExposeOtpToCaller = req.user.role === "PATIENT";

    return res.json({
      success: true,
      message: "In-app completion OTP generated and delivered to the patient's dashboard.",
      deliveryMethod: "IN_APP",
      expiresInMinutes: OTP_EXPIRY_MINUTES,
      resendCooldownSeconds: 60,
      smsSent: false,
      ...(canExposeOtpToCaller ? { devOtp: code } : {}),
    });
  } catch (error) {
    console.error("Send completion OTP error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to send consultation completion OTP.",
    });
  }
};

const verifyCompletionOtp = async (req, res) => {
  try {
    const { otp } = req.body;
    if (!otp || typeof otp !== "string") {
      return res.status(400).json({
        success: false,
        message: "6-digit patient OTP is required.",
      });
    }

    const doctor = await prisma.doctorProfile.findUnique({
      where: { userId: req.user.userId },
      select: { id: true, userId: true },
    });
    if (!doctor) {
      return res.status(404).json({ success: false, message: "Doctor profile not found." });
    }

    const appointment = await prisma.appointment.findUnique({
      where: { id: req.params.id },
      include: {
        patient: { select: { id: true, userId: true } },
      },
    });
    if (!appointment) {
      return res.status(404).json({ success: false, message: "Appointment not found." });
    }
    if (appointment.doctorId !== doctor.id) {
      return res.status(403).json({ success: false, message: "You are not authorized to verify this appointment." });
    }
    if (appointment.status === "COMPLETED" || appointment.completionVerifiedAt) {
      return res.status(400).json({
        success: false,
        message: "This consultation has already been verified and completed.",
      });
    }
    if (appointment.status !== "CONFIRMED") {
      return res.status(400).json({
        success: false,
        message: "Only confirmed consultations can be completed.",
      });
    }
    if (!appointment.completionOtpHash || !appointment.completionOtpExpiresAt) {
      return res.status(400).json({
        success: false,
        message: "Please request the completion OTP first.",
      });
    }
    if (new Date(appointment.completionOtpExpiresAt) < new Date()) {
      return res.status(400).json({
        success: false,
        message: "Verification OTP has expired. Please request a new OTP.",
      });
    }
    if (appointment.completionOtpAttempts >= OTP_MAX_ATTEMPTS) {
      return res.status(429).json({
        success: false,
        message: "Maximum OTP attempts exceeded. Please request a new OTP.",
      });
    }

    const contextKey = `appt-complete:${appointment.id}`;
    const isValid = verifyOtpHash(otp, contextKey, appointment.completionOtpHash);
    if (!isValid) {
      await prisma.appointment.update({
        where: { id: appointment.id },
        data: { completionOtpAttempts: { increment: 1 } },
      });
      return res.status(400).json({
        success: false,
        message: "Invalid OTP code. Please verify with the patient and try again.",
      });
    }

    const now = new Date();
    const updatedAppointment = await prisma.$transaction(async (tx) => {
      return tx.appointment.update({
        where: { id: appointment.id },
        data: {
          status: "COMPLETED",
          completionStatus: "VERIFIED",
          completionVerifiedAt: now,
          completionOtpHash: null,
          completionOtpExpiresAt: null,
        },
      });
    });

    if (appointment.patient?.userId) {
      emitUserEvent(appointment.patient.userId, "appointment:completion_verified", {
        appointmentId: updatedAppointment.id,
        status: updatedAppointment.status,
        completionStatus: updatedAppointment.completionStatus,
        completionVerifiedAt: updatedAppointment.completionVerifiedAt,
      });
    }

    if (doctor.userId) {
      emitUserEvent(doctor.userId, "appointment:completion_verified", {
        appointmentId: updatedAppointment.id,
        status: updatedAppointment.status,
        completionStatus: updatedAppointment.completionStatus,
        completionVerifiedAt: updatedAppointment.completionVerifiedAt,
      });
    }

    return res.json({
      success: true,
      message: "Consultation successfully verified and completed.",
      appointment: updatedAppointment,
    });
  } catch (error) {
    console.error("Verify completion OTP error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to verify consultation completion OTP.",
    });
  }
};

module.exports = {
  createAppointment,
  getMyAppointments,
  getDoctorAppointments,
  getAppointmentById,
  updateAppointmentStatus,
  cancelAppointment,
  sendCompletionOtp,
  verifyCompletionOtp,
};