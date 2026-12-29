require("dotenv").config();
const assert = require("assert");
const { prisma } = require("../config/prisma");
const {
  createEmergencyRequest,
  getMyEmergencyRequests,
  acceptEmergencyRequest,
  rejectEmergencyRequest,
} = require("../controllers/emergencyController");

function mockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

async function main() {
  console.log("=== Phase 6: Hospital Emergency Notification & Acceptance Verification ===");
  const suffix = Date.now();
  const createdIds = { users: [], hospitals: [], emergencies: [] };

  try {
    // 1. Create Patient
    const patientUser = await prisma.user.create({
      data: {
        name: `Phase6 Patient ${suffix}`,
        email: `p6_patient_${suffix}@test.local`,
        passwordHash: "hash",
        role: "PATIENT",
        patientProfile: { create: {} },
      },
      include: { patientProfile: true },
    });
    createdIds.users.push(patientUser.id);

    // 2. Create Hospital A (Verified + Approved Inventory + Available Bed)
    const hospA = await prisma.hospital.create({
      data: {
        name: `Phase6 Hospital A ${suffix}`,
        phone: "9000000001",
        address: "Addr A",
        city: "Hyderabad",
        latitude: 17.385,
        longitude: 78.4867,
        verificationStatus: "VERIFIED",
        bedInventoryStatus: "VERIFIED",
        emergencyAvailable: true,
      },
    });
    const bedA = await prisma.hospitalBed.create({
      data: { hospitalId: hospA.id, bedNumber: `A-ICU-1-${suffix}`, ward: "ICU", status: "AVAILABLE" },
    });
    hospA.beds = [bedA];
    createdIds.hospitals.push(hospA.id);

    const adminAUser = await prisma.user.create({
      data: {
        name: `Admin A ${suffix}`,
        email: `p6_admin_a_${suffix}@test.local`,
        passwordHash: "hash",
        role: "HOSPITAL_ADMIN",
        hospitalAdminProfile: { create: { hospitalId: hospA.id } },
      },
    });
    createdIds.users.push(adminAUser.id);

    // 3. Create Hospital B (Verified + Approved Inventory + Available Bed)
    const hospB = await prisma.hospital.create({
      data: {
        name: `Phase6 Hospital B ${suffix}`,
        phone: "9000000002",
        address: "Addr B",
        city: "Hyderabad",
        latitude: 17.395,
        longitude: 78.4967,
        verificationStatus: "VERIFIED",
        bedInventoryStatus: "VERIFIED",
        emergencyAvailable: true,
      },
    });
    const bedB = await prisma.hospitalBed.create({
      data: { hospitalId: hospB.id, bedNumber: `B-ICU-1-${suffix}`, ward: "ICU", status: "AVAILABLE" },
    });
    hospB.beds = [bedB];
    createdIds.hospitals.push(hospB.id);

    const adminBUser = await prisma.user.create({
      data: {
        name: `Admin B ${suffix}`,
        email: `p6_admin_b_${suffix}@test.local`,
        passwordHash: "hash",
        role: "HOSPITAL_ADMIN",
        hospitalAdminProfile: { create: { hospitalId: hospB.id } },
      },
    });
    createdIds.users.push(adminBUser.id);

    // 4. Create Hospital C (Verified + UNAPPROVED Inventory)
    const hospC = await prisma.hospital.create({
      data: {
        name: `Phase6 Hospital C Unapproved ${suffix}`,
        phone: "9000000003",
        address: "Addr C",
        city: "Hyderabad",
        latitude: 17.386,
        longitude: 78.487,
        verificationStatus: "VERIFIED",
        bedInventoryStatus: "PENDING",
        emergencyAvailable: true,
      },
    });
    await prisma.hospitalBed.create({
      data: { hospitalId: hospC.id, bedNumber: `C-ICU-1-${suffix}`, ward: "ICU", status: "AVAILABLE" },
    });
    createdIds.hospitals.push(hospC.id);

    const adminCUser = await prisma.user.create({
      data: {
        name: `Admin C ${suffix}`,
        email: `p6_admin_c_${suffix}@test.local`,
        passwordHash: "hash",
        role: "HOSPITAL_ADMIN",
        hospitalAdminProfile: { create: { hospitalId: hospC.id } },
      },
    });
    createdIds.users.push(adminCUser.id);

    // TEST 1: Patient creates emergency -> Multiple eligible hospitals notified; unapproved Hospital C NOT notified
    const createRes = mockRes();
    await createEmergencyRequest(
      {
        user: { userId: patientUser.id, role: "PATIENT" },
        body: {
          emergencyType: "CARDIAC",
          symptoms: "Severe chest pain",
          priority: "CRITICAL",
          latitude: 17.385,
          longitude: 78.4867,
        },
      },
      createRes
    );
    assert.strictEqual(createRes.statusCode, 201, "Emergency creation should return 201");
    const emergencyId = createRes.body.emergency.id;
    createdIds.emergencies.push(emergencyId);

    const notifications = await prisma.emergencyHospitalNotification.findMany({
      where: { emergencyRequestId: emergencyId },
    });
    const notifiedHospitalIds = notifications.map((n) => n.hospitalId);
    assert(notifiedHospitalIds.includes(hospA.id), "Hospital A should be notified");
    assert(notifiedHospitalIds.includes(hospB.id), "Hospital B should be notified");
    assert(!notifiedHospitalIds.includes(hospC.id), "Unapproved Hospital C must NOT be notified");
    console.log("PASS: Multiple eligible hospitals notified; unapproved inventory excluded.");

    // TEST 2: Hospital B rejects without reason -> 400
    const rejectNoReasonRes = mockRes();
    await rejectEmergencyRequest(
      {
        user: { userId: adminBUser.id, role: "HOSPITAL_ADMIN" },
        params: { id: emergencyId },
        body: {},
      },
      rejectNoReasonRes
    );
    assert.strictEqual(rejectNoReasonRes.statusCode, 400, "Reject without reason must return 400");

    // TEST 3: Hospital B rejects with reason -> 200, emergency NOT cancelled
    const rejectRes = mockRes();
    await rejectEmergencyRequest(
      {
        user: { userId: adminBUser.id, role: "HOSPITAL_ADMIN" },
        params: { id: emergencyId },
        body: { reason: "ICU full" },
      },
      rejectRes
    );
    assert.strictEqual(rejectRes.statusCode, 200, "Reject with reason should return 200");
    assert.notStrictEqual(rejectRes.body.emergency.status, "CANCELLED", "Patient emergency must not be cancelled");
    console.log("PASS: Hospital B rejected with reason; patient emergency preserved.");

    // TEST 4: Bed becomes unavailable before acceptance -> rejected
    await prisma.hospitalBed.update({
      where: { id: hospA.beds[0].id },
      data: { status: "OCCUPIED" },
    });
    const noBedRes = mockRes();
    await acceptEmergencyRequest(
      {
        user: { userId: adminAUser.id, role: "HOSPITAL_ADMIN" },
        params: { id: emergencyId },
        body: { bedId: hospA.beds[0].id },
      },
      noBedRes
    );
    assert(noBedRes.statusCode >= 400, "Accepting when bed is unavailable must fail");
    console.log("PASS: Bed unavailable before acceptance is rejected.");

    // Restore bed availability for Hospital A
    await prisma.hospitalBed.update({
      where: { id: hospA.beds[0].id },
      data: { status: "AVAILABLE" },
    });

    // TEST 5: Hospital A accepts -> 200
    const acceptRes = mockRes();
    await acceptEmergencyRequest(
      {
        user: { userId: adminAUser.id, role: "HOSPITAL_ADMIN" },
        params: { id: emergencyId },
        body: { bedId: hospA.beds[0].id },
      },
      acceptRes
    );
    assert.strictEqual(acceptRes.statusCode, 200, "Hospital A accept should return 200");
    console.log("PASS: Hospital A accepted emergency.");

    // TEST 6: Duplicate acceptance by Hospital B -> 409
    const dupRes = mockRes();
    await acceptEmergencyRequest(
      {
        user: { userId: adminBUser.id, role: "HOSPITAL_ADMIN" },
        params: { id: emergencyId },
        body: {},
      },
      dupRes
    );
    assert.strictEqual(dupRes.statusCode, 409, "Duplicate acceptance must return 409");
    console.log("PASS: Duplicate acceptance rejected with 409.");

    // TEST 7: Patient sees hospitalNotifications and confirmed hospital
    const myRes = mockRes();
    await getMyEmergencyRequests({ user: { userId: patientUser.id, role: "PATIENT" } }, myRes);
    const myEmerg = myRes.body.emergencies.find((e) => e.id === emergencyId);
    assert(myEmerg, "Patient should see emergency");
    assert.strictEqual(myEmerg.hospitalId, hospA.id, "Confirmed hospital should be Hospital A");
    assert(myEmerg.hospitalNotifications.length >= 2, "Patient should see hospital notifications");
    console.log("PASS: Patient sees notified hospitals and confirmed receiving hospital.");

    // TEST 8: Audit logs created
    const logs = await prisma.auditLog.findMany({
      where: {
        entity: "EmergencyRequest",
        entityId: emergencyId,
        action: { in: ["EMERGENCY_HOSPITAL_ACCEPTED", "EMERGENCY_HOSPITAL_REJECTED"] },
      },
    });
    assert.strictEqual(logs.length, 2, "Both acceptance and rejection audit logs must exist");
    console.log("PASS: Audit logs verified.");

    console.log("\nALL PHASE 6 VERIFICATION CHECKS PASSED!");
  } finally {
    // Cleanup
    await prisma.auditLog.deleteMany({ where: { entityId: { in: createdIds.emergencies } } });
    await prisma.emergencyRequest.deleteMany({ where: { id: { in: createdIds.emergencies } } });
    await prisma.hospital.deleteMany({ where: { id: { in: createdIds.hospitals } } });
    await prisma.user.deleteMany({ where: { id: { in: createdIds.users } } });
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Phase 6 verification failed:", err);
  process.exit(1);
});
