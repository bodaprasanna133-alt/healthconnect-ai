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
  console.log("=== Phase 9.5.2: Driver Acknowledgement & Complete Cancellation ===");
  const suffix = Date.now();
  const createdIds = { users: [], hospitals: [], emergencies: [], ambulances: [] };

  try {
    const patientUser = await prisma.user.create({
      data: {
        name: `P952 Patient ${suffix}`,
        email: `p952_pat_${suffix}@test.local`,
        passwordHash: "hash",
        role: "PATIENT",
        patientProfile: { create: {} },
      },
      include: { patientProfile: true },
    });
    createdIds.users.push(patientUser.id);

    const hospA = await prisma.hospital.create({
      data: {
        name: `P952 Hosp A ${suffix}`,
        phone: "9000000052",
        address: "Addr A",
        city: "Hyderabad",
        verificationStatus: "VERIFIED",
        bedInventoryStatus: "VERIFIED",
        emergencyAvailable: true,
      },
    });
    createdIds.hospitals.push(hospA.id);

    const bedA = await prisma.hospitalBed.create({
      data: { hospitalId: hospA.id, bedNumber: `P952-A-${suffix}`, ward: "EMERGENCY", status: "AVAILABLE" },
    });

    const adminA = await prisma.user.create({
      data: {
        name: `P952 Admin A ${suffix}`,
        email: `p952_adm_a_${suffix}@test.local`,
        passwordHash: "hash",
        role: "HOSPITAL_ADMIN",
        hospitalAdminProfile: { create: { hospitalId: hospA.id } },
      },
    });
    createdIds.users.push(adminA.id);

    const driverUser = await prisma.user.create({
      data: {
        name: `P952 Driver ${suffix}`,
        email: `p952_drv_${suffix}@test.local`,
        passwordHash: "hash",
        role: "AMBULANCE_DRIVER",
        ambulanceDriver: { create: { licenseNo: `LIC952-${suffix}` } },
      },
      include: { ambulanceDriver: true },
    });
    createdIds.users.push(driverUser.id);

    const otherDriverUser = await prisma.user.create({
      data: {
        name: `P952 Other Driver ${suffix}`,
        email: `p952_odrv_${suffix}@test.local`,
        passwordHash: "hash",
        role: "AMBULANCE_DRIVER",
        ambulanceDriver: { create: { licenseNo: `OLIC952-${suffix}` } },
      },
    });
    createdIds.users.push(otherDriverUser.id);

    const amb = await prisma.ambulance.create({
      data: {
        hospitalId: hospA.id,
        driverId: driverUser.ambulanceDriver.id,
        vehicleNo: `TS09P952-${suffix}`,
        status: "ON_TRIP",
      },
    });
    createdIds.ambulances.push(amb.id);

    // 1. Create emergency, accept with bed reservation, and dispatch ambulance (EN_ROUTE)
    const eRes = mockRes();
    await createEmergencyRequest(
      {
        user: { userId: patientUser.id, role: "PATIENT" },
        body: { emergencyType: "TRAUMA", symptoms: "Fracture", priority: "HIGH", hospitalId: hospA.id },
      },
      eRes
    );
    const eId = eRes.body.emergency.id;
    createdIds.emergencies.push(eId);

    const aRes = mockRes();
    await acceptEmergencyRequest(
      { user: { userId: adminA.id, role: "HOSPITAL_ADMIN" }, params: { id: eId }, body: { bedId: bedA.id } },
      aRes
    );
    assert.strictEqual(aRes.statusCode, 200);

    const trip = await prisma.ambulanceTrip.create({
      data: { ambulanceId: amb.id, emergencyRequestId: eId, status: "EN_ROUTE" },
    });

    // 2. Patient cancels while ambulance is EN_ROUTE -> trip becomes CANCELLATION_REQUESTED, ambulance stays ON_TRIP
    const cRes = mockRes();
    await cancelEmergencyRequest(
      { user: { userId: patientUser.id, role: "PATIENT" }, params: { id: eId }, body: { reason: "Patient stabilized" } },
      cRes
    );
    assert.strictEqual(cRes.statusCode, 200);

    const tripAfterCancel = await prisma.ambulanceTrip.findUnique({ where: { id: trip.id } });
    assert.strictEqual(tripAfterCancel.status, "CANCELLATION_REQUESTED", "EN_ROUTE trip must become CANCELLATION_REQUESTED");

    const ambBeforeAck = await prisma.ambulance.findUnique({ where: { id: amb.id } });
    assert.strictEqual(ambBeforeAck.status, "ON_TRIP", "Ambulance must NOT be released before driver acknowledgement");
    console.log("PASS: EN_ROUTE cancellation sets CANCELLATION_REQUESTED without premature ambulance release.");

    // 3. Unauthorized driver cannot acknowledge -> 403
    const unauthAck = mockRes();
    await acknowledgeTripCancellation(
      { user: { userId: otherDriverUser.id, role: "AMBULANCE_DRIVER" }, params: { id: trip.id } },
      unauthAck
    );
    assert.strictEqual(unauthAck.statusCode, 403, "Unauthorized driver must be rejected");
    console.log("PASS: Unauthorized driver acknowledgement rejected.");

    // 4. Assigned driver acknowledges -> 200, trip CANCELLED, ambulance AVAILABLE
    const ackRes = mockRes();
    await acknowledgeTripCancellation(
      { user: { userId: driverUser.id, role: "AMBULANCE_DRIVER" }, params: { id: trip.id } },
      ackRes
    );
    assert.strictEqual(ackRes.statusCode, 200, "Assigned driver acknowledgement must succeed");
    assert.strictEqual(ackRes.body.trip.status, "CANCELLED");

    const ambAfterAck = await prisma.ambulance.findUnique({ where: { id: amb.id } });
    assert.strictEqual(ambAfterAck.status, "AVAILABLE", "Ambulance must become AVAILABLE after driver acknowledgement");
    console.log("PASS: Driver acknowledged cancellation; ambulance released to AVAILABLE.");

    // 5. Duplicate acknowledgement -> 400
    const dupAck = mockRes();
    await acknowledgeTripCancellation(
      { user: { userId: driverUser.id, role: "AMBULANCE_DRIVER" }, params: { id: trip.id } },
      dupAck
    );
    assert(dupAck.statusCode >= 400, "Duplicate acknowledgement must be rejected");
    console.log("PASS: Duplicate acknowledgement rejected.");

    // 6. AuditLog check
    const logs = await prisma.auditLog.findMany({
      where: { entity: "AmbulanceTrip", entityId: trip.id, action: "AMBULANCE_CANCELLATION_ACKNOWLEDGED" },
    });
    assert.strictEqual(logs.length, 1, "Driver acknowledgement AuditLog must exist");
    console.log("PASS: AuditLog verified.");

    console.log("\nALL PHASE 9.5.2 INTEGRATION TESTS PASSED!");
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
  console.error("Phase 9.5.2 verification failed:", err);
  process.exit(1);
});
