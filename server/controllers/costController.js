const { prisma } = require("../config/prisma");

// Standard verified government scheme details based on official national and state policies
const VERIFIED_SCHEMES_METADATA = {
  PMJAY: {
    officialName: "Ayushman Bharat Pradhan Mantri Jan Arogya Yojana (AB PM-JAY)",
    authority: "National Health Authority (NHA), Ministry of Health & Family Welfare",
    annualCoverageLimit: "₹5,00,000 per family per year",
    coverageScope: "Secondary and tertiary hospitalization care across 1,949+ notified medical and surgical packages.",
    eligibilityCriteria: "Identified rural and urban households based on SECC 2011 deprivation criteria and designated NFSA / state ration card databases.",
    requiredDocuments: [
      "Ayushman Card (PM-JAY Golden Card) / ABHA ID",
      "Aadhaar Card of the patient or head of family",
      "Valid Ration Card / State Food Security Card (FSC)",
      "Hospital clinical referral / admission advice",
    ],
    cashlessFacility: "Cashless across all empanelled public and private hospitals upon biometric Aadhaar e-KYC at the hospital PM-JAY helpdesk.",
    officialPortal: "https://pmjay.gov.in",
  },
  AAROGYASRI: {
    officialName: "Dr. YSR Aarogyasri / Telangana State Aarogyasri Health Scheme",
    authority: "Aarogyasri Health Care Trust",
    annualCoverageLimit: "₹5,00,000 to ₹10,00,000 per family per year for designated high-end interventions",
    coverageScope: "Cashless treatment and surgical interventions for identified critical illnesses and inpatient care packages.",
    eligibilityCriteria: "BPL (Below Poverty Line) resident families holding a valid Food Security Card / White Ration Card.",
    requiredDocuments: [
      "Valid BPL White Ration Card / Food Security Card (FSC)",
      "Aadhaar Card of patient",
      "Aarogyasri Trust beneficiary card (if issued)",
      "Treating specialist OPD prescription & inpatient admission slip",
    ],
    cashlessFacility: "Cashless through Aarogya Mithra hospital kiosks with online trust pre-authorization.",
    officialPortal: "https://aarogyasri.telangana.gov.in",
  },
  CGHS: {
    officialName: "Central Government Health Scheme (CGHS)",
    authority: "Ministry of Health and Family Welfare, Government of India",
    annualCoverageLimit: "Prescribed CGHS tariff package rates; cashless for pensioners and eligible categories.",
    coverageScope: "Inpatient hospitalization, super-specialty interventions, daycare surgeries, and diagnostic imaging.",
    eligibilityCriteria: "Serving Central Government employees, Central pensioners, ex-Governors, sitting & retired Supreme/High Court judges, and accredited freedom fighters.",
    requiredDocuments: [
      "Original CGHS Plastic Health Card (Individual beneficiary card)",
      "Referral memo from CGHS Wellness Centre Medical Officer",
      "Government photo identity proof (Aadhaar / Pension Card)",
    ],
    cashlessFacility: "Cashless for central pensioners and eligible categories at empanelled private hospitals upon valid referral memo.",
    officialPortal: "https://cghs.nic.in",
  },
  ESIC: {
    officialName: "Employees' State Insurance (ESIC) Scheme",
    authority: "Employees' State Insurance Corporation, Ministry of Labour and Employment",
    annualCoverageLimit: "Full medical coverage without wage cap on medical expenses for insured workers and eligible dependents.",
    coverageScope: "Super-specialty clinical care, tertiary hospitalization, and sickness/maternity financial benefits.",
    eligibilityCriteria: "Insured industrial and service employees with monthly wages up to ₹21,000 (₹25,000 for persons with disabilities).",
    requiredDocuments: [
      "ESIC e-Pehchan Card (Digital identity certificate with family photograph)",
      "Form 105 / Referral form signed by ESIC Dispensary Insurance Medical Officer (IMO)",
      "Recent wage contribution slip confirming active insured status",
      "Aadhaar card of patient",
    ],
    cashlessFacility: "Cashless treatment at tie-up hospitals upon referral from designated ESIC Medical Superintendent or regional dispensary.",
    officialPortal: "https://esic.gov.in",
  },
};

