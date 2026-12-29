/**
 * HealthConnect AI - Health Screening & Clinical Risk Assessment Service
 * Aggregates patient diagnostic measurements across reports and medical records,
 * computes evidence-based risk assessments, tracks longitudinal trends,
 * and maintains strict distinction between verified facts and limitations.
 */

const fs = require("fs");
const path = require("path");
const { prisma } = require("../config/prisma");
const { areUnitsEquivalent } = require("./reportIntelligenceService");

const uploadDir = path.join(__dirname, "../uploads/reports");

const CLINICAL_DISCLAIMER =
  "Medical Disclaimer: This HealthConnect AI Health Screening and Risk Assessment provides educational decision support only. It is not clinically validated as a diagnostic tool, does not calculate predictive disease probabilities, and is not a medical diagnosis. Urgent symptoms require immediate emergency medical care (Call 112).";

const ORGAN_PANEL_TYPES = [
  "CARDIOMETABOLIC",
  "RENAL",
  "HEMATOLOGIC",
  "HEPATIC",
  "THYROID",
];

// 14 Standard Health Indicators with standard and sex-specific clinical reference guidelines
const INDICATOR_DEFINITIONS = [
  {
    key: "fasting_glucose",
    name: "Fasting Blood Glucose",
    category: "Metabolic & Glycemic",
    unit: "mg/dL",
    standardRange: "70 - 99 mg/dL",
    lowThreshold: 70,
    highThreshold: 100,
    aliases: ["fasting blood glucose (fbs)", "fasting blood glucose", "fasting glucose", "fasting blood sugar", "fbs"],
    description: "Blood sugar level after an overnight fast.",
  },
  {
    key: "hba1c",
    name: "HbA1c (Glycated Hemoglobin)",
    category: "Metabolic & Glycemic",
    unit: "%",
    standardRange: "< 5.7 %",
    lowThreshold: 4.0,
    highThreshold: 5.7,
    aliases: ["hba1c (glycated hemoglobin)", "hba1c", "glycated hemoglobin", "glycosylated hemoglobin"],
    description: "Average blood sugar control over the past 2 to 3 months.",
  },
  {
    key: "hemoglobin",
    name: "Hemoglobin",
    category: "Hematology & Oxygenation",
    unit: "g/dL",
    standardRange: "13.0 - 17.0 g/dL (M) / 12.0 - 15.5 g/dL (F)",
    lowThreshold: 12.0,
    highThreshold: 17.5,
    sexRanges: {
      MALE: { low: 13.0, high: 17.0, label: "13.0 - 17.0 g/dL (Male)" },
      FEMALE: { low: 12.0, high: 15.5, label: "12.0 - 15.5 g/dL (Female)" },
    },
    aliases: ["hemoglobin", "haemoglobin", "hb", "hgb"],
    excludePatterns: ["hba1c", "glycated", "glycosylated"],
    description: "Oxygen-carrying protein in red blood cells.",
  },
  {
    key: "wbc",
    name: "Total Leucocyte Count (WBC)",
    category: "Immune & Inflammatory",
    unit: "/cumm",
    standardRange: "4,000 - 11,000 /cumm",
    lowThreshold: 4000,
    highThreshold: 11000,
    aliases: ["total leucocyte count (wbc)", "wbc count", "total wbc", "wbc", "tlc", "total leucocyte count", "total leukocyte count"],
    description: "White blood cells that help fight infection and inflammation.",
  },
  {
    key: "platelets",
    name: "Platelet Count",
    category: "Hematology & Clotting",
    unit: "/cumm",
    standardRange: "150,000 - 450,000 /cumm",
    lowThreshold: 150000,
    highThreshold: 450000,
    aliases: ["platelet count", "platelets", "plt"],
    description: "Cell fragments essential for normal blood clotting.",
  },
  {
    key: "creatinine",
    name: "Serum Creatinine",
    category: "Renal Function",
    unit: "mg/dL",
    standardRange: "0.7 - 1.3 mg/dL (M) / 0.6 - 1.1 mg/dL (F)",
    lowThreshold: 0.6,
    highThreshold: 1.3,
    sexRanges: {
      MALE: { low: 0.7, high: 1.3, label: "0.7 - 1.3 mg/dL (Male)" },
      FEMALE: { low: 0.6, high: 1.1, label: "0.6 - 1.1 mg/dL (Female)" },
    },
    aliases: ["serum creatinine", "creatinine"],
    description: "Muscle waste filtered by the kidneys; helps gauge kidney filtration.",
  },
  {
    key: "bun",
    name: "Blood Urea Nitrogen (BUN)",
    category: "Renal Function",
    unit: "mg/dL",
    standardRange: "15 - 45 mg/dL",
    lowThreshold: 10,
    highThreshold: 45,
    aliases: ["blood urea nitrogen (bun)", "blood urea nitrogen", "bun", "blood urea"],
    description: "Protein breakdown waste cleared by the kidneys.",
  },
  {
    key: "total_cholesterol",
    name: "Total Cholesterol",
    category: "Cardiovascular Lipid",
    unit: "mg/dL",
    standardRange: "< 200 mg/dL",
    lowThreshold: 100,
    highThreshold: 200,
    aliases: ["total cholesterol", "serum cholesterol"],
    excludePatterns: ["hdl", "ldl"],
    description: "Overall circulating cholesterol in the bloodstream.",
  },
  {
    key: "ldl",
    name: "LDL Cholesterol ('Bad')",
    category: "Cardiovascular Lipid",
    unit: "mg/dL",
    standardRange: "< 100 mg/dL",
    lowThreshold: 0,
    highThreshold: 100,
    aliases: ["ldl cholesterol ('bad')", "ldl cholesterol", "ldl-c", "ldl"],
    description: "Low-density lipoprotein associated with arterial plaque buildup.",
  },
  {
    key: "hdl",
    name: "HDL Cholesterol ('Good')",
    category: "Cardiovascular Lipid",
    unit: "mg/dL",
    standardRange: "> 40 mg/dL (M) / > 50 mg/dL (F)",
    lowThreshold: 40,
    highThreshold: 100,
    sexRanges: {
      MALE: { low: 40, high: 100, label: "> 40 mg/dL (Male)" },
      FEMALE: { low: 50, high: 100, label: "> 50 mg/dL (Female)" },
    },
    aliases: ["hdl cholesterol ('good')", "hdl cholesterol", "hdl-c", "hdl"],
    description: "High-density lipoprotein that helps clear cholesterol from arteries.",
  },
  {
    key: "triglycerides",
    name: "Serum Triglycerides",
    category: "Cardiovascular Lipid",
    unit: "mg/dL",
    standardRange: "< 150 mg/dL",
    lowThreshold: 0,
    highThreshold: 150,
    aliases: ["serum triglycerides", "triglycerides", "tg"],
    description: "Blood fats influenced by calorie, sugar, and lipid metabolism.",
  },
  {
    key: "alt",
    name: "SGPT / ALT",
    category: "Hepatic Function",
    unit: "U/L",
    standardRange: "< 45 U/L (M) / < 34 U/L (F)",
    lowThreshold: 5,
    highThreshold: 45,
    sexRanges: {
      MALE: { low: 5, high: 45, label: "< 45 U/L (Male)" },
      FEMALE: { low: 5, high: 34, label: "< 34 U/L (Female)" },
    },
    aliases: ["sgpt / alt", "sgpt", "alt", "alanine aminotransferase"],
    description: "Liver enzyme released when liver cells are irritated or inflamed.",
  },
  {
    key: "tsh",
    name: "TSH (Thyroid Stimulating Hormone)",
    category: "Endocrine & Thyroid",
    unit: "uIU/mL",
    standardRange: "0.4 - 4.5 uIU/mL",
    lowThreshold: 0.4,
    highThreshold: 4.5,
    aliases: ["tsh (thyroid stimulating hormone)", "tsh", "thyroid stimulating hormone"],
    description: "Pituitary hormone regulating thyroid hormone production.",
  },
  {
    key: "calcium",
    name: "Serum Calcium",
    category: "Bone & Mineral Metabolism",
    unit: "mg/dL",
    standardRange: "8.5 - 10.5 mg/dL",
    lowThreshold: 8.5,
    highThreshold: 10.5,
    aliases: ["serum calcium", "calcium total", "total calcium", "calcium"],
    description: "Mineral essential for bone health, nerves, muscles, and heart rhythm.",
  },
];

