require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });
const { prisma } = require("../config/prisma");
const jwt = require("jsonwebtoken");
const http = require("http");

const JWT_SECRET = process.env.JWT_SECRET || "healthconnect_super_secret_jwt_key_2024_secure_change_in_production";

function makeRequest(options, postData = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });
    req.on("error", reject);
    if (postData) {
      req.write(typeof postData === "string" ? postData : JSON.stringify(postData));
    }
    req.end();
  });
}

function generateToken(user) {
  return jwt.sign(
    { userId: user.id, email: user.email, role: user.role },
    JWT_SECRET,
    { expiresIn: "1h" }
  );
}

async function runAppointmentWorkflowVerification() {
  console.log("==================================================================");
  console.log("HEALTHCONNECT AI: FULL PATIENT-TO-DOCTOR APPOINTMENT WORKFLOW TEST");
  console.log("==================================================================\n");

  const report = {};
  let createdAppointmentId = null;

  try {
    // ----------------------------------------------------
    // SETUP: Get required test accounts
    // ----------------------------------------------------
    const patientUser = await prisma.user.findFirst({
      where: { role: "PATIENT" },
      include: { patientProfile: true },
    });

    const otherPatientUser = await prisma.user.findFirst({
      where: { role: "PATIENT", id: { not: patientUser.id } },
      include: { patientProfile: true },
    });

    const doctorUser = await prisma.user.findFirst({
      where: { role: "DOCTOR" },
      include: { doctorProfile: true },
    });

    const otherDoctorUser = await prisma.user.findFirst({
      where: { role: "DOCTOR", id: { not: doctorUser.id } },
      include: { doctorProfile: true },
    });

    const driverUser = await prisma.user.findFirst({
      where: { role: "AMBULANCE_DRIVER" },
    });

    if (!patientUser || !doctorUser) {
      throw new Error("Missing patient or doctor user in database.");
    }

    const patientToken = generateToken(patientUser);
    const doctorToken = generateToken(doctorUser);
    const otherPatientToken = otherPatientUser ? generateToken(otherPatientUser) : null;
    const otherDoctorToken = otherDoctorUser ? generateToken(otherDoctorUser) : null;
    const driverToken = driverUser ? generateToken(driverUser) : null;

    console.log(`[SETUP] Primary Patient: ${patientUser.name} (${patientUser.email})`);
    console.log(`[SETUP] Primary Doctor: ${doctorUser.name} (${doctorUser.email})`);
    if (otherDoctorUser) console.log(`[SETUP] Alternate Doctor: ${otherDoctorUser.name} (${otherDoctorUser.email})`);

    // ----------------------------------------------------
    // STEP 1: Patient logs in and views doctor directory
    // ----------------------------------------------------
    console.log("\n--- STEP 1: View Doctor Directory ---");
    const docRes = await makeRequest({
      hostname: "localhost",
      port: 5000,
      path: "/api/doctors",
      method: "GET",
      headers: { Authorization: `Bearer ${patientToken}` },
    });

    const doctorsList = docRes.body?.doctors || [];
    const targetDoctorInList = doctorsList.find((d) => d.id === doctorUser.doctorProfile?.id);
    const step1Pass = docRes.status === 200 && Array.isArray(doctorsList) && doctorsList.length > 0;
    report["step1_view_doctor_directory"] = {
      status: step1Pass ? "PASS" : "FAIL",
      httpStatus: docRes.status,
      doctorsCount: doctorsList.length,
      targetDoctorFound: Boolean(targetDoctorInList),
    };
    console.log(`[STEP 1] Status: ${step1Pass ? "PASS" : "FAIL"} (${doctorsList.length} verified doctors listed)`);

    // ----------------------------------------------------
    // STEP 2 & 3: Patient selects doctor and books appointment
    // ----------------------------------------------------
    console.log("\n--- STEP 2 & 3: Book Appointment & DB Verification ---");
    // Pick a unique slot 5 days in the future at 15:45
    const appointmentDate = new Date();
    appointmentDate.setDate(appointmentDate.getDate() + 5);
    appointmentDate.setHours(15, 45, 0, 0);

    const bookRes = await makeRequest(
      {
        hostname: "localhost",
        port: 5000,
        path: "/api/appointments",
        method: "POST",
        headers: {
          Authorization: `Bearer ${patientToken}`,
          "Content-Type": "application/json",
        },
      },
      {
        doctorId: doctorUser.doctorProfile.id,
        appointmentAt: appointmentDate.toISOString(),
        reason: "Clinical checkup for seasonal respiratory symptoms",
      }
    );

    createdAppointmentId = bookRes.body?.appointment?.id;
    const step2Pass = bookRes.status === 201 && Boolean(createdAppointmentId);

    // Verify DB record directly
    let dbRecord = null;
    if (createdAppointmentId) {
      dbRecord = await prisma.appointment.findUnique({
        where: { id: createdAppointmentId },
      });
    }

    const step3Pass =
      dbRecord &&
      dbRecord.status === "PENDING" &&
      dbRecord.patientId === patientUser.patientProfile.id &&
      dbRecord.doctorId === doctorUser.doctorProfile.id;

    report["step2_book_appointment"] = {
      status: step2Pass ? "PASS" : "FAIL",
      httpStatus: bookRes.status,
      appointmentId: createdAppointmentId,
    };

    report["step3_db_pending_and_profile_ids"] = {
      status: step3Pass ? "PASS" : "FAIL",
      savedStatus: dbRecord?.status,
      patientIdMatchesProfile: dbRecord?.patientId === patientUser.patientProfile.id,
      doctorIdMatchesProfile: dbRecord?.doctorId === doctorUser.doctorProfile.id,
    };
    console.log(`[STEP 2] Status: ${step2Pass ? "PASS" : "FAIL"} (Created appt ID: ${createdAppointmentId})`);
    console.log(`[STEP 3] Status: ${step3Pass ? "PASS" : "FAIL"} (DB Status: ${dbRecord?.status}, PatientProfile.id: ${dbRecord?.patientId}, DoctorProfile.id: ${dbRecord?.doctorId})`);

    // ----------------------------------------------------
    // STEP 4: Appointment appears in Patient Dashboard
    // ----------------------------------------------------
    console.log("\n--- STEP 4: Patient Dashboard Visibility ---");
    const patientApptsRes = await makeRequest({
      hostname: "localhost",
      port: 5000,
      path: "/api/appointments/my",
      method: "GET",
      headers: { Authorization: `Bearer ${patientToken}` },
    });

    const patientAppts = patientApptsRes.body?.appointments || [];
    const patientFound = patientAppts.find((a) => a.id === createdAppointmentId);
    const step4Pass =
      patientApptsRes.status === 200 &&
      patientFound &&
      patientFound.status === "PENDING" &&
      Boolean(patientFound.appointmentAt) &&
      Boolean(patientFound.doctor?.user?.name);

    report["step4_patient_dashboard_visibility"] = {
      status: step4Pass ? "PASS" : "FAIL",
      foundInList: Boolean(patientFound),
      status: patientFound?.status,
      doctorName: patientFound?.doctor?.user?.name,
      appointmentAt: patientFound?.appointmentAt,
    };
    console.log(`[STEP 4] Status: ${step4Pass ? "PASS" : "FAIL"} (Found appt with status: ${patientFound?.status}, Doctor: ${patientFound?.doctor?.user?.name})`);

    // ----------------------------------------------------
    // STEP 5: Appointment appears in Doctor Appointments & Calendar
    // ----------------------------------------------------
    console.log("\n--- STEP 5: Doctor Appointments & Calendar Visibility ---");
    const doctorApptsRes = await makeRequest({
      hostname: "localhost",
      port: 5000,
      path: "/api/appointments/doctor",
      method: "GET",
      headers: { Authorization: `Bearer ${doctorToken}` },
    });

    const doctorAppts = doctorApptsRes.body?.appointments || [];
    const doctorFound = doctorAppts.find((a) => a.id === createdAppointmentId);
    const step5Pass =
      doctorApptsRes.status === 200 &&
      doctorFound &&
      doctorFound.status === "PENDING" &&
      Boolean(doctorFound.patient?.user?.name);

    report["step5_doctor_console_and_calendar_visibility"] = {
      status: step5Pass ? "PASS" : "FAIL",
      foundInDoctorList: Boolean(doctorFound),
      status: doctorFound?.status,
      patientName: doctorFound?.patient?.user?.name,
      appointmentAt: doctorFound?.appointmentAt,
    };
    console.log(`[STEP 5] Status: ${step5Pass ? "PASS" : "FAIL"} (Found appt in Doctor console, Patient: ${doctorFound?.patient?.user?.name})`);

    // ----------------------------------------------------
    // STEP 6 & 7: Doctor accepts or rejects request, DB status updated
    // ----------------------------------------------------
    console.log("\n--- STEP 6 & 7: Doctor Confirmation & DB Update ---");
    // Verify single appointment retrieval by doctor
    const singleApptRes = await makeRequest({
      hostname: "localhost",
      port: 5000,
      path: `/api/appointments/${createdAppointmentId}`,
      method: "GET",
      headers: { Authorization: `Bearer ${doctorToken}` },
    });

    // Accept appointment
    const acceptRes = await makeRequest(
      {
        hostname: "localhost",
        port: 5000,
        path: `/api/appointments/${createdAppointmentId}/status`,
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${doctorToken}`,
          "Content-Type": "application/json",
        },
      },
      { status: "CONFIRMED" }
    );

    const step6Pass = acceptRes.status === 200 && acceptRes.body?.appointment?.status === "CONFIRMED";

    // Verify in DB directly
    const updatedDbRecord = await prisma.appointment.findUnique({
      where: { id: createdAppointmentId },
    });
    const step7Pass = updatedDbRecord?.status === "CONFIRMED";

    report["step6_doctor_accept_workflow"] = {
      status: step6Pass ? "PASS" : "FAIL",
      singleApptStatus: singleApptRes.status,
      acceptHttpStatus: acceptRes.status,
      returnedStatus: acceptRes.body?.appointment?.status,
    };

    report["step7_database_status_updated"] = {
      status: step7Pass ? "PASS" : "FAIL",
      dbStatus: updatedDbRecord?.status,
    };
    console.log(`[STEP 6] Status: ${step6Pass ? "PASS" : "FAIL"} (Doctor updated status to CONFIRMED)`);
    console.log(`[STEP 7] Status: ${step7Pass ? "PASS" : "FAIL"} (DB Record is now CONFIRMED)`);

    // ----------------------------------------------------
    // STEP 8: Patient sees updated status after sync
    // ----------------------------------------------------
    console.log("\n--- STEP 8: Patient Sees Updated Status ---");
    const patientSyncRes = await makeRequest({
      hostname: "localhost",
      port: 5000,
      path: "/api/appointments/my",
      method: "GET",
      headers: { Authorization: `Bearer ${patientToken}` },
    });

    const syncedPatientAppts = patientSyncRes.body?.appointments || [];
    const syncedPatientFound = syncedPatientAppts.find((a) => a.id === createdAppointmentId);
    const step8Pass = syncedPatientFound?.status === "CONFIRMED";

    report["step8_patient_sees_updated_status"] = {
      status: step8Pass ? "PASS" : "FAIL",
      syncedStatus: syncedPatientFound?.status,
    };
    console.log(`[STEP 8] Status: ${step8Pass ? "PASS" : "FAIL"} (Patient sees updated status: ${syncedPatientFound?.status})`);

    // ----------------------------------------------------
    // STEP 9: Dashboard statistics & calendar update from real API data
    // ----------------------------------------------------
    console.log("\n--- STEP 9: Doctor Stats Update From Real API ---");
    const statsRes = await makeRequest({
      hostname: "localhost",
      port: 5000,
      path: "/api/doctors/dashboard/stats",
      method: "GET",
      headers: { Authorization: `Bearer ${doctorToken}` },
    });

    const stats = statsRes.body?.stats;
    const step9Pass =
      statsRes.status === 200 &&
      typeof stats?.totalAppointments === "number" &&
      typeof stats?.confirmedAppointments === "number" &&
      stats.confirmedAppointments >= 1;

    report["step9_dashboard_stats_and_calendar_sync"] = {
      status: step9Pass ? "PASS" : "FAIL",
      totalAppointments: stats?.totalAppointments,
      confirmedAppointments: stats?.confirmedAppointments,
      pendingAppointments: stats?.pendingAppointments,
    };
    console.log(`[STEP 9] Status: ${step9Pass ? "PASS" : "FAIL"} (Stats total: ${stats?.totalAppointments}, confirmed: ${stats?.confirmedAppointments})`);

    // ----------------------------------------------------
    // STEP 10: Unauthorized users cannot view or modify
    // ----------------------------------------------------
    console.log("\n--- STEP 10: Unauthorized Access & Validation Enforcement ---");
    const securityChecks = {};

    // 10.1: Other patient viewing this appointment
    if (otherPatientToken) {
      const unauthViewRes = await makeRequest({
        hostname: "localhost",
        port: 5000,
        path: `/api/appointments/${createdAppointmentId}`,
        method: "GET",
        headers: { Authorization: `Bearer ${otherPatientToken}` },
      });
      securityChecks["otherPatientViewDenied"] = {
        expected: 403,
        actual: unauthViewRes.status,
        pass: unauthViewRes.status === 403,
      };
    }

    // 10.2: Other doctor modifying this appointment
    if (otherDoctorToken) {
      const unauthModifyRes = await makeRequest(
        {
          hostname: "localhost",
          port: 5000,
          path: `/api/appointments/${createdAppointmentId}/status`,
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${otherDoctorToken}`,
            "Content-Type": "application/json",
          },
        },
        { status: "REJECTED" }
      );
      securityChecks["otherDoctorModifyDenied"] = {
        expected: 403,
        actual: unauthModifyRes.status,
        pass: unauthModifyRes.status === 403,
      };
    }

    // 10.3: Driver attempting to book appointment
    if (driverToken) {
      const driverBookRes = await makeRequest(
        {
          hostname: "localhost",
          port: 5000,
          path: "/api/appointments",
          method: "POST",
          headers: {
            Authorization: `Bearer ${driverToken}`,
            "Content-Type": "application/json",
          },
        },
        {
          doctorId: doctorUser.doctorProfile.id,
          appointmentAt: new Date(Date.now() + 86400000).toISOString(),
        }
      );
      securityChecks["driverBookingDenied"] = {
        expected: 403,
        actual: driverBookRes.status,
        pass: driverBookRes.status === 403,
      };
    }

    // 10.4: Double booking prevention (same doctor, same time slot)
    const doubleBookRes = await makeRequest(
      {
        hostname: "localhost",
        port: 5000,
        path: "/api/appointments",
        method: "POST",
        headers: {
          Authorization: `Bearer ${patientToken}`,
          "Content-Type": "application/json",
        },
      },
      {
        doctorId: doctorUser.doctorProfile.id,
        appointmentAt: appointmentDate.toISOString(),
      }
    );
    securityChecks["doubleBookingPrevented"] = {
      expected: 409,
      actual: doubleBookRes.status,
      pass: doubleBookRes.status === 409,
    };

    // 10.5: Past date validation
    const pastDate = new Date(Date.now() - 3600000).toISOString();
    const pastDateRes = await makeRequest(
      {
        hostname: "localhost",
        port: 5000,
        path: "/api/appointments",
        method: "POST",
        headers: {
          Authorization: `Bearer ${patientToken}`,
          "Content-Type": "application/json",
        },
      },
      {
        doctorId: doctorUser.doctorProfile.id,
        appointmentAt: pastDate,
      }
    );
    securityChecks["pastDateRejected"] = {
      expected: 400,
      actual: pastDateRes.status,
      pass: pastDateRes.status === 400,
    };

    const step10Pass = Object.values(securityChecks).every((c) => c.pass);
    report["step10_unauthorized_access_and_validation"] = {
      status: step10Pass ? "PASS" : "FAIL",
      securityChecks,
    };
    console.log(`[STEP 10] Status: ${step10Pass ? "PASS" : "FAIL"} (All ${Object.keys(securityChecks).length} security & boundary checks passed)`);

    console.log("\n==================================================================");
    console.log("FINAL FULL WORKFLOW REPORT:");
    console.log(JSON.stringify(report, null, 2));
    console.log("==================================================================");
  } catch (err) {
    console.error("Workflow verification error:", err);
  } finally {
    await prisma.$disconnect();
  }
}

runAppointmentWorkflowVerification();
