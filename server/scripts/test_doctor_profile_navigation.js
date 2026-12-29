/**
 * HealthConnect AI — Patient Doctor Profile Navigation & Integration Tests
 * Verifies:
 *   - Unauthenticated access to /api/doctors and /api/doctors/:id is rejected (401)
 *   - Doctor directory lists verified doctors with real database IDs
 *   - Every doctor's /api/doctors/:id returns distinct matching database profile details
 *   - Invalid/non-existent doctor ID returns 404 gracefully
 *   - Booking an appointment with a doctorId associates the authenticated patient & exact doctorId
 *   - Frontend routing, clickable cards, DoctorProfile fields, and Book Appointment links exist
 */

require("dotenv").config({ path: require("path").resolve(__dirname, "../../.env") });
const fs = require("fs");
const path = require("path");
const jwt = require("jsonwebtoken");
const { prisma } = require("../config/prisma");

const BASE_URL = "http://localhost:5000/api";
const JWT_SECRET = process.env.JWT_SECRET || "healthconnect_super_secret_change_this";

let passed = 0;
let failed = 0;
let tempUserId = null;

function assert(condition, label, details = "") {
  if (condition) {
    passed++;
    console.log(`  [PASS] ${label}`);
  } else {
    failed++;
    console.error(`  [FAIL] ${label}${details ? ` -> ${details}` : ""}`);
  }
}

function makeToken(user) {
  return jwt.sign(
    { userId: user.id, role: user.role, email: user.email },
    JWT_SECRET,
    { expiresIn: "1h" }
  );
}

