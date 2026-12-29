/**
 * HealthConnect AI Healthcare Assistant Service
 * Provides deterministic emergency red-flag triage, medical education,
 * authorized report explanation, and AI provider integration (Google Gemini / OpenAI).
 */

const fs = require("fs");
const path = require("path");

const TYPO_REPLACEMENTS = [
  [/\bcheast\b/g, "chest"],
  [/\bchesst\b/g, "chest"],
  [/\bpresure\b/g, "pressure"],
  [/\bpreasure\b/g, "pressure"],
  [/\bpressur\b/g, "pressure"],
  [/\btightnes+\b/g, "tightness"],
  [/\btighness\b/g, "tightness"],
  [/\bheavines+\b/g, "heaviness"],
  [/\bheavyness\b/g, "heaviness"],
  [/\bbrething\b/g, "breathing"],
  [/\bbreathng\b/g, "breathing"],
  [/\bbreating\b/g, "breathing"],
  [/\bbreatheing\b/g, "breathing"],
  [/\bbreathin\b/g, "breathing"],
  [/\bbreth\b/g, "breath"],
  [/\bbrethe\b/g, "breathe"],
  [/\bshortnes+\b/g, "shortness"],
  [/\bshorness\b/g, "shortness"],
  [/\bbreathlesnes+\b/g, "breathlessness"],
  [/\bdificulty\b/g, "difficulty"],
  [/\bdiffculty\b/g, "difficulty"],
  [/\bdifficulity\b/g, "difficulty"],
  [/\bdificult\b/g, "difficult"],
  [/\bdroopng\b/g, "drooping"],
  [/\bdroping\b/g, "drooping"],
  [/\bfacal\b/g, "facial"],
  [/\bweaknes+\b/g, "weakness"],
  [/\bweakeness\b/g, "weakness"],
  [/\bnumbnes+\b/g, "numbness"],
  [/\bspeach\b/g, "speech"],
  [/\bspech\b/g, "speech"],
  [/\bslured\b/g, "slurred"],
  [/\bslurrd\b/g, "slurred"],
  [/\bunconciousness\b/g, "unconsciousness"],
  [/\bunconsiousness\b/g, "unconsciousness"],
  [/\bunconcious\b/g, "unconscious"],
  [/\bunconsious\b/g, "unconscious"],
  [/\bunconscous\b/g, "unconscious"],
  [/\bconciousness\b/g, "consciousness"],
  [/\bconsiousness\b/g, "consciousness"],
  [/\bbleading\b/g, "bleeding"],
  [/\bbleedng\b/g, "bleeding"],
  [/\buncontroled\b/g, "uncontrolled"],
  [/\bseziures?\b/g, (m) => (m.endsWith("s") ? "seizures" : "seizure")],
  [/\bsiezures?\b/g, (m) => (m.endsWith("s") ? "seizures" : "seizure")],
  [/\bseisures?\b/g, (m) => (m.endsWith("s") ? "seizures" : "seizure")],
  [/\bseizur\b/g, "seizure"],
  [/\balergic\b/g, "allergic"],
  [/\ballergc\b/g, "allergic"],
  [/\banaphylaxsis\b/g, "anaphylaxis"],
  [/\banaphilaxis\b/g, "anaphylaxis"],
  [/\banaphalaxis\b/g, "anaphylaxis"],
  [/\bsweling\b/g, "swelling"],
  [/\bswelng\b/g, "swelling"],
  [/\btounge\b/g, "tongue"],
  [/\btoungue\b/g, "tongue"],
  [/\bthrote\b/g, "throat"],
  [/\bfaintng\b/g, "fainting"],
  [/\bparalisis\b/g, "paralysis"],
];

function normalizeClinicalText(text) {
  if (!text || typeof text !== "string") return "";
  let normalized = text
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[-–—_/]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  for (const [pattern, replacement] of TYPO_REPLACEMENTS) {
    normalized = normalized.replace(pattern, replacement);
  }
  return normalized;
}

function splitIntoClauses(normalizedText) {
  return normalizedText
    .split(/[.;!?\n]+|\b(?:but|however|except|although|whereas)\b|,(?=\s*(?:no|not|without|denies|denied|never|neither|nor)\b)/i)
    .map((c) => c.trim())
    .filter(Boolean);
}

const NEGATION_PREFIX_RE =
  /(?:^|\b)(?:no|not|without|denies|denied|deny|never|neither|nor|absence of|free of|negative for|ruled out|no sign of|no signs of|no history of)\s+(?:any\s+|significant\s+|severe\s+|new\s+|sudden\s+)?(?:\w+\s+){0,2}$/i;

