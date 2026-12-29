const { prisma } = require("../config/prisma");
const {
  getProviderInfo,
  checkEmergencyWarning,
  assessSymptomUrgency,
  isUnsupportedNonMedicalQuery,
  buildReportSummary,
  buildFallbackChatResponse,
  callGeminiApi,
  callOpenAiApi,
} = require("../services/healthAiService");
const {
  aggregatePatientClinicalObservations,
  computeLongitudinalTrends,
  runRiskAssessments,
  getPatientScreeningSummary,
} = require("../services/screeningIntelligenceService");

const MEDICAL_DISCLAIMER =
  "HealthConnect AI provides general health education and automated triage guidance only. It is not clinically validated as a diagnostic tool, does not provide a medical diagnosis or prescriptions, and does not replace a qualified doctor. In case of chest pain or pressure, trouble breathing, stroke signs, or any emergency, call 112 immediately.";

const SUGGESTED_PROMPTS = [
  "What is HbA1c, and why is it tested?",
  "My blood pressure is 140/90 mmHg. What does it mean?",
  "Explain my uploaded lab reports.",
  "What is the difference between CBC and lipid profile?",
  "What does Serum Creatinine measure?",
  "How can I recognize early signs of dehydration?",
];

const getPatientProfile = async (userId) => {
  return prisma.patientProfile.findUnique({
    where: { userId },
    select: {
      id: true,
      userId: true,
      gender: true,
      bloodGroup: true,
      user: {
        select: { name: true },
      },
    },
  });
};

const getUrgencyAssessment = (symptomsText) => {
  return assessSymptomUrgency(symptomsText);
};

// GET /api/health-ai/status
const getAiStatus = async (req, res) => {
  try {
    const providerInfo = getProviderInfo();
    return res.json({
      success: true,
      aiProviderConfigured: providerInfo.configured,
      provider: providerInfo.provider,
      isClinicallyValidated: false,
      disclaimer: MEDICAL_DISCLAIMER,
      suggestedPrompts: SUGGESTED_PROMPTS,
    });
  } catch (error) {
    console.error("Get AI status error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve AI assistant status.",
    });
  }
};

// POST /api/health-ai/chat
const LANG_CODE_MAP = {
  english: "en",
  hindi: "hi",
  telugu: "te",
  tamil: "ta",
  kannada: "kn",
  malayalam: "ml",
  marathi: "mr",
  bengali: "bn",
  spanish: "es",
  french: "fr",
  arabic: "ar",
};

function detectLanguageCode(language, messageText) {
  const norm = String(language || "").trim().toLowerCase();
  if (LANG_CODE_MAP[norm]) return LANG_CODE_MAP[norm];
  const txt = String(messageText || "");
  if (/[\u0C00-\u0C7F]/.test(txt)) return "te";
  if (/[\u0900-\u097F]/.test(txt)) return "hi";
  if (/[\u0B80-\u0BFF]/.test(txt)) return "ta";
  if (/[\u0C80-\u0CFF]/.test(txt)) return "kn";
  if (/[\u0D00-\u0D7F]/.test(txt)) return "ml";
  if (/[\u0980-\u09FF]/.test(txt)) return "bn";
  if (/[\u0600-\u06FF]/.test(txt)) return "ar";
  return "en";
}

