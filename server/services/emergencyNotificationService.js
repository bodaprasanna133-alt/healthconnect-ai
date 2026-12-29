const { prisma } = require("../config/prisma");
const { getIO, emitUserEvent } = require("../config/socket");

const NOTIFICATION_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes

function determineRequiredWard(emergencyType, symptoms, priority) {
  const text = `${emergencyType || ""} ${symptoms || ""}`.toUpperCase();
  if (text.includes("CCU") || text.includes("CORONARY")) {
    return "CCU";
  }
  if (
    text.includes("CARDIAC") ||
    text.includes("HEART") ||
    text.includes("CHEST") ||
    text.includes("STROKE") ||
    String(priority || "").toUpperCase() === "CRITICAL"
  ) {
    return "ICU";
  }
  if (text.includes("PEDIATRIC") || text.includes("CHILD")) {
    return "PEDIATRIC";
  }
  if (text.includes("MATERNITY") || text.includes("PREGNAN")) {
    return "MATERNITY";
  }
  return "EMERGENCY";
}

function calculateDistanceKm(lat1, lon1, lat2, lon2) {
  if (
    lat1 == null ||
    lon1 == null ||
    lat2 == null ||
    lon2 == null ||
    isNaN(Number(lat1)) ||
    isNaN(Number(lon1)) ||
    isNaN(Number(lat2)) ||
    isNaN(Number(lon2))
  ) {
    return null;
  }
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(Number(lat2) - Number(lat1));
  const dLon = toRad(Number(lon2) - Number(lon1));
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(Number(lat1))) *
      Math.cos(toRad(Number(lat2))) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

async function notifyEligibleHospitals(emergency, options = {}) {
  const {
    emergencyType = null,
    patientUserId = null,
    limit = 5,
    excludeHospitalIds = [],
  } = options;

  const requiredWard = determineRequiredWard(
    emergencyType,
    emergency.symptoms,
    emergency.priority
  );

  // Find already notified hospitals for this emergency
  const existing = await prisma.emergencyHospitalNotification.findMany({
    where: { emergencyRequestId: emergency.id },
    select: { hospitalId: true },
  });
  const alreadyNotifiedIds = new Set([
    ...existing.map((e) => e.hospitalId),
    ...excludeHospitalIds,
  ]);

  const candidates = await prisma.hospital.findMany({
    where: {
      verificationStatus: "VERIFIED",
      bedInventoryStatus: "VERIFIED",
      emergencyAvailable: true,
      id: { notIn: Array.from(alreadyNotifiedIds) },
    },
  });

  if (candidates.length === 0) {
    return [];
  }

  const candidateIds = candidates.map((h) => h.id);
  const availableBeds = await prisma.hospitalBed.findMany({
    where: {
      hospitalId: { in: candidateIds },
      status: "AVAILABLE",
    },
    select: { id: true, hospitalId: true, ward: true },
  });

  const bedsByHospital = new Map();
  for (const b of availableBeds) {
    if (!bedsByHospital.has(b.hospitalId)) bedsByHospital.set(b.hospitalId, []);
    bedsByHospital.get(b.hospitalId).push(b);
  }

  const eligibleCandidates = candidates.filter(
    (h) => (bedsByHospital.get(h.id) || []).length > 0
  );

  if (eligibleCandidates.length === 0) {
    return [];
  }

  const ranked = eligibleCandidates
    .map((h) => {
      const distanceKm = calculateDistanceKm(
        emergency.latitude,
        emergency.longitude,
        h.latitude,
        h.longitude
      );
      const hBeds = bedsByHospital.get(h.id) || [];
      const wardAvailable = hBeds.filter((b) => b.ward === requiredWard).length;
      return {
        hospital: h,
        distanceKm,
        wardAvailable,
        totalAvailable: hBeds.length,
      };
    })
    .sort((a, b) => {
      if (a.wardAvailable !== b.wardAvailable) {
        return b.wardAvailable - a.wardAvailable;
      }
      if (a.distanceKm != null && b.distanceKm != null) {
        return a.distanceKm - b.distanceKm;
      }
      return b.totalAvailable - a.totalAvailable;
    })
    .slice(0, limit);

  const expiresAt = new Date(Date.now() + NOTIFICATION_TIMEOUT_MS);
  const clinicalInfo = {
    symptoms: emergency.symptoms || null,
    triagePriority: emergency.priority || "HIGH",
    requiredWard,
    emergencyType: emergencyType || null,
  };

  const createdNotifications = [];
  const io = getIO();

  for (const item of ranked) {
    const notification = await prisma.emergencyHospitalNotification.create({
      data: {
        emergencyRequestId: emergency.id,
        hospitalId: item.hospital.id,
        status: "PENDING",
        requiredWard,
        emergencyType: emergencyType || null,
        triagePriority: emergency.priority || "HIGH",
        distanceKm: item.distanceKm,
        clinicalInfo,
        expiresAt,
      },
      include: {
        hospital: {
          select: {
            id: true,
            name: true,
            city: true,
            phone: true,
            address: true,
          },
        },
      },
    });

    createdNotifications.push(notification);

    if (io) {
      io.to(`hospital:${item.hospital.id}`).emit("emergency:hospital-notified", {
        emergencyId: emergency.id,
        notification,
      });
    }
  }

  if (patientUserId && createdNotifications.length > 0) {
    emitUserEvent(patientUserId, "emergency:notifications-updated", {
      emergencyId: emergency.id,
      notifications: createdNotifications,
    });
  }

  return createdNotifications;
}

