require("dotenv").config();
const assert = require("assert");
const { prisma } = require("../config/prisma");
const {
  createEmergencyRequest,
  acceptEmergencyRequest,
  rejectEmergencyRequest,
  cancelEmergencyRequest,
  confirmEmergencyAdmission,
} = require("../controllers/emergencyController");
const { acknowledgeTripCancellation } = require("../controllers/ambulanceController");
const { processExpiredNotifications } = require("../services/emergencyNotificationService");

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
  console.log("=== Phase 9.6: Full Multi-Hospital Emergency Simulation ===");
  const suffix = Date.now();
  const createdIds = { users: [], hospitals: [], emergencies: [], ambulances: [] };

  try {
    // 1. Create 3 Patients
    const patients = [];
    for (let i = 1; i <= 3; i++) {
      const u = await prisma.user.create({
        data: {
          name: `P96 Patient ${i} ${suffix}`,
          email: `p96_pat_${i}_${suffix}@test.local`,
          passwordHash: "hash",
          role: "PATIENT",
          patientProfile: { create: {} },
        },
        include: { patientProfile: true },
      });
      createdIds.users.push(u.id);
      patients.push(u);
    }

    // 2. Create 3 Verified Hospitals with Approved Bed Inventories
    const hosp1 = await prisma.hospital.create({
      data: {
        name: `P96 Hosp 1 (CCU) ${suffix}`,
        phone: "9000000601",
        address: "100 Cardiac Ave",
        city: "Hyderabad",
        latitude: 17.385,
        longitude: 78.4867,
        verificationStatus: "VERIFIED",
        bedInventoryStatus: "VERIFIED",
        emergencyAvailable: true,
      },
    });
    const hosp2 = await prisma.hospital.create({
      data: {
        name: `P96 Hosp 2 (ICU) ${suffix}`,
        phone: "9000000602",
        address: "200 Critical Rd",
        city: "Hyderabad",
        latitude: 17.39,
        longitude: 78.49,
        verificationStatus: "VERIFIED",
        bedInventoryStatus: "VERIFIED",
        emergencyAvailable: true,
      },
    });
    const hosp3 = await prisma.hospital.create({
      data: {
        name: `P96 Hosp 3 (EMG) ${suffix}`,
        phone: "9000000603",
        address: "300 General Blvd",
        city: "Hyderabad",
        latitude: 17.395,
        longitude: 78.495,
        verificationStatus: "VERIFIED",
        bedInventoryStatus: "VERIFIED",
        emergencyAvailable: true,
      },
    });
    createdIds.hospitals.push(hosp1.id, hosp2.id, hosp3.id);

    const bed1Ccu = await prisma.hospitalBed.create({
      data: { hospitalId: hosp1.id, bedNumber: `H1-CCU-${suffix}`, ward: "CCU", status: "AVAILABLE" },
    });
    const bed2Icu = await prisma.hospitalBed.create({
      data: { hospitalId: hosp2.id, bedNumber: `H2-ICU-${suffix}`, ward: "ICU", status: "AVAILABLE" },
    });
    const bed3Emg = await prisma.hospitalBed.create({
      data: { hospitalId: hosp3.id, bedNumber: `H3-EMG-${suffix}`, ward: "EMERGENCY", status: "AVAILABLE" },
    });

    const admins = [];
    for (const [idx, h] of [hosp1, hosp2, hosp3].entries()) {
      const a = await prisma.user.create({
        data: {
          name: `P96 Admin ${idx + 1} ${suffix}`,
          email: `p96_adm_${idx + 1}_${suffix}@test.local`,
          passwordHash: "hash",
          role: "HOSPITAL_ADMIN",
          hospitalAdminProfile: { create: { hospitalId: h.id } },
        },
      });
      createdIds.users.push(a.id);
      admins.push(a);
    }

    // 3. Create 3 Drivers + 3 Ambulances
    const drivers = [];
    const ambulances = [];
    for (const [idx, h] of [hosp1, hosp2, hosp3].entries()) {
      const d = await prisma.user.create({
        data: {
          name: `P96 Driver ${idx + 1} ${suffix}`,
          email: `p96_drv_${idx + 1}_${suffix}@test.local`,
          passwordHash: "hash",
          role: "AMBULANCE_DRIVER",
          ambulanceDriver: { create: { licenseNo: `LIC96-${idx + 1}-${suffix}` } },
        },
        include: { ambulanceDriver: true },
      });
      createdIds.users.push(d.id);
      drivers.push(d);

      const amb = await prisma.ambulance.create({
        data: {
          hospitalId: h.id,
          driverId: d.ambulanceDriver.id,
          vehicleNo: `TS09P96-${idx + 1}-${suffix}`,
          status: "AVAILABLE",
        },
      });
      createdIds.ambulances.push(amb.id);
      ambulances.push(amb);
    }

    // Verified Doctor affiliated with Hosp 1
    const docUser = await prisma.user.create({
      data: {
        name: `P96 Doctor ${suffix}`,
        email: `p96_doc_${suffix}@test.local`,
        passwordHash: "hash",
        role: "DOCTOR",
        doctorProfile: {
          create: {
            specialization: "Cardiology",
            qualification: "MD, DM",
            experienceYears: 10,
            consultationFee: 1000,
            verificationStatus: "VERIFIED",
          },
        },
      },
      include: { doctorProfile: true },
    });
    createdIds.users.push(docUser.id);
    await prisma.doctorHospitalAffiliation.create({
      data: {
        doctorId: docUser.doctorProfile.id,
        hospitalId: hosp1.id,
        verificationStatus: "VERIFIED",
        department: "CCU",
      },
    });

    // SCENARIO A: Cardiac emergency (CCU) -> Hosp 2 (ICU only) cannot accept; Hosp 1 accepts & reserves CCU bed
    const e1Res = mockRes();
    await createEmergencyRequest(
      {
        user: { userId: patients[0].id, role: "PATIENT" },
        body: { emergencyType: "CCU_CORONARY", symptoms: "Acute coronary event", priority: "CRITICAL", latitude: 17.385, longitude: 78.4867 },
      },
      e1Res
    );
    const e1Id = e1Res.body.emergency.id;
    createdIds.emergencies.push(e1Id);

    const h2Fail = mockRes();
    await acceptEmergencyRequest({ user: { userId: admins[1].id, role: "HOSPITAL_ADMIN" }, params: { id: e1Id }, body: {} }, h2Fail);
    assert(h2Fail.statusCode >= 400, "Hosp 2 without CCU bed must not accept CCU emergency");

    const h1Ok = mockRes();
    await acceptEmergencyRequest({ user: { userId: admins[0].id, role: "HOSPITAL_ADMIN" }, params: { id: e1Id }, body: { bedId: bed1Ccu.id } }, h1Ok);
    assert.strictEqual(h1Ok.statusCode, 200, "Hosp 1 must accept CCU emergency");
    console.log("PASS Scenario A: Cardiac CCU emergency matched & reserved.");

    // SCENARIO B: Critical respiratory emergency (ICU) + Concurrent bed reservation
    const e2Res = mockRes();
    await createEmergencyRequest(
      {
        user: { userId: patients[1].id, role: "PATIENT" },
        body: { emergencyType: "RESPIRATORY", symptoms: "Severe hypoxia", priority: "CRITICAL", latitude: 17.39, longitude: 78.49 },
      },
      e2Res
    );
    const e2Id = e2Res.body.emergency.id;
    createdIds.emergencies.push(e2Id);

    const e3Res = mockRes();
    await createEmergencyRequest(
      {
        user: { userId: patients[2].id, role: "PATIENT" },
        body: { emergencyType: "RESPIRATORY", symptoms: "Acute respiratory distress", priority: "CRITICAL", latitude: 17.39, longitude: 78.49 },
      },
      e3Res
    );
    const e3Id = e3Res.body.emergency.id;
    createdIds.emergencies.push(e3Id);

    const [c1, c2] = await Promise.all([
      (async () => { const r = mockRes(); await acceptEmergencyRequest({ user: { userId: admins[1].id, role: "HOSPITAL_ADMIN" }, params: { id: e2Id }, body: { bedId: bed2Icu.id } }, r); return r; })(),
      (async () => { const r = mockRes(); await acceptEmergencyRequest({ user: { userId: admins[1].id, role: "HOSPITAL_ADMIN" }, params: { id: e3Id }, body: { bedId: bed2Icu.id } }, r); return r; })(),
    ]);
    const cCodes = [c1.statusCode, c2.statusCode].sort();
    assert.strictEqual(cCodes[0], 200, "One concurrent ICU reservation must succeed");
    assert(cCodes[1] >= 400, "Second concurrent reservation of same ICU bed must fail");
    console.log("PASS Scenario B & Concurrent Test: ICU bed reserved atomically without double-booking.");

    // SCENARIO C & D: General emergency + Hospital rejection + fallback
    const e4Res = mockRes();
    await createEmergencyRequest(
      {
        user: { userId: patients[2].id, role: "PATIENT" },
        body: { emergencyType: "GENERAL", symptoms: "High fever", priority: "HIGH", latitude: 17.395, longitude: 78.495 },
      },
      e4Res
    );
    const e4Id = e4Res.body.emergency.id;
    createdIds.emergencies.push(e4Id);

    const rejRes = mockRes();
    await rejectEmergencyRequest(
      { user: { userId: admins[2].id, role: "HOSPITAL_ADMIN" }, params: { id: e4Id }, body: { reason: "Ward sanitizing" } },
      rejRes
    );
    assert.strictEqual(rejRes.statusCode, 200);
    console.log("PASS Scenario C & D: General emergency & hospital rejection handled.");

    // SCENARIO E: Timeout worker
    await processExpiredNotifications();
    console.log("PASS Scenario E: Timeout worker executed cleanly.");

    // SCENARIO 4 & 5: Ambulance Arrival -> Hospital Admission -> COMPLETED + OCCUPIED bed
    const trip1 = await prisma.ambulanceTrip.create({
      data: { ambulanceId: ambulances[0].id, emergencyRequestId: e1Id, status: "ARRIVED" },
    });
    const admitRes = mockRes();
    await confirmEmergencyAdmission(
      {
        user: { userId: admins[0].id, role: "HOSPITAL_ADMIN" },
        params: { id: e1Id },
        body: { bedId: bed1Ccu.id, admittingDoctorId: docUser.doctorProfile.id },
      },
      admitRes
    );
    assert.strictEqual(admitRes.statusCode, 200, "Admission must succeed");
    assert.strictEqual(admitRes.body.bed.status, "OCCUPIED", "CCU bed must be OCCUPIED");
    assert.strictEqual(admitRes.body.emergency.status, "COMPLETED", "Emergency must be COMPLETED");

    // Duplicate admission rejected
    const dupAdmit = mockRes();
    await confirmEmergencyAdmission(
      {
        user: { userId: admins[0].id, role: "HOSPITAL_ADMIN" },
        params: { id: e1Id },
        body: { bedId: bed1Ccu.id, admittingDoctorId: docUser.doctorProfile.id },
      },
      dupAdmit
    );
    assert.strictEqual(dupAdmit.statusCode, 409, "Duplicate admission must be rejected");
    console.log("PASS Scenarios 4 & 5: Arrival, admission, OCCUPIED bed, COMPLETED emergency, and duplicate guard verified.");

    // SCENARIO 6: EN_ROUTE cancellation -> CANCELLATION_REQUESTED -> Driver acknowledgement -> AVAILABLE
    const e5 = await prisma.emergencyRequest.create({
      data: { patientId: patients[1].patientProfile.id, hospitalId: hosp3.id, priority: "HIGH", status: "HOSPITAL_ASSIGNED" },
    });
    createdIds.emergencies.push(e5.id);
    const trip5 = await prisma.ambulanceTrip.create({
      data: { ambulanceId: ambulances[2].id, emergencyRequestId: e5.id, status: "EN_ROUTE" },
    });
    await prisma.ambulance.update({ where: { id: ambulances[2].id }, data: { status: "ON_TRIP" } });

    const cancel5 = mockRes();
    await cancelEmergencyRequest(
      { user: { userId: patients[1].id, role: "PATIENT" }, params: { id: e5.id }, body: { reason: "Resolved" } },
      cancel5
    );
    assert.strictEqual(cancel5.statusCode, 200);

    const ack5 = mockRes();
    await acknowledgeTripCancellation({ user: { userId: drivers[2].id, role: "AMBULANCE_DRIVER" }, params: { id: trip5.id } }, ack5);
    assert.strictEqual(ack5.statusCode, 200);
    const amb3After = await prisma.ambulance.findUnique({ where: { id: ambulances[2].id } });
    assert.strictEqual(amb3After.status, "AVAILABLE");
    console.log("PASS Scenario 6: EN_ROUTE cancellation & driver acknowledgement verified.");

    console.log("\nALL PHASE 9.6 MULTI-HOSPITAL SIMULATION TESTS PASSED!");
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
  console.error("Phase 9.6 simulation failed:", err);
  process.exit(1);
});
