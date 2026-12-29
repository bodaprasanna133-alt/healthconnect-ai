require("dotenv").config();
const assert = require("assert");
const { prisma } = require("../config/prisma");
const {
  processExpiredNotifications,
} = require("../services/emergencyNotificationService");

async function main() {
  console.log("=== Phase 9.1: Timeout & Fallback Worker Verification ===");
  const suffix = Date.now();
  const createdIds = { users: [], hospitals: [], emergencies: [] };

  try {
    const patientUser = await prisma.user.create({
      data: {
        name: `P9 Patient ${suffix}`,
        email: `p9_pat_${suffix}@test.local`,
        passwordHash: "hash",
        role: "PATIENT",
        patientProfile: { create: {} },
      },
      include: { patientProfile: true },
    });
    createdIds.users.push(patientUser.id);

    // Hospital A (will time out)
    const hospA = await prisma.hospital.create({
      data: {
        name: `P9 Hosp A ${suffix}`,
        phone: "9000000021",
        address: "Addr A",
        city: "Hyderabad",
        verificationStatus: "VERIFIED",
        bedInventoryStatus: "VERIFIED",
        emergencyAvailable: true,
      },
    });
    createdIds.hospitals.push(hospA.id);

    // Hospital B (eligible alternative)
    const hospB = await prisma.hospital.create({
      data: {
        name: `P9 Hosp B ${suffix}`,
        phone: "9000000022",
        address: "Addr B",
        city: "Hyderabad",
        verificationStatus: "VERIFIED",
        bedInventoryStatus: "VERIFIED",
        emergencyAvailable: true,
      },
    });
    createdIds.hospitals.push(hospB.id);
    await prisma.hospitalBed.create({
      data: {
        hospitalId: hospB.id,
        bedNumber: `P9-B-EMG-${suffix}`,
        ward: "EMERGENCY",
        status: "AVAILABLE",
      },
    });

    // 1. Active emergency with expired PENDING notification for Hosp A
    const e1 = await prisma.emergencyRequest.create({
      data: {
        patientId: patientUser.patientProfile.id,
        priority: "HIGH",
        status: "REQUESTED",
      },
    });
    createdIds.emergencies.push(e1.id);

    await prisma.emergencyHospitalNotification.create({
      data: {
        emergencyRequestId: e1.id,
        hospitalId: hospA.id,
        status: "PENDING",
        requiredWard: "EMERGENCY",
        expiresAt: new Date(Date.now() - 60000),
      },
    });

    // 2. Accepted notification with past expiresAt -> must NEVER be timed out
    const eAccepted = await prisma.emergencyRequest.create({
      data: {
        patientId: patientUser.patientProfile.id,
        hospitalId: hospA.id,
        priority: "HIGH",
        status: "HOSPITAL_ACCEPTED",
      },
    });
    createdIds.emergencies.push(eAccepted.id);

    await prisma.emergencyHospitalNotification.create({
      data: {
        emergencyRequestId: eAccepted.id,
        hospitalId: hospA.id,
        status: "ACCEPTED",
        requiredWard: "EMERGENCY",
        expiresAt: new Date(Date.now() - 60000),
      },
    });

    // 3. Cancelled emergency with expired PENDING -> must receive NO fallback notifications
    const eCancelled = await prisma.emergencyRequest.create({
      data: {
        patientId: patientUser.patientProfile.id,
        priority: "HIGH",
        status: "CANCELLED",
      },
    });
    createdIds.emergencies.push(eCancelled.id);

    await prisma.emergencyHospitalNotification.create({
      data: {
        emergencyRequestId: eCancelled.id,
        hospitalId: hospA.id,
        status: "PENDING",
        requiredWard: "EMERGENCY",
        expiresAt: new Date(Date.now() - 60000),
      },
    });

    // Run worker cycle 1
    const res1 = await processExpiredNotifications();
    assert(res1.timedOutCount >= 2, "Should time out expired PENDING notifications");

    const nA = await prisma.emergencyHospitalNotification.findUnique({
      where: { emergencyRequestId_hospitalId: { emergencyRequestId: e1.id, hospitalId: hospA.id } },
    });
    assert.strictEqual(nA.status, "TIMED_OUT", "Hosp A notification must be TIMED_OUT");

    const nB = await prisma.emergencyHospitalNotification.findUnique({
      where: { emergencyRequestId_hospitalId: { emergencyRequestId: e1.id, hospitalId: hospB.id } },
    });
    assert(nB && nB.status === "PENDING", "Alternative Hosp B must be notified");

    const nAcc = await prisma.emergencyHospitalNotification.findUnique({
      where: { emergencyRequestId_hospitalId: { emergencyRequestId: eAccepted.id, hospitalId: hospA.id } },
    });
    assert.strictEqual(nAcc.status, "ACCEPTED", "ACCEPTED notification must never be timed out");

    const cancelledNotifs = await prisma.emergencyHospitalNotification.findMany({
      where: { emergencyRequestId: eCancelled.id },
    });
    assert.strictEqual(cancelledNotifs.length, 1, "Cancelled emergency must receive no further notifications");

    // Run worker cycle 2 -> no duplicate notifications
    const res2 = await processExpiredNotifications();
    assert.strictEqual(res2.fallbackCount, 0, "Second cycle must not create duplicate notifications");

    // Audit log check
    const logs = await prisma.auditLog.findMany({
      where: { entity: "EmergencyRequest", entityId: e1.id, action: "EMERGENCY_HOSPITAL_TIMEOUT" },
    });
    assert.strictEqual(logs.length, 1, "Timeout audit log must be recorded");

    console.log("ALL PHASE 9.1 WORKER TESTS PASSED!");
  } finally {
    await prisma.auditLog.deleteMany({ where: { entityId: { in: createdIds.emergencies } } });
    await prisma.hospitalBed.deleteMany({ where: { hospitalId: { in: createdIds.hospitals } } });
    await prisma.emergencyRequest.deleteMany({ where: { id: { in: createdIds.emergencies } } });
    await prisma.hospital.deleteMany({ where: { id: { in: createdIds.hospitals } } });
    await prisma.user.deleteMany({ where: { id: { in: createdIds.users } } });
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Phase 9.1 verification failed:", err);
  process.exit(1);
});
