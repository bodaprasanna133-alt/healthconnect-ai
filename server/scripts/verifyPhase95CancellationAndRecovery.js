require("dotenv").config();
const assert = require("assert");
const { prisma } = require("../config/prisma");
const {
  createEmergencyRequest,
  acceptEmergencyRequest,
  cancelEmergencyRequest,
} = require("../controllers/emergencyController");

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
  console.log("=== Phase 9.5: Emergency Cancellation, Bed Release & Recovery ===");
  const suffix = Date.now();
  const createdIds = { users: [], hospitals: [], emergencies: [], ambulances: [] };

  try {
    const patientUser = await prisma.user.create({
      data: {
        name: `P95 Patient ${suffix}`,
        email: `p95_pat_${suffix}@test.local`,
        passwordHash: "hash",
        role: "PATIENT",
        patientProfile: { create: {} },
      },
      include: { patientProfile: true },
    });
    createdIds.users.push(patientUser.id);

    const hospA = await prisma.hospital.create({
      data: {
        name: `P95 Hosp A ${suffix}`,
        phone: "9000000051",
        address: "Addr A",
        city: "Hyderabad",
        verificationStatus: "VERIFIED",
        bedInventoryStatus: "VERIFIED",
        emergencyAvailable: true,
      },
    });
    createdIds.hospitals.push(hospA.id);

    const bedA = await prisma.hospitalBed.create({
      data: { hospitalId: hospA.id, bedNumber: `P95-A-${suffix}`, ward: "EMERGENCY", status: "AVAILABLE" },
    });

    const adminA = await prisma.user.create({
      data: {
        name: `P95 Admin A ${suffix}`,
        email: `p95_adm_a_${suffix}@test.local`,
        passwordHash: "hash",
        role: "HOSPITAL_ADMIN",
        hospitalAdminProfile: { create: { hospitalId: hospA.id } },
      },
    });
    createdIds.users.push(adminA.id);

    const amb = await prisma.ambulance.create({
      data: {
        hospitalId: hospA.id,
        vehicleNo: `TS09P95-${suffix}`,
        status: "ON_TRIP",
      },
    });
    createdIds.ambulances.push(amb.id);

    // 1. Cancel without reason -> 400
    const e1 = await prisma.emergencyRequest.create({
      data: { patientId: patientUser.patientProfile.id, priority: "HIGH", status: "REQUESTED" },
    });
    createdIds.emergencies.push(e1.id);

    const noReasonRes = mockRes();
    await cancelEmergencyRequest(
      { user: { userId: patientUser.id, role: "PATIENT" }, params: { id: e1.id }, body: {} },
      noReasonRes
    );
    assert.strictEqual(noReasonRes.statusCode, 400, "Cancel without reason must return 400");

    // 2. Cancel before hospital acceptance -> 200
    const c1Res = mockRes();
    await cancelEmergencyRequest(
      { user: { userId: patientUser.id, role: "PATIENT" }, params: { id: e1.id }, body: { reason: "False alarm" } },
      c1Res
    );
    assert.strictEqual(c1Res.statusCode, 200, "Cancel before acceptance must succeed");
    console.log("PASS: Cancel before hospital acceptance.");

    // 3. Cancel after hospital acceptance, bed reservation, and assigned ambulance -> releases bed & ambulance
    const e2Res = mockRes();
    await createEmergencyRequest(
      {
        user: { userId: patientUser.id, role: "PATIENT" },
        body: { emergencyType: "TRAUMA", symptoms: "Injury", priority: "HIGH", hospitalId: hospA.id },
      },
      e2Res
    );
    const e2Id = e2Res.body.emergency.id;
    createdIds.emergencies.push(e2Id);

    const a2Res = mockRes();
    await acceptEmergencyRequest(
      { user: { userId: adminA.id, role: "HOSPITAL_ADMIN" }, params: { id: e2Id }, body: { bedId: bedA.id } },
      a2Res
    );
    assert.strictEqual(a2Res.statusCode, 200);

    await prisma.ambulanceTrip.create({
      data: { ambulanceId: amb.id, emergencyRequestId: e2Id, status: "ASSIGNED" },
    });

    const c2Res = mockRes();
    await cancelEmergencyRequest(
      { user: { userId: patientUser.id, role: "PATIENT" }, params: { id: e2Id }, body: { reason: "Going to clinic" } },
      c2Res
    );
    assert.strictEqual(c2Res.statusCode, 200, "Cancel after reservation must succeed");
    assert.strictEqual(c2Res.body.releasedBedCount, 1, "Reserved bed must be released");

    const bedAfter = await prisma.hospitalBed.findUnique({ where: { id: bedA.id } });
    assert.strictEqual(bedAfter.status, "AVAILABLE", "Bed must be AVAILABLE after cancellation");

    const ambAfter = await prisma.ambulance.findUnique({ where: { id: amb.id } });
    assert.strictEqual(ambAfter.status, "AVAILABLE", "Ambulance must be AVAILABLE after cancellation");
    console.log("PASS: Cancel after acceptance/reservation released bed and ambulance.");

    // 4. Reject cancellation after admission (OCCUPIED bed)
    const e3 = await prisma.emergencyRequest.create({
      data: { patientId: patientUser.patientProfile.id, hospitalId: hospA.id, priority: "HIGH", status: "HOSPITAL_ACCEPTED" },
    });
    createdIds.emergencies.push(e3.id);

    await prisma.hospitalBed.update({
      where: { id: bedA.id },
      data: { status: "OCCUPIED", emergencyId: e3.id, patientId: patientUser.patientProfile.id },
    });

    const c3Res = mockRes();
    await cancelEmergencyRequest(
      { user: { userId: patientUser.id, role: "PATIENT" }, params: { id: e3.id }, body: { reason: "Test" } },
      c3Res
    );
    assert.strictEqual(c3Res.statusCode, 400, "Cancel after admission must be rejected");

    const bedOccupied = await prisma.hospitalBed.findUnique({ where: { id: bedA.id } });
    assert.strictEqual(bedOccupied.status, "OCCUPIED", "OCCUPIED bed must never be released");
    console.log("PASS: Reject cancellation after admission & preserve OCCUPIED bed.");

    // 5. AuditLog check
    const logs = await prisma.auditLog.findMany({
      where: { entity: "EmergencyRequest", entityId: e2Id, action: "EMERGENCY_CANCELLED" },
    });
    assert.strictEqual(logs.length, 1, "Cancellation audit log must exist");
    console.log("PASS: AuditLog verified.");

    console.log("\nALL PHASE 9.5 INTEGRATION TESTS PASSED!");
  } finally {
    await prisma.auditLog.deleteMany({ where: { entityId: { in: createdIds.emergencies } } });
    await prisma.ambulanceTrip.deleteMany({ where: { emergencyRequestId: { in: createdIds.emergencies } } });
    await prisma.ambulance.deleteMany({ where: { id: { in: createdIds.ambulances } } });
    await prisma.hospitalBed.deleteMany({ where: { hospitalId: { in: createdIds.hospitals } } });
    await prisma.emergencyRequest.deleteMany({ where: { id: { in: createdIds.emergencies } } });
    await prisma.hospital.deleteMany({ where: { id: { in: createdIds.hospitals } } });
    await prisma.user.deleteMany({ where: { id: { in: createdIds.users } } });
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Phase 9.5 verification failed:", err);
  process.exit(1);
});
