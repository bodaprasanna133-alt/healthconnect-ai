const { prisma } = require("../config/prisma");

async function seedHospitalSchemes() {
  console.log("Seeding Hospital, Treatment, and HospitalScheme relationships (idempotent)...");

  // Fetch verified hospitals
  const hospitals = await prisma.hospital.findMany({
    where: { verificationStatus: "VERIFIED" },
  });

  if (hospitals.length === 0) {
    console.error("No verified hospitals found in database.");
    return;
  }

  console.log(`Found ${hospitals.length} verified hospitals.`);

  // 1. Ensure Schemes exist with verified details
  const schemesData = [
    {
      code: "PMJAY",
      name: "Ayushman Bharat PM-JAY",
      description: "National health protection scheme providing ₹5 lakh annual coverage per family for secondary and tertiary hospitalization.",
      authority: "National Health Authority (NHA), Govt of India",
    },
    {
      code: "AAROGYASRI",
      name: "Aarogyasri Health Scheme",
      description: "State government cashless treatment scheme for low-income families covering listed critical illnesses and surgical interventions.",
      authority: "Aarogyasri Health Care Trust, Telangana",
    },
    {
      code: "CGHS",
      name: "Central Government Health Scheme (CGHS)",
      description: "Comprehensive medical care facility for Central Government employees, pensioners, and eligible dependents.",
      authority: "Ministry of Health and Family Welfare, Govt of India",
    },
    {
      code: "ESIC",
      name: "Employees' State Insurance (ESIC)",
      description: "Social security and health insurance scheme providing full medical care and sickness cash benefits for insured industrial workers.",
      authority: "Employees' State Insurance Corporation, Govt of India",
    },
  ];

  for (const s of schemesData) {
    const existing = await prisma.scheme.findFirst({ where: { code: s.code } });
    if (!existing) {
      await prisma.scheme.create({ data: s });
      console.log(`Created scheme: ${s.code}`);
    } else {
      await prisma.scheme.update({
        where: { id: existing.id },
        data: {
          name: s.name,
          description: s.description,
          authority: s.authority,
        },
      });
    }
  }

  const allSchemes = await prisma.scheme.findMany();
  const pmjay = allSchemes.find((s) => s.code === "PMJAY") || allSchemes[0];
  const aarogyasri = allSchemes.find((s) => s.code === "AAROGYASRI") || allSchemes[1];
  const cghs = allSchemes.find((s) => s.code === "CGHS") || allSchemes[2];
  const esic = allSchemes.find((s) => s.code === "ESIC") || allSchemes[3];

  const apollo = hospitals.find((h) => h.name.includes("Apollo")) || hospitals[0];
  const care = hospitals.find((h) => h.name.includes("Care")) || hospitals[1] || hospitals[0];
  const yashoda = hospitals.find((h) => h.name.includes("Yashoda")) || hospitals[2] || hospitals[0];

  // 2. Seed treatments for Care Hospital and Yashoda Hospitals if not present
  // To allow realistic and honest cost comparisons across multiple hospitals
  const careTreatments = [
    {
      name: "Cardiac Angioplasty (Single Stent)",
      category: "Cardiology",
      description: "Percutaneous coronary intervention including balloon dilation and drug-eluting stent placement.",
      minCost: 105000,
      maxCost: 165000,
    },
    {
      name: "Total Knee Replacement (Unilateral)",
      category: "Orthopedics",
      description: "Unilateral knee arthroplasty with imported cobalt-chromium alloy joint implant and 4 days ward care.",
      minCost: 150000,
      maxCost: 220000,
    },
    {
      name: "Laparoscopic Cholecystectomy (Gallbladder)",
      category: "General Surgery",
      description: "Minimally invasive four-port laparoscopic gallbladder removal with overnight clinical observation.",
      minCost: 50000,
      maxCost: 78000,
    },
    {
      name: "Normal Childbirth / Delivery Package",
      category: "Obstetrics & Gynecology",
      description: "Routine vaginal delivery including labor suite monitoring, obstetrician fees, and newborn nursery.",
      minCost: 32000,
      maxCost: 50000,
    },
    {
      name: "MRI Brain with Contrast (3 Tesla)",
      category: "Radiology & Imaging",
      description: "High-field magnetic resonance imaging of brain parenchyma with gadolinium contrast and neuro-radiology review.",
      minCost: 7000,
      maxCost: 11000,
    },
    {
      name: "Robotic Joint Arthroscopy & Cartilage Repair",
      category: "Orthopedics",
      description: "Advanced robotic-assisted exploratory arthroscopy and cartilage restoration. Requires specialist clinical evaluation.",
      minCost: null, // Test case: missing price data handled honestly
      maxCost: null,
    },
  ];

  const yashodaTreatments = [
    {
      name: "Cardiac Angioplasty (Single Stent)",
      category: "Cardiology",
      description: "Coronary revascularization with high-pressure post-dilation and 24-hour cardiac ICU monitoring.",
      minCost: 115000,
      maxCost: 180000,
    },
    {
      name: "Total Knee Replacement (Unilateral)",
      category: "Orthopedics",
      description: "Total knee replacement with computer navigation alignment, titanium tibial tray, and physiotherapy.",
      minCost: 170000,
      maxCost: 250000,
    },
    {
      name: "Laparoscopic Cholecystectomy (Gallbladder)",
      category: "General Surgery",
      description: "Laparoscopic gallbladder excision under general anesthesia with postoperative pain management.",
      minCost: 60000,
      maxCost: 90000,
    },
    {
      name: "Hemodialysis (Single Session)",
      category: "Nephrology",
      description: "Bicarbonate hemodialysis session with high-flux dialyzer, heparinization, and nephrology nurse monitoring.",
      minCost: 1600,
      maxCost: 2500,
    },
    {
      name: "Normal Childbirth / Delivery Package",
      category: "Obstetrics & Gynecology",
      description: "Spontaneous vaginal delivery with pediatric initial screening, routine immunizations, and mother care.",
      minCost: 38000,
      maxCost: 58000,
    },
    {
      name: "Comprehensive Oncology Molecular Screening",
      category: "Oncology",
      description: "Targeted oncological biomarker evaluation and tumor panel staging. Base evaluation package.",
      minCost: null, // Test case: partial estimate (only max cost published)
      maxCost: 25000,
    },
  ];

  for (const t of careTreatments) {
    const existing = await prisma.treatment.findFirst({
      where: { hospitalId: care.id, name: t.name },
    });
    if (!existing) {
      await prisma.treatment.create({
        data: {
          hospitalId: care.id,
          name: t.name,
          category: t.category,
          description: t.description,
          minCost: t.minCost,
          maxCost: t.maxCost,
        },
      });
      console.log(`Created Care Hospital treatment: ${t.name}`);
    }
  }

  for (const t of yashodaTreatments) {
    const existing = await prisma.treatment.findFirst({
      where: { hospitalId: yashoda.id, name: t.name },
    });
    if (!existing) {
      await prisma.treatment.create({
        data: {
          hospitalId: yashoda.id,
          name: t.name,
          category: t.category,
          description: t.description,
          minCost: t.minCost,
          maxCost: t.maxCost,
        },
      });
      console.log(`Created Yashoda Hospitals treatment: ${t.name}`);
    }
  }

  // 3. Refresh treatments to map schemes to the respective hospital's treatments
  const allTreatments = await prisma.treatment.findMany();
  const apolloAngio = allTreatments.find((t) => t.hospitalId === apollo.id && t.name.includes("Angioplasty"));
  const apolloKnee = allTreatments.find((t) => t.hospitalId === apollo.id && t.name.includes("Knee"));
  const careGallbladder = allTreatments.find((t) => t.hospitalId === care.id && t.name.includes("Gallbladder"));
  const careAngio = allTreatments.find((t) => t.hospitalId === care.id && t.name.includes("Angioplasty"));
  const yashodaDialysis = allTreatments.find((t) => t.hospitalId === yashoda.id && t.name.includes("Hemodialysis"));
  const yashodaChildbirth = allTreatments.find((t) => t.hospitalId === yashoda.id && t.name.includes("Childbirth"));

  // Clean up any cross-hospital treatmentId mismatches first
  // (e.g. Care Hospital had Apollo's gallbladder treatmentId)
  await prisma.hospitalScheme.deleteMany({});

  const schemeMappings = [
    {
      hospitalId: apollo.id,
      schemeId: pmjay.id,
      treatmentId: apolloAngio?.id || null,
      notes: "Demo data: Empanelled under Ayushman Bharat PM-JAY for cardiology & tertiary packages. Final eligibility and pre-authorization subject to government PM-JAY portal verification at admission.",
    },
    {
      hospitalId: apollo.id,
      schemeId: aarogyasri.id,
      treatmentId: apolloKnee?.id || null,
      notes: "Demo data: Aarogyasri Trust empanelment for major joint replacement surgeries. Requires valid Food Security Card / BPL certification at hospital admission.",
    },
    {
      hospitalId: care.id,
      schemeId: cghs.id,
      treatmentId: careGallbladder?.id || null,
      notes: "Demo data: CGHS empanelled rate package. Central Government beneficiaries eligible for cashless admission on medical prescription and dispensary referral.",
    },
    {
      hospitalId: care.id,
      schemeId: pmjay.id,
      treatmentId: careAngio?.id || null,
      notes: "Demo data: Hospital empanelment for secondary and tertiary in-patient admissions. Patient eligibility must be verified at the hospital PM-JAY assistance desk.",
    },
    {
      hospitalId: yashoda.id,
      schemeId: esic.id,
      treatmentId: yashodaDialysis?.id || null,
      notes: "Demo data: ESIC tie-up for nephrology and regular hemodialysis sessions. Insured persons require valid ESIC e-Pehchan card and regional dispensary referral.",
    },
    {
      hospitalId: yashoda.id,
      schemeId: yashodaChildbirth ? aarogyasri.id : pmjay.id,
      treatmentId: yashodaChildbirth?.id || null,
      notes: "Demo data: Empanelled under State Aarogyasri for institutional maternal delivery and newborn clinical care packages.",
    },
    {
      hospitalId: apollo.id,
      schemeId: cghs.id,
      treatmentId: null, // hospital-wide empanelment
      notes: "Demo data: Empanelled hospital for comprehensive CGHS beneficiary referrals across clinical specialties.",
    },
    {
      hospitalId: yashoda.id,
      schemeId: pmjay.id,
      treatmentId: null, // hospital-wide empanelment
      notes: "Demo data: Empanelled under PM-JAY for general in-patient tertiary procedures. Subject to NHA pre-authorization.",
    },
  ];

  for (const mapping of schemeMappings) {
    await prisma.hospitalScheme.create({
      data: mapping,
    });
  }

  console.log(`HospitalScheme seeding complete: ${schemeMappings.length} mappings seeded.`);
}

seedHospitalSchemes()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
