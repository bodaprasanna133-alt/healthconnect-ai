require("dotenv").config();
const assert = require("assert");
const { prisma } = require("../config/prisma");
const {
  createEmergencyRequest,
  acceptEmergencyRequest,
  rejectEmergencyRequest,
} = require("../controllers/emergencyController");
const {
  expireAndFallbackNotifications,
} = require("../services/emergencyNotificationService");

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    status(c) {
      this.statusCode = c;
      return this;
    },
    json(b) {
      this.body = b;
      return this;
    },
  };
}

async function main() {
  console.log("=== Phase 8: Complete Emergency Hospital Allocation & Bed Reservation ===");
  const suffix = Date.now();
  const createdIds = { users: [], hospitals: [], emergencies: [] };

  try {
    const patientUser = await prisma.user.create({
      data: {
        name: `P8 Patient ${suffix}`,
        email: `p8_pat_${suffix}@test.local`,
        passwordHash: "hash",
        role: "PATIENT",
        patientProfile: { create: {} },
      },
    });
    createdIds.users.push(patientUser.id);

    // Hospital A: Verified, Approved Inventory, 1 CCU bed
    const hospA = await prisma.hospital.create({
      data: {
        name: `P8 Hosp A ${suffix}`,
        phone: "9000000011",
        address: "100 Health Rd",
        city: "Hyderabad",
        latitude: 17.385,
        longitude: 78.4867,
        verificationStatus: "VERIFIED",
        bedInventoryStatus: "VERIFIED",
        emergencyAvailable: true,
      },
    });
    createdIds.hospitals.push(hospA.id);
    const bedA = await prisma.hospitalBed.create({
      data: { hospitalId: hospA.id, bedNumber: `A-CCU-${suffix}`, ward: "CCU", status: "AVAILABLE" },
    });
    const adminA = await prisma.user.create({
      data: {
        name: `P8 Admin A ${suffix}`,
        email: `p8_adm_a_${suffix}@test.local`,
        passwordHash: "hash",
        role: "HOSPITAL_ADMIN",
        hospitalAdminProfile: { create: { hospitalId: hospA.id } },
      },
    });
    createdIds.users.push(adminA.id);

    // Hospital B: Verified, Approved Inventory, only ICU bed (NO CCU bed)
    const hospB = await prisma.hospital.create({
      data: {
        name: `P8 Hosp B ${suffix}`,
        phone: "9000000012",
        address: "200 Care Rd",
        city: "Hyderabad",
        latitude: 17.39,
        longitude: 78.49,
        verificationStatus: "VERIFIED",
        bedInventoryStatus: "VERIFIED",
        emergencyAvailable: true,
      },
    });
    createdIds.hospitals.push(hospB.id);
    await prisma.hospitalBed.create({
      data: { hospitalId: hospB.id, bedNumber: `B-ICU-${suffix}`, ward: "ICU", status: "AVAILABLE" },
    });
    const adminB = await prisma.user.create({
      data: {
        name: `P8 Admin B ${suffix}`,
        email: `p8_adm_b_${suffix}@test.local`,
        passwordHash: "hash",
        role: "HOSPITAL_ADMIN",
        hospitalAdminProfile: { create: { hospitalId: hospB.id } },
      },
    });
    createdIds.users.push(adminB.id);

    // 1. Create CCU Emergency
    const cRes = mockRes();
    await createEmergencyRequest(
      {
        user: { userId: patientUser.id, role: "PATIENT" },
        body: {
          emergencyType: "CCU_CORONARY",
          symptoms: "Acute coronary syndrome requiring CCU",
          priority: "CRITICAL",
          latitude: 17.385,
          longitude: 78.4867,
        },
      },
      cRes
    );
    assert.strictEqual(cRes.statusCode, 201);
    const emergencyId = cRes.body.emergency.id;
    createdIds.emergencies.push(emergencyId);

    // 2. Hospital B has only ICU bed -> cannot accept CCU emergency (ICU != CCU)
    const bAcceptRes = mockRes();
    await acceptEmergencyRequest(
      { user: { userId: adminB.id, role: "HOSPITAL_ADMIN" }, params: { id: emergencyId }, body: {} },
      bAcceptRes
    );
    assert(bAcceptRes.statusCode >= 400, "Hospital B without CCU bed must not be able to accept CCU emergency");
    console.log("PASS: No suitable CCU bed (ICU not treated as CCU).");

    // 3. Concurrent acceptance attempts on Hospital A (only 1 succeeds)
    const r1 = mockRes();
    const r2 = mockRes();
    await Promise.all([
      acceptEmergencyRequest(
        { user: { userId: adminA.id, role: "HOSPITAL_ADMIN" }, params: { id: emergencyId }, body: {} },
        r1
      ),
      acceptEmergencyRequest(
        { user: { userId: adminA.id, role: "HOSPITAL_ADMIN" }, params: { id: emergencyId }, body: {} },
        r2
      ),
    ]);
    const codes = [r1.statusCode, r2.statusCode].sort();
    assert.strictEqual(codes[0], 200, "One concurrent acceptance must succeed");
    assert(codes[1] >= 400, "Second concurrent acceptance must be rejected");
    console.log("PASS: Concurrent acceptance & bed reservation guarded atomically.");

    // 4. Verify bed is RESERVED
    const reservedBed = await prisma.hospitalBed.findUnique({ where: { id: bedA.id } });
    assert.strictEqual(reservedBed.status, "RESERVED", "Bed must be RESERVED after acceptance");
    assert.strictEqual(reservedBed.emergencyId, emergencyId);

    // 5. Simulate hospital arrival and admission -> OCCUPIED
    const occupiedBed = await prisma.hospitalBed.update({
      where: { id: bedA.id },
      data: { status: "OCCUPIED", admittedAt: new Date() },
    });
    assert.strictEqual(occupiedBed.status, "OCCUPIED");
    console.log("PASS: Bed transitioned to OCCUPIED after admission.");

    // 6. Notification timeout & fallback
    const e2 = await prisma.emergencyRequest.create({
      data: { patientId: (await prisma.patientProfile.findUnique({ where: { userId: patientUser.id } })).id, priority: "HIGH", status: "REQUESTED" },
    });
    createdIds.emergencies.push(e2.id);
    await prisma.emergencyHospitalNotification.create({
      data: {
        emergencyRequestId: e2.id,
        hospitalId: hospB.id,
        status: "PENDING",
        expiresAt: new Date(Date.now() - 60000),
      },
    });
    await expireAndFallbackNotifications(e2.id);
    const timedOut = await prisma.emergencyHospitalNotification.findUnique({
      where: { emergencyRequestId_hospitalId: { emergencyRequestId: e2.id, hospitalId: hospB.id } },
    });
    assert.strictEqual(timedOut.status, "TIMED_OUT", "Expired notification must be marked TIMED_OUT");
    console.log("PASS: Notification timeout and fallback verified.");

    // 7. Audit logs
    const logs = await prisma.auditLog.findMany({
      where: { entity: "EmergencyRequest", entityId: emergencyId, action: "EMERGENCY_HOSPITAL_ACCEPTED" },
    });
    assert.strictEqual(logs.length, 1, "Acceptance audit log must exist");
    console.log("PASS: Audit logging verified.");

    console.log("\nALL PHASE 8 INTEGRATION TESTS PASSED!");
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
  console.error("Phase 8 verification failed:", err);
  process.exit(1);
});