async function localizeResponse(text, language, messageText) {
  const targetLang = detectLanguageCode(language, messageText);
  if (!text || targetLang === "en") return text;
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(text)}`;
    const resp = await fetch(url);
    if (!resp.ok) return text;
    const data = await resp.json();
    if (Array.isArray(data?.[0])) {
      return data[0].map((seg) => seg?.[0] || "").join("") || text;
    }
    return text;
  } catch {
    return text;
  }
}

const chatHealthcareAssistant = async (req, res) => {
  try {
    const { message, includeReports, language } = req.body;

    if (!message || typeof message !== "string" || message.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid question or message.",
      });
    }

    if (message.trim().length > 2000) {
      return res.status(400).json({
        success: false,
        message: "Message must not exceed 2000 characters.",
      });
    }

    const patient = await getPatientProfile(req.user.userId);
    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found.",
      });
    }

    const cleanMessage = message.trim();
    const emergencyCheck = checkEmergencyWarning(cleanMessage);

    // Check if patient requests report explanations
    const lowerMsg = cleanMessage.toLowerCase();
    const shouldIncludeReports =
      includeReports === true ||
      /\b(?:report|reports|my\s+test|my\s+tests|my\s+records|my\s+lab|lab\s+results|blood\s+test\s+results|uploaded\s+lab|uploaded\s+reports)\b/i.test(
        lowerMsg
      );

    let reportContext = null;
    let storedReports = [];
    let storedRecords = [];

    if (shouldIncludeReports) {
      [storedReports, storedRecords] = await Promise.all([
        prisma.medicalReport.findMany({
          where: { patientId: patient.id },
          orderBy: { uploadedAt: "desc" },
          take: 10,
        }),
        prisma.medicalRecord.findMany({
          where: { patientId: patient.id },
          orderBy: { recordedAt: "desc" },
          take: 10,
        }),
      ]);
      reportContext = buildReportSummary(storedReports, storedRecords);
    }

    const providerInfo = getProviderInfo();

    // Always handle emergency warnings or clearly non-medical queries deterministically first
    if (emergencyCheck || isUnsupportedNonMedicalQuery(cleanMessage)) {
      const deterministicResponse = buildFallbackChatResponse({
        cleanMessage,
        emergencyCheck,
        shouldIncludeReports,
        reportContext,
        providerInfo,
      });

      return res.json({
        success: true,
        response: deterministicResponse,
        isAiGenerated: false,
        aiProviderConfigured: providerInfo.configured,
        provider: providerInfo.provider,
        emergencyWarning: emergencyCheck,
        disclaimer: MEDICAL_DISCLAIMER,
        reportsReferenced: reportContext?.hasData ? storedReports.length + storedRecords.length : 0,
      });
    }

    // 1. If an AI Provider (Gemini / OpenAI) is configured in environment variables
    if (providerInfo.configured) {
      // If patient explicitly asked for reports and none exist, answer honestly without calling LLM
      if (shouldIncludeReports && !reportContext?.hasData) {
        const missingReportsResponse = buildFallbackChatResponse({
          cleanMessage,
          emergencyCheck,
          shouldIncludeReports,
          reportContext,
          providerInfo,
        });
        return res.json({
          success: true,
          response: missingReportsResponse,
          isAiGenerated: false,
          aiProviderConfigured: true,
          provider: providerInfo.provider,
          emergencyWarning: null,
          disclaimer: MEDICAL_DISCLAIMER,
          reportsReferenced: 0,
        });
      }

      const patientSummary = `Patient Name: ${patient.user?.name || "Patient"}${
        patient.bloodGroup ? `, Blood Group: ${patient.bloodGroup}` : ""
      }`;

      let systemPrompt = `You are HealthConnect AI Assistant, a clear, supportive, and evidence-based healthcare education guide for patients.
Patient Context: ${patientSummary}.
Platform Location: India (National Emergency Line is 112).