const POSITIVE_INABILITY_RE =
  /\b(?:cannot|can't|unable to|not able to|not breathing|won't stop|will not stop|won't wake|not waking|uncontrolled|uncontrollable)\b/i;

function matchPatternInClause(clause, regex) {
  const flags = regex.flags.includes("g") ? regex.flags : `${regex.flags}g`;
  const globalRe = new RegExp(regex.source, flags);
  let m;
  while ((m = globalRe.exec(clause)) !== null) {
    const matchedText = m[0];
    const prefix = clause.slice(Math.max(0, m.index - 45), m.index);
    const isPositiveInability = POSITIVE_INABILITY_RE.test(matchedText);
    if (!isPositiveInability && NEGATION_PREFIX_RE.test(prefix)) {
      continue;
    }
    return matchedText;
  }
  return null;
}

const EMERGENCY_RED_FLAG_RULES = [
  {
    id: "CHEST_SYMPTOMS",
    label: "Chest pain, pressure, tightness, or heaviness",
    warningSign: "Chest pain, pressure, tightness, squeezing, or heaviness",
    patterns: [
      /\bchest\s+(?:[a-z]+\s+){0,3}?(?:pain|pressure|tightness|tight|heaviness|heavy|squeezing|crushing|discomfort|ache|burning|angina)\b/i,
      /\b(?:pain|pressure|tightness|tight|heaviness|heavy|squeezing|crushing|discomfort)\s+(?:[a-z]+\s+){0,3}?(?:in|across|on|over)\s+(?:my\s+|the\s+|center\s+of\s+|left\s+)?chest\b/i,
      /\b(?:heart attack|cardiac arrest|acute angina)\b/i,
    ],
  },
  {
    id: "BREATHING_DIFFICULTY",
    label: "Difficulty breathing or shortness of breath",
    warningSign: "Shortness of breath, labored breathing, or inability to catch your breath",
    patterns: [
      /\b(?:shortness|short)\s+of\s+breath\b/i,
      /\b(?:difficulty|trouble|hard|labored|struggling)\s+(?:in\s+|with\s+|to\s+)?(?:breathing|breathe)\b/i,
      /\bbreathing\s+(?:difficulty|trouble|distress|problems?|is\s+hard|is\s+difficult)\b/i,
      /\b(?:cannot|can't|unable\s+to|not\s+able\s+to)\s+breathe\b/i,
      /\bnot\s+breathing\b/i,
      /\b(?:breathless|breathlessness|gasping\s+for\s+air|air\s+hunger|suffocating|choking)\b/i,
    ],
  },
  {
    id: "STROKE_FACIAL_OR_ONE_SIDED",
    label: "Sudden facial drooping or one-sided weakness",
    warningSign: "Sudden facial drooping, asymmetry, or one-sided arm/leg weakness or numbness",
    patterns: [
      /\b(?:face|facial)\s+(?:[a-z]+\s+){0,2}?(?:droop|drooping|sagging|asymmetry|paralysis|numbness|weakness)\b/i,
      /\bdrooping\s+(?:of\s+(?:the\s+)?)?(?:face|mouth|eye|eyelid)\b/i,
      /\bone\s+sided\s+(?:weakness|numbness|paralysis)\b/i,
      /\b(?:weakness|numbness|paralysis)\s+(?:on|in|of)\s+(?:one|the\s+left|the\s+right|left|right)\s+side\b/i,
      /\bsudden\s+(?:left|right)?\s*(?:arm|leg|hand|facial|face)?\s*(?:weakness|numbness|paralysis)\b/i,
      /\b(?:left|right)\s+(?:arm|leg|face|side)\s+(?:is\s+|feels\s+)?(?:weak|numb|paralyzed|drooping)\b/i,
      /\b(?:hemiparesis|hemiplegia|stroke\s+symptoms?)\b/i,
    ],
  },
  {
    id: "SPEECH_DIFFICULTY",
    label: "Sudden speech difficulty",
    warningSign: "Sudden slurred speech, garbled words, or inability to speak clearly",
    patterns: [
      /\b(?:sudden|new)?\s*speech\s+(?:difficulty|disturbance|impairment|loss|problems?|slurring)\b/i,
      /\bslurred\s+speech\b/i,
      /\b(?:words|speech)\s+(?:are\s+|is\s+)?(?:slurred|garbled|confused)\b/i,
      /\b(?:difficulty|trouble|hard|unable|cannot|can't)\s+(?:to\s+|in\s+)?(?:speak|speaking|talk|talking|forming\s+words)\b/i,
      /\b(?:loss\s+of\s+speech|aphasia|inability\s+to\s+speak)\b/i,
    ],
  },
  {
    id: "LOSS_OF_CONSCIOUSNESS",
    label: "Loss of consciousness",
    warningSign: "Fainting, blacking out, unresponsiveness, or loss of consciousness",
    patterns: [
      /\b(?:loss\s+of\s+consciousness|lost\s+consciousness)\b/i,
      /\b(?:unconscious|unconsciousness|unresponsive)\b/i,
      /\b(?:passed\s+out|passing\s+out|blacked\s+out|blacking\s+out|syncope)\b/i,
      /\b(?:fainted|fainting)\b/i,
      /\b(?:collapsed\s+and\s+(?:not\s+responding|unresponsive)|won't\s+wake\s+up|not\s+waking\s+up)\b/i,
    ],
  },
  {
    id: "SEVERE_BLEEDING",
    label: "Severe uncontrolled bleeding",
    warningSign: "Heavy or uncontrolled bleeding, or coughing/vomiting blood",
    patterns: [
      /\b(?:severe|heavy|uncontrolled|uncontrollable|profuse|massive|nonstop|non\s+stop|arterial|gushing)\s+bleeding\b/i,
      /\bbleeding\s+(?:severely|heavily|uncontrollably|profusely|nonstop|won't\s+stop|will\s+not\s+stop)\b/i,
      /\b(?:coughing\s+up\s+blood|vomiting\s+blood|blood\s+in\s+vomit|hemoptysis|hematemesis)\b/i,
    ],
  },
  {
    id: "SEIZURES",
    label: "Seizures",
    warningSign: "Seizures, convulsions, or uncontrolled shaking episodes",
    patterns: [
      /\b(?:seizure|seizures|convulsion|convulsions|convulsing|epileptic\s+fit|having\s+a\s+fit|status\s+epilepticus)\b/i,
    ],
  },
  {
    id: "SEVERE_ALLERGIC_BREATHING",
    label: "Severe allergic reaction with breathing difficulty",
    warningSign: "Severe allergic reaction (anaphylaxis), throat/tongue swelling, or airway tightness",
    patterns: [
      /\b(?:anaphylaxis|anaphylactic)\b/i,
      /\bsevere\s+allergic\s+reaction\b/i,
      /\b(?:throat|tongue|airway|lips)\s+(?:is\s+|are\s+)?(?:swelling|swollen|closing)\b/i,
      /\bswelling\s+of\s+(?:the\s+)?(?:throat|tongue|airway)\b/i,
    ],
    comboCheck: (clauses) => {
      const joined = clauses.join(" ; ");
      const hasAllergy = /\b(?:allergic\s+reaction|allergy|hives|bee\s+sting|food\s+allergy|drug\s+allergy)\b/i;
      const hasAirway = /\b(?:breathing|breath|wheezing|stridor|throat|tongue|swelling|swollen|choking|tightness)\b/i;
      const allergyMatch = matchPatternInClause(joined, hasAllergy);
      const airwayMatch = matchPatternInClause(joined, hasAirway);
      if (allergyMatch && airwayMatch) {
        return `${allergyMatch} + ${airwayMatch}`;
      }
      return null;
    },
  },
  {
    id: "TOXIC_OVERDOSE",
    label: "Suspected poisoning or overdose",
    warningSign: "Suspected medication overdose or poisoning",
    patterns: [/\b(?:overdose|poisoning|ingested\s+poison)\b/i],
  },
];

/**
 * Deterministic Emergency Red-Flag Safety Layer.
 * Evaluates normalized clauses with negation awareness BEFORE ordinary scoring.
 */
function assessEmergencyRedFlags(text) {
  if (!text || typeof text !== "string") {
    return { isEmergency: false, matchedRules: [], detectedSignals: [] };
  }

  const normalized = normalizeClinicalText(text);
  const clauses = splitIntoClauses(normalized);

  const matchedRules = [];
  const detectedSignals = [];

  for (const rule of EMERGENCY_RED_FLAG_RULES) {
    let matchedPhrase = null;

    for (const clause of clauses) {
      for (const pattern of rule.patterns) {
        const hit = matchPatternInClause(clause, pattern);
        if (hit) {
          matchedPhrase = hit;
          break;
        }
      }
      if (matchedPhrase) break;
    }

    if (!matchedPhrase && typeof rule.comboCheck === "function") {
      matchedPhrase = rule.comboCheck(clauses);
    }

    if (matchedPhrase) {
      matchedRules.push({
        id: rule.id,
        label: rule.label,
        warningSign: rule.warningSign,
        matchedPhrase,
      });
      detectedSignals.push(matchedPhrase);
    }
  }

  return {
    isEmergency: matchedRules.length > 0,
    matchedRules,
    detectedSignals,
  };
}

/**
 * Backwards-compatible emergency check used by chat and triage.
 */
function checkEmergencyWarning(text) {
  const redFlags = assessEmergencyRedFlags(text);
  if (!redFlags.isEmergency) return null;

  const flagLabels = redFlags.matchedRules.map((r) => r.label).join("; ");
  return {
    isEmergency: true,
    detectedKeyword: redFlags.detectedSignals[0],
    matchedRedFlags: redFlags.matchedRules.map((r) => r.label),
    warning:
      `EMERGENCY WARNING (${flagLabels}): These symptoms can be a sign of a life-threatening emergency. Please seek immediate emergency medical care and call 112 (India National Emergency) or go to the nearest emergency room right away. This is automated triage, not a medical diagnosis.`,
  };
}

/**
 * Complete deterministic Symptom Triage Assessment.
 * Emergency red flags run FIRST and ALWAYS override ordinary scoring.
 */
function assessSymptomUrgency(symptomsText) {
  const redFlags = assessEmergencyRedFlags(symptomsText);

  if (redFlags.isEmergency) {
    const matchedLabels = redFlags.matchedRules.map((r) => r.label);
    const warningSigns = redFlags.matchedRules.map((r) => r.warningSign);
    return {
      riskType: "SYMPTOM_SCREENING",
      riskScore: 95,
      urgency: "EMERGENCY",
      isEmergency: true,
      matchedRedFlags: matchedLabels,
      importantWarningSigns: warningSigns,
      recommendedAction:
        "Call 112 (India National Emergency) immediately or go to the nearest emergency hospital right away. Do not drive yourself if symptoms are severe.",
      explanation:
        `Emergency warning signs detected (${matchedLabels.join(", ")}). Seek immediate emergency medical assistance by calling 112 or going directly to the nearest emergency department. Do not delay care. Note: This is automated triage for safety guidance only, not a medical diagnosis.`,
      emergencyNumber: "112",
      isAutomatedTriage: true,
      isClinicallyValidated: false,
      isMedicalDiagnosis: false,
    };
  }

  const normalized = normalizeClinicalText(symptomsText);
  const clauses = splitIntoClauses(normalized);

  const urgentRules = [
    {
      pattern: /\b(?:high\s+fever|fever\s+(?:over|above)\s+(?:102|103|104)|persistent\s+fever)\b/i,
      label: "High or persistent fever",
    },
    {
      pattern: /\b(?:persistent\s+vomiting|cannot\s+keep\s+(?:fluids|water|food)\s+down|incessant\s+vomiting)\b/i,
      label: "Persistent vomiting or inability to keep fluids down",
    },
    {
      pattern: /\b(?:severe\s+abdominal\s+pain|severe\s+stomach\s+pain|intense\s+belly\s+pain)\b/i,
      label: "Severe abdominal pain",
    },
    {
      pattern: /\b(?:severe\s+dehydration|dehydration|not\s+urinating|dark\s+urine\s+and\s+dizziness)\b/i,
      label: "Signs of dehydration",
    },
    {
      pattern: /\b(?:blood\s+in\s+(?:stool|urine)|black\s+tarry\s+stool)\b/i,
      label: "Blood in stool or urine",
    },
    {
      pattern: /\b(?:severe\s+headache|worst\s+headache|stiff\s+neck|confusion|disoriented)\b/i,
      label: "Severe headache, stiff neck, or confusion",
    },
    {
      pattern: /\b(?:worsening\s+pain|severe\s+pain|high\s+blood\s+pressure\s+with\s+headache)\b/i,
      label: "Worsening or severe pain",
    },
  ];

  const matchedUrgent = [];
  for (const clause of clauses) {
    for (const rule of urgentRules) {
      if (matchPatternInClause(clause, rule.pattern)) {
        matchedUrgent.push(rule.label);
      }
    }
  }

  if (matchedUrgent.length > 0) {
    return {
      riskType: "SYMPTOM_SCREENING",
      riskScore: 65,
      urgency: "URGENT",
      isEmergency: false,
      matchedRedFlags: [],
      importantWarningSigns: [
        "Chest pain, pressure, or tightness",
        "Shortness of breath or trouble breathing",
        "Confusion, fainting, facial drooping, or sudden weakness",
      ],
      recommendedAction:
        "Arrange a same-day consultation with a qualified doctor or visit an urgent care clinic.",
      explanation:
        `Prompt medical evaluation is recommended based on your symptoms (${[...new Set(matchedUrgent)].join(", ")}). Please contact a doctor today for proper assessment. Seek immediate emergency care (call 112) if any breathing trouble, chest discomfort, or confusion develops. Note: This is automated triage, not a medical diagnosis.`,
      emergencyNumber: "112",
      isAutomatedTriage: true,
      isClinicallyValidated: false,
      isMedicalDiagnosis: false,
    };
  }

  return {
    riskType: "SYMPTOM_SCREENING",
    riskScore: 25,
    urgency: "ROUTINE",
    isEmergency: false,
    matchedRedFlags: [],
    importantWarningSigns: [
      "Chest pain, pressure, tightness, or heaviness",
      "Difficulty breathing or shortness of breath",
      "Sudden facial drooping, one-sided weakness, or slurred speech",
      "Fainting, seizures, or severe uncontrolled bleeding",
    ],
    recommendedAction:
      "Monitor how you feel, stay hydrated and rest, and schedule a doctor appointment if symptoms continue or bother you.",
    explanation:
      "No emergency red-flag symptoms were identified in what you described. However, automated triage cannot rule out all medical conditions and is not a diagnosis. If your symptoms continue, feel unusual, or concern you, please consult a qualified doctor. If any emergency warning signs appear, call 112 immediately.",
    emergencyNumber: "112",
    isAutomatedTriage: true,
    isClinicallyValidated: false,
    isMedicalDiagnosis: false,
  };
}

const CURATED_KNOWLEDGE_BASE = {
  hba1c: {
    term: "HbA1c (Glycated Hemoglobin)",
    category: "Blood Sugar & Diabetes Test",
    aliases: ["hba1c", "a1c", "glycated hemoglobin", "glycosylated hemoglobin", "blood sugar average", "3 month sugar"],
    summary:
      "HbA1c measures your average blood sugar (glucose) levels over the past 2 to 3 months. It checks how much glucose is attached to hemoglobin, the oxygen-carrying protein in red blood cells.",
    keyPoints: [
      "Why it is tested: To screen for prediabetes or diabetes, and to see how well blood sugar has been controlled over time.",
      "Normal range: Below 5.7%",
      "Prediabetes range: 5.7% to 6.4%",
      "Diabetes range: 6.5% or higher (usually confirmed on repeat testing)",
      "Unlike a single fasting sugar test, HbA1c is not affected by what you ate yesterday and does not require fasting.",
    ],
    guidance:
      "Share your HbA1c result with your doctor alongside your fasting blood sugar. Depending on your result, your doctor may recommend nutrition, physical activity, repeat testing, or medication.",
  },
  cbc: {
    term: "Complete Blood Count (CBC)",
    category: "Routine Blood Test",
    aliases: ["cbc", "complete blood count", "hemogram", "hemoglobin", "haemoglobin", "platelet", "platelets", "wbc", "white blood cell", "rbc"],
    summary:
      "A Complete Blood Count (CBC) checks the main cells circulating in your blood—red blood cells, white blood cells, and platelets—to evaluate overall blood health and detect conditions like anemia, infection, or clotting issues.",
    keyPoints: [
      "Hemoglobin (Hb) & Red Blood Cells (RBC): Carry oxygen throughout your body. Low levels can indicate anemia.",
      "White Blood Cells (WBC / TLC): Fight infections. High counts often reflect infection or inflammation.",
      "Platelets: Help blood clot to stop bleeding. Low counts can increase bruising or bleeding risk.",
      "Red Blood Cell Indices (MCV, MCH, MCHC): Describe the size and hemoglobin content of red blood cells.",
    ],
    guidance:
      "A CBC does not require fasting. Always review mild variations with your doctor in the context of how you feel and prior results.",
  },
  lipid: {
    term: "Lipid Profile (Cholesterol Panel)",
    category: "Heart & Cholesterol Test",
    aliases: ["lipid profile", "lipid panel", "lipid", "cholesterol", "triglycerides", "triglyceride", "ldl", "hdl"],
    summary:
      "A Lipid Profile measures different types of fats (lipids) in your blood to help assess your heart and blood vessel (cardiovascular) risk.",
    keyPoints: [
      "Total Cholesterol: Overall cholesterol level in the blood (desirable is generally below 200 mg/dL).",
      "LDL ('Bad') Cholesterol: Excess LDL can build up inside artery walls (optimal is generally below 100 mg/dL).",
      "HDL ('Good') Cholesterol: Helps remove excess cholesterol from the bloodstream.",
      "Triglycerides: Blood fats influenced by diet, sugar/carbohydrate intake, and metabolism (normal is generally below 150 mg/dL).",
    ],
    guidance:
      "Doctors sometimes request a 9–12 hour overnight fast before a lipid profile. Results are interpreted alongside age, blood pressure, and blood sugar.",
  },
  creatinine: {
    term: "Serum Creatinine & Kidney Function (KFT)",
    category: "Kidney Health Test",
    aliases: ["creatinine", "kidney function", "kft", "rft", "renal function", "egfr", "bun", "blood urea"],
    summary:
      "Creatinine is a normal waste product from muscle activity that healthy kidneys filter out of the blood. Measuring it helps check how well your kidneys are filtering.",
    keyPoints: [
      "Typical Adult Range: About 0.7 to 1.3 mg/dL for men and 0.6 to 1.1 mg/dL for women (varies slightly by lab and muscle mass).",
      "eGFR (Estimated Glomerular Filtration Rate): Uses creatinine, age, and sex to estimate kidney filtering capacity.",
      "Temporary rises can occur with dehydration, intense exercise, or certain medications.",
    ],
    guidance:
      "Stay well hydrated and discuss any persistently elevated creatinine or BUN levels with a qualified physician.",
  },
  hypertension: {
    term: "Blood Pressure & Hypertension",
    category: "Heart & Circulation",
    aliases: ["blood pressure", "hypertension", "bp", "systolic", "diastolic"],
    summary:
      "Blood pressure measures the force of blood pushing against your artery walls. It is written as two numbers: systolic (top number, when the heart beats) over diastolic (bottom number, when the heart rests between beats).",
    keyPoints: [
      "Normal: Below 120/80 mmHg",
      "Elevated: Systolic 120–129 and Diastolic below 80 mmHg",
      "Stage 1 High Blood Pressure Range: Systolic 130–139 or Diastolic 80–89 mmHg",
      "Stage 2 High Blood Pressure Range: Systolic 140 or higher, or Diastolic 90 mmHg or higher",
    ],
    guidance:
      "A single high reading does not diagnose hypertension. Sit quietly for 5 minutes and repeat the reading on separate days, then share a log of readings with your doctor.",
  },
  dehydration: {
    term: "Dehydration & Fluid Balance",
    category: "Preventive Care",
    aliases: ["dehydration", "hydration", "ors", "electrolytes", "fluid balance"],
    summary:
      "Dehydration happens when your body loses more water and electrolytes than you take in, which can affect energy, blood pressure, and kidney function.",
    keyPoints: [
      "Early signs: Thirst, dry mouth, dark yellow urine, mild headache, and fatigue.",
      "Moderate signs: Dizziness when standing up, dry skin, and urinating less often.",
      "Severe signs: Confusion, fainting, rapid heartbeat, or inability to keep fluids down (needs urgent medical care).",
    ],
    guidance:
      "Sip water steadily throughout the day. During heat, heavy sweating, diarrhea, or vomiting, Oral Rehydration Salts (ORS) help replace lost electrolytes safely.",
  },
  mri: {
    term: "MRI (Magnetic Resonance Imaging)",
    category: "Imaging Scan",
    aliases: ["mri", "magnetic resonance", "mri scan"],
    summary:
      "An MRI scan uses strong magnets and radio waves (without X-ray radiation) to create detailed pictures of soft tissues and organs inside the body.",
    keyPoints: [
      "Uses no ionizing radiation (unlike CT scans or X-rays).",
      "Especially helpful for viewing the brain, spine, joints, ligaments, and internal organs.",
      "Always inform the radiology team if you have metal implants, a pacemaker, or claustrophobia.",
    ],
    guidance:
      "A radiologist reviews the images and sends a formal written report to your doctor.",
  },
  thyroid: {
    term: "Thyroid Function & TSH",
    category: "Hormone & Metabolism Test",
    aliases: ["tsh", "thyroid", "hypothyroidism", "hyperthyroidism", "t3", "t4"],
    summary:
      "TSH (Thyroid Stimulating Hormone) is produced by the pituitary gland to regulate how much thyroid hormone your thyroid gland makes, controlling metabolism and energy.",
    keyPoints: [
      "Typical Adult Range: About 0.4 to 4.5 uIU/mL (ranges vary slightly by lab).",
      "High TSH often suggests an underactive thyroid (hypothyroidism).",
      "Low TSH can suggest an overactive thyroid (hyperthyroidism).",
    ],
    guidance:
      "Doctors often review TSH alongside Free T4 or Free T3 before deciding on treatment.",
  },
  liver: {
    term: "Liver Function Tests (LFT)",
    category: "Liver Health Test",
    aliases: ["lft", "liver function", "sgpt", "sgot", "alt", "ast", "bilirubin"],
    summary:
      "Liver Function Tests check enzymes (such as SGPT/ALT and SGOT/AST) and bilirubin in the blood to see how well your liver is processing nutrients and clearing waste.",
    keyPoints: [
      "ALT (SGPT) & AST (SGOT): Enzymes released when liver cells are irritated or inflamed.",
      "Bilirubin: A yellow pigment cleared by the liver; high levels can cause jaundice.",
      "Mild changes can occur from fatty liver, medications, alcohol, or infections.",
    ],
    guidance:
      "Review any elevated liver enzymes with your doctor along with a list of all medicines and supplements you take.",
  },
};

function getProviderInfo() {
  const geminiKey = process.env.GEMINI_API_KEY || "";
  const openaiKey = process.env.OPENAI_API_KEY || "";

  if (geminiKey && geminiKey.trim().length > 0) {
    return { configured: true, provider: "gemini" };
  }
  if (openaiKey && openaiKey.trim().length > 0) {
    return { configured: true, provider: "openai" };
  }
  return { configured: false, provider: "none" };
}

/**
 * Parse an explicit blood pressure reading such as "140/90" or "140/90 mmHg".
 */
function parseBloodPressureReading(text) {
  if (!text || typeof text !== "string") return null;
  const lower = text.toLowerCase();
  const hasBpContext =
    /\b(?:bp|blood\s*pressure|mmhg|mm\s*hg|systolic|diastolic|reading)\b/i.test(lower);

  const match = text.match(/\b(\d{2,3})\s*\/\s*(\d{2,3})\s*(?:mm\s*hg)?\b/i);
  if (!match) return null;

  const systolic = parseInt(match[1], 10);
  const diastolic = parseInt(match[2], 10);
  const explicitlyMmHg = /mm\s*hg/i.test(match[0]);

  if (!hasBpContext && !explicitlyMmHg) return null;
  if (systolic < 60 || systolic > 260 || diastolic < 30 || diastolic > 180) return null;

  return { systolic, diastolic };
}

function buildBloodPressureExplanation(reading) {
  const { systolic, diastolic } = reading;
  let category = "";
  let significance = "";
  let urgencyNote =
    "Seek prompt medical advice if repeated readings stay at or above 140/90 mmHg. Seek immediate emergency care (call 112 in India) if your reading is 180/120 mmHg or higher, or if you have chest pain, shortness of breath, severe headache, vision changes, or weakness.";

  if (systolic >= 180 || diastolic >= 120) {
    category = "Severely Elevated Range (Hypertensive Crisis Threshold: ≥ 180/120 mmHg)";
    significance =
      "This reading is markedly elevated and requires urgent medical attention—especially if you have any symptoms like chest discomfort, shortness of breath, severe headache, vision changes, or numbness.";
  } else if (systolic >= 140 || diastolic >= 90) {
    category = "Stage 2 High Blood Pressure Range (≥ 140/90 mmHg)";
    significance =
      "A reading of " +
      `${systolic}/${diastolic} mmHg` +
      " is above the normal range and falls in the Stage 2 hypertension range according to standard blood pressure guidelines. However, **a single elevated reading does not diagnose high blood pressure (hypertension)**—temporary spikes can happen from stress, caffeine, pain, recent activity, or improper cuff fit.";
  } else if (systolic >= 130 || diastolic >= 80) {
    category = "Stage 1 High Blood Pressure Range (130–139 / 80–89 mmHg)";
    significance =
      `A reading of ${systolic}/${diastolic} mmHg is mildly elevated above optimal levels. A single reading does not establish a diagnosis.`;
  } else if (systolic >= 120 && diastolic < 80) {
    category = "Elevated Range (Systolic 120–129 and Diastolic < 80 mmHg)";
    significance =
      `A reading of ${systolic}/${diastolic} mmHg is slightly above normal (<120/80 mmHg) and worth monitoring over time.`;
  } else if (systolic < 90 || diastolic < 60) {
    category = "Low Blood Pressure Range (< 90/60 mmHg)";
    significance =
      `A reading of ${systolic}/${diastolic} mmHg is lower than typical adult readings. If you feel dizzy, faint, or unwell, seek medical evaluation.`;
  } else {
    category = "Normal Range (< 120/80 mmHg)";
    significance = `A reading of ${systolic}/${diastolic} mmHg falls within the typical normal adult range.`;
  }

  return (
    `### Understanding Your Blood Pressure Reading (${systolic}/${diastolic} mmHg)\n\n` +
    `**What the two numbers mean:**\n` +
    `- **${systolic} mmHg (Systolic — top number):** The pressure in your arteries when your heart contracts and pumps blood.\n` +
    `- **${diastolic} mmHg (Diastolic — bottom number):** The pressure in your arteries when your heart relaxes between beats.\n\n` +
    `**What ${systolic}/${diastolic} mmHg means:**\n` +
    `- **Category:** ${category}\n` +
    `- ${significance}\n\n` +
    `**How to re-check accurately (Do not diagnose from one reading):**\n` +
    `- Rest quietly in a chair for 5 minutes with your back supported, feet flat on the floor, and arm supported at heart level.\n` +
    `- Avoid caffeine, smoking, or exercise for 30 minutes beforehand.\n` +
    `- Take 2 readings 1–2 minutes apart across several days and keep a written log for your doctor.\n\n` +
    `**When to seek medical advice:**\n` +
    `- ${urgencyNote}`
  );
}

/**
 * Find ALL curated medical topics matching the message (for comparisons like "CBC vs lipid profile").
 */
function findAllCuratedKnowledge(text) {
  if (!text || typeof text !== "string") return [];
  const lower = text.toLowerCase();
  const matches = [];
  const seenTerms = new Set();

  for (const [key, entry] of Object.entries(CURATED_KNOWLEDGE_BASE)) {
    const aliasHit =
      lower.includes(key) ||
      lower.includes(entry.term.toLowerCase()) ||
      entry.aliases.some((alias) => {
        const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i").test(lower);
      });

    if (aliasHit && !seenTerms.has(entry.term)) {
      seenTerms.add(entry.term);
      matches.push({ key, ...entry });
    }
  }

  // Additional general blood sugar / diabetes alias
  if (
    !seenTerms.has(CURATED_KNOWLEDGE_BASE.hba1c.term) &&
    (lower.includes("blood sugar") || lower.includes("diabetes") || lower.includes("sugar test"))
  ) {
    seenTerms.add(CURATED_KNOWLEDGE_BASE.hba1c.term);
    matches.push({ key: "hba1c", ...CURATED_KNOWLEDGE_BASE.hba1c });
  }

  return matches;
}

function findCuratedKnowledge(text) {
  const all = findAllCuratedKnowledge(text);
  return all.length > 0 ? all[0] : null;
}

function formatComparisonResponse(entries) {
  if (entries.length === 1) {
    const entry = entries[0];
    return (
      `### ${entry.term} (${entry.category})\n\n` +
      `${entry.summary}\n\n` +
      `**Key Medical Points:**\n` +
      `${entry.keyPoints.map((p) => `- ${p}`).join("\n")}\n\n` +
      `**Clinical Guidance:**\n${entry.guidance}`
    );
  }

  let text = `### Comparing ${entries.map((e) => e.term).join(" vs. ")}\n\n`;
  text += `These are distinct tests that look at different aspects of your health:\n\n`;

  entries.forEach((entry, idx) => {
    text += `#### ${idx + 1}. ${entry.term} (${entry.category})\n`;
    text += `${entry.summary}\n`;
    entry.keyPoints.forEach((p) => {
      text += `- ${p}\n`;
    });
    text += `- **Guidance:** ${entry.guidance}\n\n`;
  });

  text += `**Summary:** Doctors often order these together during routine health check-ups because each evaluates a separate body system. Discuss your results with your doctor for personalized advice.`;
  return text;
}

const NON_MEDICAL_TOPICS_RE =
  /\b(?:weather|forecast|temperature\s+outside|rain\s+today|sunny|cricket|football|soccer|score\s+of|stock\s+market|bitcoin|crypto|movie|cinema|recipe|cook\s+pasta|joke|poem|horoscope|politics|election|prime\s+minister|president|capital\s+of|translate)\b/i;

const HEALTHCARE_INTENT_RE =
  /\b(?:health|medical|medicine|doctor|hospital|symptom|pain|fever|cough|cold|headache|blood|sugar|glucose|hba1c|cbc|lipid|cholesterol|bp|pressure|kidney|creatinine|liver|thyroid|tsh|report|lab|test|scan|mri|xray|x-ray|ecg|urine|prescription|tablet|dose|dosage|vitamin|diet|hydration|dehydration|anemia|infection|allergy|sleep|heart|pulse|oxygen|spo2|bmi|weight|clinic|appointment|diagnosis)\b/i;

function isUnsupportedNonMedicalQuery(text) {
  if (!text || typeof text !== "string") return false;
  if (HEALTHCARE_INTENT_RE.test(text)) return false;
  return NON_MEDICAL_TOPICS_RE.test(text);
}

/**
 * Builds a rich, factual summary of the authenticated patient's stored reports,
 * including actual extracted lab measurements from *_analysis.json.
 */
function buildReportSummary(reports, records, uploadDir) {
  const reportsDir = uploadDir || path.join(__dirname, "../uploads/reports");
  const safeReports = Array.isArray(reports) ? reports : [];
  const safeRecords = Array.isArray(records) ? records : [];

  if (safeReports.length === 0 && safeRecords.length === 0) {
    return {
      hasData: false,
      reportsCount: 0,
      extractedMeasurementsCount: 0,
      text: "You do not have any uploaded medical reports or lab records saved in your HealthConnect account yet. Upload a PDF or image of your lab report in the Medical Records page, and I will extract and explain your findings.",
    };
  }

  let totalMeasurements = 0;
  let text = "### Summary of Your Uploaded Medical Reports\n\n";

  if (safeReports.length > 0) {
    safeReports.forEach((rep, idx) => {
      const dateStr = rep.uploadedAt
        ? new Date(rep.uploadedAt).toLocaleDateString("en-IN")
        : "Date not specified";
      text += `#### ${idx + 1}. ${rep.title} (${rep.reportType || "Diagnostic Report"}) — ${dateStr}\n`;

      const analysisPath = path.join(reportsDir, `${rep.id}_analysis.json`);
      let analysis = null;
      if (fs.existsSync(analysisPath)) {
        try {
          analysis = JSON.parse(fs.readFileSync(analysisPath, "utf8"));
        } catch {
          analysis = null;
        }
      }

      const measurements = analysis?.extractedFacts?.measurements || [];
      if (measurements.length > 0) {
        totalMeasurements += measurements.length;
        text += `- **Extracted Lab Values (${measurements.length}):**\n`;
        measurements.forEach((m) => {
          const rangeText = m.referenceRange ? ` | Ref: ${m.referenceRange}` : "";
          text += `  - **${m.parameter}:** ${m.value} ${m.unit || ""} — **${m.status}**${rangeText}\n`;
        });
      } else if (analysis?.extraction?.error) {
        text += `- **Extraction Note:** ${analysis.extraction.error}\n`;
      } else if (analysis?.status === "METADATA_ONLY") {
        text += `- **Note:** Saved as an external link only; upload the PDF or image file to extract individual lab values.\n`;
      } else {
        text += `- **Note:** Document saved, but no standard tabular lab values were recognized in this file.\n`;
      }
      text += "\n";
    });
  }

  // Include non-auto-generated clinical records (filter out duplicate JSON wrappers created for reports)
  const manualRecords = safeRecords.filter((rec) => {
    if (rec.title && rec.title.startsWith("Report Analysis:") && rec.description) {
      try {
        const parsed = JSON.parse(rec.description);
        if (parsed && parsed.reportId) return false;
      } catch {
        // Keep if not JSON
      }
    }
    return true;
  });

  if (manualRecords.length > 0) {
    text += `### Other Clinical Records on File (${manualRecords.length})\n`;
    manualRecords.forEach((rec, idx) => {
      const dateStr = rec.recordedAt
        ? new Date(rec.recordedAt).toLocaleDateString("en-IN")
        : "Date not specified";
      text += `${idx + 1}. **${rec.title}** (${dateStr})\n`;
      if (rec.diagnosis) text += `   - Finding/Diagnosis: ${rec.diagnosis}\n`;
      if (rec.description) text += `   - Notes: ${rec.description}\n`;
    });
    text += "\n";
  }

  text +=
    "\n*Note: Extracted values reflect only what was found in your uploaded documents—no missing values are estimated. Please review any out-of-range results with your doctor.*";

  return {
    hasData: true,
    reportsCount: safeReports.length,
    extractedMeasurementsCount: totalMeasurements,
    text,
  };
}

function buildFallbackChatResponse({
  cleanMessage,
  emergencyCheck,
  shouldIncludeReports,
  reportContext,
  providerInfo,
}) {
  // 1. Emergency red flag always takes top priority
  if (emergencyCheck) {
    return (
      `**EMERGENCY WARNING DETECTED**\n\n` +
      `${emergencyCheck.warning}\n\n` +
      `- **Immediate Action:** Call **112** (India National Emergency) or go to the nearest emergency hospital immediately.\n` +
      `- Do not wait for symptoms to worsen or rely on online chat for possible emergencies.`
    );
  }

  // 2. Explicit report explanation request
  if (shouldIncludeReports) {
    if (!reportContext || !reportContext.hasData) {
      return (
        `### No Uploaded Lab Reports Found\n\n` +
        `I checked your HealthConnect account, and you do not have any uploaded lab reports or clinical records on file yet.\n\n` +
        `- Go to **Medical Records** to upload a PDF or clear photo (PNG, JPG, WebP) of your lab report.\n` +
        `- Once uploaded, come back and ask *"Explain my uploaded lab reports"* to see a plain-language breakdown of your actual measurements.`
      );
    }
    return (
      `${reportContext.text}\n\n` +
      `### Questions to Ask Your Doctor\n` +
      `- Do any out-of-range values require follow-up or repeat testing?\n` +
      `- How do these measurements fit with my symptoms, age, and current medications?`
    );
  }

  // 3. Specific blood pressure reading interpretation (e.g. "140/90 mmHg")
  const bpReading = parseBloodPressureReading(cleanMessage);
  if (bpReading) {
    return buildBloodPressureExplanation(bpReading);
  }

  // 4. Unsupported non-healthcare topics (e.g. weather)
  if (isUnsupportedNonMedicalQuery(cleanMessage)) {
    return (
      `I am HealthConnect AI, a healthcare information assistant, so I cannot answer non-medical questions such as weather forecasts or general trivia.\n\n` +
      `I can help you understand medical tests (like HbA1c, CBC, or lipid profiles), interpret blood pressure readings, check symptoms, or explain your uploaded lab reports.`
    );
  }

  // 5. Curated verified medical knowledge (supports single or multi-topic comparison)
  const matchedEntries = findAllCuratedKnowledge(cleanMessage);
  if (matchedEntries.length > 0) {
    return formatComparisonResponse(matchedEntries);
  }

  // 6. Unindexed healthcare question when AI provider is not configured
  if (HEALTHCARE_INTENT_RE.test(cleanMessage)) {
    return (
      `I do not have a live generative AI model active right now (no external AI provider is configured), so I cannot generate a custom answer for that specific question.\n\n` +
      `In **Verified Medical Knowledge Mode**, I can give you detailed, accurate answers on:\n` +
      `- **Lab Tests:** HbA1c, Complete Blood Count (CBC), Lipid Profile, Serum Creatinine / Kidney Function, Liver Function (LFT), and Thyroid (TSH)\n` +
      `- **Vitals & Scans:** Blood pressure readings (for example, *"My blood pressure is 140/90 mmHg"*) and MRI scans\n` +
      `- **Your Records:** Ask *"Explain my uploaded lab reports"* to review your actual saved measurements\n\n` +
      `For personalized medical advice about your specific question, please consult a qualified doctor.`
    );
  }

  // 7. Anything else outside healthcare
  return (
    `I am designed specifically for healthcare information—such as explaining lab tests, blood pressure readings, preventive health, and your uploaded medical reports—and cannot answer unrelated general questions.\n\n` +
    `Try asking:\n` +
    `- *"What is HbA1c, and why is it tested?"*\n` +
    `- *"My blood pressure is 140/90 mmHg. What does it mean?"*\n` +
    `- *"What is the difference between CBC and lipid profile?"*\n` +
    `- *"Explain my uploaded lab reports."*`
  );
}

async function callGeminiApi(apiKey, userMessage, contextSystemPrompt) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;

  const requestBody = {
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `${contextSystemPrompt}\n\nUser Question:\n${userMessage}`,
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 1000,
    },
  };

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(
      errorData.error?.message || `Gemini API request failed with status ${response.status}`
    );
  }

  const data = await response.json();
  const candidate = data.candidates?.[0];
  const responseText = candidate?.content?.parts?.[0]?.text;

  if (!responseText) {
    throw new Error("No textual response returned by Gemini model.");
  }

  return responseText;
}

async function callOpenAiApi(apiKey, userMessage, contextSystemPrompt) {
  const url = "https://api.openai.com/v1/chat/completions";

  const requestBody = {
    model: "gpt-4o-mini",
    messages: [
      { role: "system", content: contextSystemPrompt },
      { role: "user", content: userMessage },
    ],
    temperature: 0.2,
    max_tokens: 1000,
  };

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(
      errorData.error?.message || `OpenAI API request failed with status ${response.status}`
    );
  }

  const data = await response.json();
  const responseText = data.choices?.[0]?.message?.content;

  if (!responseText) {
    throw new Error("No textual response returned by OpenAI model.");
  }

  return responseText;
}

module.exports = {
  getProviderInfo,
  normalizeClinicalText,
  assessEmergencyRedFlags,
  checkEmergencyWarning,
  assessSymptomUrgency,
  parseBloodPressureReading,
  findCuratedKnowledge,
  findAllCuratedKnowledge,
  isUnsupportedNonMedicalQuery,
  buildReportSummary,
  buildFallbackChatResponse,
  callGeminiApi,
  callOpenAiApi,
};
