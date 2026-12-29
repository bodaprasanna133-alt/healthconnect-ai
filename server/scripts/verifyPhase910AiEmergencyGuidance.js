require("dotenv").config();
const assert = require("assert");
const { getEmergencyGuidance } = require("../controllers/healthAiController");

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
  console.log("=== Phase 9.10: AI-Assisted Emergency Guidance Verification ===");

  // 1. Empty/invalid symptom input rejected -> 400
  const emptyRes = mockRes();
  await getEmergencyGuidance({ body: { symptoms: "   " } }, emptyRes);
  assert.strictEqual(emptyRes.statusCode, 400, "Empty symptoms must return 400");
  console.log("PASS: Empty symptom input rejected.");

  // 2. Life-threatening symptoms -> structured guidance + 112 + disclaimer
  const urgentRes = mockRes();
  await getEmergencyGuidance({ body: { symptoms: "Severe chest pain and shortness of breath" } }, urgentRes);
  assert.strictEqual(urgentRes.statusCode, 200);
  const g = urgentRes.body.guidance;
  assert.strictEqual(g.isLifeThreatening, true, "Life-threatening flag must be true");
  assert.strictEqual(g.emergencyHelpline, "112", "Helpline 112 must be included");
  assert(g.disclaimer.toLowerCase().includes("not a medical diagnosis"), "Disclaimer must be present");
  assert(Array.isArray(g.warningSigns) && g.warningSigns.length > 0, "Warning signs must be included");
  console.log("PASS: Structured emergency guidance & deterministic fallback verified.");

  // 3. Non-life-threatening symptoms -> safe guidance
  const mildRes = mockRes();
  await getEmergencyGuidance({ body: { symptoms: "Mild headache since morning" } }, mildRes);
  assert.strictEqual(mildRes.statusCode, 200);
  assert.strictEqual(mildRes.body.guidance.isLifeThreatening, false);
  console.log("PASS: Non-urgent symptom guidance verified.");

  console.log("\nALL PHASE 9.10 AI EMERGENCY GUIDANCE TESTS PASSED!");
}

main().catch((err) => {
  console.error("Phase 9.10 verification failed:", err);
  process.exit(1);
});