function matchObservationToIndicator(obsParameter) {
  const lowerObs = (obsParameter || "").toLowerCase().trim();
  if (!lowerObs) return null;

  for (const def of INDICATOR_DEFINITIONS) {
    if (
      def.excludePatterns &&
      def.excludePatterns.some((ex) => lowerObs.includes(ex))
    ) {
      continue;
    }
    if (
      def.name.toLowerCase() === lowerObs ||
      def.aliases.some((alias) => {
        const a = alias.toLowerCase();
        return lowerObs === a || lowerObs.includes(a);
      })
    ) {
      return def;
    }
  }
  return null;
}

/**
 * Aggregates all dated clinical laboratory observations for a patient from stored report analyses.
 */
async function aggregatePatientClinicalObservations(patientId) {
  const reports = await prisma.medicalReport.findMany({
    where: { patientId },
    orderBy: { uploadedAt: "asc" },
  });

  const observations = [];

  for (const rep of reports) {
    const analysisPath = path.join(uploadDir, `${rep.id}_analysis.json`);
    if (fs.existsSync(analysisPath)) {
      try {
        const raw = fs.readFileSync(analysisPath, "utf8");
        const parsed = JSON.parse(raw);
        const measurements = parsed.extractedFacts?.measurements || [];

        for (const m of measurements) {
          observations.push({
            parameter: m.parameter,
            value: m.value,
            unit: m.unit,
            unitCompatible: m.unitCompatible !== false,
            referenceRange: m.referenceRange,
            rangeSource: m.rangeSource,
            status: m.status,
            description: m.description,
            reportId: rep.id,
            reportTitle: rep.title,
            date: rep.uploadedAt || new Date().toISOString(),
          });
        }
      } catch (err) {
        console.warn(`Could not parse analysis cache for report ${rep.id}:`, err.message);
      }
    }
  }

  const records = await prisma.medicalRecord.findMany({
    where: { patientId },
    orderBy: { recordedAt: "asc" },
  });

  return { observations, reports, records };
}