CLINICAL GUIDELINES:
1. Provide accurate, plain-language health education, explanations of medical terms, blood pressure interpretation (never diagnose hypertension from a single reading), and wellness guidance.
2. If authorized patient records are provided, explain ONLY the actual values present; never invent or estimate missing lab results.
3. DO NOT diagnose diseases or prescribe drug dosages. Always encourage consulting a qualified physician.
4. If non-healthcare questions (such as weather, sports, or general trivia) are asked, politely explain that you only assist with healthcare information.
5. If emergency signs (chest pain/pressure, stroke signs, severe breathing trouble) are detected, urgently advise immediate emergency care (Call 112).
6. Format your response cleanly using markdown headings, lists, and bold text for readability.`;

      if (reportContext?.hasData) {
        systemPrompt += `\n\nAuthorized Stored Patient Medical Data:\n${reportContext.text}`;
      }

      try {
        let aiResponseText = "";
        if (providerInfo.provider === "gemini") {
          aiResponseText = await callGeminiApi(
            process.env.GEMINI_API_KEY,
            cleanMessage,
            systemPrompt
          );
        } else if (providerInfo.provider === "openai") {
          aiResponseText = await callOpenAiApi(
            process.env.OPENAI_API_KEY,
            cleanMessage,
            systemPrompt
          );
        }

        return res.json({
          success: true,
          response: aiResponseText,
          isAiGenerated: true,
          aiProviderConfigured: true,
          provider: providerInfo.provider,
          emergencyWarning: emergencyCheck,
          disclaimer: MEDICAL_DISCLAIMER,
          reportsReferenced: reportContext?.hasData ? storedReports.length + storedRecords.length : 0,
        });
      } catch (aiError) {
        console.error("AI provider execution failed, falling back to knowledge base:", aiError.message);
        // Fall through to deterministic fallback on provider error
      }
    }

    // 2. If AI Provider is not configured or failed, provide genuine verified medical knowledge and reports
    const structuredResponse = buildFallbackChatResponse({
      cleanMessage,
      emergencyCheck,
      shouldIncludeReports,
      reportContext,
      providerInfo,
    });
    const localizedResponse = await localizeResponse(structuredResponse, language, cleanMessage);

    return res.json({
      success: true,
      response: localizedResponse,
      isAiGenerated: false,
      aiProviderConfigured: providerInfo.configured,
      provider: providerInfo.provider,
      emergencyWarning: emergencyCheck,
      disclaimer: MEDICAL_DISCLAIMER,
      notice: !providerInfo.configured
        ? "Verified Medical Knowledge Mode active (no external generative AI provider is configured)."
        : "External AI provider is temporarily unavailable; displaying verified medical knowledge response.",
      reportsReferenced: reportContext?.hasData ? storedReports.length + storedRecords.length : 0,
    });
  } catch (error) {
    console.error("AI assistant chat error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to process message. Please try again.",
    });
  }
};

// POST /api/health-ai/symptom-screening (Existing endpoint preserved)
const screenSymptoms = async (req, res) => {
  try {
    const { symptoms, language } = req.body;

    if (typeof symptoms !== "string" || symptoms.trim().length < 3) {
      return res.status(400).json({
        success: false,
        message: "Please provide a description of your symptoms.",
      });
    }

    if (symptoms.trim().length > 3000) {
      return res.status(400).json({
        success: false,
        message: "Symptoms must not exceed 3000 characters.",
      });
    }

    const patient = await getPatientProfile(req.user.userId);

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found.",
      });
    }

    const assessment = getUrgencyAssessment(symptoms.trim());

    const savedAssessment = await prisma.riskAssessment.create({
      data: {
        patientId: patient.id,
        riskType: assessment.riskType,
        riskScore: assessment.riskScore,
        explanation: assessment.explanation,
      },
    });

    const localizedExplanation = await localizeResponse(assessment.explanation, language, symptoms);
    const localizedAction = await localizeResponse(assessment.recommendedAction, language, symptoms);
    const localizedWarnings = await Promise.all(
      (assessment.importantWarningSigns || []).map((w) => localizeResponse(w, language, symptoms))
    );

    return res.status(201).json({
      success: true,
      message: "Preliminary symptom screening completed.",
      assessment: {
        id: savedAssessment.id,
        symptoms: symptoms.trim(),
        urgency: assessment.urgency,
        riskScore: assessment.riskScore,
        isEmergency: assessment.isEmergency,
        matchedRedFlags: assessment.matchedRedFlags,
        importantWarningSigns: localizedWarnings,
        recommendedAction: localizedAction,
        emergencyNumber: assessment.emergencyNumber,
        explanation: localizedExplanation,
        createdAt: savedAssessment.createdAt,
        isAutomatedTriage: true,
        isClinicallyValidated: false,
        isMedicalDiagnosis: false,
      },
      disclaimer: MEDICAL_DISCLAIMER,
    });
  } catch (error) {
    console.error("Symptom screening error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to complete symptom screening.",
    });
  }
};

// GET /api/health-ai/risk-history (Existing endpoint preserved)
const getRiskHistory = async (req, res) => {
  try {
    const patient = await getPatientProfile(req.user.userId);

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found.",
      });
    }

    const assessments = await prisma.riskAssessment.findMany({
      where: { patientId: patient.id },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return res.status(200).json({
      success: true,
      count: assessments.length,
      assessments,
    });
  } catch (error) {
    console.error("Risk history error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve risk assessment history.",
    });
  }
};

// GET /api/health-ai/my-reports (Existing endpoint preserved)
const getMyMedicalReports = async (req, res) => {
  try {
    const patient = await getPatientProfile(req.user.userId);

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found.",
      });
    }

    const reports = await prisma.medicalReport.findMany({
      where: { patientId: patient.id },
      select: {
        id: true,
        title: true,
        reportType: true,
        uploadedAt: true,
        fileUrl: true,
      },
      orderBy: { uploadedAt: "desc" },
    });

    return res.status(200).json({
      success: true,
      count: reports.length,
      reports,
      note:
        "These are your stored report details. Use the chat assistant to review summary explanations.",
    });
  } catch (error) {
    console.error("Medical reports error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve medical reports.",
    });
  }
};

// GET /api/health-ai/screening/dashboard
// Patient Health Screening Dashboard (Indicators, latest risks, history, and metrics)
const getScreeningDashboard = async (req, res) => {
  try {
    const patient = await getPatientProfile(req.user.userId);
    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found.",
      });
    }

    const summary = await getPatientScreeningSummary(patient.id);

    // Group the latest assessment per riskType
    const latestAssessments = {};
    for (const a of summary.assessmentHistory) {
      if (!latestAssessments[a.riskType]) {
        latestAssessments[a.riskType] = a;
      }
    }

    return res.json({
      success: true,
      screening: {
        ...summary,
        latestAssessments,
      },
    });
  } catch (err) {
    console.error("Get screening dashboard error:", err);
    return res.status(500).json({
      success: false,
      message: "Unable to load health screening dashboard.",
    });
  }
};

// POST /api/health-ai/screening/run
// Runs comprehensive multi-panel risk assessment engine
const runPatientScreening = async (req, res) => {
  try {
    const patient = await getPatientProfile(req.user.userId);
    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found.",
      });
    }

    const { observations } = await aggregatePatientClinicalObservations(patient.id);
    const assessments = await runRiskAssessments(patient.id, observations, patient);

    return res.json({
      success: true,
      message: "Comprehensive health screening assessment completed.",
      assessments,
    });
  } catch (err) {
    console.error("Run screening error:", err);
    return res.status(500).json({
      success: false,
      message: "Unable to run risk assessment.",
    });
  }
};

// GET /api/health-ai/screening/trends
// Compatible longitudinal parameter trends
const getScreeningTrends = async (req, res) => {
  try {
    const patient = await getPatientProfile(req.user.userId);
    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found.",
      });
    }

    const { observations } = await aggregatePatientClinicalObservations(patient.id);
    const trends = computeLongitudinalTrends(observations);

    return res.json({
      success: true,
      trends,
    });
  } catch (err) {
    console.error("Get screening trends error:", err);
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve parameter trends.",
    });
  }
};

// GET /api/health-ai/patient/:patientId/screening
// Authorized Doctor / Admin view of patient health screening
const getDoctorPatientScreening = async (req, res) => {
  try {
    const { patientId } = req.params;

    if (req.user.role === "DOCTOR") {
      const doctor = await prisma.doctorProfile.findUnique({
        where: { userId: req.user.userId },
        select: { id: true },
      });

      if (!doctor) {
        return res.status(403).json({
          success: false,
          message: "Doctor profile not found.",
        });
      }

      const appointment = await prisma.appointment.findFirst({
        where: { doctorId: doctor.id, patientId },
      });

      if (!appointment) {
        const consent = await prisma.consent.findFirst({
          where: { patientId, granted: true },
        });

        if (!consent) {
          return res.status(403).json({
            success: false,
            message:
              "Doctor is not authorized to access this patient's health screening without an active appointment or verified consent.",
          });
        }
      }
    } else if (req.user.role !== "SYSTEM_ADMIN") {
      return res.status(403).json({
        success: false,
        message: "Unauthorized access to patient screening.",
      });
    }

    const summary = await getPatientScreeningSummary(patientId);

    const latestAssessments = {};
    for (const a of summary.assessmentHistory) {
      if (!latestAssessments[a.riskType]) {
        latestAssessments[a.riskType] = a;
      }
    }

    return res.json({
      success: true,
      screening: {
        ...summary,
        latestAssessments,
      },
    });
  } catch (err) {
    console.error("Doctor patient screening error:", err);
    return res.status(500).json({
      success: false,
      message: "Unable to load patient screening summary.",
    });
  }
};

function buildDeterministicEmergencyGuidance(symptomsText) {
  const text = String(symptomsText || "").toLowerCase();
  const redFlags = [
    "chest pain",
    "shortness of breath",
    "difficulty breathing",
    "unconscious",
    "fainting",
    "severe bleeding",
    "stroke",
    "seizure",
    "paralysis",
    "cardiac",
  ];
  const isLifeThreatening = redFlags.some((k) => text.includes(k));

  return {
    summary: `Reported symptoms: ${String(symptomsText).trim()}`,
    urgencyExplanation: isLifeThreatening
      ? "These symptoms may indicate a potentially life-threatening emergency requiring immediate medical evaluation."
      : "Your symptoms should be evaluated by a qualified healthcare professional. Seek urgent care if they worsen.",
    recommendedNextStep: isLifeThreatening
      ? "Call emergency services (112 in India) or raise an Emergency SOS request immediately."
      : "Monitor symptoms closely, consult a doctor, or use Emergency SOS if symptoms escalate.",
    warningSigns: [
      "Severe or worsening chest pain or pressure",
      "Difficulty breathing or inability to speak in full sentences",
      "Sudden weakness, numbness, confusion, or loss of consciousness",
      "Uncontrolled bleeding",
    ],
    emergencyHelpline: "112",
    isLifeThreatening,
    disclaimer:
      "Informational guidance only — not a medical diagnosis. Clinical triage and healthcare professionals take precedence.",
    fallbackUsed: true,
  };
}

const getEmergencyGuidance = async (req, res) => {
  try {
    const { symptoms } = req.body || {};
    if (!symptoms || !String(symptoms).trim()) {
      return res.status(400).json({
        success: false,
        message: "Please describe your symptoms to receive guidance.",
      });
    }

    const sanitizedSymptoms = String(symptoms).trim().slice(0, 1000);
    const guidance = buildDeterministicEmergencyGuidance(sanitizedSymptoms);

    return res.json({
      success: true,
      guidance,
    });
  } catch (error) {
    console.error("Emergency guidance error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to generate emergency guidance.",
    });
  }
};

module.exports = {
  getAiStatus,
  chatHealthcareAssistant,
  screenSymptoms,
  getRiskHistory,
  getMyMedicalReports,
  getScreeningDashboard,
  runPatientScreening,
  getScreeningTrends,
  getDoctorPatientScreening,
  getEmergencyGuidance,
  localizeResponse,
  synthesizeSpeech: async (req, res) => {
    try {
      const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
      const language = typeof req.body?.language === "string" ? req.body.language.trim() : "English";
      if (!text) {
        return res.status(400).json({ success: false, message: "Text is required for speech." });
      }
      const langCode = detectLanguageCode(language, text) || "en";
      // Google TTS supports up to ~200 chars per chunk; take first 200-char chunks or first 500 chars
      const chunks = [];
      const clean = text.replace(/[*_`#]/g, " ").replace(/\s+/g, " ").trim().slice(0, 600);
      let remaining = clean;
      while (remaining.length > 0) {
        if (remaining.length <= 180) {
          chunks.push(remaining);
          break;
        }
        let splitIdx = remaining.lastIndexOf(" ", 180);
        if (splitIdx <= 0) splitIdx = 180;
        chunks.push(remaining.slice(0, splitIdx).trim());
        remaining = remaining.slice(splitIdx).trim();
      }

      const buffers = [];
      for (const chunk of chunks) {
        const ttsUrl = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(
          langCode
        )}&q=${encodeURIComponent(chunk)}`;
        const ttsRes = await fetch(ttsUrl, {
          headers: { "User-Agent": "Mozilla/5.0" },
        });
        if (!ttsRes.ok) {
          return res.status(502).json({ success: false, message: "TTS provider unavailable." });
        }
        const arrBuf = await ttsRes.arrayBuffer();
        buffers.push(Buffer.from(arrBuf));
      }

      const combined = Buffer.concat(buffers);
      res.setHeader("Content-Type", "audio/mpeg");
      res.setHeader("Content-Length", combined.length);
      return res.send(combined);
    } catch (error) {
      return res.status(500).json({ success: false, message: "Failed to synthesize speech." });
    }
  },
};