async function runTests() {
  console.log("=================================================================");
  console.log("HEALTHCONNECT AI — DOCTOR PROFILE NAVIGATION TEST SUITE");
  console.log("=================================================================");

  try {
    // Create temporary isolated patient for auth + booking check
    const tempPatient = await prisma.user.create({
      data: {
        name: "DocProfile Test Patient",
        email: `docprofile.test.${Date.now()}@test.local`,
        passwordHash: "not-used",
        role: "PATIENT",
        patientProfile: {
          create: { gender: "MALE" },
        },
      },
      include: { patientProfile: true },
    });
    tempUserId = tempPatient.id;
    const patientToken = makeToken(tempPatient);

    // 1. Unauthorized access checks
    const unauthListRes = await fetch(`${BASE_URL}/doctors`);
    assert(unauthListRes.status === 401, "Unauthenticated GET /api/doctors rejected with 401");

    const unauthDetailRes = await fetch(`${BASE_URL}/doctors/some-id`);
    assert(unauthDetailRes.status === 401, "Unauthenticated GET /api/doctors/:id rejected with 401");

    // 2. Fetch doctors list
    const listRes = await fetch(`${BASE_URL}/doctors`, {
      headers: { Authorization: `Bearer ${patientToken}` },
    });
    const listJson = await listRes.json();
    assert(
      listRes.status === 200 && listJson.success === true && Array.isArray(listJson.doctors) && listJson.doctors.length >= 2,
      `GET /api/doctors returns ${listJson.doctors?.length || 0} verified doctors`
    );

    const doctors = listJson.doctors || [];

    // 3. Verify every doctor card resolves to its exact DB profile
    const fetchedProfiles = [];
    for (const doc of doctors) {
      const res = await fetch(`${BASE_URL}/doctors/${encodeURIComponent(doc.id)}`, {
        headers: { Authorization: `Bearer ${patientToken}` },
      });
      const json = await res.json();
      assert(
        res.status === 200 &&
          json.success === true &&
          json.doctor?.id === doc.id &&
          json.doctor?.user?.name === doc.user?.name &&
          json.doctor?.specialization === doc.specialization &&
          Array.isArray(json.doctor?.affiliatedHospitals),
        `GET /api/doctors/${doc.id} returns matching profile for ${doc.user?.name}`
      );
      if (json.doctor) fetchedProfiles.push(json.doctor);
    }

    // 4. Verify different doctors display distinct DB records
    if (fetchedProfiles.length >= 2) {
      const [firstDoc, secondDoc] = fetchedProfiles;
      assert(
        firstDoc.id !== secondDoc.id &&
          (firstDoc.user?.name !== secondDoc.user?.name ||
            firstDoc.specialization !== secondDoc.specialization),
        `Different doctors return distinct records (${firstDoc.user?.name} vs ${secondDoc.user?.name})`
      );
    }

    // 5. Verify invalid/unavailable doctor ID returns 404
    const invalidRes = await fetch(`${BASE_URL}/doctors/invalid-doctor-id-9999`, {
      headers: { Authorization: `Bearer ${patientToken}` },
    });
    const invalidJson = await invalidRes.json();
    assert(
      invalidRes.status === 404 && invalidJson.success === false,
      "Invalid/unavailable doctor ID returns 404 Not Found"
    );

    // 6. Appointment booking preserves authenticated patient and exact doctorId
    const targetDoctor =
      fetchedProfiles.find((d) => /rahul sharma/i.test(d.user?.name || "")) ||
      fetchedProfiles[0];
    const futureDate = new Date(Date.now() + 10 * 86400000).toISOString();
    const bookRes = await fetch(`${BASE_URL}/appointments`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${patientToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        doctorId: targetDoctor.id,
        appointmentAt: futureDate,
        reason: "Cardiology consultation from doctor profile test",
      }),
    });
    const bookJson = await bookRes.json();
    assert(
      bookRes.status === 201 &&
        bookJson.success === true &&
        bookJson.appointment?.doctorId === targetDoctor.id &&
        bookJson.appointment?.patientId === tempPatient.patientProfile.id,
      `Appointment booked with exact doctorId (${targetDoctor.id}) and authenticated patient`
    );

    // 7. Frontend routing, clickable cards, and DoctorProfile UI checks
    const appRoutes = fs.readFileSync(
      path.join(__dirname, "../../client/src/routes/AppRoutes.jsx"),
      "utf8"
    );
    const directoryJsx = fs.readFileSync(
      path.join(__dirname, "../../client/src/components/pages/patient/DoctorDirectory.jsx"),
      "utf8"
    );
    const profileJsx = fs.readFileSync(
      path.join(__dirname, "../../client/src/components/pages/patient/DoctorProfile.jsx"),
      "utf8"
    );
    const profileCss = fs.readFileSync(
      path.join(__dirname, "../../client/src/components/pages/patient/DoctorProfile.css"),
      "utf8"
    );

    assert(
      appRoutes.includes('path="/doctors/:doctorId"') &&
        appRoutes.includes("<DoctorProfile />"),
      "AppRoutes registers /doctors/:doctorId route for DoctorProfile"
    );
    assert(
      directoryJsx.includes("navigate(profilePath)") &&
        directoryJsx.includes("`/doctors/${encodeURIComponent(doctor.id)}`"),
      "DoctorDirectory cards navigate to /doctors/:doctorId using database doctor.id"
    );
    assert(
      profileJsx.includes("Back to Doctors") &&
        profileJsx.includes("Book Appointment") &&
        profileJsx.includes("Hospital Affiliation") &&
        profileJsx.includes("Verification") &&
        profileJsx.includes("Available Appointment Slots") &&
        profileJsx.includes("Not available") &&
        profileJsx.includes("/appointments/new?doctorId="),
      "DoctorProfile renders required fields, Not available fallbacks, Back to Doctors, and Book Appointment workflow"
    );
    assert(
      profileCss.includes("overflow-x: hidden") &&
        profileCss.includes("@media (max-width: 640px)"),
      "DoctorProfile.css includes responsive mobile layout and overflow protection"
    );

    console.log("\n=================================================================");
    console.log(`DOCTOR PROFILE NAVIGATION TESTS COMPLETE: ${passed} Passed, ${failed} Failed`);
    console.log("=================================================================");
    if (failed > 0) process.exitCode = 1;
  } catch (err) {
    console.error("Test suite error:", err);
    process.exitCode = 1;
  } finally {
    if (tempUserId) {
      try {
        await prisma.user.delete({ where: { id: tempUserId } });
      } catch {}
    }
    await prisma.$disconnect();
  }
}

runTests();