/**
 * Builds standard 14 Health Indicators overview, clearly separating tested from NOT TESTED
 * and checking unit compatibility.
 */
function computeHealthIndicators(observations, patientGender = null) {
  const indicators = INDICATOR_DEFINITIONS.map((def) => {
    const matchedObs = observations.filter((obs) => {
      const matchedDef = matchObservationToIndicator(obs.parameter);
      return matchedDef && matchedDef.key === def.key;
    });

    const sexRange =
      (patientGender === "MALE" || patientGender === "FEMALE") &&
        def.sexRanges &&
        def.sexRanges[patientGender]
        ? def.sexRanges[patientGender]
        : null;

    if (matchedObs.length === 0) {
      return {
        key: def.key,
        name: def.name,
        category: def.category,
        description: def.description,
        available: false,
        latestValue: null,
        unit: def.unit,
        unitCompatible: true,
        status: "UNAVAILABLE",
        displayStatus: "NOT TESTED",
        referenceRange: sexRange ? sexRange.label : def.standardRange,
        rangeSource: sexRange
          ? `Standard Clinical Guideline (${patientGender === "MALE" ? "Male" : "Female"})`
          : "Standard Clinical Guideline",
        testedDate: null,
        lastTestedAt: null,
        previousValue: null,
        reportId: null,
        reportTitle: null,
        sourceReportTitle: null,
        totalObservations: 0,
        note: "Not tested in uploaded records",
      };
    }

    matchedObs.sort((a, b) => new Date(a.date) - new Date(b.date));
    const latest = matchedObs[matchedObs.length - 1];
    const prev = matchedObs.length > 1 ? matchedObs[matchedObs.length - 2] : null;
    const isUnitCompat =
      latest.unitCompatible !== false &&
      areUnitsEquivalent(latest.unit, def.unit, def.name);

    let effectiveStatus = latest.status || "NORMAL";
    if (!isUnitCompat && effectiveStatus !== "INCOMPATIBLE_UNIT") {
      effectiveStatus = "INCOMPATIBLE_UNIT";
    }

    return {
      key: def.key,
      name: def.name,
      category: def.category,
      description: latest.description || def.description,
      available: true,
      latestValue: latest.value,
      unit: latest.unit || def.unit,
      unitCompatible: isUnitCompat,
      status: effectiveStatus,
      displayStatus:
        effectiveStatus === "INCOMPATIBLE_UNIT" ? "INCOMPATIBLE UNIT" : effectiveStatus,
      referenceRange: latest.referenceRange || (sexRange ? sexRange.label : def.standardRange),
      rangeSource: latest.rangeSource || "Report Reference Range",
      testedDate: latest.date,
      lastTestedAt: latest.date,
      previousValue: prev ? prev.value : null,
      previousDate: prev ? prev.date : null,
      reportId: latest.reportId,
      reportTitle: latest.reportTitle,
      sourceReportTitle: latest.reportTitle,
      totalObservations: matchedObs.length,
      note: isUnitCompat
        ? null
        : `Reported unit (${latest.unit}) differs from standard unit (${def.unit}); not auto-scored against ${def.unit} thresholds.`,
    };
  });

  const testedCount = indicators.filter((i) => i.available).length;
  const abnormalCount = indicators.filter(
    (i) =>
      i.available &&
      i.status !== "NORMAL" &&
      i.status !== "INCOMPATIBLE_UNIT"
  ).length;

  return {
    indicators,
    totalStandardTracked: indicators.length,
    testedCount,
    abnormalCount,
    completenessRatio: `${testedCount}/${indicators.length}`,
  };
}

/**
 * Calculates longitudinal trends over time strictly for parameters with compatible units.
 * Incompatible units are never compared numerically.
 */
