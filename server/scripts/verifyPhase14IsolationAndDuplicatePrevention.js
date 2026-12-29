require("dotenv").config();
const assert = require("assert");
const { prisma } = require("../config/prisma");
const {
  createEmergencyRequest,
  selectEmergencyHospital,
  getHospitalEmergencyRequests,
  acceptEmergencyRequest,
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
  console.log("=== Phase 14: Bed Request Isolation & Duplicate Prevention ===");
  const suffix = Date.now();
  const createdIds = { users: [], hospitals: [], emergencies: [] };

  try {
    const patientUser = await prisma.user.create({
      data: {
        name: `P14 Patient ${suffix}`,
        email: `p14_pat_${suffix}@test.local`,
        passwordHash: "hash",
        role: "PATIENT",
        patientProfile: { create: {} },
      },
      include: { patientProfile: true },
    });
    createdIds.users.push(patientUser.id);

    const hospA = await prisma.hospital.create({
      data: {
        name: `P14 Care Hosp ${suffix}`,
        phone: "9000001401",
        address: "Addr A",
        city: "Hyderabad",
        verificationStatus: "VERIFIED",
        bedInventoryStatus: "VERIFIED",
        emergencyAvailable: true,
      },
    });
    const hospB = await prisma.hospital.create({
      data: {
        name: `P14 Apollo Hosp ${suffix}`,
        phone: "9000001402",
        address: "Addr B",
        city: "Hyderabad",
        verificationStatus: "VERIFIED",
        bedInventoryStatus: "VERIFIED",
        emergencyAvailable: true,
      },
    });
    createdIds.hospitals.push(hospA.id, hospB.id);

    const bedA = await prisma.hospitalBed.create({
      data: { hospitalId: hospA.id, bedNumber: `P14-ICU-${suffix}`, ward: "ICU", status: "AVAILABLE" },
    });

    const adminA = await prisma.user.create({
      data: {
        name: `P14 Admin A ${suffix}`,
        email: `p14_adm_a_${suffix}@test.local`,
        passwordHash: "hash",
        role: "HOSPITAL_ADMIN",
        hospitalAdminProfile: { create: { hospitalId: hospA.id } },
      },
    });
    const adminB = await prisma.user.create({
      data: {
        name: `P14 Admin B ${suffix}`,
        email: `p14_adm_b_${suffix}@test.local`,
        passwordHash: "hash",
        role: "HOSPITAL_ADMIN",
        hospitalAdminProfile: { create: { hospitalId: hospB.id } },
      },
    });
    createdIds.users.push(adminA.id, adminB.id);

    // TEST 1 & 2: General SOS creates NO bed request and NO hospital notification
    const sosRes = mockRes();
    await createEmergencyRequest(
      {
        user: { userId: patientUser.id, role: "PATIENT" },
        body: { emergencyType: "SOS", symptoms: "Chest pain", priority: "HIGH" },
      },
      sosRes
    );
    assert.strictEqual(sosRes.statusCode, 201);
    const eId = sosRes.body.emergency.id;
    createdIds.emergencies.push(eId);

    const notifsAfterSos = await prisma.emergencyHospitalNotification.findMany({
      where: { emergencyRequestId: eId },
    });
    assert.strictEqual(notifsAfterSos.length, 0, "General SOS must create 0 bed notifications");
    console.log("PASS Tests 1 & 2: General SOS created 0 bed notifications.");

    // TEST 3 & 4: Patient requests ICU bed from Hosp A -> only Hosp A sees it, Hosp B does not
    const reqBedRes = mockRes();
    await selectEmergencyHospital(
      {
        user: { userId: patientUser.id, role: "PATIENT" },
        params: { id: eId },
        body: { hospitalId: hospA.id, ward: "ICU" },
      },
      reqBedRes
    );
    assert.strictEqual(reqBedRes.statusCode, 200);

    const qA = mockRes();
    await getHospitalEmergencyRequests({ user: { userId: adminA.id, role: "HOSPITAL_ADMIN" } }, qA);
    assert(qA.body.emergencies.some((e) => e.id === eId), "Hosp A must see its own request");

    const qB = mockRes();
    await getHospitalEmergencyRequests({ user: { userId: adminB.id, role: "HOSPITAL_ADMIN" } }, qB);
    assert(!qB.body.emergencies.some((e) => e.id === eId), "Hosp B must NOT see Hosp A's request");
    console.log("PASS Tests 3 & 4: Request isolated to Care Hospital; Apollo Hospital sees nothing.");

    // TEST 5: Hosp A accepts -> bed RESERVED
    const accRes = mockRes();
    await acceptEmergencyRequest(
      { user: { userId: adminA.id, role: "HOSPITAL_ADMIN" }, params: { id: eId }, body: { bedId: bedA.id } },
      accRes
    );
    assert.strictEqual(accRes.statusCode, 200);
    const bedAfter = await prisma.hospitalBed.findUnique({ where: { id: bedA.id } });
    assert.strictEqual(bedAfter.status, "RESERVED");
    console.log("PASS Test 5: Hosp A accepted and reserved ICU bed.");

    // TEST 6: Patient attempts to request another bed for the same accepted emergency -> 409
    const dupBedReq = mockRes();
    await selectEmergencyHospital(
      {
        user: { userId: patientUser.id, role: "PATIENT" },
        params: { id: eId },
        body: { hospitalId: hospB.id, ward: "ICU" },
      },
      dupBedReq
    );
    assert.strictEqual(dupBedReq.statusCode, 409, "Duplicate bed request on accepted emergency must return 409");
    console.log("PASS Test 6: Duplicate bed request rejected with 409.");

    // TEST 7: Hosp A attempts duplicate acceptance -> 409
    const dupAcc = mockRes();
    await acceptEmergencyRequest(
      { user: { userId: adminA.id, role: "HOSPITAL_ADMIN" }, params: { id: eId }, body: { bedId: bedA.id } },
      dupAcc
    );
    assert.strictEqual(dupAcc.statusCode, 409, "Duplicate acceptance must return 409");
    console.log("PASS Test 7: Duplicate acceptance rejected with 409.");

    console.log("\nALL PHASE 14 ISOLATION & DUPLICATE PREVENTION TESTS PASSED!");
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
  console.error("Phase 14 verification failed:", err);
  process.exit(1);
});
