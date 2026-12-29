/**
 * HealthConnect AI - Medical Report Intelligence Service
 * Handles OCR & PDF text extraction, clinical lab measurement parsing,
 * sex-specific & printed reference range matching, unit compatibility,
 * and plain-language medical explanations.
 */

const fs = require("fs");
const path = require("path");
const pdfParse = require("pdf-parse");
const { createWorker } = require("tesseract.js");
const {
  getProviderInfo,
  callGeminiApi,
  callOpenAiApi,
} = require("./healthAiService");

// Standard verified clinical parameters with units, standard ranges, and sex-specific ranges
const CLINICAL_DICTIONARY = [
  {
    name: "Hemoglobin",
    aliases: ["hemoglobin", "haemoglobin", "hb", "hgb"],
    unit: "g/dL",
    standardRange: "13.0 - 17.0 g/dL (Adult Male), 12.0 - 15.5 g/dL (Adult Female)",
    lowThreshold: 12.0,
    highThreshold: 17.5,
    sexRanges: {
      MALE: { low: 13.0, high: 17.0, label: "13.0 - 17.0 g/dL (Adult Male)" },
      FEMALE: { low: 12.0, high: 15.5, label: "12.0 - 15.5 g/dL (Adult Female)" },
    },
    description: "Oxygen-carrying protein in red blood cells. Low values indicate anemia.",
  },
  {
    name: "Total Leucocyte Count (WBC)",
    aliases: [
      "wbc count",
      "total wbc",
      "white blood cell count",
      "wbc",
      "tlc",
      "total leucocyte count",
      "leucocyte count",
      "total leukocyte count",
      "leukocyte count",
    ],
    unit: "/cumm",
    standardRange: "4,000 - 11,000 /cumm",
    lowThreshold: 4000,
    highThreshold: 11000,
    allowThousandScaleConversion: true,
    description: "Immune defense cells that fight infections. Elevated levels often indicate infection or inflammation.",
  },
  {
    name: "Platelet Count",
    aliases: ["platelet count", "platelets", "plt"],
    unit: "/cumm",
    standardRange: "150,000 - 450,000 /cumm",
    lowThreshold: 150000,
    highThreshold: 450000,
    allowThousandScaleConversion: true,
    description: "Blood cell fragments essential for normal clotting. Low values increase bleeding tendencies.",
  },
  {
    name: "RBC Count",
    aliases: ["rbc count", "red blood cell count", "total rbc", "rbc"],
    unit: "million/cumm",
    standardRange: "4.5 - 5.5 million/cumm (Male), 4.0 - 5.0 million/cumm (Female)",
    lowThreshold: 4.0,
    highThreshold: 5.9,
    sexRanges: {
      MALE: { low: 4.5, high: 5.5, label: "4.5 - 5.5 million/cumm (Adult Male)" },
      FEMALE: { low: 4.0, high: 5.0, label: "4.0 - 5.0 million/cumm (Adult Female)" },
    },
    description: "Total count of mature oxygen-transporting erythrocytes.",
  },
  {
    name: "Packed Cell Volume (PCV / Hematocrit)",
    aliases: ["pcv", "hematocrit", "packed cell volume", "hct"],
    unit: "%",
    standardRange: "36.0 - 50.0 %",
    lowThreshold: 36.0,
    highThreshold: 50.0,
    sexRanges: {
      MALE: { low: 40.0, high: 50.0, label: "40.0 - 50.0 % (Adult Male)" },
      FEMALE: { low: 36.0, high: 46.0, label: "36.0 - 46.0 % (Adult Female)" },
    },
    description: "Percentage of whole blood volume occupied by red blood cells.",
  },
  {
    name: "Fasting Blood Glucose (FBS)",
    aliases: ["fasting blood sugar", "fasting blood glucose", "fasting glucose", "fbs", "glucose fasting"],
    unit: "mg/dL",
    standardRange: "70 - 99 mg/dL (Normal Fasting)",
    lowThreshold: 70,
    highThreshold: 100,
    description: "Blood sugar level after an overnight 8-10 hour fast. Values 100-125 suggest impaired fasting glucose.",
  },
  {
    name: "Post Prandial Blood Glucose (PPBS)",
    aliases: ["post prandial blood sugar", "ppbs", "glucose pp", "postprandial glucose"],
    unit: "mg/dL",
    standardRange: "< 140 mg/dL (Normal Post-Meal)",
    lowThreshold: 70,
    highThreshold: 140,
    description: "Blood sugar level measured 2 hours after a standard meal.",
  },
  {
    name: "HbA1c (Glycated Hemoglobin)",
    aliases: ["hba1c", "glycated hemoglobin", "glycosylated hemoglobin"],
    unit: "%",
    standardRange: "< 5.7 % (Normal), 5.7 - 6.4 % (Prediabetes), >= 6.5 % (Diabetes)",
    lowThreshold: 4.0,
    highThreshold: 5.7,
    description: "Reflects average blood sugar control over the preceding 2 to 3 months.",
  },
  {
    name: "Serum Creatinine",
    aliases: ["serum creatinine", "creatinine"],
    unit: "mg/dL",
    standardRange: "0.7 - 1.3 mg/dL (Male), 0.6 - 1.1 mg/dL (Female)",
    lowThreshold: 0.6,
    highThreshold: 1.3,
    sexRanges: {
      MALE: { low: 0.7, high: 1.3, label: "0.7 - 1.3 mg/dL (Adult Male)" },
      FEMALE: { low: 0.6, high: 1.1, label: "0.6 - 1.1 mg/dL (Adult Female)" },
    },
    description: "Byproduct of muscle metabolism filtered by the kidneys. Elevated levels indicate reduced kidney filtration.",
  },
  {
    name: "Blood Urea Nitrogen (BUN)",
    aliases: ["blood urea nitrogen", "bun", "blood urea", "urea"],
    unit: "mg/dL",
    standardRange: "15 - 45 mg/dL",
    lowThreshold: 10,
    highThreshold: 45,
    description: "Waste product from protein breakdown excreted by kidneys. Useful in evaluating hydration and renal status.",
  },
  {
    name: "Serum Uric Acid",
    aliases: ["serum uric acid", "uric acid"],
    unit: "mg/dL",
    standardRange: "3.5 - 7.2 mg/dL (Male), 2.6 - 6.0 mg/dL (Female)",
    lowThreshold: 2.5,
    highThreshold: 7.2,
    sexRanges: {
      MALE: { low: 3.5, high: 7.2, label: "3.5 - 7.2 mg/dL (Adult Male)" },
      FEMALE: { low: 2.6, high: 6.0, label: "2.6 - 6.0 mg/dL (Adult Female)" },
    },
    description: "Metabolite of purine metabolism. High levels can cause gouty arthritis or kidney stones.",
  },
  {
    name: "Total Cholesterol",
    aliases: ["total cholesterol", "serum cholesterol", "cholesterol"],
    unit: "mg/dL",
    standardRange: "< 200 mg/dL (Desirable)",
    lowThreshold: 100,
    highThreshold: 200,
    description: "Overall circulating cholesterol in bloodstream. High levels increase atherosclerotic risk.",
  },
  {
    name: "HDL Cholesterol ('Good')",
    aliases: ["hdl cholesterol", "hdl-c", "hdl"],
    unit: "mg/dL",
    standardRange: "> 40 mg/dL (Male), > 50 mg/dL (Female)",
    lowThreshold: 40,
    highThreshold: 100,
    sexRanges: {
      MALE: { low: 40, high: 100, label: "> 40 mg/dL (Adult Male)" },
      FEMALE: { low: 50, high: 100, label: "> 50 mg/dL (Adult Female)" },
    },
    description: "High-density lipoprotein that helps carry cholesterol away from arteries back to the liver.",
  },
  {
    name: "LDL Cholesterol ('Bad')",
    aliases: ["ldl cholesterol", "ldl-c", "ldl"],
    unit: "mg/dL",
    standardRange: "< 100 mg/dL (Optimal)",
    lowThreshold: 0,
    highThreshold: 100,
    description: "Low-density lipoprotein that contributes to fatty plaque buildup inside artery walls.",
  },
  {
    name: "Serum Triglycerides",
    aliases: ["serum triglycerides", "triglycerides", "tg"],
    unit: "mg/dL",
    standardRange: "< 150 mg/dL (Normal)",
    lowThreshold: 0,
    highThreshold: 150,
    description: "Common dietary lipid stored in fat cells. Elevated by high carbohydrate and caloric intake.",
  },
  {
    name: "Total Bilirubin",
    aliases: ["total bilirubin", "bilirubin total", "serum bilirubin"],
    unit: "mg/dL",
    standardRange: "0.2 - 1.2 mg/dL",
    lowThreshold: 0.1,
    highThreshold: 1.2,
    description: "Yellow pigment formed during the breakdown of hemoglobin. Elevated in liver dysfunction or hemolysis.",
  },
  {
    name: "SGPT / ALT",
    aliases: ["sgpt", "alt", "alanine aminotransferase"],
    unit: "U/L",
    standardRange: "< 45 U/L (Male), < 34 U/L (Female)",
    lowThreshold: 5,
    highThreshold: 45,
    sexRanges: {
      MALE: { low: 5, high: 45, label: "< 45 U/L (Adult Male)" },
      FEMALE: { low: 5, high: 34, label: "< 34 U/L (Adult Female)" },
    },
    description: "Liver enzyme released into blood upon hepatic cellular irritation or injury.",
  },
  {
    name: "SGOT / AST",
    aliases: ["sgot", "ast", "aspartate aminotransferase"],
    unit: "U/L",
    standardRange: "< 40 U/L",
    lowThreshold: 5,
    highThreshold: 40,
    description: "Enzyme found in liver, heart, and muscle tissue.",
  },
  {
    name: "Alkaline Phosphatase (ALP)",
    aliases: ["alkaline phosphatase", "alp"],
    unit: "U/L",
    standardRange: "44 - 147 U/L",
    lowThreshold: 40,
    highThreshold: 150,
    description: "Enzyme related to bile ducts and bone turnover.",
  },
  {
    name: "TSH (Thyroid Stimulating Hormone)",
    aliases: ["tsh", "thyroid stimulating hormone", "s.tsh"],
    unit: "uIU/mL",
    standardRange: "0.4 - 4.5 uIU/mL",
    lowThreshold: 0.4,
    highThreshold: 4.5,
    description: "Pituitary hormone that stimulates thyroid gland to produce T3/T4 hormones.",
  },
  {
    name: "Serum Calcium",
    aliases: ["serum calcium", "calcium total", "total calcium"],
    unit: "mg/dL",
    standardRange: "8.5 - 10.5 mg/dL",
    lowThreshold: 8.5,
    highThreshold: 10.5,
    description: "Essential mineral for bones, nerve conduction, muscle contraction, and cardiac rhythm.",
  },
  {
    name: "Serum Electrolytes (Sodium)",
    aliases: ["serum sodium", "sodium", "na+"],
    unit: "mEq/L",
    standardRange: "135 - 145 mEq/L",
    lowThreshold: 135,
    highThreshold: 145,
    description: "Major extracellular electrolyte regulating blood volume and osmotic balance.",
  },
  {
    name: "Serum Electrolytes (Potassium)",
    aliases: ["serum potassium", "potassium", "k+"],
    unit: "mEq/L",
    standardRange: "3.5 - 5.0 mEq/L",
    lowThreshold: 3.5,
    highThreshold: 5.0,
    description: "Crucial intracellular electrolyte governing neuromuscular function and myocardial stability.",
  },
  {
    name: "Erythrocyte Sedimentation Rate (ESR)",
    aliases: ["esr", "erythrocyte sedimentation rate"],
    unit: "mm/hr",
    standardRange: "0 - 15 mm/hr (Male), 0 - 20 mm/hr (Female)",
    lowThreshold: 0,
    highThreshold: 20,
    sexRanges: {
      MALE: { low: 0, high: 15, label: "0 - 15 mm/hr (Adult Male)" },
      FEMALE: { low: 0, high: 20, label: "0 - 20 mm/hr (Adult Female)" },
    },
    description: "Non-specific marker of systemic inflammation in the body.",
  },
];