function computeLongitudinalTrends(observations) {
  const grouped = {};

  for (const obs of observations) {
    const key = obs.parameter;
    if (!grouped[key]) {
      grouped[key] = [];
    }
    grouped[key].push(obs);
  }

  const trends = [];

  for (const [paramName, obsList] of Object.entries(grouped)) {
    obsList.sort((a, b) => new Date(a.date) - new Date(b.date));

    const baseUnit = obsList[0].unit || "";
    const isCompatible = obsList.every((o) =>
      areUnitsEquivalent(o.unit || "", baseUnit, paramName)
    );

    const primaryUnit = obsList[obsList.length - 1].unit || "";
    const first = obsList[0];
    const latest = obsList[obsList.length - 1];

    let numericDelta = null;
    let trendDirection = "STABLE";
    let comparisonNote = null;

    if (!isCompatible) {
      trendDirection = "INCOMPATIBLE_UNITS";
      comparisonNote =
        "Incompatible units detected across reports; numerical comparison and delta calculation are disabled to prevent misleading trends.";
    } else if (obsList.length >= 2) {
      const numFirst = typeof first.value === "number" ? first.value : parseFloat(first.value);
      const numLatest = typeof latest.value === "number" ? latest.value : parseFloat(latest.value);

      if (!isNaN(numFirst) && !isNaN(numLatest)) {
        numericDelta = Math.round((numLatest - numFirst) * 100) / 100;
        if (Math.abs(numericDelta) > 0.05) {
          trendDirection = numericDelta > 0 ? "INCREASING" : "DECREASING";
        }
      }
    }

    trends.push({
      parameter: paramName,
      name: paramName,
      unit: isCompatible ? primaryUnit : "Mixed / Incompatible Units",
      isCompatible,
      comparisonBlocked: !isCompatible,
      comparisonNote,
      dataPointsCount: obsList.length,
      readingsCount: obsList.length,
      firstTestedAt: first.date,
      latestTestedAt: latest.date,
      firstValue: first.value,
      latestValue: latest.value,
      latestStatus: latest.status,
      referenceRange: latest.referenceRange,
      delta: numericDelta,
      trendDirection,
      history: obsList.map((pt) => ({
        date: pt.date,
        value: pt.value,
        unit: pt.unit,
        status: pt.status,
        reportId: pt.reportId,
        reportTitle: pt.reportTitle,
      })),
    });
  }

  trends.sort((a, b) => b.dataPointsCount - a.dataPointsCount);
  return trends;
}

function getLatestCompatibleByKey(observations, keys, expectedUnitsByKey) {
  const latestByKey = {};
  const incompatibleParams = [];

  for (const obs of observations) {
    const def = matchObservationToIndicator(obs.parameter);
    const matchedKey = def?.key || null;

    // Also match auxiliary hepatic/renal markers not in the 14 indicators
    const lowerP = (obs.parameter || "").toLowerCase();
    let effectiveKey = matchedKey;
    if (!effectiveKey) {
      if (lowerP.includes("bilirubin")) effectiveKey = "bilirubin";
      else if (lowerP.includes("sgot") || lowerP.includes("ast")) effectiveKey = "ast";
      else if (lowerP.includes("alkaline phosphatase") || lowerP.includes("alp")) effectiveKey = "alp";
      else if (lowerP.includes("uric acid")) effectiveKey = "uric_acid";
      else if (lowerP.includes("rbc")) effectiveKey = "rbc";
      else if (lowerP.includes("pcv") || lowerP.includes("hematocrit")) effectiveKey = "pcv";
    }

    if (!effectiveKey || !keys.includes(effectiveKey)) continue;

    const expectedUnit = expectedUnitsByKey[effectiveKey];
    const compat =
      obs.unitCompatible !== false &&
      (!expectedUnit || areUnitsEquivalent(obs.unit, expectedUnit, obs.parameter));

    if (!compat) {
      incompatibleParams.push(`${obs.parameter} (${obs.value} ${obs.unit || "unknown unit"})`);
      continue;
    }

    const existing = latestByKey[effectiveKey];
    if (!existing || new Date(obs.date) >= new Date(existing.date)) {
      latestByKey[effectiveKey] = obs;
    }
  }

  return {
    matches: Object.values(latestByKey),
    incompatibleParams,
  };
}

/**
 * Runs evidence-based Clinical Risk Assessment across 5 core organ systems.
 * Uses ONLY verified extracted parameters in compatible units.
 */
