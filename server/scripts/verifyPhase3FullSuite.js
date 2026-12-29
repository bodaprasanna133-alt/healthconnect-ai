require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });
const jwt = require("jsonwebtoken");
const { prisma } = require("../config/prisma");

const JWT_SECRET = process.env.JWT_SECRET || "healthconnect_super_secret_change_this";
const BASE_URL = "http://localhost:5000";

let passedCount = 0;
let failedCount = 0;

function assert(condition, testName) {
  if (condition) {
    console.log(`  ✅ [PASS] ${testName}`);
    passedCount++;
  } else {
    console.error(`  ❌ [FAIL] ${testName}`);
    failedCount++;
  }
}

async function runFullVerification() {
  console.log("===============================================================");
  console.log("HEALTHCONNECT AI — PHASE 3 FULL VERIFICATION SUITE");
  console.log("Hospital Discovery, Treatment Cost Comparison & Healthcare Schemes");
  console.log("===============================================================\n");

  // 0. Setup authentication for patient and doctor
  const patient = await prisma.user.findFirst({
    where: { role: "PATIENT" },
    include: { patientProfile: true },
  });

  const doctor = await prisma.user.findFirst({
    where: { role: "DOCTOR" },
    include: { doctorProfile: true },
  });

  if (!patient || !doctor) {
    throw new Error("Patient or Doctor user missing from database seed.");
  }

  const patientToken = jwt.sign(
    { userId: patient.id, role: patient.role, email: patient.email },
    JWT_SECRET,
    { expiresIn: "1h" }
  );

  const authHeaders = {
    Authorization: `Bearer ${patientToken}`,
    "Content-Type": "application/json",
  };

  // -------------------------------------------------------------------------
  // SECTION 1: Hospital Discovery & Search Tests
  // -------------------------------------------------------------------------
  console.log("--- 1. Hospital Discovery & Search Verification ---");

  // 1.1 Default hospital list
  const resAllHospitals = await fetch(`${BASE_URL}/api/hospitals`);
  const dataAllHospitals = await resAllHospitals.json();
  assert(resAllHospitals.status === 200, "GET /api/hospitals returns HTTP 200");
  assert(dataAllHospitals.success === true, "Response reports success: true");
  assert(dataAllHospitals.count >= 3, `Discovered ${dataAllHospitals.count} verified hospitals (>= 3)`);
  assert(Array.isArray(dataAllHospitals.filters?.availableCities), "Returns availableCities filter options");
  assert(Array.isArray(dataAllHospitals.filters?.availableSpecialties), "Returns availableSpecialties filter options");
  assert(typeof dataAllHospitals.note === "string" && dataAllHospitals.note.includes("Prototype"), "Transparently includes prototype disclaimer note");

  const sampleHospital = dataAllHospitals.hospitals[0];
  assert(Boolean(sampleHospital.name && sampleHospital.city && sampleHospital.phone), "Hospital contains name, city, and contact telephone");
  assert(sampleHospital.isDemoListing === true, "Hospital record explicitly flags isDemoListing: true");
  assert(Array.isArray(sampleHospital.specialties) && sampleHospital.specialties.length > 0, "Hospital includes clinical specialties array");

  // 1.2 Filter by city
  const resCity = await fetch(`${BASE_URL}/api/hospitals?city=Hyderabad`);
  const dataCity = await resCity.json();
  assert(resCity.status === 200, "Filter by city=Hyderabad returns HTTP 200");
  assert(dataCity.hospitals.every((h) => h.city.toLowerCase().includes("hyderabad")), "All filtered hospitals belong to requested city");

  // 1.3 Filter by specialty (Cardiology)
  const resSpec = await fetch(`${BASE_URL}/api/hospitals?specialty=Cardiology`);
  const dataSpec = await resSpec.json();
  assert(resSpec.status === 200, "Filter by specialty=Cardiology returns HTTP 200");
  assert(dataSpec.count >= 2, `Hospitals with Cardiology: ${dataSpec.count} (>= 2)`);
  assert(dataSpec.hospitals.every((h) => h.specialties.includes("Cardiology")), "Returned hospitals all offer Cardiology");

  // 1.4 Filter by treatment name (Knee)
  const resTreat = await fetch(`${BASE_URL}/api/hospitals?treatment=Knee`);
  const dataTreat = await resTreat.json();
  assert(resTreat.status === 200, "Filter by treatment=Knee returns HTTP 200");
  assert(dataTreat.count >= 2, `Hospitals offering Knee treatment: ${dataTreat.count} (>= 2)`);

  // 1.5 Filter by emergency only
  const resEmerg = await fetch(`${BASE_URL}/api/hospitals?emergencyOnly=true`);
  const dataEmerg = await resEmerg.json();
  assert(resEmerg.status === 200, "Filter by emergencyOnly=true returns HTTP 200");
  assert(dataEmerg.hospitals.every((h) => h.emergencyAvailable === true), "All returned hospitals have emergency services available");

  // 1.6 Search keyword
  const resSearch = await fetch(`${BASE_URL}/api/hospitals?search=Banjara`);
  const dataSearch = await resSearch.json();
  assert(resSearch.status === 200, "Search by keyword 'Banjara' returns HTTP 200");
  assert(dataSearch.count >= 1 && dataSearch.hospitals[0].name.includes("Care"), "Found Care Hospital located in Banjara Hills");

  // 1.7 Empty results handling
  const resEmpty = await fetch(`${BASE_URL}/api/hospitals?city=NonExistentMetropolis`);
  const dataEmpty = await resEmpty.json();
  assert(resEmpty.status === 200, "Empty search query returns HTTP 200");
  assert(dataEmpty.count === 0 && Array.isArray(dataEmpty.hospitals), "Empty search returns count: 0 and empty array");

  // 1.8 Input validation: length limits
  const longQuery = "X".repeat(120);
  const resBadInput = await fetch(`${BASE_URL}/api/hospitals?search=${longQuery}`);
  assert(resBadInput.status === 400, "Overly long search parameter (>100 chars) returns HTTP 400 Bad Request");

  // 1.9 Hospital Details endpoint
  const resDetail = await fetch(`${BASE_URL}/api/hospitals/${sampleHospital.id}`);
  const dataDetail = await resDetail.json();
  assert(resDetail.status === 200, `GET /api/hospitals/${sampleHospital.id} returns HTTP 200`);
  assert(dataDetail.hospital?.id === sampleHospital.id, "Hospital details ID matches request");
  assert(Array.isArray(dataDetail.hospital?.treatments) && dataDetail.hospital.treatments.length > 0, "Hospital details include available treatments array");
  assert(Array.isArray(dataDetail.hospital?.hospitalSchemes) && dataDetail.hospital.hospitalSchemes.length > 0, "Hospital details include empanelled schemes array");
  assert(dataDetail.hospital?.isDemoListing === true, "Hospital details explicitly flag demonstration record");

  // 1.10 Non-existent hospital ID
  const resNotFound = await fetch(`${BASE_URL}/api/hospitals/cuid_non_existent_123456789`);
  assert(resNotFound.status === 404, "Non-existent hospital ID returns HTTP 404 Not Found");

  // -------------------------------------------------------------------------
  // SECTION 2: Treatment & Surgery Cost Comparison Tests
  // -------------------------------------------------------------------------
  console.log("\n--- 2. Treatment & Surgery Cost Comparison Verification ---");

  // 2.1 Fetch treatments cost comparison
  const resCosts = await fetch(`${BASE_URL}/api/costs/treatments`, { headers: authHeaders });
  const dataCosts = await resCosts.json();
  assert(resCosts.status === 200, "GET /api/costs/treatments (authenticated) returns HTTP 200");
  assert(dataCosts.success === true, "Response reports success: true");
  assert(dataCosts.count >= 10, `Loaded ${dataCosts.count} treatment cost records across hospitals`);
  assert(Array.isArray(dataCosts.availableProcedures) && dataCosts.availableProcedures.length >= 6, "Returns availableProcedures for fast selector");
  assert(dataCosts.currency === "INR", "Explicitly declares currency as INR");
  assert(typeof dataCosts.note === "string" && dataCosts.note.includes("Demonstration Data"), "Includes transparent demonstration estimate disclaimer");

  // 2.2 Compare specific procedure across multiple hospitals
  const resKneeComp = await fetch(`${BASE_URL}/api/costs/treatments?procedure=Total+Knee`, { headers: authHeaders });
  const dataKneeComp = await resKneeComp.json();
  assert(resKneeComp.status === 200, "GET /api/costs/treatments?procedure=Total+Knee returns HTTP 200");
  assert(dataKneeComp.count >= 2, `Total Knee Replacement offered across ${dataKneeComp.count} hospitals (>= 2)`);

  const hospitalNames = dataKneeComp.treatments.map((t) => t.hospital.name);
  console.log("   Hospitals comparing Knee Replacement:", hospitalNames);
  assert(hospitalNames.length >= 2, "Allows side-by-side comparison across distinct hospitals");

  dataKneeComp.treatments.forEach((t) => {
    assert(
      t.minCost !== null && t.maxCost !== null && t.minCost <= t.maxCost,
      `${t.hospital.name}: Min cost (₹${t.minCost}) <= Max cost (₹${t.maxCost})`
    );
    assert(t.currency === "INR" && t.currencySymbol === "₹", `${t.hospital.name}: Uses INR (₹)`);
    assert(t.priceSource.includes("Demo Data"), `${t.hospital.name}: Declares source as demo data`);
    assert(Boolean(t.lastUpdated), `${t.hospital.name}: Discloses last-updated timestamp`);
    assert(t.isDemoEstimate === true, `${t.hospital.name}: Explicitly flags isDemoEstimate: true`);
  });

  // 2.3 Honest handling of missing / unpriced procedures
  const missingPriceTreat = dataCosts.treatments.find((t) => t.pricingStatus === "NOT_DISCLOSED");
  assert(Boolean(missingPriceTreat), "Contains at least 1 procedure with undisclosed/null pricing to test honest handling");
  if (missingPriceTreat) {
    assert(missingPriceTreat.minCost === null && missingPriceTreat.maxCost === null, "Undisclosed procedure does NOT invent fake price numbers");
    assert(missingPriceTreat.pricingNote.includes("Price not published"), "Includes honest explanatory note for unlisted procedure");
    console.log(`   Honest missing price test passed for: "${missingPriceTreat.name}" at ${missingPriceTreat.hospital.name}`);
  }

  // 2.4 Partial estimate handling (only max cost published)
  const partialTreat = dataCosts.treatments.find((t) => t.pricingStatus === "PARTIAL_ESTIMATE");
  assert(Boolean(partialTreat), "Contains at least 1 procedure with partial estimate (single bound)");
  if (partialTreat) {
    assert(partialTreat.pricingNote.includes("Estimated ceiling"), "Includes honest explanatory note for partial estimate");
    console.log(`   Partial estimate test passed for: "${partialTreat.name}" at ${partialTreat.hospital.name}`);
  }

  // 2.5 Validation: Reject invalid long search parameter
  const resBadCost = await fetch(`${BASE_URL}/api/costs/treatments?search=${longQuery}`, { headers: authHeaders });
  assert(resBadCost.status === 400, "Cost comparison rejects search query > 100 chars with HTTP 400");

  // -------------------------------------------------------------------------
  // SECTION 3: Government Healthcare Schemes Tests
  // -------------------------------------------------------------------------
  console.log("\n--- 3. Government Healthcare Schemes Verification ---");

  const resSchemes = await fetch(`${BASE_URL}/api/costs/schemes`, { headers: authHeaders });
  const dataSchemes = await resSchemes.json();
  assert(resSchemes.status === 200, "GET /api/costs/schemes returns HTTP 200");
  assert(dataSchemes.success === true, "Response reports success: true");
  assert(dataSchemes.count >= 6, `Found ${dataSchemes.count} hospital-scheme relationships`);
  assert(
    dataSchemes.supportedSchemeCodes.includes("PMJAY") &&
      dataSchemes.supportedSchemeCodes.includes("AAROGYASRI") &&
      dataSchemes.supportedSchemeCodes.includes("CGHS") &&
      dataSchemes.supportedSchemeCodes.includes("ESIC"),
    "Supported scheme codes include PM-JAY, Aarogyasri, CGHS, and ESIC"
  );
  assert(
    dataSchemes.note.includes("does not promise individual eligibility") ||
      dataSchemes.note.includes("Demonstration"),
    "Transparently states that hospital listings do not guarantee patient eligibility or reimbursement"
  );

  // Check verified details for each scheme code
  const pmjayEntry = dataSchemes.schemes.find((s) => s.scheme.code === "PMJAY");
  assert(Boolean(pmjayEntry), "PM-JAY scheme entry present");
  assert(
    pmjayEntry.scheme.verifiedDetails?.annualCoverageLimit.includes("5,00,000"),
    "PM-JAY reports verified ₹5,00,000 coverage limit"
  );
  assert(
    Array.isArray(pmjayEntry.scheme.verifiedDetails?.requiredDocuments) &&
      pmjayEntry.scheme.verifiedDetails.requiredDocuments.length >= 3,
    "PM-JAY includes required documents list (Aadhaar, Golden card, Ration card)"
  );

  const aarogyasriEntry = dataSchemes.schemes.find((s) => s.scheme.code === "AAROGYASRI");
  assert(Boolean(aarogyasriEntry), "Aarogyasri scheme entry present");
  assert(
    aarogyasriEntry.scheme.verifiedDetails?.eligibilityCriteria.includes("BPL"),
    "Aarogyasri verifies BPL White Ration Card criteria"
  );

  const cghsEntry = dataSchemes.schemes.find((s) => s.scheme.code === "CGHS");
  assert(Boolean(cghsEntry), "CGHS scheme entry present");
  assert(
    cghsEntry.scheme.verifiedDetails?.officialName.includes("Central Government"),
    "CGHS verifies Central Government official authority"
  );

  const esicEntry = dataSchemes.schemes.find((s) => s.scheme.code === "ESIC");
  assert(Boolean(esicEntry), "ESIC scheme entry present");
  assert(
    esicEntry.scheme.verifiedDetails?.eligibilityCriteria.includes("21,000"),
    "ESIC verifies ₹21,000 monthly wage ceiling eligibility"
  );

  // Filter schemes by scheme code
  const resPmjayOnly = await fetch(`${BASE_URL}/api/costs/schemes?scheme=PMJAY`, { headers: authHeaders });
  const dataPmjayOnly = await resPmjayOnly.json();
  assert(resPmjayOnly.status === 200, "Filter by scheme=PMJAY returns HTTP 200");
  assert(dataPmjayOnly.schemes.every((s) => s.scheme.code === "PMJAY"), "All returned entries belong to PM-JAY");

  // -------------------------------------------------------------------------
  // SECTION 4: Appointment Workflow & Regression Tests
  // -------------------------------------------------------------------------
  console.log("\n--- 4. Appointment Workflow & Patient Navigation Regression ---");

  // Book an appointment initiated from treatment discovery pathway
  const futureDate = new Date(Date.now() + 48 * 3600 * 1000); // 2 days from now
  const apptPayload = {
    doctorId: doctor.doctorProfile.id,
    appointmentAt: futureDate.toISOString(),
    reason: `Consultation for Total Knee Replacement (Unilateral) at ${sampleHospital.name}`,
  };

  const resBook = await fetch(`${BASE_URL}/api/appointments`, {
    method: "POST",
    headers: authHeaders,
    body: JSON.stringify(apptPayload),
  });
  const dataBook = await resBook.json();
  assert(resBook.status === 201 || resBook.status === 200, "Patient can submit appointment booking from hospital pathway (HTTP 200/201)");
  assert(dataBook.success === true, "Appointment booked successfully");

  const createdApptId = dataBook.appointment?.id || dataBook.data?.id;

  // Retrieve patient appointments list to verify
  const resApptList = await fetch(`${BASE_URL}/api/appointments/my`, { headers: authHeaders });
  const dataApptList = await resApptList.json();
  const foundAppt = (dataApptList.appointments || dataApptList.data || []).find((a) => a.id === createdApptId);
  assert(Boolean(foundAppt), "Booked appointment appears in patient's appointment list");
  assert(
    foundAppt?.reason?.includes("Knee Replacement"),
    "Booked appointment preserves procedure consultation reason"
  );

  // Clean up test appointment
  if (createdApptId) {
    await prisma.appointment.delete({ where: { id: createdApptId } });
  }

  // -------------------------------------------------------------------------
  // SUMMARY
  // -------------------------------------------------------------------------
  console.log("\n===============================================================");
  console.log(`VERIFICATION SUMMARY: ${passedCount} PASSED, ${failedCount} FAILED`);
  console.log("===============================================================");

  await prisma.$disconnect();

  if (failedCount > 0) {
    process.exit(1);
  }
}

runFullVerification().catch((err) => {
  console.error("Full suite execution failed:", err);
  process.exit(1);
});
