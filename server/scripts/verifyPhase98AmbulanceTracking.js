require("dotenv").config();
const assert = require("assert");
const { prisma } = require("../config/prisma");
const { updateTripLocation } = require("../controllers/ambulanceController");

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
  console.log("=== Phase 9.8: Live Ambulance GPS Tracking Verification ===");
  const suffix = Date.now();
  const createdIds = { users: [], hospitals: [], emergencies: [], ambulances: [] };

  try {
    const patientUser = await prisma.user.create({
      data: {
        name: `P98 Patient ${suffix}`,
        email: `p98_pat_${suffix}@test.local`,
        passwordHash: "hash",
        role: "PATIENT",
        patientProfile: { create: {} },
      },
      include: { patientProfile: true },
    });
    createdIds.users.push(patientUser.id);

    const hosp = await prisma.hospital.create({
      data: {
        name: `P98 Hosp ${suffix}`,
        phone: "9000000981",
        address: "Addr",
        city: "Hyderabad",
        verificationStatus: "VERIFIED",
        bedInventoryStatus: "VERIFIED",
        emergencyAvailable: true,
      },
    });
    createdIds.hospitals.push(hosp.id);

    const driverUser = await prisma.user.create({
      data: {
        name: `P98 Driver ${suffix}`,
        email: `p98_drv_${suffix}@test.local`,
        passwordHash: "hash",
        role: "AMBULANCE_DRIVER",
        ambulanceDriver: { create: { licenseNo: `LIC98-${suffix}` } },
      },
      include: { ambulanceDriver: true },
    });
    const otherDriverUser = await prisma.user.create({
      data: {
        name: `P98 Other Driver ${suffix}`,
        email: `p98_odrv_${suffix}@test.local`,
        passwordHash: "hash",
        role: "AMBULANCE_DRIVER",
        ambulanceDriver: { create: { licenseNo: `OLIC98-${suffix}` } },
      },
    });
    createdIds.users.push(driverUser.id, otherDriverUser.id);

    const amb = await prisma.ambulance.create({
      data: {
        hospitalId: hosp.id,
        driverId: driverUser.ambulanceDriver.id,
        vehicleNo: `TS09P98-${suffix}`,
        status: "ON_TRIP",
      },
    });
    createdIds.ambulances.push(amb.id);

    const emg = await prisma.emergencyRequest.create({
      data: { patientId: patientUser.patientProfile.id, hospitalId: hosp.id, priority: "HIGH", status: "HOSPITAL_ASSIGNED" },
    });
    createdIds.emergencies.push(emg.id);

    const trip = await prisma.ambulanceTrip.create({
      data: { ambulanceId: amb.id, emergencyRequestId: emg.id, status: "EN_ROUTE" },
    });

    // 1. Invalid coordinates rejected -> 400
    const invRes = mockRes();
    await updateTripLocation(
      { user: { userId: driverUser.id, role: "AMBULANCE_DRIVER" }, params: { id: trip.id }, body: { latitude: 999, longitude: 78.48 } },
      invRes
    );
    assert.strictEqual(invRes.statusCode, 400, "Out-of-range coordinates must return 400");

    // 2. Unauthorized driver rejected -> 403
    const unauthRes = mockRes();
    await updateTripLocation(
      { user: { userId: otherDriverUser.id, role: "AMBULANCE_DRIVER" }, params: { id: trip.id }, body: { latitude: 17.385, longitude: 78.4867 } },
      unauthRes
    );
    assert.strictEqual(unauthRes.statusCode, 403, "Unauthorized driver must return 403");

    // 3. Assigned driver submits consecutive updates -> 201 & persisted
    for (const [lat, lng] of [[17.385, 78.4867], [17.387, 78.489]]) {
      const okRes = mockRes();
      await updateTripLocation(
        { user: { userId: driverUser.id, role: "AMBULANCE_DRIVER" }, params: { id: trip.id }, body: { latitude: lat, longitude: lng } },
        okRes
      );
      assert.strictEqual(okRes.statusCode, 201);
    }

    const locs = await prisma.ambulanceLocation.findMany({ where: { tripId: trip.id } });
    assert.strictEqual(locs.length, 2, "Both GPS updates must be persisted");

    // 4. Completed trip stops accepting location updates -> 400
    await prisma.ambulanceTrip.update({ where: { id: trip.id }, data: { status: "COMPLETED" } });
    const compRes = mockRes();
    await updateTripLocation(
      { user: { userId: driverUser.id, role: "AMBULANCE_DRIVER" }, params: { id: trip.id }, body: { latitude: 17.39, longitude: 78.49 } },
      compRes
    );
    assert.strictEqual(compRes.statusCode, 400, "Completed trip must reject location updates");

    console.log("ALL PHASE 9.8 AMBULANCE TRACKING TESTS PASSED!");
  } finally {
    await prisma.ambulanceTrip.deleteMany({ where: { emergencyRequestId: { in: createdIds.emergencies } } });
    await prisma.ambulance.deleteMany({ where: { id: { in: createdIds.ambulances } } });
    await prisma.emergencyRequest.deleteMany({ where: { id: { in: createdIds.emergencies } } });
    await prisma.hospital.deleteMany({ where: { id: { in: createdIds.hospitals } } });
    await prisma.user.deleteMany({ where: { id: { in: createdIds.users } } });
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Phase 9.8 verification failed:", err);
  process.exit(1);
});