async function runRiskAssessments(patientId, observations, patientProfile) {
  const gender = patientProfile?.gender;
  const expectedUnitsByKey = {
    fasting_glucose: "mg/dL",
    hba1c: "%",
    total_cholesterol: "mg/dL",
    ldl: "mg/dL",
    hdl: "mg/dL",
    triglycerides: "mg/dL",
    creatinine: "mg/dL",
    bun: "mg/dL",
    uric_acid: "mg/dL",
    hemoglobin: "g/dL",
    wbc: "/cumm",
    platelets: "/cumm",
    rbc: "million/cumm",
    pcv: "%",
    alt: "U/L",
    ast: "U/L",
    bilirubin: "mg/dL",
    alp: "U/L",
    tsh: "uIU/mL",
  };

  const panelCategories = [
    {
      riskType: "CARDIOMETABOLIC",
      title: "Cardiometabolic & Glycemic Screening",
      keys: ["fasting_glucose", "hba1c", "total_cholesterol", "ldl", "hdl", "triglycerides"],
      evaluate: (matches, incompatibleParams) => {
        if (matches.length === 0) {
          return {
            level: "INSUFFICIENT_DATA",
            score: null,
            summary:
              incompatibleParams.length > 0
                ? `Insufficient comparable data: Found ${incompatibleParams.join(", ")}, which uses an incompatible unit and cannot be scored reliably.`
                : "Insufficient diagnostic data: No fasting blood glucose, HbA1c, or lipid profile markers found on file.",
            contributingFactors: [],
            limitations:
              "Cardiometabolic screening requires blood sugar and lipid panels in compatible units.",
          };
        }

        const factors = [];
        let severityPoints = 0;
        const hdlMin = gender === "FEMALE" ? 50 : 40;

        for (const m of matches) {
          const p = m.parameter.toLowerCase();
          const val = typeof m.value === "number" ? m.value : parseFloat(m.value);
          if (isNaN(val)) continue;

          if (p.includes("glucose") || p.includes("fbs")) {
            if (val >= 126) {
              factors.push({
                parameter: m.parameter,
                value: m.value,
                unit: m.unit,
                referenceRange: m.referenceRange,
                status: "ELEVATED",
                finding: "Fasting glucose is in the elevated threshold (>= 126 mg/dL).",
              });
              severityPoints += 35;
            } else if (val >= 100) {
              factors.push({
                parameter: m.parameter,
                value: m.value,
                unit: m.unit,
                referenceRange: m.referenceRange,
                status: "ELEVATED",
                finding: "Fasting glucose is above standard normal range (100 - 125 mg/dL).",
              });
              severityPoints += 20;
            }
          }

          if (p.includes("hba1c")) {
            if (val >= 6.5) {
              factors.push({
                parameter: m.parameter,
                value: m.value,
                unit: m.unit,
                referenceRange: m.referenceRange,
                status: "ELEVATED",
                finding: "HbA1c is elevated (>= 6.5%).",
              });
              severityPoints += 40;
            } else if (val >= 5.7) {
              factors.push({
                parameter: m.parameter,
                value: m.value,
                unit: m.unit,
                referenceRange: m.referenceRange,
                status: "ELEVATED",
                finding: "HbA1c is in the borderline/prediabetes range (5.7 - 6.4%).",
              });
              severityPoints += 20;
            }
          }

          if (p.includes("cholesterol") && !p.includes("hdl") && !p.includes("ldl")) {
            if (val >= 240) {
              factors.push({
                parameter: m.parameter,
                value: m.value,
                unit: m.unit,
                referenceRange: m.referenceRange,
                status: "ELEVATED",
                finding: "Total cholesterol is high (>= 240 mg/dL).",
              });
              severityPoints += 20;
            } else if (val >= 200) {
              factors.push({
                parameter: m.parameter,
                value: m.value,
                unit: m.unit,
                referenceRange: m.referenceRange,
                status: "ELEVATED",
                finding: "Total cholesterol is borderline elevated (200 - 239 mg/dL).",
              });
              severityPoints += 10;
            }
          }

          if (p.includes("ldl") && val >= 100) {
            factors.push({
              parameter: m.parameter,
              value: m.value,
              unit: m.unit,
              referenceRange: m.referenceRange,
              status: "ELEVATED",
              finding: `LDL cholesterol (${val} mg/dL) is above optimal (< 100 mg/dL).`,
            });
            severityPoints += val >= 160 ? 25 : 12;
          }

          if (p.includes("triglyceride") && val >= 150) {
            factors.push({
              parameter: m.parameter,
              value: m.value,
              unit: m.unit,
              referenceRange: m.referenceRange,
              status: "ELEVATED",
              finding: "Triglycerides are elevated (>= 150 mg/dL).",
            });
            severityPoints += val >= 200 ? 15 : 8;
          }

          if (p.includes("hdl") && val < hdlMin) {
            factors.push({
              parameter: m.parameter,
              value: m.value,
              unit: m.unit,
              referenceRange: m.referenceRange,
              status: "LOW",
              finding: `HDL ('Good') cholesterol is below desirable threshold (< ${hdlMin} mg/dL).`,
            });
            severityPoints += 10;
          }
        }

        let level = "LOW";
        let score = 15;
        let summary = "All tested cardiometabolic markers are within standard reference ranges.";

        if (severityPoints >= 35) {
          level = "HIGH";
          score = Math.min(85, 50 + severityPoints);
          summary = `Cardiometabolic screening flagged ${factors.length} out-of-range parameter(s) requiring physician review.`;
        } else if (severityPoints > 0) {
          level = "MODERATE";
          score = Math.min(69, 45 + severityPoints);
          summary = `Borderline or mild out-of-range finding observed in ${factors.length} cardiometabolic parameter(s).`;
        }

        const incompatNote =
          incompatibleParams.length > 0
            ? ` Excluded incompatible-unit readings: ${incompatibleParams.join(", ")}.`
            : "";

        return {
          level,
          score,
          summary,
          contributingFactors: factors,
          limitations: `Evaluated from ${matches.length} verified parameter(s) on file.${incompatNote} Blood pressure and family history are not included in lab-only screening.`,
        };
      },
    },
    {
      riskType: "RENAL",
      title: "Renal Function & Filtration Screening",
      keys: ["creatinine", "bun", "uric_acid"],
      evaluate: (matches, incompatibleParams) => {
        if (matches.length === 0) {
          return {
            level: "INSUFFICIENT_DATA",
            score: null,
            summary:
              incompatibleParams.length > 0
                ? `Insufficient comparable data: Found ${incompatibleParams.join(", ")} in incompatible units.`
                : "Insufficient data: No Serum Creatinine or BUN markers found on file.",
            contributingFactors: [],
            limitations: "Renal screening requires creatinine/BUN blood tests in compatible units.",
          };
        }

        const factors = [];
        let severityPoints = 0;
        const creatMax = gender === "FEMALE" ? 1.1 : 1.3;

        for (const m of matches) {
          const p = m.parameter.toLowerCase();
          const val = typeof m.value === "number" ? m.value : parseFloat(m.value);
          if (isNaN(val)) continue;

          if (p.includes("creatinine") && val > creatMax) {
            factors.push({
              parameter: m.parameter,
              value: m.value,
              unit: m.unit,
              referenceRange: m.referenceRange,
              status: "ELEVATED",
              finding: `Serum creatinine (${val} mg/dL) exceeds reference limit (${creatMax} mg/dL).`,
            });
            severityPoints += 45;
          }

          if ((p.includes("bun") || p.includes("urea")) && val > 45) {
            factors.push({
              parameter: m.parameter,
              value: m.value,
              unit: m.unit,
              referenceRange: m.referenceRange,
              status: "ELEVATED",
              finding: `BUN (${val} mg/dL) is elevated above standard limit.`,
            });
            severityPoints += 25;
          }
        }

        let level = "LOW";
        let score = 12;
        let summary = "Available kidney filtration markers fall within expected normal limits.";

        if (severityPoints >= 40) {
          level = "HIGH";
          score = 80;
          summary = "Renal screening flagged elevated kidney waste markers. Physician review is strongly advised.";
        } else if (severityPoints > 0) {
          level = "MODERATE";
          score = 55;
          summary = "Mild variation in kidney markers noted. Discuss hydration and follow-up testing with your doctor.";
        }

        return {
          level,
          score,
          summary,
          contributingFactors: factors,
          limitations: `Assessed from ${matches.length} kidney parameter(s). eGFR and urine protein provide fuller context.`,
        };
      },
    },
    {
      riskType: "HEMATOLOGIC",
      title: "Hematologic & Immune Status Screening",
      keys: ["hemoglobin", "wbc", "platelets", "rbc", "pcv"],
      evaluate: (matches, incompatibleParams) => {
        if (matches.length === 0) {
          return {
            level: "INSUFFICIENT_DATA",
            score: null,
            summary:
              incompatibleParams.length > 0
                ? `Insufficient comparable data: Found ${incompatibleParams.join(", ")} in incompatible units.`
                : "Insufficient data: Complete Blood Count (CBC) parameters not on file.",
            contributingFactors: [],
            limitations: "Complete blood count required for hematologic evaluation.",
          };
        }

        const factors = [];
        let severityPoints = 0;
        const hbMin = gender === "MALE" ? 13.0 : 12.0;

        for (const m of matches) {
          const p = m.parameter.toLowerCase();
          const val = typeof m.value === "number" ? m.value : parseFloat(m.value);
          if (isNaN(val)) continue;

          if (p.includes("hemoglobin") && !p.includes("hba1c")) {
            if (val < 10.0) {
              factors.push({
                parameter: m.parameter,
                value: m.value,
                unit: m.unit,
                referenceRange: m.referenceRange,
                status: "LOW",
                finding: `Markedly low hemoglobin (${val} g/dL).`,
              });
              severityPoints += 40;
            } else if (val < hbMin) {
              factors.push({
                parameter: m.parameter,
                value: m.value,
                unit: m.unit,
                referenceRange: m.referenceRange,
                status: "LOW",
                finding: `Hemoglobin (${val} g/dL) is below expected range (>= ${hbMin} g/dL).`,
              });
              severityPoints += 20;
            }
          }

          if (p.includes("wbc") || p.includes("leucocyte")) {
            if (val > 11000) {
              factors.push({
                parameter: m.parameter,
                value: m.value,
                unit: m.unit,
                referenceRange: m.referenceRange,
                status: "ELEVATED",
                finding: `Elevated WBC count (${val} /cumm) can reflect infection or inflammation.`,
              });
              severityPoints += 25;
            } else if (val < 4000) {
              factors.push({
                parameter: m.parameter,
                value: m.value,
                unit: m.unit,
                referenceRange: m.referenceRange,
                status: "LOW",
                finding: `Low WBC count (${val} /cumm).`,
              });
              severityPoints += 25;
            }
          }

          if (p.includes("platelet") && val < 150000) {
            factors.push({
              parameter: m.parameter,
              value: m.value,
              unit: m.unit,
              referenceRange: m.referenceRange,
              status: "LOW",
              finding: `Platelet count (${val} /cumm) is below normal clotting threshold (150,000 /cumm).`,
            });
            severityPoints += 30;
          }
        }

        let level = "LOW";
        let score = 15;
        let summary = "Tested blood cell counts are within standard reference ranges.";

        if (severityPoints >= 35) {
          level = "HIGH";
          score = 80;
          summary = `Hematologic panel flagged ${factors.length} parameter(s) outside standard limits. Clinical review is advised.`;
        } else if (severityPoints > 0) {
          level = "MODERATE";
          score = 55;
          summary = `Mild variance observed in ${factors.length} blood count parameter(s).`;
        }

        return {
          level,
          score,
          summary,
          contributingFactors: factors,
          limitations: `Assessed from ${matches.length} blood cell parameter(s).`,
        };
      },
    },
    {
      riskType: "HEPATIC",
      title: "Hepatic (Liver) Panel Screening",
      keys: ["alt", "ast", "bilirubin", "alp"],
      evaluate: (matches, incompatibleParams) => {
        if (matches.length === 0) {
          return {
            level: "INSUFFICIENT_DATA",
            score: null,
            summary:
              incompatibleParams.length > 0
                ? `Insufficient comparable data: Found ${incompatibleParams.join(", ")} in incompatible units.`
                : "Insufficient data: Liver function enzymes (ALT, AST, Bilirubin) not tested.",
            contributingFactors: [],
            limitations: "Liver function test (LFT) panel required for assessment.",
          };
        }

        const factors = [];
        let severityPoints = 0;
        const altMax = gender === "FEMALE" ? 34 : 45;

        for (const m of matches) {
          const p = m.parameter.toLowerCase();
          const val = typeof m.value === "number" ? m.value : parseFloat(m.value);
          if (isNaN(val)) continue;

          if ((p.includes("alt") || p.includes("sgpt")) && val > altMax) {
            factors.push({
              parameter: m.parameter,
              value: m.value,
              unit: m.unit,
              referenceRange: m.referenceRange,
              status: "ELEVATED",
              finding: `SGPT / ALT is elevated (${val} U/L).`,
            });
            severityPoints += 25;
          }

          if (p.includes("bilirubin") && val > 1.2) {
            factors.push({
              parameter: m.parameter,
              value: m.value,
              unit: m.unit,
              referenceRange: m.referenceRange,
              status: "ELEVATED",
              finding: `Total bilirubin is elevated (${val} mg/dL).`,
            });
            severityPoints += 25;
          }
        }

        let level = "LOW";
        let score = 10;
        let summary = "Tested liver enzymes and bilirubin are within standard expected limits.";

        if (severityPoints >= 30) {
          level = "HIGH";
          score = 75;
          summary = "Liver enzymes or bilirubin are elevated above normal limits. Consult a doctor.";
        } else if (severityPoints > 0) {
          level = "MODERATE";
          score = 50;
          summary = "Mild elevation detected in liver markers. Discuss with your doctor.";
        }

        return {
          level,
          score,
          summary,
          contributingFactors: factors,
          limitations: `Assessed from ${matches.length} liver marker(s).`,
        };
      },
    },
    {
      riskType: "THYROID",
      title: "Thyroid Endocrine Screening",
      keys: ["tsh"],
      evaluate: (matches, incompatibleParams) => {
        if (matches.length === 0) {
          return {
            level: "INSUFFICIENT_DATA",
            score: null,
            summary:
              incompatibleParams.length > 0
                ? `Insufficient comparable data: Found ${incompatibleParams.join(", ")} in incompatible units.`
                : "Insufficient data: TSH level not tested in uploaded documents.",
            contributingFactors: [],
            limitations: "TSH blood test required for thyroid assessment.",
          };
        }

        const factors = [];
        let severityPoints = 0;

        for (const m of matches) {
          const val = typeof m.value === "number" ? m.value : parseFloat(m.value);
          if (isNaN(val)) continue;
          if (val > 4.5) {
            factors.push({
              parameter: m.parameter,
              value: m.value,
              unit: m.unit,
              referenceRange: m.referenceRange,
              status: "ELEVATED",
              finding: `TSH (${val} uIU/mL) is elevated above 4.5 uIU/mL.`,
            });
            severityPoints += 30;
          } else if (val < 0.4) {
            factors.push({
              parameter: m.parameter,
              value: m.value,
              unit: m.unit,
              referenceRange: m.referenceRange,
              status: "LOW",
              finding: `TSH (${val} uIU/mL) is below 0.4 uIU/mL.`,
            });
            severityPoints += 30;
          }
        }

        let level = "LOW";
        let score = 10;
        let summary = "TSH level is within standard reference limits (0.4 - 4.5 uIU/mL).";

        if (severityPoints > 0) {
          level = "MODERATE";
          score = 60;
          summary = "TSH value is outside reference limits. Free T3/T4 review with your doctor is recommended.";
        }

        return {
          level,
          score,
          summary,
          contributingFactors: factors,
          limitations: `Assessed from ${matches.length} TSH measurement(s).`,
        };
      },
    },
  ];

  const results = [];
  const sourceMap = new Map();
  for (const o of observations) {
    if (!sourceMap.has(o.reportId)) {
      sourceMap.set(o.reportId, {
        reportId: o.reportId,
        reportTitle: o.reportTitle,
        date: o.date,
      });
    }
  }
  const sources = Array.from(sourceMap.values());

  for (const cat of panelCategories) {
    const { matches, incompatibleParams } = getLatestCompatibleByKey(
      observations,
      cat.keys,
      expectedUnitsByKey
    );

    const evalResult = cat.evaluate(matches, incompatibleParams);

    const payload = {
      riskType: cat.riskType,
      title: cat.title,
      riskLevel: evalResult.level,
      riskScore: evalResult.score,
      score: evalResult.score,
      summary: evalResult.summary,
      explanationSummary: evalResult.summary,
      contributingFactors: evalResult.contributingFactors,
      sources: matches.length > 0 ? sources : [],
      limitations: evalResult.limitations,
      assessedAt: new Date().toISOString(),
      disclaimer: CLINICAL_DISCLAIMER,
    };

    const saved = await prisma.riskAssessment.create({
      data: {
        patientId,
        riskType: cat.riskType,
        riskScore: evalResult.score != null ? evalResult.score : undefined,
        explanation: JSON.stringify(payload),
      },
    });

    results.push({
      id: saved.id,
      ...payload,
      createdAt: saved.createdAt,
    });
  }

  return results;
}