function normalizeUnitToken(rawUnit) {
  if (!rawUnit || typeof rawUnit !== "string") return "";
  return rawUnit
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/µ/g, "u")
    .replace(/μ/g, "u");
}

function areUnitsEquivalent(rawUnit, standardUnit, parameterName = "") {
  const u = normalizeUnitToken(rawUnit);
  const std = normalizeUnitToken(standardUnit);
  if (!u) return true; // Unit omitted on line; treat as compatible with dictionary default
  if (u === std) return true;

  const equivalenceGroups = {
    "mg/dl": ["mg/dl", "mg%"],
    "g/dl": ["g/dl", "gm/dl", "g/100ml"],
    "u/l": ["u/l", "iu/l"],
    "uiu/ml": ["uiu/ml", "miu/l", "miu/ml", "uiu/cc"],
    "%": ["%", "percent"],
    "/cumm": ["/cumm", "cells/cumm", "/mm3", "cumm", "/ul", "cells/ul"],
    "million/cumm": ["million/cumm", "mill/cumm", "10^6/ul", "10*6/ul", "m/ul", "mill/ul", "10^6/mm3"],
    "meq/l": ["meq/l", "mmol/l"],
    "mm/hr": ["mm/hr", "mm/1sthr", "mm/h"],
  };

  const group = equivalenceGroups[std];
  if (!group) return u === std;
  if (std === "meq/l" && !/sodium|potassium|electrolyte/i.test(parameterName)) {
    return u === "meq/l";
  }
  return group.includes(u);
}

