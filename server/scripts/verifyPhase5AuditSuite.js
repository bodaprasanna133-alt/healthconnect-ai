/**
 * verifyPhase5AuditSuite.js
 * Comprehensive Release Readiness & Multi-Role Integration Audit Test Suite
 * HealthConnect AI — Phase 5
 */

const { prisma } = require("../config/prisma");

const BASE_URL = "http://127.0.0.1:5000/api";

const credentials = {
  patient: { email: "ramesh.patel@example.com", password: "Password123!" },
  doctor: { email: "prasanna11@gmail.com", password: "Password123!" },
  hospitalAdmin: { email: "apollo.admin@healthconnect.ai", password: "Password@123" },
  careHospitalAdmin: { email: "care.admin@healthconnect.ai", password: "Password@123" },
  ambulanceDriver: { email: "ramesh.driver@healthconnect.ai", password: "Password@123" },
  systemAdmin: { email: "admin@healthconnect.ai", password: "Password@123" },
};

const tokens = {};
let passedAssertions = 0;
let failedAssertions = 0;

function assert(condition, message) {
  if (condition) {
    passedAssertions++;
    console.log(`  ✓ ${message}`);
  } else {
    failedAssertions++;
    console.error(`  ✗ FAIL: ${message}`);
  }
}

async function login(roleKey) {
  const { email, password } = credentials[roleKey];
  try {
    const res = await fetch(`${BASE_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (res.ok && data?.token) {
      tokens[roleKey] = data.token;
      return data;
    }
    console.error(`  ✗ Login failed for ${roleKey} (${email}):`, data?.message);
  } catch (err) {
    console.error(`  ✗ Login exception for ${roleKey}:`, err.message);
  }
  return null;
}

function authHeader(roleKey) {
  return {
    Authorization: `Bearer ${tokens[roleKey]}`,
    "Content-Type": "application/json",
  };
}

async function runAudit() {
  console.log("================================================================================");
  console.log("   HEALTHCONNECT AI — PHASE 5: COMPREHENSIVE INTEGRATION & AUDIT TEST SUITE    ");
  console.log("================================================================================\n");

  // ---------------------------------------------------------------------------
  // 1. SYSTEM HEALTH & DATABASE REGRESSION
  // ---------------------------------------------------------------------------
  console.log("[1] System Health & Database Connectivity Check");
  try {
    const healthRes = await fetch(`${BASE_URL}/health`);
    const healthData = await healthRes.json();
    assert(healthRes.status === 200, "Health endpoint responds with HTTP 200");
    assert(healthData.success === true, "Health endpoint returns success: true");

    const userCount = await prisma.user.count();
    const hospitalCount = await prisma.hospital.count();
    const ambulanceCount = await prisma.ambulance.count();
    const appointmentCount = await prisma.appointment.count();
    const emergencyCount = await prisma.emergencyRequest.count();

    assert(userCount > 0, `Database connectivity verified: ${userCount} users found`);
    assert(hospitalCount > 0, `Hospitals verified: ${hospitalCount} hospitals found`);
    assert(ambulanceCount > 0, `Fleet verified: ${ambulanceCount} ambulances found`);
    assert(appointmentCount >= 0, `Appointments table verified: ${appointmentCount} records`);
    assert(emergencyCount >= 0, `EmergencyRequests table verified: ${emergencyCount} records`);
  } catch (err) {
    assert(false, `System health check exception: ${err.message}`);
  }

  // ---------------------------------------------------------------------------
  // 2. ALL FIVE ROLES AUTHENTICATION & TOKEN LIFECYCLE
  // ---------------------------------------------------------------------------
  console.log("\n[2] Authentication & Token Lifecycle for All Five Roles");
  for (const roleKey of ["patient", "doctor", "hospitalAdmin", "careHospitalAdmin", "ambulanceDriver", "systemAdmin"]) {
    const data = await login(roleKey);
    assert(!!data?.token, `Role ${roleKey} successfully authenticated and received JWT`);
    if (data?.user) {
      assert(
        data.user.role === (
          roleKey === "patient" ? "PATIENT" :
          roleKey === "doctor" ? "DOCTOR" :
          roleKey === "ambulanceDriver" ? "AMBULANCE_DRIVER" :
          roleKey === "systemAdmin" ? "SYSTEM_ADMIN" : "HOSPITAL_ADMIN"
        ),
        `Role in response payload matches expected enum (${data.user.role})`
      );
    }
  }

  // Verify unauthorized / malformed token rejection
  console.log("\n[2.1] Token Security & Invalid Credential Rejections");
  const badTokenRes = await fetch(`${BASE_URL}/auth/me`, {
    headers: { Authorization: "Bearer this-is-an-invalid-fake-token" },
  });
  assert(badTokenRes.status === 401 || badTokenRes.status === 403, "Invalid token rejected with 401/403");

  const noTokenRes = await fetch(`${BASE_URL}/auth/me`);
  assert(noTokenRes.status === 401, "Missing authorization header rejected with 401");

  // ---------------------------------------------------------------------------
  // 3. RBAC & PERMISSION BOUNDARIES (ROLE ISOLATION)
  // ---------------------------------------------------------------------------
  console.log("\n[3] RBAC Permission Boundaries & Cross-Role Isolation");
  
  // Non-admins attempting to access SYSTEM_ADMIN endpoint
  const patientAdminAttempt = await fetch(`${BASE_URL}/admin/dashboard`, {
    headers: authHeader("patient"),
  });
  assert(patientAdminAttempt.status === 403, "PATIENT cannot access /api/admin/dashboard (403 Forbidden)");

  const doctorAdminAttempt = await fetch(`${BASE_URL}/admin/dashboard`, {
    headers: authHeader("doctor"),
  });
  assert(doctorAdminAttempt.status === 403, "DOCTOR cannot access /api/admin/dashboard (403 Forbidden)");

  const driverAdminAttempt = await fetch(`${BASE_URL}/admin/dashboard`, {
    headers: authHeader("ambulanceDriver"),
  });
  assert(driverAdminAttempt.status === 403, "AMBULANCE_DRIVER cannot access /api/admin/dashboard (403 Forbidden)");

  const hospitalAdminAdminAttempt = await fetch(`${BASE_URL}/admin/dashboard`, {
    headers: authHeader("hospitalAdmin"),
  });
  assert(hospitalAdminAdminAttempt.status === 403, "HOSPITAL_ADMIN cannot access /api/admin/dashboard (403 Forbidden)");

  // SYSTEM_ADMIN successfully accessing admin endpoint
  const systemAdminSuccess = await fetch(`${BASE_URL}/admin/dashboard`, {
    headers: authHeader("systemAdmin"),
  });
  assert(systemAdminSuccess.status === 200, "SYSTEM_ADMIN authorized to access /api/admin/dashboard (200 OK)");

  // Patient attempting to access hospital ambulance management
  const patientAmbulanceMgmt = await fetch(`${BASE_URL}/ambulances/hospital`, {
    headers: authHeader("patient"),
  });
  assert(patientAmbulanceMgmt.status === 403, "PATIENT cannot manage hospital fleet /api/ambulances/hospital (403 Forbidden)");

  // Driver attempting to access hospital fleet management
  const driverAmbulanceMgmt = await fetch(`${BASE_URL}/ambulances/hospital`, {
    headers: authHeader("ambulanceDriver"),
  });
  assert(driverAmbulanceMgmt.status === 403, "AMBULANCE_DRIVER cannot manage hospital fleet (403 Forbidden)");

  // Patient attempting to view doctor private appointment schedule
  const patientDoctorSchedule = await fetch(`${BASE_URL}/appointments/doctor`, {
    headers: authHeader("patient"),
  });
  assert(patientDoctorSchedule.status === 403, "PATIENT cannot view doctor appointment book directly (403 Forbidden)");

  // Doctor attempting to access driver active trips
  const doctorDriverTrip = await fetch(`${BASE_URL}/ambulances/driver/active-trip`, {
    headers: authHeader("doctor"),
  });
  assert(doctorDriverTrip.status === 403, "DOCTOR cannot view driver active trips (403 Forbidden)");

  // ---------------------------------------------------------------------------
  // 4. COMPLETE USER JOURNEY 1: PATIENT DISCOVERY & APPOINTMENT BOOKING
  // ---------------------------------------------------------------------------
  console.log("\n[4] User Journey 1: Patient Doctor Discovery & Appointment Booking");
  let selectedDoctorId = null;
  let bookedAppointmentId = null;
  let testPatientProfileId = null;

  try {
    const doctorsRes = await fetch(`${BASE_URL}/doctors`, {
      headers: authHeader("patient"),
    });
    const doctorsData = await doctorsRes.json();
    assert(doctorsRes.status === 200, "Patient can search / view available doctors");
    const doctorList = doctorsData.doctors || [];
    assert(Array.isArray(doctorList) && doctorList.length > 0, `Found ${doctorList?.length} active doctors`);
    selectedDoctorId = doctorList[0]?.id;

    // Book an appointment for a future date (randomize time slightly to avoid double booking)
    const futureDate = new Date(Date.now() + 7 * 86400000 + Math.floor(Math.random() * 86400000));
    const bookRes = await fetch(`${BASE_URL}/appointments`, {
      method: "POST",
      headers: authHeader("patient"),
      body: JSON.stringify({
        doctorId: selectedDoctorId,
        appointmentAt: futureDate.toISOString(),
        reason: "Cardiology consultation and preventive checkup",
      }),
    });
    const bookData = await bookRes.json();
    assert(bookRes.status === 201 || bookRes.status === 200, "Patient books appointment with doctor");
    bookedAppointmentId = bookData.appointment?.id;
    testPatientProfileId = bookData.appointment?.patientId;
    assert(!!bookedAppointmentId, `Appointment booked successfully (ID: ${bookedAppointmentId})`);

    // Fetch patient appointments
    const patientAppointmentsRes = await fetch(`${BASE_URL}/appointments/my`, {
      headers: authHeader("patient"),
    });
    const patientAppts = await patientAppointmentsRes.json();
    assert(patientAppointmentsRes.status === 200, "Patient can view their booking history");
    const apptList = patientAppts.appointments || [];
    assert(Array.isArray(apptList), `Patient has ${apptList.length} total appointments`);
    const foundAppt = apptList.find((a) => a.id === bookedAppointmentId);
    assert(!!foundAppt, `Booked appointment verified in patient history with status: ${foundAppt?.status}`);
  } catch (err) {
    assert(false, `Journey 1 error: ${err.message}`);
  }

  // ---------------------------------------------------------------------------
  // 5. COMPLETE USER JOURNEY 2: MEDICAL REPORT INTELLIGENCE & AI SCREENING
  // ---------------------------------------------------------------------------
  console.log("\n[5] User Journey 2: Medical Report Intelligence, Screening & Health Timeline");
  try {
    const recordsRes = await fetch(`${BASE_URL}/medical/records`, {
      headers: authHeader("patient"),
    });
    const recordsData = await recordsRes.json();
    assert(recordsRes.status === 200, "Patient can fetch medical records");
    const recordsList = recordsData.records || [];
    assert(Array.isArray(recordsList), `Patient has ${recordsList.length} registered medical records`);

    // Medical reports
    const reportsRes = await fetch(`${BASE_URL}/medical/reports`, {
      headers: authHeader("patient"),
    });
    const reportsData = await reportsRes.json();
    assert(reportsRes.status === 200, "Patient can fetch medical reports and extraction summaries");
    const reportsList = reportsData.reports || [];
    assert(Array.isArray(reportsList), `Patient has ${reportsList.length} medical reports`);

    // Health Screening Dashboard
    const screeningDashRes = await fetch(`${BASE_URL}/health-ai/screening/dashboard`, {
      headers: authHeader("patient"),
    });
    const screeningDashData = await screeningDashRes.json();
    assert(screeningDashRes.status === 200, "Patient can fetch AI health screening dashboard");
    assert(screeningDashData.success === true, "Screening dashboard returns success: true");

    // Screening Trends
    const trendsRes = await fetch(`${BASE_URL}/health-ai/screening/trends`, {
      headers: authHeader("patient"),
    });
    const trendsData = await trendsRes.json();
    assert(trendsRes.status === 200, "Patient can fetch AI health trends & biomarker progression");
    assert(trendsData.success === true, "Trends API returns success: true");

    // Risk History
    const historyRes = await fetch(`${BASE_URL}/health-ai/risk-history`, {
      headers: authHeader("patient"),
    });
    const historyData = await historyRes.json();
    assert(historyRes.status === 200, "Patient can view prior AI risk assessment history");
  } catch (err) {
    assert(false, `Journey 2 error: ${err.message}`);
  }

  // ---------------------------------------------------------------------------
  // 6. COMPLETE USER JOURNEY 3: HOSPITAL DISCOVERY, TREATMENT COSTS & SCHEMES
  // ---------------------------------------------------------------------------
  console.log("\n[6] User Journey 3: Hospital Discovery, Treatment Costs & Healthcare Schemes");
  let testHospitalId = null;
  try {
    const hospSearchRes = await fetch(`${BASE_URL}/hospitals?search=Apollo`);
    const hospSearchData = await hospSearchRes.json();
    assert(hospSearchRes.status === 200, "Public hospital discovery search responds with 200 OK");
    const hospitals = hospSearchData.hospitals || hospSearchData.data || [];
    assert(hospitals.length > 0, `Hospital search returns results (${hospitals.length} found)`);
    testHospitalId = hospitals[0]?.id;

    if (testHospitalId) {
      const hospDetailRes = await fetch(`${BASE_URL}/hospitals/${testHospitalId}`);
      const hospDetailData = await hospDetailRes.json();
      assert(hospDetailRes.status === 200, "Hospital detail profile loaded successfully");
      assert(!!hospDetailData.hospital?.name, `Loaded hospital: ${hospDetailData.hospital?.name}`);
    }

    // Treatment cost search / comparison (authenticated)
    const treatmentCostRes = await fetch(`${BASE_URL}/costs/treatments`, {
      headers: authHeader("patient"),
    });
    const treatmentCostData = await treatmentCostRes.json();
    assert(treatmentCostRes.status === 200, "Treatment cost intelligence responds with 200 OK");
    const treatments = treatmentCostData.treatments || [];
    assert(treatments.length > 0, `Treatment costs catalog returned (${treatments.length} treatments found)`);

    // Healthcare schemes (authenticated)
    const schemesRes = await fetch(`${BASE_URL}/costs/schemes`, {
      headers: authHeader("patient"),
    });
    const schemesData = await schemesRes.json();
    assert(schemesRes.status === 200, "Healthcare schemes catalog responds with 200 OK");
    const schemesList = schemesData.schemes || schemesData.data || [];
    assert(schemesList.length > 0, `Catalog lists active healthcare schemes (${schemesList.length} found)`);
  } catch (err) {
    assert(false, `Journey 3 error: ${err.message}`);
  }

  // ---------------------------------------------------------------------------
  // 7. COMPLETE USER JOURNEY 4: EMERGENCY RESPONSE & AMBULANCE WORKFLOW
  // ---------------------------------------------------------------------------
  console.log("\n[7] User Journey 4: Emergency Request, Triage, Ambulance Lifecycle & GPS Telemetry");
  let createdEmergencyId = null;
  let assignedTripId = null;
  let apolloAmbulanceId = null;

  try {
    // 1. Patient raises an emergency request
    const emergencyReqRes = await fetch(`${BASE_URL}/emergencies`, {
      method: "POST",
      headers: authHeader("patient"),
      body: JSON.stringify({
        emergencyType: "CARDIAC",
        priority: "CRITICAL",
        description: "Phase 5 audit: Acute chest pain and breathing difficulty",
        symptoms: "Severe angina, palpitations",
        contactPhone: "9876543210",
        latitude: 28.6315,
        longitude: 77.2167,
      }),
    });
    const emergencyReqData = await emergencyReqRes.json();
    assert(emergencyReqRes.status === 201 || emergencyReqRes.status === 200, "Patient successfully creates emergency SOS request");
    const emergency = emergencyReqData.emergency || emergencyReqData.data || emergencyReqData;
    createdEmergencyId = emergency?.id;
    assert(!!createdEmergencyId, `Emergency SOS created with ID: ${createdEmergencyId}`);

    // 2. Hospital Admin retrieves hospital triage requests
    const hospitalTriageRes = await fetch(`${BASE_URL}/emergencies/hospital`, {
      headers: authHeader("hospitalAdmin"),
    });
    const hospitalTriageData = await hospitalTriageRes.json();
    assert(hospitalTriageRes.status === 200, "Hospital Admin can access hospital emergency queue");

    // 3. Hospital Admin queries available ambulances
    const hospitalFleetRes = await fetch(`${BASE_URL}/ambulances/hospital`, {
      headers: authHeader("hospitalAdmin"),
    });
    const hospitalFleetData = await hospitalFleetRes.json();
    assert(hospitalFleetRes.status === 200, "Hospital Admin can view managed ambulance fleet");
    const fleetList = hospitalFleetData.ambulances || [];
    const availableAmbulance = fleetList.find(a => a.vehicleNo === "TS09EA1024") || fleetList.find(a => a.status === "AVAILABLE") || fleetList[0];
    apolloAmbulanceId = availableAmbulance?.id;
    assert(!!apolloAmbulanceId, `Target ambulance identified: ${availableAmbulance?.vehicleNo}`);

    // 4. Hospital Admin accepts emergency request
    const acceptRes = await fetch(`${BASE_URL}/emergencies/${createdEmergencyId}/accept`, {
      method: "PATCH",
      headers: authHeader("hospitalAdmin"),
    });
    const acceptData = await acceptRes.json();
    assert(acceptRes.status === 200, "Hospital Admin accepts emergency request");
    assert(acceptData.emergency?.status === "HOSPITAL_ASSIGNED", "Status updated to HOSPITAL_ASSIGNED");

    // 5. Cross-Hospital Isolation Check: Care Hospital Admin cannot assign Care's ambulance to Apollo's emergency
    const careFleetRes = await fetch(`${BASE_URL}/ambulances/hospital`, {
      headers: authHeader("careHospitalAdmin"),
    });
    const careFleetData = await careFleetRes.json();
    const careAmbulance = (careFleetData.ambulances || [])[0];
    
    if (careAmbulance) {
      const crossAssignRes = await fetch(`${BASE_URL}/emergencies/${createdEmergencyId}/assign-ambulance`, {
        method: "POST",
        headers: authHeader("careHospitalAdmin"),
        body: JSON.stringify({ ambulanceId: careAmbulance.id }),
      });
      assert(
        crossAssignRes.status === 403 || crossAssignRes.status === 400 || crossAssignRes.status === 404,
        "Cross-hospital isolation: Care Admin cannot assign ambulance to Apollo's emergency (403/400 Blocked)"
      );
    }

    // 6. Authorized Apollo Hospital Admin assigns Apollo's ambulance
    const assignRes = await fetch(`${BASE_URL}/emergencies/${createdEmergencyId}/assign-ambulance`, {
      method: "POST",
      headers: authHeader("hospitalAdmin"),
      body: JSON.stringify({ ambulanceId: apolloAmbulanceId }),
    });
    const assignData = await assignRes.json();
    assert(assignRes.status === 201 || assignRes.status === 200, "Authorized Hospital Admin successfully assigns ambulance");
    assignedTripId = assignData.trip?.id || assignData.ambulanceTrip?.id;
    assert(!!assignedTripId, `Trip initiated with ID: ${assignedTripId}`);

    // 7. Driver retrieves active trip
    const driverTripRes = await fetch(`${BASE_URL}/ambulances/driver/active-trip`, {
      headers: authHeader("ambulanceDriver"),
    });
    const driverTripData = await driverTripRes.json();
    assert(driverTripRes.status === 200, "Driver successfully receives active trip notification");

    // 8. Driver executes trip status progression (DISPATCHED -> EN_ROUTE)
    const statusDispRes = await fetch(`${BASE_URL}/ambulances/trips/${assignedTripId}/status`, {
      method: "PATCH",
      headers: authHeader("ambulanceDriver"),
      body: JSON.stringify({ status: "DISPATCHED" }),
    });
    assert(statusDispRes.status === 200, "Driver progressed trip status to: DISPATCHED");

    const statusEnRouteRes = await fetch(`${BASE_URL}/ambulances/trips/${assignedTripId}/status`, {
      method: "PATCH",
      headers: authHeader("ambulanceDriver"),
      body: JSON.stringify({ status: "EN_ROUTE" }),
    });
    assert(statusEnRouteRes.status === 200, "Driver progressed trip status to: EN_ROUTE");

    // 9. Driver sends GPS telemetry during active trip
    const telemetryRes = await fetch(`${BASE_URL}/ambulances/trips/${assignedTripId}/location`, {
      method: "POST",
      headers: authHeader("ambulanceDriver"),
      body: JSON.stringify({
        latitude: 28.6325,
        longitude: 77.2185,
        speed: 52.0,
        heading: 90,
      }),
    });
    assert(telemetryRes.status === 201 || telemetryRes.status === 200, "Driver successfully transmits live GPS telemetry");

    // 10. Driver completes remaining trip lifecycle (ARRIVED -> PATIENT_PICKED_UP -> COMPLETED)
    const remainingStages = ["ARRIVED", "PATIENT_PICKED_UP", "COMPLETED"];
    for (const stage of remainingStages) {
      const stageRes = await fetch(`${BASE_URL}/ambulances/trips/${assignedTripId}/status`, {
        method: "PATCH",
        headers: authHeader("ambulanceDriver"),
        body: JSON.stringify({ status: stage }),
      });
      assert(stageRes.status === 200, `Driver progressed trip status to: ${stage}`);
    }

    // 11. Verify trip details retrieval
    const tripDetailRes = await fetch(`${BASE_URL}/ambulances/trips/${assignedTripId}`, {
      headers: authHeader("hospitalAdmin"),
    });
    const tripDetailData = await tripDetailRes.json();
    assert(tripDetailRes.status === 200, "Hospital Admin can view completed trip audit details");
    assert(tripDetailData.trip?.status === "COMPLETED", "Trip status verified as COMPLETED in database");
  } catch (err) {
    assert(false, `Journey 4 error: ${err.message}`);
  }

  // ---------------------------------------------------------------------------
  // 8. COMPLETE USER JOURNEY 5: DOCTOR APPOINTMENTS & CLINICAL SUMMARY
  // ---------------------------------------------------------------------------
  console.log("\n[8] User Journey 5: Doctor Appointments & Clinical Review");
  try {
    const docApptsRes = await fetch(`${BASE_URL}/appointments/doctor`, {
      headers: authHeader("doctor"),
    });
    const docApptsData = await docApptsRes.json();
    assert(docApptsRes.status === 200, "Doctor can access their appointment schedule");
    const appts = docApptsData.appointments || [];
    assert(Array.isArray(appts), `Doctor appointments returned (${appts.length} appointments found)`);

    // If an appointment exists for our patient, doctor reviews clinical summary
    const patientForReview = testPatientProfileId || (appts[0]?.patientId);
    if (patientForReview) {
      const summaryRes = await fetch(`${BASE_URL}/medical/patient/${patientForReview}/summary`, {
        headers: authHeader("doctor"),
      });
      const summaryData = await summaryRes.json();
      assert(summaryRes.status === 200, "Doctor can review authorized patient clinical summary");
      assert(summaryData.success === true, "Clinical summary retrieved successfully with vital/record history");
    }
  } catch (err) {
    assert(false, `Journey 5 error: ${err.message}`);
  }

  // ---------------------------------------------------------------------------
  // 9. COMPLETE USER JOURNEY 6: SYSTEM ADMIN GOVERNANCE & AUDIT LOGS
  // ---------------------------------------------------------------------------
  console.log("\n[9] User Journey 6: System Admin Governance & Auditing");
  try {
    // 1. Dashboard stats
    const adminDashRes = await fetch(`${BASE_URL}/admin/dashboard`, {
      headers: authHeader("systemAdmin"),
    });
    const adminDashData = await adminDashRes.json();
    assert(adminDashRes.status === 200, "System Admin retrieves full platform stats");
    assert(adminDashData.dashboard?.patients !== undefined, `Patients: ${adminDashData.dashboard?.patients}`);
    assert(adminDashData.dashboard?.hospitals !== undefined, `Hospitals: ${adminDashData.dashboard?.hospitals}`);
    assert(adminDashData.dashboard?.emergencies !== undefined, `Emergencies: ${adminDashData.dashboard?.emergencies}`);

    // 2. Doctor review
    const doctorsReviewRes = await fetch(`${BASE_URL}/admin/doctors?status=VERIFIED`, {
      headers: authHeader("systemAdmin"),
    });
    const doctorsReviewData = await doctorsReviewRes.json();
    assert(doctorsReviewRes.status === 200, "System Admin retrieves doctors for review");
    assert(Array.isArray(doctorsReviewData.doctors), `Found ${doctorsReviewData.doctors?.length} verified doctors`);

    // 3. Hospital review
    const hospReviewRes = await fetch(`${BASE_URL}/admin/hospitals?status=VERIFIED`, {
      headers: authHeader("systemAdmin"),
    });
    const hospReviewData = await hospReviewRes.json();
    assert(hospReviewRes.status === 200, "System Admin retrieves hospitals for review");
    assert(Array.isArray(hospReviewData.hospitals), `Found ${hospReviewData.hospitals?.length} verified hospitals`);

    // 4. Audit logs
    const auditLogsRes = await fetch(`${BASE_URL}/admin/audit-logs`, {
      headers: authHeader("systemAdmin"),
    });
    const auditLogsData = await auditLogsRes.json();
    assert(auditLogsRes.status === 200, "System Admin can view system audit logs");
    assert(Array.isArray(auditLogsData.logs || auditLogsData.auditLogs || auditLogsData.data), "Audit logs formatted as list");
  } catch (err) {
    assert(false, `Journey 6 error: ${err.message}`);
  }

  // ---------------------------------------------------------------------------
  // 10. SUMMARY
  // ---------------------------------------------------------------------------
  console.log("\n================================================================================");
  console.log(`PHASE 5 AUDIT RESULTS: ${passedAssertions} PASSED | ${failedAssertions} FAILED`);
  console.log("================================================================================");

  if (failedAssertions > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runAudit()
  .catch((err) => {
    console.error("Fatal suite crash:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