/**
 * Returns comprehensive screening dashboard data for a patient.
 */
async function getPatientScreeningSummary(patientId) {
  const [patientProfile, aggregated, storedAssessments] = await Promise.all([
    prisma.patientProfile.findUnique({
      where: { id: patientId },
      select: { gender: true },
    }),
    aggregatePatientClinicalObservations(patientId),
    prisma.riskAssessment.findMany({
      where: {
        patientId,
        riskType: { in: ORGAN_PANEL_TYPES },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  const { observations, reports, records } = aggregated;
  const indicatorsData = computeHealthIndicators(observations, patientProfile?.gender);
  const trendsData = computeLongitudinalTrends(observations);

  const parsedHistory = storedAssessments.map((a) => {
    let parsedExp = null;
    try {
      parsedExp = JSON.parse(a.explanation);
    } catch {
      parsedExp = { summary: a.explanation };
    }

    const normalizedSources = Array.isArray(parsedExp?.sources)
      ? parsedExp.sources.map((s) =>
        typeof s === "string" ? { reportTitle: s, date: a.createdAt } : s
      )
      : [];

    const summaryText = parsedExp?.explanationSummary || parsedExp?.summary || "";

    return {
      id: a.id,
      riskType: a.riskType,
      title: parsedExp?.title || a.riskType,
      riskLevel: parsedExp?.riskLevel || "INSUFFICIENT_DATA",
      riskScore: a.riskScore ? Number(a.riskScore) : null,
      summary: summaryText,
      explanationSummary: summaryText,
      contributingFactors: parsedExp?.contributingFactors || [],
      sources: normalizedSources,
      limitations: parsedExp?.limitations || null,
      createdAt: a.createdAt,
      details: parsedExp,
    };
  });

  return {
    patientId,
    lastAssessedAt: parsedHistory.length > 0 ? parsedHistory[0].createdAt : null,
    indicators: indicatorsData.indicators,
    indicatorMetrics: {
      totalTracked: indicatorsData.totalStandardTracked,
      testedCount: indicatorsData.testedCount,
      abnormalCount: indicatorsData.abnormalCount,
      completenessRatio: indicatorsData.completenessRatio,
    },
    trends: trendsData,
    assessmentHistory: parsedHistory,
    totalReportsAnalyzed: reports.length,
    totalClinicalRecords: records.length,
    disclaimer: CLINICAL_DISCLAIMER,
  };
}

module.exports = {
  aggregatePatientClinicalObservations,
  computeHealthIndicators,
  computeLongitudinalTrends,
  runRiskAssessments,
  getPatientScreeningSummary,
  CLINICAL_DISCLAIMER,
};
