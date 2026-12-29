require("dotenv").config();
const assert = require("assert");
const { prisma } = require("../config/prisma");
const {
  createEmergencyRequest,
  acceptEmergencyRequest,
  cancelEmergencyRequest,
} = require("../controllers/emergencyController");
const { acknowledgeTripCancellation } = require("../controllers/ambulanceController");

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
  console.log("=== Phase 9.5.3: Pickup Safety & Concurrency Verification ===");
  const suffix = Date.now();
  const createdIds = { users: [], hospitals: [], emergencies: [], ambulances: [] };

  try {
    const patientUser = await prisma.user.create({
      data: {
        name: `P953 Patient ${suffix}`,
        email: `p953_pat_${suffix}@test.local`,
        passwordHash: "hash",
        role: "PATIENT",
        patientProfile: { create: {} },
      },
      include: { patientProfile: true },
    });
    createdIds.users.push(patientUser.id);

    const hospA = await prisma.hospital.create({
      data: {
        name: `P953 Hosp A ${suffix}`,
        phone: "9000000053",
        address: "Addr A",
        city: "Hyderabad",
        verificationStatus: "VERIFIED",
        bedInventoryStatus: "VERIFIED",
        emergencyAvailable: true,
      },
    });
    createdIds.hospitals.push(hospA.id);

    const bedA = await prisma.hospitalBed.create({
      data: { hospitalId: hospA.id, bedNumber: `P953-A-${suffix}`, ward: "EMERGENCY", status: "AVAILABLE" },
    });

    const adminA = await prisma.user.create({
      data: {
        name: `P953 Admin A ${suffix}`,
        email: `p953_adm_a_${suffix}@test.local`,
        passwordHash: "hash",
        role: "HOSPITAL_ADMIN",
        hospitalAdminProfile: { create: { hospitalId: hospA.id } },
      },
    });
    createdIds.users.push(adminA.id);

    const driverUser = await prisma.user.create({
      data: {
        name: `P953 Driver ${suffix}`,
        email: `p953_drv_${suffix}@test.local`,
        passwordHash: "hash",
        role: "AMBULANCE_DRIVER",
        ambulanceDriver: { create: { licenseNo: `LIC953-${suffix}` } },
      },
      include: { ambulanceDriver: true },
    });
    createdIds.users.push(driverUser.id);

    const otherDriverUser = await prisma.user.create({
      data: {
        name: `P953 Other Driver ${suffix}`,
        email: `p953_odrv_${suffix}@test.local`,
        passwordHash: "hash",
        role: "AMBULANCE_DRIVER",
        ambulanceDriver: { create: { licenseNo: `OLIC953-${suffix}` } },
      },
    });
    createdIds.users.push(otherDriverUser.id);

    const amb = await prisma.ambulance.create({
      data: {
        hospitalId: hospA.id,
        driverId: driverUser.ambulanceDriver.id,
        vehicleNo: `TS09P953-${suffix}`,
        status: "ON_TRIP",
      },
    });
    createdIds.ambulances.push(amb.id);

    // 1. PATIENT_PICKED_UP safety test
    const e1Res = mockRes();
    await createEmergencyRequest(
      {
        user: { userId: patientUser.id, role: "PATIENT" },
        body: { emergencyType: "TRAUMA", symptoms: "Fracture", priority: "HIGH", hospitalId: hospA.id },
      },
      e1Res
    );
    const e1Id = e1Res.body.emergency.id;
    createdIds.emergencies.push(e1Id);

    const a1Res = mockRes();
    await acceptEmergencyRequest(
      { user: { userId: adminA.id, role: "HOSPITAL_ADMIN" }, params: { id: e1Id }, body: { bedId: bedA.id } },
      a1Res
    );
    assert.strictEqual(a1Res.statusCode, 200);

    const trip1 = await prisma.ambulanceTrip.create({
      data: { ambulanceId: amb.id, emergencyRequestId: e1Id, status: "PATIENT_PICKED_UP" },
    });

    const cancelPickupRes = mockRes();
    await cancelEmergencyRequest(
      { user: { userId: patientUser.id, role: "PATIENT" }, params: { id: e1Id }, body: { reason: "Cancel onboard" } },
      cancelPickupRes
    );
    assert.strictEqual(cancelPickupRes.statusCode, 400, "Cancellation during PATIENT_PICKED_UP must be rejected");

    const e1After = await prisma.emergencyRequest.findUnique({ where: { id: e1Id } });
    const trip1After = await prisma.ambulanceTrip.findUnique({ where: { id: trip1.id } });
    const amb1After = await prisma.ambulance.findUnique({ where: { id: amb.id } });
    assert.strictEqual(e1After.status, "HOSPITAL_ASSIGNED", "Emergency status must remain unchanged");
    assert.strictEqual(trip1After.status, "PATIENT_PICKED_UP", "Trip status must remain PATIENT_PICKED_UP");
    assert.strictEqual(amb1After.status, "ON_TRIP", "Ambulance must remain ON_TRIP");
    console.log("PASS: PATIENT_PICKED_UP cancellation rejected; emergency, trip, and ambulance unchanged.");

    // 2. Concurrent driver acknowledgement test
    const trip2 = await prisma.ambulanceTrip.create({
      data: {
        ambulanceId: amb.id,
        emergencyRequestId: (
          await prisma.emergencyRequest.create({
            data: { patientId: patientUser.patientProfile.id, priority: "HIGH", status: "CANCELLED" },
          })
        ).id,
        status: "CANCELLATION_REQUESTED",
      },
    });
    createdIds.emergencies.push(trip2.emergencyRequestId);

    // Unauthorized driver rejected
    const unauth = mockRes();
    await acknowledgeTripCancellation(
      { user: { userId: otherDriverUser.id, role: "AMBULANCE_DRIVER" }, params: { id: trip2.id } },
      unauth
    );
    assert.strictEqual(unauth.statusCode, 403);

    // Two simultaneous acknowledgements -> only 1 succeeds
    const ack1 = mockRes();
    const ack2 = mockRes();
    await Promise.all([
      acknowledgeTripCancellation({ user: { userId: driverUser.id, role: "AMBULANCE_DRIVER" }, params: { id: trip2.id } }, ack1),
      acknowledgeTripCancellation({ user: { userId: driverUser.id, role: "AMBULANCE_DRIVER" }, params: { id: trip2.id } }, ack2),
    ]);
    const codes = [ack1.statusCode, ack2.statusCode].sort();
    assert.strictEqual(codes[0], 200, "One concurrent acknowledgement must succeed");
    assert(codes[1] >= 400, "Second concurrent acknowledgement must be rejected");

    const logs = await prisma.auditLog.findMany({
      where: { entity: "AmbulanceTrip", entityId: trip2.id, action: "AMBULANCE_CANCELLATION_ACKNOWLEDGED" },
    });
    assert.strictEqual(logs.length, 1, "AuditLog must record acknowledgement exactly once");
    console.log("PASS: Concurrent driver acknowledgement guarded; AuditLog recorded once.");

    console.log("\nALL PHASE 9.5.3 INTEGRATION TESTS PASSED!");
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
  console.error("Phase 9.5.3 verification failed:", err);
  process.exit(1);
});
