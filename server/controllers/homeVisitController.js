const { prisma } = require("../config/prisma");

const createHomeVisit = async (req, res) => {
  try {
    const {
      doctorId,
      scheduledAt,
      address,
      reason,
    } = req.body;

    if (!doctorId || !scheduledAt || !address) {
      return res.status(400).json({
        success: false,
        message: "Doctor, visit time and address are required",
      });
    }

    const visitDate = new Date(scheduledAt);

    if (isNaN(visitDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: "Invalid visit date",
      });
    }

    if (visitDate <= new Date()) {
      return res.status(400).json({
        success: false,
        message: "Home visit must be scheduled for a future date",
      });
    }

    const doctor = await prisma.doctorProfile.findUnique({
      where: {
        id: doctorId,
      },
    });

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: "Doctor not found",
      });
    }

    if (doctor.verificationStatus !== "VERIFIED") {
      return res.status(400).json({
        success: false,
        message: "Doctor is not verified",
      });
    }

    const conflict = await prisma.homeVisit.findFirst({
      where: {
        doctorId,
        scheduledAt: visitDate,
        status: {
          not: "CANCELLED",
        },
      },
    });

    if (conflict) {
      return res.status(409).json({
        success: false,
        message: "Doctor already has a home visit at this time",
      });
    }
    const patient = await prisma.patientProfile.findUnique({
  where: {
    userId: req.user.userId,
  },
});

if (!patient) {
  return res.status(404).json({
    success: false,
    message: "Patient profile not found",
  });
}
    const homeVisit = await prisma.homeVisit.create({
      data: {
        patientId: patient.id,
        doctorId,
        scheduledAt: visitDate,
        address,
        reason: reason || null,
        status: "REQUESTED",
      },
    });

    return res.status(201).json({
      success: true,
      message: "Home visit requested successfully",
      homeVisit,
    });
  } catch (error) {
    console.error("Create home visit error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to request home visit",
    });
  }
};


const getMyHomeVisits = async (req, res) => {
    const patient = await prisma.patientProfile.findUnique({
  where: {
    userId: req.user.userId,
  },
});

if (!patient) {
  return res.status(404).json({
    success: false,
    message: "Patient profile not found",
  });
}
  try {
    const visits = await prisma.homeVisit.findMany({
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
              },
            },
          },
        },
      },
      orderBy: {
        scheduledAt: "asc",
      },
    });

    return res.json({
      success: true,
      count: visits.length,
      homeVisits: visits,
    });
  } catch (error) {
    console.error("Get home visits error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch home visits",
    });
  }
};


const getDoctorHomeVisits = async (req, res) => {
  try {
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

    const visits = await prisma.homeVisit.findMany({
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
              },
            },
          },
        },
      },
      orderBy: {
        scheduledAt: "asc",
      },
    });

    return res.json({
      success: true,
      count: visits.length,
      homeVisits: visits,
    });
  } catch (error) {
    console.error("Get doctor home visits error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch home visits",
    });
  }
};


const updateHomeVisitStatus = async (req, res) => {
  try {
    const { status } = req.body;

    const allowedStatuses = [
      "REQUESTED",
      "ACCEPTED",
      "IN_PROGRESS",
      "COMPLETED",
      "CANCELLED",
    ];

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid home visit status",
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

    const visit = await prisma.homeVisit.findUnique({
      where: {
        id: req.params.id,
      },
    });

    if (!visit) {
      return res.status(404).json({
        success: false,
        message: "Home visit not found",
      });
    }

    if (visit.doctorId !== doctor.id) {
      return res.status(403).json({
        success: false,
        message: "You cannot modify this home visit",
      });
    }

    const updatedVisit = await prisma.homeVisit.update({
      where: {
        id: req.params.id,
      },
      data: {
        status,
      },
    });

    return res.json({
      success: true,
      message: `Home visit ${status.toLowerCase()} successfully`,
      homeVisit: updatedVisit,
    });
  } catch (error) {
    console.error("Update home visit error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update home visit",
    });
  }
};


module.exports = {
  createHomeVisit,
  getMyHomeVisits,
  getDoctorHomeVisits,
  updateHomeVisitStatus,
};