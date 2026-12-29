/**
 * verifyPhase4FullSuite.js
 * Comprehensive Automated Verification Suite for Phase 4:
 * Emergency Response, Hospital Admin & Ambulance Tracking
 */

const { prisma } = require("../config/prisma");

const BASE_URL = "http://127.0.0.1:5000/api";

const credentials = {
  patient: { email: "ramesh.patel@example.com", password: "Password123!" },
  apolloAdmin: { email: "apollo.admin@healthconnect.ai", password: "Password@123" },
  careAdmin: { email: "care.admin@healthconnect.ai", password: "Password@123" },
  apolloDriver: { email: "ramesh.driver@healthconnect.ai", password: "Password@123" },
  careDriver: { email: "suresh.driver@healthconnect.ai", password: "Password@123" },
};

let tokens = {};
let createdEmergencyId = null;
let assignedTripId = null;
let apolloAmbulanceId = null;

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

async function loginUser(roleKey, { email, password }) {
  try {
    const res = await fetch(`${BASE_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (res.ok && data?.token) {
      tokens[roleKey] = data.token;
      console.log(`  ✓ Logged in as ${roleKey} (${email})`);
      return data.token;
    } else {
      console.error(`  ✗ Failed to log in as ${roleKey}:`, data?.message);
    }
  } catch (err) {
    console.error(`  ✗ Error logging in as ${roleKey}:`, err.message);
  }
  return null;
}

function authHeaders(roleKey) {
  return {
    Authorization: `Bearer ${tokens[roleKey]}`,
    "Content-Type": "application/json",
  };
}

async function runPhase4Verification() {
  console.log("===============================================================");
  console.log("HEALTHCONNECT AI — PHASE 4 COMPLETE END-TO-END VERIFICATION");
  console.log("===============================================================\n");

  // Step 0: Ensure test ambulance is in AVAILABLE state
  await prisma.ambulanceTrip.updateMany({
    where: {
      ambulance: { vehicleNo: "TS09EA1024" },
      status: { notIn: ["COMPLETED", "CANCELLED"] },
    },
    data: { status: "COMPLETED", completedAt: new Date() },
  });
  await prisma.ambulance.updateMany({
    where: { vehicleNo: "TS09EA1024" },
    data: { status: "AVAILABLE" },
  });

  // Step 1: Authentication for all test personas
  console.log("STEP 1: Authenticating All Personas...");
  for (const [key, creds] of Object.entries(credentials)) {
    await loginUser(key, creds);
  }

  assert(!!tokens.patient, "Patient token acquired");
  assert(!!tokens.apolloAdmin, "Apollo Hospital Admin token acquired");
  assert(!!tokens.careAdmin, "Care Hospital Admin token acquired");
  assert(!!tokens.apolloDriver, "Apollo Ambulance Driver token acquired");
  assert(!!tokens.careDriver, "Care Ambulance Driver token acquired");

  // Step 2: Hospital Fleet Overview & Role Restrictions
  console.log("\nSTEP 2: Hospital Fleet & RBAC Verification...");

  try {
    const apolloFleetRes = await fetch(`${BASE_URL}/ambulances/hospital`, {
      headers: authHeaders("apolloAdmin"),
    });
    const apolloFleet = await apolloFleetRes.json();
    assert(apolloFleetRes.status === 200, "Apollo Admin gets 200 OK for hospital fleet");
    assert(Array.isArray(apolloFleet.ambulances), "Apollo fleet returns array of ambulances");
    assert(apolloFleet.ambulances.length >= 1, "Apollo has registered ambulances");

    const firstApolloAmb = apolloFleet.ambulances.find(a => a.vehicleNo === "TS09EA1024") || apolloFleet.ambulances[0];
    apolloAmbulanceId = firstApolloAmb.id;
    console.log(`    Selected Apollo ambulance: ${firstApolloAmb.vehicleNo} (${firstApolloAmb.ambulanceType}) ID: ${apolloAmbulanceId}`);
  } catch (err) {
    assert(false, `Apollo fleet fetch failed: ${err.message}`);
  }

  try {
    const careFleetRes = await fetch(`${BASE_URL}/ambulances/hospital`, {
      headers: authHeaders("careAdmin"),
    });
    const careFleet = await careFleetRes.json();
    assert(careFleetRes.status === 200, "Care Admin gets 200 OK for hospital fleet");
    const careVehicles = careFleet.ambulances.map(a => a.vehicleNo);
    assert(!careVehicles.includes("TS09EA1024"), "Care fleet does NOT include Apollo vehicle TS09EA1024 (Hospital Isolation)");
  } catch (err) {
    assert(false, `Care fleet fetch failed: ${err.message}`);
  }

  try {
    const patBlockRes = await fetch(`${BASE_URL}/ambulances/hospital`, {
      headers: authHeaders("patient"),
    });
    assert(patBlockRes.status === 403, "Patient access to /ambulances/hospital correctly blocked with 403 Forbidden");
  } catch (err) {
    assert(false, `Patient block check failed: ${err.message}`);
  }

  // Step 3: Patient Emergency Creation
  console.log("\nSTEP 3: Patient Emergency Creation & Triage...");

  try {
    const emPayload = {
      emergencyType: "Cardiac / Severe Chest Pain",
      symptoms: "Patient experiencing radiating chest pain and diaphoresis",
      priority: "HIGH",
      contactPhone: "+91 98765 43210",
      latitude: 17.4320,
      longitude: 78.4180,
    };

    const emRes = await fetch(`${BASE_URL}/emergencies`, {
      method: "POST",
      headers: authHeaders("patient"),
      body: JSON.stringify(emPayload),
    });
    const emData = await emRes.json();
    assert(emRes.status === 201 || emRes.status === 200, "Emergency request created successfully");
    const emergency = emData.emergency || emData.request || emData.data || emData;
    createdEmergencyId = emergency.id;
    assert(emergency.status === "REQUESTED", "New emergency has initial status 'REQUESTED'");
    assert(emergency.priority === "HIGH", "New emergency has priority 'HIGH'");
    console.log(`    Created Emergency ID: ${createdEmergencyId}`);
  } catch (err) {
    assert(false, `Emergency creation failed: ${err.message}`);
  }

  // Step 4: Hospital Admin Triage (Queue View, Accept, Isolation)
  console.log("\nSTEP 4: Hospital Admin Triage Queue & Acceptance...");

  try {
    const apolloQueueRes = await fetch(`${BASE_URL}/emergencies/hospital`, {
      headers: authHeaders("apolloAdmin"),
    });
    const apolloQueue = await apolloQueueRes.json();
    assert(apolloQueueRes.status === 200, "Apollo Admin retrieves hospital triage queue");
    const foundInApolloQueue = (apolloQueue.emergencies || []).some(e => e.id === createdEmergencyId);
    assert(foundInApolloQueue, "Incoming unassigned emergency appears in Apollo triage queue");
  } catch (err) {
    assert(false, `Apollo triage queue fetch failed: ${err.message}`);
  }

  try {
    // Apollo Admin accepts the emergency
    const acceptRes = await fetch(`${BASE_URL}/emergencies/${createdEmergencyId}/accept`, {
      method: "PATCH",
      headers: authHeaders("apolloAdmin"),
    });
    const acceptData = await acceptRes.json();
    assert(acceptRes.status === 200, "Apollo Admin accepted emergency request");
    assert(acceptData.emergency.status === "HOSPITAL_ASSIGNED", "Status updated to 'HOSPITAL_ASSIGNED'");
    assert(!!acceptData.emergency.hospitalId, "Emergency is now linked to Apollo Hospital");
  } catch (err) {
    assert(false, `Accept emergency failed: ${err.message}`);
  }

  // Step 5: Ambulance Assignment & Unauthorized Assignment Prevention
  console.log("\nSTEP 5: Ambulance Assignment & Fleet Isolation...");

  try {
    // Care Admin tries to assign Care's ambulance to Apollo's accepted emergency
    const careAmbulanceRes = await fetch(`${BASE_URL}/ambulances/hospital`, {
      headers: authHeaders("careAdmin"),
    });
    const careFleet = await careAmbulanceRes.json();
    const careAmbId = careFleet.ambulances[0]?.id;

    const crossAssignRes = await fetch(
      `${BASE_URL}/emergencies/${createdEmergencyId}/assign-ambulance`,
      {
        method: "POST",
        headers: authHeaders("careAdmin"),
        body: JSON.stringify({ ambulanceId: careAmbId }),
      }
    );
    assert(
      crossAssignRes.status === 403 || crossAssignRes.status === 400,
      `Cross-hospital assignment blocked with ${crossAssignRes.status} (Security RBAC enforced)`
    );

    // Apollo Admin assigns Apollo's ambulance
    const assignRes = await fetch(
      `${BASE_URL}/emergencies/${createdEmergencyId}/assign-ambulance`,
      {
        method: "POST",
        headers: authHeaders("apolloAdmin"),
        body: JSON.stringify({ ambulanceId: apolloAmbulanceId }),
      }
    );
    const assignData = await assignRes.json();
    assert(assignRes.status === 201, "Apollo Admin assigned ambulance to emergency successfully");
    const trip = assignData.trip;
    assignedTripId = trip.id;
    assert(trip.status === "ASSIGNED", "Created AmbulanceTrip status is 'ASSIGNED'");
    assert(trip.ambulanceId === apolloAmbulanceId, "Assigned trip matches Apollo ambulance");
    console.log(`    Dispatched Trip ID: ${assignedTripId}`);
  } catch (err) {
    assert(false, `Ambulance assignment failed: ${err.message}`);
  }

  // Double assignment prevention
  try {
    const doubleRes = await fetch(
      `${BASE_URL}/emergencies/${createdEmergencyId}/assign-ambulance`,
      {
        method: "POST",
        headers: authHeaders("apolloAdmin"),
        body: JSON.stringify({ ambulanceId: apolloAmbulanceId }),
      }
    );
    assert(
      doubleRes.status === 409 || doubleRes.status === 400,
      `Double ambulance assignment rejected with ${doubleRes.status} Conflict/Bad Request`
    );
  } catch (err) {
    assert(false, `Double assignment check failed: ${err.message}`);
  }

  // Step 6: Driver Workflow & Strict State Machine Verification
  console.log("\nSTEP 6: Paramedic Driver Workflow & State Machine Enforcement...");

  try {
    // Apollo Driver looks up active trip
    const driverTripRes = await fetch(`${BASE_URL}/ambulances/driver/active-trip`, {
      headers: authHeaders("apolloDriver"),
    });
    const driverTrip = await driverTripRes.json();
    assert(driverTripRes.status === 200, "Driver gets 200 OK for active trip lookup");
    assert(driverTrip.trip?.id === assignedTripId, "Driver active trip matches assigned trip ID");
  } catch (err) {
    assert(false, `Driver active trip fetch failed: ${err.message}`);
  }

  // Unauthorized driver attempt (Care driver trying to update Apollo trip)
  try {
    const unauthRes = await fetch(
      `${BASE_URL}/ambulances/trips/${assignedTripId}/status`,
      {
        method: "PATCH",
        headers: authHeaders("careDriver"),
        body: JSON.stringify({ status: "DISPATCHED" }),
      }
    );
    assert(unauthRes.status === 403, "Unassigned driver blocked with 403 Forbidden");
  } catch (err) {
    assert(false, `Unauthorized driver check failed: ${err.message}`);
  }

  // Invalid skip transition test (ASSIGNED -> COMPLETED is invalid!)
  try {
    const skipRes = await fetch(
      `${BASE_URL}/ambulances/trips/${assignedTripId}/status`,
      {
        method: "PATCH",
        headers: authHeaders("apolloDriver"),
        body: JSON.stringify({ status: "COMPLETED" }),
      }
    );
    assert(skipRes.status === 400, "Invalid skip transition (ASSIGNED -> COMPLETED) rejected with 400 Bad Request");
  } catch (err) {
    assert(false, `Skip transition check failed: ${err.message}`);
  }

  // Valid step-by-step state machine transitions
  const transitions = [
    { target: "DISPATCHED", label: "ASSIGNED -> DISPATCHED" },
    { target: "EN_ROUTE", label: "DISPATCHED -> EN_ROUTE" },
    { target: "ARRIVED", label: "EN_ROUTE -> ARRIVED" },
    { target: "PATIENT_PICKED_UP", label: "ARRIVED -> PATIENT_PICKED_UP" },
  ];

  for (const step of transitions) {
    try {
      const stepRes = await fetch(
        `${BASE_URL}/ambulances/trips/${assignedTripId}/status`,
        {
          method: "PATCH",
          headers: authHeaders("apolloDriver"),
          body: JSON.stringify({ status: step.target }),
        }
      );
      const stepData = await stepRes.json();
      assert(stepRes.status === 200, `State advanced: ${step.label} (Status: ${stepData.trip?.status})`);
    } catch (err) {
      assert(false, `Transition ${step.label} failed: ${err.message}`);
    }
  }

  // Step 7: Telemetry Location Transmission
  console.log("\nSTEP 7: Live GPS Telemetry Broadcast...");

  try {
    const locPayload = { latitude: 17.4350, longitude: 78.4210 };
    const locRes = await fetch(
      `${BASE_URL}/ambulances/trips/${assignedTripId}/location`,
      {
        method: "POST",
        headers: authHeaders("apolloDriver"),
        body: JSON.stringify(locPayload),
      }
    );
    const locData = await locRes.json();
    assert(locRes.status === 201 || locRes.status === 200, "Driver broadcasted GPS coordinates successfully");
    assert(Number(locData.location?.latitude) === 17.4350, "Recorded latitude matches 17.4350");
  } catch (err) {
    assert(false, `Location broadcast failed: ${err.message}`);
  }

  // Unauthorized location update check
  try {
    const unauthLocRes = await fetch(
      `${BASE_URL}/ambulances/trips/${assignedTripId}/location`,
      {
        method: "POST",
        headers: authHeaders("careDriver"),
        body: JSON.stringify({ latitude: 17.4350, longitude: 78.4210 }),
      }
    );
    assert(unauthLocRes.status === 403, "Unassigned driver location update rejected with 403 Forbidden");
  } catch (err) {
    assert(false, `Unauthorized location check failed: ${err.message}`);
  }

  // Step 8: Complete Trip & Free Fleet
  console.log("\nSTEP 8: Trip Completion & Fleet Release...");

  try {
    const completeRes = await fetch(
      `${BASE_URL}/ambulances/trips/${assignedTripId}/status`,
      {
        method: "PATCH",
        headers: authHeaders("apolloDriver"),
        body: JSON.stringify({ status: "COMPLETED" }),
      }
    );
    const completeData = await completeRes.json();
    assert(completeRes.status === 200, "Trip completed: PATIENT_PICKED_UP -> COMPLETED");
    assert(completeData.trip?.status === "COMPLETED", "Final trip status is COMPLETED");

    // Verify emergency request status is RESOLVED
    const emStatusRes = await fetch(
      `${BASE_URL}/emergencies/${createdEmergencyId}`,
      { headers: authHeaders("patient") }
    );
    const emStatusData = await emStatusRes.json();
    assert(emStatusData.emergency?.status === "RESOLVED", "Associated emergency request is marked RESOLVED");

    // Verify ambulance is released back to AVAILABLE
    const ambCheckRes = await fetch(
      `${BASE_URL}/ambulances/hospital`,
      { headers: authHeaders("apolloAdmin") }
    );
    const ambCheckData = await ambCheckRes.json();
    const freedAmb = (ambCheckData.ambulances || []).find(a => a.id === apolloAmbulanceId);
    assert(freedAmb?.status === "AVAILABLE", "Ambulance status successfully returned to 'AVAILABLE'");

    // Verifying terminal status check: trying to update a completed trip
    const terminalUpdateRes = await fetch(
      `${BASE_URL}/ambulances/trips/${assignedTripId}/status`,
      {
        method: "PATCH",
        headers: authHeaders("apolloDriver"),
        body: JSON.stringify({ status: "DISPATCHED" }),
      }
    );
    assert(terminalUpdateRes.status === 400, "Modifying completed trip rejected with 400 Bad Request");
  } catch (err) {
    assert(false, `Trip completion failed: ${err.message}`);
  }

  // Step 9: Cancellation Lifecycle & Security Checks
  console.log("\nSTEP 9: Patient Cancellation & Cross-Patient Security...");

  try {
    // Create new emergency to test cancellation
    const cancelEmRes = await fetch(
      `${BASE_URL}/emergencies`,
      {
        method: "POST",
        headers: authHeaders("patient"),
        body: JSON.stringify({
          emergencyType: "Other Critical Medical Emergency",
          symptoms: "Test cancellation request - non-emergency trial",
          priority: "LOW",
        }),
      }
    );
    const cancelEmData = await cancelEmRes.json();
    const emToCancel = cancelEmData.emergency || cancelEmData.request || cancelEmData.data || cancelEmData;

    // Patient cancels request
    const cancelRes = await fetch(
      `${BASE_URL}/emergencies/${emToCancel.id}/cancel`,
      {
        method: "PATCH",
        headers: authHeaders("patient"),
      }
    );
    const cancelData = await cancelRes.json();
    assert(cancelRes.status === 200, "Patient cancelled emergency request successfully");
    assert(cancelData.emergency?.status === "CANCELLED", "Emergency request status is 'CANCELLED'");

    // Trying to cancel again
    const reCancelRes = await fetch(
      `${BASE_URL}/emergencies/${emToCancel.id}/cancel`,
      {
        method: "PATCH",
        headers: authHeaders("patient"),
      }
    );
    assert(reCancelRes.status === 400, "Second cancellation rejected with 400 Bad Request");
  } catch (err) {
    assert(false, `Cancellation lifecycle test failed: ${err.message}`);
  }

  // Summary
  console.log("\n===============================================================");
  console.log(`PHASE 4 VERIFICATION RESULTS: ${passedAssertions} PASSED, ${failedAssertions} FAILED`);
  console.log("===============================================================");

  if (failedAssertions > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runPhase4Verification().catch(err => {
  console.error("FATAL ERROR in Phase 4 verification:", err);
  process.exit(1);
});
