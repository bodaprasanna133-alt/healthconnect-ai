const { prisma } = require("../config/prisma");
const {
  aggregatePatientClinicalObservations,
  computeHealthIndicators,
  computeLongitudinalTrends,
  runRiskAssessments,
  getPatientScreeningSummary,
} = require("../services/screeningIntelligenceService");

(async () => {
  try {
    console.log("=== Testing screeningIntelligenceService ===");
    const patientUser = await prisma.user.findFirst({
      where: { role: "PATIENT" },
      include: { patientProfile: true },
    });

    if (!patientUser || !patientUser.patientProfile) {
      console.error("No patient found");
      return;
    }

    const patientId = patientUser.patientProfile.id;
    console.log("Patient ID:", patientId);

    const { observations, reports } = await aggregatePatientClinicalObservations(patientId);
    console.log(`Aggregated ${observations.length} observations from ${reports.length} reports.`);

    const indicators = computeHealthIndicators(observations);
    console.log("Indicators summary:", indicators.completenessRatio, `(Tested: ${indicators.testedCount}, Abnormal: ${indicators.abnormalCount})`);

    const trends = computeLongitudinalTrends(observations);
    console.log(`Computed trends for ${trends.length} parameters.`);

    console.log("Running comprehensive risk assessments...");
    const assessments = await runRiskAssessments(patientId, observations, patientUser.patientProfile);
    console.log(`Generated ${assessments.length} panel assessments:`);
    assessments.forEach((a) => {
      console.log(` - [${a.riskType}] Level: ${a.riskLevel} | Score: ${a.riskScore} | Contributing factors: ${a.contributingFactors.length}`);
    });

    const summary = await getPatientScreeningSummary(patientId);
    console.log("Patient screening summary retrieved successfully!");
    console.log("History entries count:", summary.assessmentHistory.length);
  } catch (err) {
    console.error("Test error:", err);
  } finally {
    await prisma.$disconnect();
  }
})();