let workerTimer = null;
let isWorkerRunning = false;

async function processExpiredNotifications() {
  if (isWorkerRunning) {
    return { skipped: true, timedOutCount: 0, fallbackCount: 0 };
  }
  isWorkerRunning = true;
  let timedOutCount = 0;
  let fallbackCount = 0;

  try {
    const now = new Date();
    const expiredCandidates = await prisma.emergencyHospitalNotification.findMany({
      where: {
        status: "PENDING",
        expiresAt: { lt: now },
      },
      select: {
        id: true,
        emergencyRequestId: true,
        hospitalId: true,
      },
    });

    if (expiredCandidates.length === 0) {
      return { skipped: false, timedOutCount: 0, fallbackCount: 0 };
    }

    const affectedEmergencyIds = new Set();

    for (const notif of expiredCandidates) {
      const updated = await prisma.emergencyHospitalNotification.updateMany({
        where: { id: notif.id, status: "PENDING" },
        data: { status: "TIMED_OUT" },
      });

      if (updated.count > 0) {
        timedOutCount += 1;
        affectedEmergencyIds.add(notif.emergencyRequestId);

        await prisma.auditLog.create({
          data: {
            userId: null,
            action: "EMERGENCY_HOSPITAL_TIMEOUT",
            entity: "EmergencyRequest",
            entityId: notif.emergencyRequestId,
            metadata: {
              hospitalId: notif.hospitalId,
              notificationId: notif.id,
            },
          },
        });
      }
    }

    for (const emergencyId of affectedEmergencyIds) {
      const remainingPending = await prisma.emergencyHospitalNotification.count({
        where: { emergencyRequestId: emergencyId, status: "PENDING" },
      });
      if (remainingPending > 0) continue;

      const emergency = await prisma.emergencyRequest.findUnique({
        where: { id: emergencyId },
        include: { patient: { select: { userId: true } } },
      });

      if (
        !emergency ||
        emergency.hospitalId ||
        ["HOSPITAL_ACCEPTED", "COMPLETED", "RESOLVED", "CANCELLED"].includes(
          emergency.status
        )
      ) {
        continue;
      }

      const newNotifications = await notifyEligibleHospitals(emergency, {
        patientUserId: emergency.patient?.userId || null,
      });
      fallbackCount += newNotifications.length;

      if (newNotifications.length === 0 && emergency.patient?.userId) {
        emitUserEvent(emergency.patient.userId, "emergency:notifications-updated", {
          emergencyId: emergency.id,
          noAlternativeHospitals: true,
          notifications: [],
        });
      }
    }

    return { skipped: false, timedOutCount, fallbackCount };
  } catch (error) {
    console.error("Notification timeout worker error:", error);
    return { skipped: false, timedOutCount, fallbackCount, error: error.message };
  } finally {
    isWorkerRunning = false;
  }
}

function startNotificationTimeoutWorker(intervalMs = 30000) {
  if (workerTimer) return workerTimer;
  workerTimer = setInterval(() => {
    processExpiredNotifications().catch((err) => {
      console.error("Unhandled timeout worker error:", err);
    });
  }, intervalMs);
  if (typeof workerTimer.unref === "function") {
    workerTimer.unref();
  }
  return workerTimer;
}

function stopNotificationTimeoutWorker() {
  if (workerTimer) {
    clearInterval(workerTimer);
    workerTimer = null;
  }
}

async function expireAndFallbackNotifications(emergencyId) {
  const result = await processExpiredNotifications();
  return result;
}

module.exports = {
  determineRequiredWard,
  calculateDistanceKm,
  notifyEligibleHospitals,
  expireAndFallbackNotifications,
  processExpiredNotifications,
  startNotificationTimeoutWorker,
  stopNotificationTimeoutWorker,
  NOTIFICATION_TIMEOUT_MS,
};