// GET /api/costs/medicines?search=paracetamol
const searchMedicines = async (req, res) => {
  try {
    const search = String(req.query.search || "").trim();

    if (search.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Search query must be 100 characters or fewer.",
      });
    }

    const medicines = await prisma.medicine.findMany({
      where: search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { genericName: { contains: search, mode: "insensitive" } },
            ],
          }
        : undefined,
      include: {
        prices: {
          orderBy: { recordedAt: "desc" },
          take: 20,
        },
      },
      orderBy: { name: "asc" },
      take: 50,
    });

    const results = medicines.map((medicine) => {
      const prices = medicine.prices.map((item) => Number(item.price));
      return {
        id: medicine.id,
        name: medicine.name,
        genericName: medicine.genericName,
        strength: medicine.strength,
        dosageForm: medicine.dosageForm,
        prices: medicine.prices.map((item) => ({
          pharmacy: item.pharmacy,
          price: Number(item.price),
          recordedAt: item.recordedAt,
        })),
        lowestRecordedPrice: prices.length ? Math.min(...prices) : null,
        highestRecordedPrice: prices.length ? Math.max(...prices) : null,
      };
    });

    return res.json({ success: true, count: results.length, medicines: results });
  } catch (error) {
    console.error("Medicine search error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to search medicines.",
    });
  }
};

// GET /api/costs/treatments?search=knee&city=Hyderabad&category=Orthopedics&procedure=Total+Knee
const compareTreatmentCosts = async (req, res) => {
  try {
    const search = String(req.query.search || "").trim();
    const city = String(req.query.city || "").trim();
    const category = String(req.query.category || req.query.specialty || "").trim();
    const procedure = String(req.query.procedure || "").trim();

    if (
      search.length > 100 ||
      city.length > 100 ||
      category.length > 100 ||
      procedure.length > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Search parameters must be 100 characters or fewer.",
      });
    }

    const where = {
      hospital: {
        verificationStatus: "VERIFIED",
        ...(city ? { city: { contains: city, mode: "insensitive" } } : {}),
      },
    };

    if (procedure) {
      where.name = { contains: procedure, mode: "insensitive" };
    }

    if (category) {
      where.category = { contains: category, mode: "insensitive" };
    }

    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { category: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
        { hospital: { name: { contains: search, mode: "insensitive" } } },
      ];
    }

    const treatments = await prisma.treatment.findMany({
      where,
      include: {
        hospital: {
          select: {
            id: true,
            name: true,
            address: true,
            city: true,
            state: true,
            phone: true,
            emergencyAvailable: true,
            verificationStatus: true,
          },
        },
        hospitalSchemes: {
          include: {
            scheme: {
              select: {
                id: true,
                name: true,
                code: true,
                description: true,
                authority: true,
              },
            },
          },
        },
      },
      orderBy: [{ name: "asc" }, { minCost: "asc" }],
      take: 150,
    });

    // Also get all distinct procedure names across verified hospitals to allow fast client selection
    const allTreatments = await prisma.treatment.findMany({
      where: {
        hospital: { verificationStatus: "VERIFIED" },
      },
      select: { name: true, category: true },
    });

    const uniqueProcedures = [
      ...new Set(allTreatments.map((t) => t.name).filter(Boolean)),
    ].sort();

    const uniqueCategories = [
      ...new Set(allTreatments.map((t) => t.category).filter(Boolean)),
    ].sort();

    const results = treatments.map((treatment) => {
      const min = treatment.minCost != null ? Number(treatment.minCost) : null;
      const max = treatment.maxCost != null ? Number(treatment.maxCost) : null;

      let pricingStatus = "NOT_DISCLOSED";
      let pricingNote = "Price not published. Clinical evaluation required for package estimate.";

      if (min != null && max != null) {
        pricingStatus = "RANGE_AVAILABLE";
        pricingNote = "Indicative base package estimate from hospital tariff schedule.";
      } else if (min != null) {
        pricingStatus = "PARTIAL_ESTIMATE";
        pricingNote = `Starting from ₹${min.toLocaleString("en-IN")}. Upper limit depends on room type and clinical course.`;
      } else if (max != null) {
        pricingStatus = "PARTIAL_ESTIMATE";
        pricingNote = `Estimated ceiling up to ₹${max.toLocaleString("en-IN")}. Base inclusions to be verified at hospital.`;
      }

      return {
        id: treatment.id,
        name: treatment.name,
        category: treatment.category,
        description: treatment.description,
        minCost: min,
        maxCost: max,
        currency: "INR",
        currencySymbol: "₹",
        pricingStatus,
        pricingNote,
        priceSource: "Hospital Tariff Disclosures (Demo Data)",
        lastUpdated: treatment.updatedAt,
        isDemoEstimate: true,
        hospital: treatment.hospital,
        acceptedSchemes: treatment.hospitalSchemes.map((entry) => ({
          ...entry.scheme,
          notes: entry.notes,
        })),
      };
    });

    return res.json({
      success: true,
      count: results.length,
      treatments: results,
      availableProcedures: uniqueProcedures,
      availableCategories: uniqueCategories,
      currency: "INR",
      note:
        "Demonstration Data: Treatment costs are indicative estimates from stored tariff schedules. They do not constitute official binding quotations. Final charges depend on clinical status, surgeon experience, room category, and complications.",
    });
  } catch (error) {
    console.error("Treatment cost comparison error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to compare treatment costs.",
    });
  }
};

