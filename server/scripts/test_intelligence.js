const {
  extractClinicalMeasurements,
  generateReportExplanation,
} = require("../services/reportIntelligenceService");

const sampleLabText = `
DIAGNOSTIC PATHOLOGY REPORT
Patient: Ramesh Kumar  Age: 45  Sex: Male
Date: 2026-10-21

COMPLETE BLOOD COUNT (CBC)
Hemoglobin: 11.2 g/dL (Reference: 13.0 - 17.0 g/dL)
Total Leucocyte Count (WBC): 12,500 /cumm (4,000 - 11,000)
Platelet Count: 140,000 /cumm (150,000 - 450,000)
Fasting Blood Sugar: 128 mg/dL (70 - 99 mg/dL)
Serum Creatinine: 1.6 mg/dL (0.7 - 1.3 mg/dL)
Total Cholesterol: 240 mg/dL (< 200 mg/dL)
TSH: 6.8 uIU/mL (0.4 - 4.5)
`;

(async () => {
  console.log("=== Testing Clinical Extraction ===");
  const parsed = extractClinicalMeasurements(sampleLabText);
  console.log("Total extracted:", parsed.totalExtracted);
  console.log("Extracted measurements:");
  parsed.measurements.forEach((m) => {
    console.log(` - ${m.parameter}: ${m.value} ${m.unit} | Status: ${m.status} | Range: ${m.referenceRange} (${m.rangeSource})`);
  });

  console.log("\n=== Testing AI / Fallback Explanation ===");
  const explanation = await generateReportExplanation(parsed, "Comprehensive Metabolic Panel");
  console.log("Is AI Generated:", explanation.isAiGenerated);
  console.log("Provider:", explanation.provider);
  console.log("Notice:", explanation.notice);
  console.log("Summary excerpt:\n", explanation.summary.slice(0, 300));
})();
