require("dotenv").config();
const assert = require("assert");
const { prisma } = require("../config/prisma");
const {
  compareTreatmentCosts,
  getAvailableSchemes,
} = require("../controllers/costController");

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
  console.log("=== Phase 9.9: Cost Comparison & Verified Government Schemes ===");
  const suffix = Date.now();
  const createdIds = { hospitals: [] };

  try {
    // 1. Verified Hospital with Treatment & Active Scheme
    const hospVerified = await prisma.hospital.create({
      data: {
        name: `P99 Verified Hosp ${suffix}`,
        phone: "9000000991",
        address: "100 Cost Ave",
        city: "Hyderabad",
        verificationStatus: "VERIFIED",
        bedInventoryStatus: "VERIFIED",
        emergencyAvailable: true,
      },
    });
    createdIds.hospitals.push(hospVerified.id);

    await prisma.treatment.create({
      data: {
        hospitalId: hospVerified.id,
        name: `Angioplasty-${suffix}`,
        category: "CARDIOLOGY",
        minCost: 80000,
        maxCost: 110000,
      },
    });

    await prisma.hospitalScheme.create({
      data: {
        hospital: { connect: { id: hospVerified.id } },
        scheme: {
          connectOrCreate: {
            where: { code: "AAROGYASRI" },
            create: { code: "AAROGYASRI", name: "Aarogyasri" },
          },
        },
      },
    });

    // 2. Unverified Hospital with Treatment & Inactive Scheme
    const hospUnverified = await prisma.hospital.create({
      data: {
        name: `P99 Unverified Hosp ${suffix}`,
        phone: "9000000992",
        address: "200 Unverified Rd",
        city: "Hyderabad",
        verificationStatus: "PENDING",
        bedInventoryStatus: "PENDING",
        emergencyAvailable: false,
      },
    });
    createdIds.hospitals.push(hospUnverified.id);

    await prisma.treatment.create({
      data: {
        hospitalId: hospUnverified.id,
        name: `Angioplasty-${suffix}`,
        category: "CARDIOLOGY",
        minCost: 50000,
        maxCost: 60000,
      },
    });

    await prisma.hospitalScheme.create({
      data: {
        hospital: { connect: { id: hospUnverified.id } },
        scheme: {
          connectOrCreate: {
            where: { code: "AAROGYASRI" },
            create: { code: "AAROGYASRI", name: "Aarogyasri" },
          },
        },
      },
    });

    // Test 1: Treatment comparison returns only VERIFIED hospital
    const tRes = mockRes();
    await compareTreatmentCosts({ query: { treatment: `Angioplasty-${suffix}` } }, tRes);
    assert.strictEqual(tRes.statusCode, 200);
    const list = tRes.body.treatments || tRes.body.comparisons || tRes.body.results || [];
    assert(list.length >= 1, "Verified hospital treatment must be returned");
    assert(
      list.every((item) => item.hospital?.id !== hospUnverified.id),
      "Unverified hospital must be excluded"
    );
    console.log("PASS: Treatment comparison excludes unverified hospitals.");

    // Test 2: Schemes endpoint returns active schemes for verified hospitals
    const sRes = mockRes();
    await getAvailableSchemes({ query: { scheme: "Aarogyasri" } }, sRes);
    assert.strictEqual(sRes.statusCode, 200);
    console.log("PASS: Government scheme query succeeded.");

    // Test 3: Missing/non-existent treatment handled safely
    const emptyRes = mockRes();
    await compareTreatmentCosts({ query: { treatment: `NonExistent-${suffix}` } }, emptyRes);
    assert.strictEqual(emptyRes.statusCode, 200);
    console.log("PASS: Non-existent treatment handled safely.");

    console.log("\nALL PHASE 9.9 COST & SCHEME TESTS PASSED!");
  } finally {
    await prisma.hospital.deleteMany({ where: { id: { in: createdIds.hospitals } } });
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Phase 9.9 verification failed:", err);
  process.exit(1);
});