// GET /api/costs/schemes?city=Hyderabad&scheme=PMJAY
const getAvailableSchemes = async (req, res) => {
  try {
    const city = String(req.query.city || "").trim();
    const schemeCode = String(req.query.scheme || "").trim().toUpperCase();

    if (city.length > 100 || schemeCode.length > 50) {
      return res.status(400).json({
        success: false,
        message: "Filter parameters must be within allowed limits.",
      });
    }

    const where = {
      hospital: {
        verificationStatus: "VERIFIED",
        ...(city ? { city: { contains: city, mode: "insensitive" } } : {}),
      },
    };

    if (schemeCode) {
      where.scheme = {
        code: { equals: schemeCode, mode: "insensitive" },
      };
    }

    const hospitalSchemes = await prisma.hospitalScheme.findMany({
      where,
      include: {
        scheme: true,
        hospital: {
          select: {
            id: true,
            name: true,
            city: true,
            state: true,
            address: true,
            phone: true,
            emergencyAvailable: true,
          },
        },
        treatment: {
          select: {
            id: true,
            name: true,
            category: true,
            minCost: true,
            maxCost: true,
          },
        },
      },
      take: 200,
    });

    const results = hospitalSchemes.map((entry) => {
      const codeKey = entry.scheme?.code?.toUpperCase() || "";
      const verifiedMetadata = VERIFIED_SCHEMES_METADATA[codeKey] || null;

      return {
        id: entry.id,
        scheme: {
          id: entry.scheme.id,
          name: entry.scheme.name,
          code: entry.scheme.code,
          authority: entry.scheme.authority,
          description: entry.scheme.description,
          verifiedDetails: verifiedMetadata,
        },
        hospital: entry.hospital,
        treatment: entry.treatment
          ? {
              ...entry.treatment,
              minCost:
                entry.treatment.minCost == null
                  ? null
                  : Number(entry.treatment.minCost),
              maxCost:
                entry.treatment.maxCost == null
                  ? null
                  : Number(entry.treatment.maxCost),
              currency: "INR",
              currencySymbol: "₹",
            }
          : null,
        coverageScope: entry.treatment
          ? `Package specific: ${entry.treatment.name}`
          : "Hospital-wide / General Inpatient Empanelment",
        notes: entry.notes,
        isDemoPartnership: true,
      };
    });

    return res.json({
      success: true,
      count: results.length,
      schemes: results,
      supportedSchemeCodes: Object.keys(VERIFIED_SCHEMES_METADATA),
      note:
        "Demonstration Partnerships: Empanelment records and coverage scopes reflect prototype configurations. HealthConnect AI does not promise individual eligibility, pre-authorization, or reimbursement. Verify credentials on official government portals (PM-JAY, Aarogyasri, CGHS, ESIC) or at hospital assistance desks.",
    });
  } catch (error) {
    console.error("Scheme lookup error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve healthcare schemes.",
    });
  }
};

module.exports = {
  searchMedicines,
  compareTreatmentCosts,
  getAvailableSchemes,
};
