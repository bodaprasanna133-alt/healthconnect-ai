const jwt = require("jsonwebtoken");
const { prisma } = require("../config/prisma");

const JWT_SECRET = process.env.JWT_SECRET || "healthconnect_super_secret_change_this";

(async () => {
  try {
    console.log("=== Testing Unauthorized Doctor Access (403 Forbidden) ===");

    // 1. Find doctor
    const doctorUser = await prisma.user.findFirst({
      where: { role: "DOCTOR" },
      include: { doctorProfile: true },
    });

    const doctorToken = jwt.sign(
      { userId: doctorUser.id, role: doctorUser.role, email: doctorUser.email },
      JWT_SECRET,
      { expiresIn: "1h" }
    );

    // 2. Create a temporary unlinked patient with a report
    const tempUser = await prisma.user.create({
      data: {
        name: "Unlinked Patient For 403 Test",
        email: `temp.patient.${Date.now()}@healthconnect.ai`,
        passwordHash: "hash123",
        role: "PATIENT",
        patientProfile: {
          create: {
            bloodGroup: "B+",
          },
        },
      },
      include: { patientProfile: true },
    });

    const tempReport = await prisma.medicalReport.create({
      data: {
        patientId: tempUser.patientProfile.id,
        title: "Confidential Blood Test",
        fileUrl: "/api/medical/reports/pending/file",
        reportType: "Blood Test",
      },
    });

    // 3. Ensure no appointment or consent exists between doctor and tempUser
    const resAnalysis = await fetch(`http://localhost:5000/api/medical/reports/${tempReport.id}/analysis`, {
      headers: { Authorization: `Bearer ${doctorToken}` },
    });
    console.log("Analysis fetch status for unauthorized doctor:", resAnalysis.status);
    const analysisJson = await resAnalysis.json();
    console.log("Response:", analysisJson);

    const resFile = await fetch(`http://localhost:5000/api/medical/reports/${tempReport.id}/file`, {
      headers: { Authorization: `Bearer ${doctorToken}` },
    });
    console.log("File fetch status for unauthorized doctor:", resFile.status);

    const resSummary = await fetch(`http://localhost:5000/api/medical/patient/${tempUser.patientProfile.id}/summary`, {
      headers: { Authorization: `Bearer ${doctorToken}` },
    });
    console.log("Summary fetch status for unauthorized doctor:", resSummary.status);

    // Clean up
    await prisma.medicalReport.delete({ where: { id: tempReport.id } });
    await prisma.user.delete({ where: { id: tempUser.id } });

    if (resAnalysis.status === 403 && resFile.status === 403 && resSummary.status === 403) {
      console.log("✅ [PASS] 403 Forbidden strictly enforced on analysis, file streaming, and patient clinical summary!");
    } else {
      console.error("❌ [FAIL] Expected 403 Forbidden!");
    }
  } catch (err) {
    console.error("Unauthorized doctor test error:", err);
  } finally {
    await prisma.$disconnect();
  }
})();
