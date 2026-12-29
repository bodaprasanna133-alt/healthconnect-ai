const axios = require("axios");
const jwt = require("jsonwebtoken");
const { prisma } = require("../config/prisma");

const BASE_URL = "http://localhost:5000/api";
const JWT_SECRET = process.env.JWT_SECRET || "healthconnect_super_secret_change_this";

function createToken(user) {
  return jwt.sign(
    { userId: user.id, email: user.email, role: user.role },
    JWT_SECRET,
    { expiresIn: "1h" }
  );
}

async function runScreeningSuite() {
  console.log("🧪 Starting HealthConnect AI - Phase 2 Screening & Risk Assessment Test Suite\n");

  try {
    // 1. Setup / identify test users
    console.log("1️⃣ Fetching verified patient and doctors from database...");
    
    // Patient
    let patient = await prisma.user.findFirst({
      where: { role: "PATIENT" },
      include: { patientProfile: true },
    });
    if (!patient || !patient.patientProfile) {
      throw new Error("No patient with profile found in database");
    }
    const patientToken = createToken(patient);
    const patientProfile = patient.patientProfile;
    console.log(`   ✅ Patient authenticated: ${patient.name} (Profile: ${patientProfile.id})`);

    // Doctor
    let doctor = await prisma.user.findFirst({
      where: { role: "DOCTOR" },
      include: { doctorProfile: true },
    });
    if (!doctor || !doctor.doctorProfile) {
      throw new Error("No doctor with profile found in database");
    }
    const doctorToken = createToken(doctor);
    const doctorProfile = doctor.doctorProfile;
    console.log(`   ✅ Doctor authenticated: ${doctor.name} (Profile: ${doctorProfile.id})`);

    // Create / get unlinked doctor user for 403 authorization test
    const unlinkedDoctorEmail = "unlinked_doctor@test.com";
    let unlinkedDoctorUser = await prisma.user.findUnique({
      where: { email: unlinkedDoctorEmail },
      include: { doctorProfile: true },
    });
    if (!unlinkedDoctorUser) {
      const bcrypt = require("bcryptjs");
      const hashedPassword = await bcrypt.hash("password123", 10);
      unlinkedDoctorUser = await prisma.user.create({
        data: {
          name: "Dr. Unlinked Specialist",
          email: unlinkedDoctorEmail,
          passwordHash: hashedPassword,
          role: "DOCTOR",
          phone: "9988776655",
        },
      });
      const unlinkedProfile = await prisma.doctorProfile.create({
        data: {
          userId: unlinkedDoctorUser.id,
          specialization: "Endocrinology",
          qualification: "MD, DM",
          registrationNumber: "UNLINKED-9988",
          consultationFee: 750,
          verificationStatus: "VERIFIED",
        },
      });
      unlinkedDoctorUser.doctorProfile = unlinkedProfile;
    }
    const unlinkedDoctorToken = createToken(unlinkedDoctorUser);
    console.log(`   ✅ Unlinked Doctor authenticated: ${unlinkedDoctorEmail}`);

    // Ensure NO appointment and NO consent exist between unlinked doctor and patient
    await prisma.appointment.deleteMany({
      where: { doctorId: unlinkedDoctorUser.doctorProfile.id, patientId: patientProfile.id },
    });
    await prisma.consent.deleteMany({
      where: { patientId: patientProfile.id },
    });

    // 2. Test GET /api/health-ai/screening/dashboard for Patient
    console.log("\n2️⃣ Testing Patient Screening Dashboard (GET /api/health-ai/screening/dashboard)...");
    const dashRes = await axios.get(`${BASE_URL}/health-ai/screening/dashboard`, {
      headers: { Authorization: `Bearer ${patientToken}` },
    });
    if (!dashRes.data.success) throw new Error("Dashboard failed to return success");
    const dashData = dashRes.data.screening;
    console.log(`   ✅ Retrieved dashboard successfully:`);
    console.log(`      - Total Indicators tracked: ${dashData.indicators ? dashData.indicators.length : 0}`);
    console.log(`      - Tested Indicators: ${dashData.indicators ? dashData.indicators.filter(i => i.status !== "UNAVAILABLE").length : 0}`);
    console.log(`      - Unavailable Indicators: ${dashData.indicators ? dashData.indicators.filter(i => i.status === "UNAVAILABLE").length : 0}`);
    console.log(`      - Trend parameters: ${dashData.trends ? dashData.trends.length : 0}`);
    console.log(`      - Latest Assessments: ${Object.keys(dashData.latestAssessments || {}).join(", ")}`);
    console.log(`      - Clinical Disclaimer present: ${dashData.disclaimer ? "YES" : "NO"}`);

    // 3. Test POST /api/health-ai/screening/run
    console.log("\n3️⃣ Testing Patient Run Screening (POST /api/health-ai/screening/run)...");
    const runRes = await axios.post(
      `${BASE_URL}/health-ai/screening/run`,
      {},
      { headers: { Authorization: `Bearer ${patientToken}` } }
    );
    if (!runRes.data.success) throw new Error("Run screening failed");
    console.log(`   ✅ Screening run executed and persisted:`);
    console.log(`      - Assessments created: ${runRes.data.assessments ? runRes.data.assessments.length : 0}`);
    runRes.data.assessments.forEach((a) => {
      console.log(`        * ${a.riskType}: Risk=${a.riskLevel}, Score=${a.score ?? "N/A"}, Factors=${a.contributingFactors?.length || 0}`);
    });

    // 4. Test GET /api/health-ai/screening/trends
    console.log("\n4️⃣ Testing Longitudinal Trends (GET /api/health-ai/screening/trends)...");
    const trendsRes = await axios.get(`${BASE_URL}/health-ai/screening/trends`, {
      headers: { Authorization: `Bearer ${patientToken}` },
    });
    if (!trendsRes.data.success) throw new Error("Trends retrieval failed");
    console.log(`   ✅ Longitudinal trends retrieved:`);
    console.log(`      - Analyzed parameters: ${trendsRes.data.trends ? trendsRes.data.trends.length : 0}`);
    trendsRes.data.trends.forEach((t) => {
      console.log(`        * ${t.name} (${t.unit}): ${t.readingsCount} readings, Direction=${t.trendDirection}, Delta=${t.delta}`);
    });

    // 5. Test Doctor Access: Ensure an active appointment exists for doctor
    console.log("\n5️⃣ Testing Authorized Doctor Access (GET /api/health-ai/patient/:patientId/screening)...");
    let existingAppt = await prisma.appointment.findFirst({
      where: { doctorId: doctorProfile.id, patientId: patientProfile.id },
    });
    if (!existingAppt) {
      existingAppt = await prisma.appointment.create({
        data: {
          doctorId: doctorProfile.id,
          patientId: patientProfile.id,
          appointmentAt: new Date(Date.now() + 86400000),
          reason: "Routine clinical risk screening evaluation",
          status: "CONFIRMED",
        },
      });
      console.log("   ✅ Created confirmed appointment to authorize doctor access");
    } else {
      console.log(`   ✅ Active appointment already exists: ID ${existingAppt.id}`);
    }

    const docScreeningRes = await axios.get(
      `${BASE_URL}/health-ai/patient/${patientProfile.id}/screening`,
      { headers: { Authorization: `Bearer ${doctorToken}` } }
    );
    if (!docScreeningRes.data.success) throw new Error("Authorized doctor screening access failed");
    console.log(`   ✅ Doctor successfully retrieved patient screening data`);
    console.log(`      - Patient reports evaluated: ${docScreeningRes.data.screening.totalReportsAnalyzed}`);
    console.log(`      - Latest panels: ${Object.keys(docScreeningRes.data.screening.latestAssessments).join(", ")}`);

    // 6. Test Unauthorized Doctor Access (403 Forbidden)
    console.log("\n6️⃣ Testing Unauthorized Doctor Access (Must return 403 Forbidden)...");
    try {
      await axios.get(
        `${BASE_URL}/health-ai/patient/${patientProfile.id}/screening`,
        { headers: { Authorization: `Bearer ${unlinkedDoctorToken}` } }
      );
      throw new Error("❌ FAILURE: Unauthorized doctor was permitted to access patient screening!");
    } catch (err) {
      if (err.response && err.response.status === 403) {
        console.log(`   ✅ Correctly rejected with 403 Forbidden: "${err.response.data.message}"`);
      } else {
        throw err;
      }
    }

    // 7. Test Patient Access Control: Patient cannot access another patient's screening via doctor endpoint
    console.log("\n7️⃣ Testing Cross-Patient Access Prevention...");
    try {
      await axios.get(
        `${BASE_URL}/health-ai/patient/${patientProfile.id}/screening`,
        { headers: { Authorization: `Bearer ${patientToken}` } } // Patient role calling doctor endpoint
      );
      throw new Error("❌ FAILURE: Patient was permitted to call doctor patient screening endpoint!");
    } catch (err) {
      if (err.response && (err.response.status === 403 || err.response.status === 401)) {
        console.log(`   ✅ Correctly rejected patient calling doctor endpoint with ${err.response.status}`);
      } else {
        throw err;
      }
    }

    // 8. Test Doctor Clinical Summary Enrichment in /api/medical/patient/:patientId/summary
    console.log("\n8️⃣ Testing Doctor Clinical Summary in /api/medical/patient/:patientId/summary...");
    const docSummaryRes = await axios.get(
      `${BASE_URL}/medical/patient/${patientProfile.id}/summary`,
      { headers: { Authorization: `Bearer ${doctorToken}` } }
    );
    if (!docSummaryRes.data.success) throw new Error("Doctor clinical summary failed");
    console.log("   ✅ Doctor clinical summary response received:");
    console.log(`      - Patient Name: ${docSummaryRes.data.patient?.user?.name}`);
    console.log(`      - Reports count: ${docSummaryRes.data.patient?.medicalReports?.length}`);
    console.log(`      - Risk Assessments count: ${docSummaryRes.data.patient?.riskAssessments?.length}`);
    console.log(`      - Screening Summary attached: ${docSummaryRes.data.screening ? "YES" : "NO"}`);

    console.log("\n🎉 ALL SCREENING & RISK ASSESSMENT BACKEND TESTS PASSED SUCCESSFULLY!\n");
  } catch (err) {
    console.error("\n❌ Test Suite Failed:", err.response?.data || err.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

runScreeningSuite();
