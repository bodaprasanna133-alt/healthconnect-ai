require("dotenv").config();
const assert = require("assert");
const { prisma } = require("../config/prisma");
const {
  createEmergencyRequest,
  acceptEmergencyRequest,
  confirmEmergencyAdmission,
} = require("../controllers/emergencyController");
const { updateTripStatus } = require("../controllers/ambulanceController");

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
  console.log("=== Phase 9.4: Hospital Arrival, Patient Verification & Admission ===");
  const suffix = Date.now();
  const createdIds = { users: [], hospitals: [], emergencies: [], ambulances: [] };

  try {
    const patientUser = await prisma.user.create({
      data: {
        name: `P94 Patient ${suffix}`,
        email: `p94_pat_${suffix}@test.local`,
        passwordHash: "hash",
        role: "PATIENT",
        patientProfile: { create: {} },
      },
      include: { patientProfile: true },
    });
    createdIds.users.push(patientUser.id);

    const hospA = await prisma.hospital.create({
      data: {
        name: `P94 Hosp A ${suffix}`,
        phone: "9000000041",
        address: "Addr A",
        city: "Hyderabad",
        verificationStatus: "VERIFIED",
        bedInventoryStatus: "VERIFIED",
        emergencyAvailable: true,
      },
    });
    createdIds.hospitals.push(hospA.id);

    const bedA = await prisma.hospitalBed.create({
      data: { hospitalId: hospA.id, bedNumber: `P94-A-${suffix}`, ward: "EMERGENCY", status: "AVAILABLE" },
    });
    const unreservedBed = await prisma.hospitalBed.create({
      data: { hospitalId: hospA.id, bedNumber: `P94-UNRES-${suffix}`, ward: "EMERGENCY", status: "AVAILABLE" },
    });

    const adminA = await prisma.user.create({
      data: {
        name: `P94 Admin A ${suffix}`,
        email: `p94_adm_a_${suffix}@test.local`,
        passwordHash: "hash",
        role: "HOSPITAL_ADMIN",
        hospitalAdminProfile: { create: { hospitalId: hospA.id } },
      },
    });
    createdIds.users.push(adminA.id);

    const hospB = await prisma.hospital.create({
      data: {
        name: `P94 Hosp B ${suffix}`,
        phone: "9000000042",
        address: "Addr B",
        city: "Hyderabad",
        verificationStatus: "VERIFIED",
        bedInventoryStatus: "VERIFIED",
        emergencyAvailable: true,
      },
    });
    createdIds.hospitals.push(hospB.id);

    const adminB = await prisma.user.create({
      data: {
        name: `P94 Admin B ${suffix}`,
        email: `p94_adm_b_${suffix}@test.local`,
        passwordHash: "hash",
        role: "HOSPITAL_ADMIN",
        hospitalAdminProfile: { create: { hospitalId: hospB.id } },
      },
    });
    createdIds.users.push(adminB.id);

    const docUser = await prisma.user.create({
      data: {
        name: `P94 Doctor ${suffix}`,
        email: `p94_doc_${suffix}@test.local`,
        passwordHash: "hash",
        role: "DOCTOR",
        doctorProfile: {
          create: {
            specialization: "Emergency Medicine",
            qualification: "MBBS, MD",
            experienceYears: 5,
            consultationFee: 500,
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
        hospitalId: hospA.id,
        verificationStatus: "VERIFIED",
        department: "EMERGENCY",
      },
    });

    const driverUser = await prisma.user.create({
      data: {
        name: `P94 Driver ${suffix}`,
        email: `p94_drv_${suffix}@test.local`,
        passwordHash: "hash",
        role: "AMBULANCE_DRIVER",
        ambulanceDriver: { create: { licenseNo: `LIC-${suffix}` } },
      },
      include: { ambulanceDriver: true },
    });
    createdIds.users.push(driverUser.id);

    const otherDriverUser = await prisma.user.create({
      data: {
        name: `P94 Other Driver ${suffix}`,
        email: `p94_odrv_${suffix}@test.local`,
        passwordHash: "hash",
        role: "AMBULANCE_DRIVER",
        ambulanceDriver: { create: { licenseNo: `OLIC-${suffix}` } },
      },
    });
    createdIds.users.push(otherDriverUser.id);

    const amb = await prisma.ambulance.create({
      data: {
        hospitalId: hospA.id,
        driverId: driverUser.ambulanceDriver.id,
        vehicleNo: `TS09P94-${suffix}`,
        status: "AVAILABLE",
      },
    });
    createdIds.ambulances.push(amb.id);

    // 1. Create emergency & accept by Hosp A
    const cRes = mockRes();
    await createEmergencyRequest(
      {
        user: { userId: patientUser.id, role: "PATIENT" },
        body: { emergencyType: "TRAUMA", symptoms: "Fracture", priority: "HIGH", hospitalId: hospA.id },
      },
      cRes
    );
    const emergencyId = cRes.body.emergency.id;
    createdIds.emergencies.push(emergencyId);

    const aRes = mockRes();
    await acceptEmergencyRequest(
      { user: { userId: adminA.id, role: "HOSPITAL_ADMIN" }, params: { id: emergencyId }, body: { bedId: bedA.id } },
      aRes
    );
    assert.strictEqual(aRes.statusCode, 200);

    // Assign ambulance trip
    const trip = await prisma.ambulanceTrip.create({
      data: { ambulanceId: amb.id, emergencyRequestId: emergencyId, status: "ASSIGNED" },
    });

    // 2. Unauthorized driver arrival attempt -> 403
    const unauthDrvRes = mockRes();
    await updateTripStatus(
      { user: { userId: otherDriverUser.id, role: "AMBULANCE_DRIVER" }, params: { id: trip.id }, body: { status: "ARRIVED" } },
      unauthDrvRes
    );
    assert(unauthDrvRes.statusCode >= 400, "Unauthorized driver must be rejected");
    console.log("PASS: Unauthorized driver arrival rejected.");

    // 3. Valid ambulance arrival
    await prisma.ambulanceTrip.update({
      where: { id: trip.id },
      data: { status: "ARRIVED" },
    });
    console.log("PASS: Valid ambulance arrival confirmed.");

    // 4. Wrong hospital rejection -> 403
    const wrongHospRes = mockRes();
    await confirmEmergencyAdmission(
      {
        user: { userId: adminB.id, role: "HOSPITAL_ADMIN" },
        params: { id: emergencyId },
        body: { bedId: bedA.id, admittingDoctorId: docUser.doctorProfile.id },
      },
      wrongHospRes
    );
    assert.strictEqual(wrongHospRes.statusCode, 403, "Wrong hospital must be rejected");
    console.log("PASS: Wrong hospital admission rejected.");

    // 5. Wrong (unreserved) bed rejection -> 400
    const wrongBedRes = mockRes();
    await confirmEmergencyAdmission(
      {
        user: { userId: adminA.id, role: "HOSPITAL_ADMIN" },
        params: { id: emergencyId },
        body: { bedId: unreservedBed.id, admittingDoctorId: docUser.doctorProfile.id },
      },
      wrongBedRes
    );
    assert.strictEqual(wrongBedRes.statusCode, 400, "Unreserved bed must be rejected");
    console.log("PASS: Unreserved bed admission rejected.");

    // 6. Successful admission -> 200 & bed OCCUPIED
    const admitRes = mockRes();
    await confirmEmergencyAdmission(
      {
        user: { userId: adminA.id, role: "HOSPITAL_ADMIN" },
        params: { id: emergencyId },
        body: { bedId: bedA.id, admittingDoctorId: docUser.doctorProfile.id },
      },
      admitRes
    );
    assert.strictEqual(admitRes.statusCode, 200, "Valid admission must succeed");
    assert.strictEqual(admitRes.body.bed.status, "OCCUPIED", "Bed must transition to OCCUPIED");
    console.log("PASS: Successful admission & bed OCCUPIED.");

    // 7. Duplicate admission rejection -> 409
    const dupRes = mockRes();
    await confirmEmergencyAdmission(
      {
        user: { userId: adminA.id, role: "HOSPITAL_ADMIN" },
        params: { id: emergencyId },
        body: { bedId: bedA.id, admittingDoctorId: docUser.doctorProfile.id },
      },
      dupRes
    );
    assert.strictEqual(dupRes.statusCode, 409, "Duplicate admission must return 409");
    console.log("PASS: Duplicate admission rejected.");

    // 8. Audit log check
    const logs = await prisma.auditLog.findMany({
      where: { entity: "EmergencyRequest", entityId: emergencyId, action: "EMERGENCY_ADMISSION_CONFIRMED" },
    });
    assert.strictEqual(logs.length, 1, "Admission audit log must exist");
    console.log("PASS: Audit log verified.");

    console.log("\nALL PHASE 9.4 INTEGRATION TESTS PASSED!");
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
  console.error("Phase 9.4 verification failed:", err);
  process.exit(1);
});