function isThousandScaleUnit(rawUnit) {
  const u = normalizeUnitToken(rawUnit);
  return (
    /^(?:x?10[\^*%"]3\/u?l|10\^?3\/mm3|k\/ul|k\/cumm|thou\/cumm|thou\/ul)$/i.test(u) ||
    u === "10%3/ul" ||
    u === '10"3/ul' ||
    u === "10*3/ul" ||
    u === "10^3/ul"
  );
}

function detectGenderFromText(rawText) {
  if (!rawText || typeof rawText !== "string") return null;
  const sexMatch = rawText.match(
    /(?:\b(?:sex|gender)\s*[:\-]\s*(male|female|m|f)\b|\b\d{1,3}\s*(?:y|yr|yrs|years)?\s*\/\s*(male|female)\b)/i
  );
  if (!sexMatch) return null;
  const token = (sexMatch[1] || sexMatch[2] || "").toUpperCase();
  if (token === "MALE" || token === "M") return "MALE";
  if (token === "FEMALE" || token === "F") return "FEMALE";
  return null;
}

function parsePrintedRangeBounds(rangeStr) {
  if (!rangeStr) return null;
  const betweenMatch = rangeStr.match(/([\d,]+(?:\.\d+)?)\s*(?:-|to)\s*([\d,]+(?:\.\d+)?)/i);
  if (betweenMatch) {
    const low = parseFloat(betweenMatch[1].replace(/,/g, ""));
    const high = parseFloat(betweenMatch[2].replace(/,/g, ""));
    if (!isNaN(low) && !isNaN(high) && high >= low) {
      return { low, high };
    }
  }
  const ltMatch = rangeStr.match(/<\s*=?\s*([\d,]+(?:\.\d+)?)/);
  if (ltMatch) {
    const high = parseFloat(ltMatch[1].replace(/,/g, ""));
    if (!isNaN(high)) return { low: 0, high };
  }
  const gtMatch = rangeStr.match(/>\s*=?\s*([\d,]+(?:\.\d+)?)/);
  if (gtMatch) {
    const low = parseFloat(gtMatch[1].replace(/,/g, ""));
    if (!isNaN(low)) return { low, high: Infinity };
  }
  return null;
}

/**
 * Extract text from document using PDF parser or Tesseract OCR
 */
async function extractTextFromDocument(filePath, mimeType, fileBuffer) {
  const result = {
    text: "",
    pageCount: 1,
    method: "unknown",
    error: null,
  };

  try {
    if (mimeType === "application/pdf") {
      const buffer = fileBuffer || fs.readFileSync(filePath);
      if (!buffer || buffer.length === 0) {
        result.method = "pdf_text_extraction";
        result.error = "Uploaded PDF file is empty (0 bytes).";
        return result;
      }

      let text = "";
      let pageCount = 1;

      if (typeof pdfParse === "function") {
        const pdfData = await pdfParse(buffer);
        text = String(pdfData.text || "").trim();
        pageCount = pdfData.numpages || 1;
      } else if (pdfParse && pdfParse.PDFParse) {
        const parser = new pdfParse.PDFParse({ data: buffer });
        try {
          const parsedData = await parser.getText();
          text = String(parsedData.text || "").trim();
          pageCount = parsedData.total || parsedData.pages?.length || 1;
        } finally {
          try {
            await parser.destroy();
          } catch {}
        }
      } else {
        throw new Error("PDF parser is not available.");
      }

      if (text.length > 5) {
        result.text = text;
        result.pageCount = pageCount;
        result.method = "pdf_text_extraction";
        return result;
      }

      result.text = text;
      result.pageCount = pageCount;
      result.method = "pdf_text_extraction";
      result.error =
        "This PDF contains no readable text layer (it may be a blank or flattened scanned document). For scanned papers, upload a clear PNG or JPG image for OCR.";
      return result;
    }

    if (
      mimeType.startsWith("image/") ||
      mimeType === "image/jpeg" ||
      mimeType === "image/png" ||
      mimeType === "image/webp"
    ) {
      let worker;
      try {
        const projectRoot = path.resolve(__dirname, "../../");
        const rootLangFile = path.join(projectRoot, "eng.traineddata");
        const workerOptions = fs.existsSync(rootLangFile)
          ? { langPath: projectRoot, cachePath: projectRoot }
          : undefined;

        worker = await createWorker("eng", 1, workerOptions);
        const ocrResult = await worker.recognize(filePath);
        await worker.terminate();

        const text = String(ocrResult.data?.text || "").trim();
        if (text.length > 5) {
          result.text = text;
          result.method = "tesseract_ocr";
          return result;
        }

        result.text = text;
        result.method = "tesseract_ocr";
        result.error =
          "OCR did not detect legible text in this image. Please ensure the document is clear, well-lit, in focus, and oriented upright.";
        return result;
      } catch (ocrErr) {
        if (worker) {
          try {
            await worker.terminate();
          } catch {}
        }
        result.method = "tesseract_ocr";
        result.error = `Optical Character Recognition could not read this image: ${ocrErr.message}`;
        return result;
      }
    }

    result.error = `Unsupported document MIME type: ${mimeType}. Please upload a PDF, PNG, JPG, or WebP medical file.`;
    return result;
  } catch (err) {
    result.error = `Document could not be parsed cleanly (${err.message}). Please upload a valid, uncorrupted PDF or clear image.`;
    return result;
  }
}

/**
 * Parse structured clinical lab measurements from raw extracted text.
 * Supports sex-specific ranges, printed ranges, unit extraction, and unit compatibility.
 */
function extractClinicalMeasurements(rawText, options = {}) {
  if (!rawText || typeof rawText !== "string") {
    return { measurements: [], rawTextSnippet: "", totalExtracted: 0 };
  }

  const effectiveGender =
    options.patientGender === "MALE" || options.patientGender === "FEMALE"
      ? options.patientGender
      : detectGenderFromText(rawText);

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const matched = [];
  const foundParameters = new Set();

  for (const item of CLINICAL_DICTIONARY) {
    if (foundParameters.has(item.name)) continue;

    for (const alias of item.aliases) {
      if (foundParameters.has(item.name)) break;

      const escapedAlias = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const aliasRegex = new RegExp(`(^|[^a-zA-Z0-9])${escapedAlias}([^a-zA-Z0-9]|$)`, "i");

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const match = line.match(aliasRegex);

        if (match) {
          const matchIndex = match.index + (match[1] ? match[1].length : 0);
          const lineSlice = line.slice(matchIndex + alias.length);
          const hasNumberOnLine = /\d/.test(lineSlice);
          const searchContext = hasNumberOnLine
            ? lineSlice
            : `${lineSlice} ${lines[i + 1] || ""}`;

          // Match numerical result and optional unit token (including OCR symbols like 10^3/uL, 10%3/uL, 10"3/uL, /cumm, mmol/L)
          const numberMatch = searchContext.match(
            /(?:[:=\-]\s*)?([\d,]+(?:\.\d+)?)\s*([a-zA-Z%/\^*"0-9µμ]+(?:\/[a-zA-Z0-9µμ]+)?)?/
          );

          if (numberMatch && numberMatch[1]) {
            const rawVal = numberMatch[1];
            const cleanNumStr = rawVal.replace(/,/g, "");
            let parsedNum = parseFloat(cleanNumStr);
            if (isNaN(parsedNum)) continue;

            // Avoid picking up a year in a date like "2026-01-15"
            const afterNumIdx = (numberMatch.index || 0) + numberMatch[0].length;
            const trailingSlice = searchContext.slice((numberMatch.index || 0), afterNumIdx + 6);
            if (/^\d{4}-\d{2}/.test(trailingSlice.trim())) continue;

            let extractedUnit = (numberMatch[2] || "").trim();
            // Strip trailing punctuation from unit, and ignore status words misread as unit
            extractedUnit = extractedUnit.replace(/[.,;:()\[\]]+$/g, "");
            if (
              /^(?:normal|high|low|elevated|borderline|desirable|optimal|negative|positive|ref|reference|range|to)$/i.test(
                extractedUnit
              ) ||
              /^\d+$/.test(extractedUnit)
            ) {
              extractedUnit = "";
            }

            // Look for printed reference range after the extracted value/unit
            const afterValContext = searchContext.slice((numberMatch.index || 0) + numberMatch[1].length);
            const printedRangeMatch = afterValContext.match(
              /(?:\(|\[)?\s*(?:(?:([\d,]+(?:\.\d+)?)\s*(?:-|to)\s*([\d,]+(?:\.\d+)?))|(?:[<>]=?\s*[\d,]+(?:\.\d+)?))\s*(?:\)|\])?/i
            );

            let printedRange = null;
            if (printedRangeMatch) {
              let rangeStr = printedRangeMatch[0].trim();
              if (rangeStr.startsWith("(") && !rangeStr.endsWith(")")) rangeStr = rangeStr.slice(1).trim();
              if (rangeStr.startsWith("[") && !rangeStr.endsWith("]")) rangeStr = rangeStr.slice(1).trim();
              if (rangeStr.endsWith(")") && !rangeStr.startsWith("(")) rangeStr = rangeStr.slice(0, -1).trim();
              if (rangeStr.endsWith("]") && !rangeStr.startsWith("[")) rangeStr = rangeStr.slice(0, -1).trim();
              printedRange = rangeStr;
            }

            // Handle thousand-scale WBC / Platelet units (e.g., 6.8 10^3/uL -> 6800 /cumm)
            let normalizedUnit = item.unit;
            let unitCompatible = true;
            let convertedFromThousandScale = false;

            if (extractedUnit) {
              if (item.allowThousandScaleConversion && isThousandScaleUnit(extractedUnit) && parsedNum < 1000) {
                parsedNum = Math.round(parsedNum * 1000);
                normalizedUnit = item.unit;
                unitCompatible = true;
                convertedFromThousandScale = true;
              } else if (areUnitsEquivalent(extractedUnit, item.unit, item.name)) {
                normalizedUnit = item.unit;
                unitCompatible = true;
              } else {
                // Preserve genuinely incompatible unit (e.g. mmol/L vs mg/dL) without fabricating a conversion
                normalizedUnit = extractedUnit;
                unitCompatible = false;
              }
            }

            // Select sex-specific standard range if applicable
            const sexRange =
              effectiveGender && item.sexRanges && item.sexRanges[effectiveGender]
                ? item.sexRanges[effectiveGender]
                : null;
            const defaultLow = sexRange ? sexRange.low : item.lowThreshold;
            const defaultHigh = sexRange ? sexRange.high : item.highThreshold;
            const defaultRangeLabel = sexRange ? sexRange.label : item.standardRange;
            const defaultRangeSource = sexRange
              ? `Standard Clinical Guideline (${effectiveGender === "MALE" ? "Male" : "Female"})`
              : "Standard Clinical Guideline";

            let rangeToDisplay = defaultRangeLabel;
            let rangeSource = defaultRangeSource;
            let evalLow = defaultLow;
            let evalHigh = defaultHigh;
            let canClassifyWithThresholds = unitCompatible;

            if (printedRange) {
              const parsedBounds = parsePrintedRangeBounds(printedRange);
              if (!unitCompatible && parsedBounds) {
                rangeToDisplay = `${printedRange} ${normalizedUnit}`;
                rangeSource = "Report Reference Range";
                evalLow = parsedBounds.low;
                evalHigh = parsedBounds.high;
                canClassifyWithThresholds = true;
              } else if (unitCompatible && !convertedFromThousandScale) {
                rangeToDisplay = printedRange;
                rangeSource = "Report Reference Range";
                // Use parsed printed bounds only if plausible for this unit scale
                if (
                  parsedBounds &&
                  (parsedBounds.high === Infinity || parsedBounds.high <= defaultHigh * 3) &&
                  parsedBounds.low >= defaultLow * 0.2
                ) {
                  evalLow = parsedBounds.low;
                  evalHigh = parsedBounds.high;
                }
              }
            }

            let status = "NORMAL";
            if (!canClassifyWithThresholds) {
              status = "INCOMPATIBLE_UNIT";
            } else if (parsedNum < evalLow) {
              status = "LOW";
            } else if (parsedNum > evalHigh) {
              status = "ELEVATED";
            }

            matched.push({
              parameter: item.name,
              value: parsedNum,
              unit: normalizedUnit,
              reportedValue: convertedFromThousandScale ? parseFloat(cleanNumStr) : parsedNum,
              reportedUnit: extractedUnit || normalizedUnit,
              unitCompatible,
              referenceRange: rangeToDisplay,
              rangeSource,
              status,
              description: item.description,
            });

            foundParameters.add(item.name);
            break;
          }
        }
      }
    }
  }

  const rawTextSnippet = rawText.slice(0, 1500) + (rawText.length > 1500 ? "..." : "");

  return {
    measurements: matched,
    totalExtracted: matched.length,
    detectedSex: effectiveGender || null,
    rawTextSnippet,
  };
}

/**
 * Generate a clear plain-language medical explanation using Gemini/OpenAI or Clinical Rule Engine
 */
async function generateReportExplanation(extractedData, reportTitle) {
  const providerInfo = getProviderInfo();
  const measurements = extractedData.measurements || [];
  const rawSnippet = extractedData.rawTextSnippet || "";

  if (providerInfo.configured) {
    const systemPrompt = `You are HealthConnect AI's Medical Report Explainer.
Your role is to explain clinical laboratory reports to patients in compassionate, clear, educational language.
CRITICAL MEDICAL SAFETY RULES:
1. Never fabricate laboratory values, test names, or patient facts. Only reference the extracted data provided.
2. DO NOT make definitive medical diagnoses or prescribe medications.
3. Clearly categorize which values appear within expected reference ranges and which are high or low.
4. Highlight questions the patient should bring to their next consultation with their doctor.
5. Emphasize that this explanation is educational decision support and does not replace their qualified physician.`;

    const userPrompt = `Document Title: ${reportTitle}
Extracted Laboratory Measurements:
${JSON.stringify(measurements, null, 2)}

Document Text Excerpt:
${rawSnippet}

Please provide an organized, educational explanation with:
1. "Summary": 2-3 sentences explaining what this panel measures in everyday terms.
2. "Key Observations": Bullet points explaining each detected measurement and its clinical relevance.
3. "Actionable Follow-up": Practical questions and recommendations to discuss with the doctor.`;

    try {
      let aiText = "";
      if (providerInfo.provider === "gemini") {
        aiText = await callGeminiApi(process.env.GEMINI_API_KEY, userPrompt, systemPrompt);
      } else if (providerInfo.provider === "openai") {
        aiText = await callOpenAiApi(process.env.OPENAI_API_KEY, userPrompt, systemPrompt);
      }

      return {
        isAiGenerated: true,
        provider: providerInfo.provider,
        summary: aiText,
        notice: `Generated via ${providerInfo.provider.toUpperCase()} AI model based on extracted document contents.`,
        disclaimer:
          "Medical Disclaimer: This AI Medical Report Intelligence interpretation provides educational decision support only. It is not a clinical diagnosis or a substitute for an evaluation by a qualified medical professional. For any urgent, worsening, or critical symptoms, seek immediate emergency medical care.",
      };
    } catch (aiErr) {
      console.warn(
        "AI generative API call failed, falling back to deterministic explanation:",
        aiErr.message
      );
    }
  }

  let summary = "";
  const normalItems = measurements.filter((m) => m.status === "NORMAL");
  const outsideItems = measurements.filter(
    (m) => m.status !== "NORMAL" && m.status !== "INCOMPATIBLE_UNIT"
  );
  const incompatibleItems = measurements.filter((m) => m.status === "INCOMPATIBLE_UNIT");

  if (measurements.length === 0) {
    summary =
      `We reviewed the document for standard laboratory markers, but no recognized blood count or biochemistry values could be extracted from this file.\n\n` +
      `Common reasons include unreadable or blurry scans, scanned PDFs without embedded text, radiology/imaging prose reports, or non-standard report layouts.\n\n` +
      `No missing values were estimated or invented. Please review the original file directly and share it with your doctor.`;
  } else {
    summary = `### Clinical Findings Overview\n\n`;
    summary += `We extracted **${measurements.length}** laboratory parameter${measurements.length === 1 ? "" : "s"} from your uploaded report.\n\n`;

    if (outsideItems.length > 0) {
      summary += `#### Values Requiring Physician Review (${outsideItems.length}):\n`;
      outsideItems.forEach((item) => {
        summary += `- **${item.parameter}**: Measured at **${item.value} ${item.unit}** (Reference: ${item.referenceRange}). Flagged as **${item.status}**. ${item.description}\n`;
      });
      summary += "\n";
    }

    if (normalItems.length > 0) {
      summary += `#### Values Within Standard Expected Range (${normalItems.length}):\n`;
      normalItems.forEach((item) => {
        summary += `- **${item.parameter}**: **${item.value} ${item.unit}** (Normal Range: ${item.referenceRange}).\n`;
      });
      summary += "\n";
    }

    if (incompatibleItems.length > 0) {
      summary += `#### Values With Different Measurement Units (${incompatibleItems.length}):\n`;
      incompatibleItems.forEach((item) => {
        summary += `- **${item.parameter}**: Measured at **${item.value} ${item.unit}**. This unit differs from standard reference ranges (${item.referenceRange}), so it was not auto-flagged.\n`;
      });
      summary += "\n";
    }

    summary +=
      `#### Next Steps & Doctor Consultation:\n` +
      `- Keep this report in your HealthConnect digital locker so your doctor can review the full history.\n` +
      `- If you have ongoing symptoms, schedule a consultation with your doctor to review these results in context.\n` +
      `- Do not change any prescription dosages without direct guidance from your doctor.`;
  }

  return {
    isAiGenerated: false,
    provider: "clinical-knowledge-engine",
    summary,
    notice: providerInfo.configured
      ? "AI provider experienced a connection issue; displaying deterministic explanation from verified clinical knowledge."
      : "No external AI provider is configured. Displaying deterministic explanation from verified clinical knowledge.",
    disclaimer:
      "Medical Disclaimer: This AI Medical Report Intelligence interpretation provides educational decision support only. It is not a clinical diagnosis or a substitute for an evaluation by a qualified medical professional. For any urgent, worsening, or critical symptoms, seek immediate emergency medical care.",
  };
}

module.exports = {
  extractTextFromDocument,
  extractClinicalMeasurements,
  generateReportExplanation,
  areUnitsEquivalent,
};
