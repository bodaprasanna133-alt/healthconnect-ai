const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");
const { prisma } = require("../config/prisma");
const {
  extractTextFromDocument,
  extractClinicalMeasurements,
  generateReportExplanation,
} = require("../services/reportIntelligenceService");
const {
  getPatientScreeningSummary,
} = require("../services/screeningIntelligenceService");
const { localizeResponse } = require("./healthAiController");

const localizeAnalysisPayload = async (analysis, language) => {
  if (!analysis || !language || language === "English") return analysis;
  const localized = {
    ...analysis,
    aiInterpretation: analysis.aiInterpretation ? { ...analysis.aiInterpretation } : undefined,
    extraction: analysis.extraction ? { ...analysis.extraction } : undefined,
  };
  if (localized.aiInterpretation?.summary) {
    localized.aiInterpretation.summary = await localizeResponse(
      localized.aiInterpretation.summary,
      language
    );
  }
  if (localized.aiInterpretation?.disclaimer) {
    localized.aiInterpretation.disclaimer = await localizeResponse(
      localized.aiInterpretation.disclaimer,
      language
    );
  }
  if (Array.isArray(localized.aiInterpretation?.keyFindings) && localized.aiInterpretation.keyFindings.length > 0) {
    localized.aiInterpretation.keyFindings = await Promise.all(
      localized.aiInterpretation.keyFindings.map((item) => localizeResponse(item, language))
    );
  }
  if (localized.extraction?.error) {
    localized.extraction.error = await localizeResponse(localized.extraction.error, language);
  }
  return localized;
};

// Ensure secure storage directory exists for medical reports
const uploadDir = path.join(__dirname, "../uploads/reports");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const ALLOWED_EXTENSIONS = new Set([".pdf", ".png", ".jpg", ".jpeg", ".jfif", ".webp"]);

// Multer disk storage setup
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const cleanExt = path.extname(file.originalname).toLowerCase();
    cb(null, `tmp-report-${uniqueSuffix}${cleanExt}`);
  },
});

const fileFilter = (req, file, cb) => {
  const allowedMimeTypes = [
    "application/pdf",
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
  ];
  const ext = path.extname(file.originalname || "").toLowerCase();
  const extAllowed = !ext || ALLOWED_EXTENSIONS.has(ext);
  if (allowedMimeTypes.includes(file.mimetype) && extAllowed) {
    cb(null, true);
  } else {
    const err = new Error(
      "Unsupported file format. Please upload a PDF or an image (PNG, JPG, WebP)."
    );
    err.code = "INVALID_FILE_TYPE";
    cb(err, false);
  }
};

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter,
});

// Middleware wrapper for handling upload errors gracefully with JSON responses
const uploadReportMiddleware = (req, res, next) => {
  upload.single("file")(req, res, (err) => {
    if (err) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({
          success: false,
          message: "File size exceeds the 10MB limit. Please upload a smaller document.",
        });
      }
      if (err.code === "INVALID_FILE_TYPE" || err.message?.includes("Unsupported file format")) {
        return res.status(400).json({
          success: false,
          message: err.message || "Unsupported file format. Please upload a PDF or an image (PNG, JPG, WebP).",
        });
      }
      return res.status(400).json({
        success: false,
        message: err.message || "File upload error occurred.",
      });
    }
    next();
  });
};

async function getPatient(userId) {
  return prisma.patientProfile.findUnique({
    where: { userId },
    select: { id: true, userId: true, gender: true },
  });
}

function findDuplicateReportForPatient(patientReports, fileHash) {
  for (const existing of patientReports) {
    const cachePath = path.join(uploadDir, `${existing.id}_analysis.json`);
    if (fs.existsSync(cachePath)) {
      try {
        const cached = JSON.parse(fs.readFileSync(cachePath, "utf8"));
        if (cached.fileHash && cached.fileHash === fileHash) {
          return existing;
        }
      } catch {}
    }
  }
  return null;
}

async function runAndCacheReportAnalysis({
  report,
  filePath,
  mimeType,
  fileName,
  fileSize,
  fileHash,
  duplicateReport,
  patientGender,
}) {
  const extractionResult = await extractTextFromDocument(filePath, mimeType);
  const clinicalData = extractClinicalMeasurements(extractionResult.text, {
    patientGender,
  });
  const explanation = await generateReportExplanation(
    {
      measurements: clinicalData.measurements,
      rawTextSnippet: clinicalData.rawTextSnippet,
    },
    report.title
  );

  const hasAbnormalities = clinicalData.measurements.some(
    (m) => m.status !== "NORMAL" && m.status !== "INCOMPATIBLE_UNIT"
  );

  const analysisPayload = {
    reportId: report.id,
    title: report.title,
    reportType: report.reportType,
    ...(fileName ? { fileName } : {}),
    ...(fileSize != null ? { fileSize } : {}),
    ...(fileHash ? { fileHash } : {}),
    mimeType,
    uploadedAt: report.uploadedAt,
    isDuplicate: Boolean(duplicateReport),
    duplicateOfReportId: duplicateReport ? duplicateReport.id : null,
    duplicateNotice: duplicateReport
      ? `An identical file was previously uploaded ("${duplicateReport.title}").`
      : null,
    extraction: {
      method: extractionResult.method,
      pageCount: extractionResult.pageCount || 1,
      hasReadableText: Boolean(
        extractionResult.text && extractionResult.text.length > 5
      ),
      rawSnippet: clinicalData.rawTextSnippet || "",
      error: extractionResult.error || null,
    },
    extractedFacts: {
      measurements: clinicalData.measurements,
      totalExtracted: clinicalData.totalExtracted,
      detectedSex: clinicalData.detectedSex || null,
      hasAbnormalities,
    },
    aiInterpretation: {
      isAiGenerated: explanation.isAiGenerated,
      provider: explanation.provider,
      summary: explanation.summary,
      notice: explanation.notice,
      disclaimer: explanation.disclaimer,
    },
    status:
      extractionResult.error && clinicalData.totalExtracted === 0
        ? "PARTIAL_EXTRACTION"
        : "COMPLETED",
  };

  const cachePath = path.join(uploadDir, `${report.id}_analysis.json`);
  try {
    fs.writeFileSync(cachePath, JSON.stringify(analysisPayload, null, 2), "utf8");
  } catch {}

  return { analysisPayload, clinicalData, explanation, hasAbnormalities };
}

function handleError(res, error, message) {
  console.error(message, error);
  return res.status(500).json({
    success: false,
    message,
  });
}

// POST /api/medical/records
const createMedicalRecord = async (req, res) => {
  try {
    const patient = await getPatient(req.user.userId);
    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found.",
      });
    }

    const { title, description, diagnosis, recordedAt } = req.body;

    if (typeof title !== "string" || !title.trim()) {
      return res.status(400).json({
        success: false,
        message: "Record title is required.",
      });
    }

    const record = await prisma.medicalRecord.create({
      data: {
        patientId: patient.id,
        title: title.trim(),
        description:
          typeof description === "string" ? description.trim() || null : null,
        diagnosis:
          typeof diagnosis === "string" ? diagnosis.trim() || null : null,
        ...(recordedAt ? { recordedAt: new Date(recordedAt) } : {}),
      },
    });

    return res.status(201).json({
      success: true,
      message: "Medical record created.",
      record,
    });
  } catch (error) {
    return handleError(res, error, "Unable to create medical record.");
  }
};

// GET /api/medical/records
const getMyMedicalRecords = async (req, res) => {
  try {
    const patient = await getPatient(req.user.userId);
    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found.",
      });
    }

    const records = await prisma.medicalRecord.findMany({
      where: { patientId: patient.id },
      orderBy: { recordedAt: "desc" },
      take: 200,
    });

    return res.json({ success: true, count: records.length, records });
  } catch (error) {
    return handleError(res, error, "Unable to retrieve medical records.");
  }
};

// POST /api/medical/reports
// Saves report metadata from URL (legacy endpoint preserved for compatibility)
const createMedicalReport = async (req, res) => {
  try {
    const patient = await getPatient(req.user.userId);
    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found.",
      });
    }

    const { title, fileUrl, reportType } = req.body;

    if (
      typeof title !== "string" ||
      !title.trim() ||
      typeof fileUrl !== "string" ||
      !fileUrl.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Report title and file URL are required.",
      });
    }

    let parsedUrl;
    try {
      parsedUrl = new URL(fileUrl);
    } catch {
      return res.status(400).json({
        success: false,
        message: "A valid HTTPS report URL is required.",
      });
    }

    if (parsedUrl.protocol !== "https:") {
      return res.status(400).json({
        success: false,
        message: "Report URL must use HTTPS.",
      });
    }

    const report = await prisma.medicalReport.create({
      data: {
        patientId: patient.id,
        title: title.trim(),
        fileUrl: parsedUrl.toString(),
        reportType:
          typeof reportType === "string" ? reportType.trim() || null : null,
      },
    });

    return res.status(201).json({
      success: true,
      message: "Medical report details saved.",
      report,
    });
  } catch (error) {
    return handleError(res, error, "Unable to save medical report.");
  }
};

// POST /api/medical/reports/upload
// Primary endpoint for uploading PDF/images, extracting clinical data & AI intelligence
const uploadMedicalReport = async (req, res) => {
  try {
    const patient = await getPatient(req.user.userId);
    if (!patient) {
      if (req.file && fs.existsSync(req.file.path)) {
        try { fs.unlinkSync(req.file.path); } catch {}
      }
      return res.status(404).json({
        success: false,
        message: "Patient profile not found.",
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Medical report file is required. Please upload a PDF or image.",
      });
    }

    if (req.file.size === 0) {
      if (fs.existsSync(req.file.path)) {
        try { fs.unlinkSync(req.file.path); } catch {}
      }
      return res.status(400).json({
        success: false,
        message: "Uploaded file is empty (0 bytes). Please upload a valid medical report.",
      });
    }

    const { title, reportType, reportDate } = req.body;
    const reportTitle =
      typeof title === "string" && title.trim()
        ? title.trim()
        : req.file.originalname.replace(/\.[^/.]+$/, "");
    const category =
      typeof reportType === "string" && reportType.trim()
        ? reportType.trim()
        : "Blood Test";

    const parsedReportDate =
      reportDate && !isNaN(new Date(reportDate).getTime())
        ? new Date(reportDate)
        : null;

    // Compute file hash for duplicate detection within this patient's account
    const fileBuffer = fs.readFileSync(req.file.path);
    const fileHash = crypto.createHash("sha256").update(fileBuffer).digest("hex");
    const existingPatientReports = await prisma.medicalReport.findMany({
      where: { patientId: patient.id },
      select: { id: true, title: true },
    });
    const duplicateReport = findDuplicateReportForPatient(existingPatientReports, fileHash);

    // 1. Create database record
    const report = await prisma.medicalReport.create({
      data: {
        patientId: patient.id,
        title: reportTitle,
        fileUrl: `/api/medical/reports/pending/file`,
        reportType: category,
        ...(parsedReportDate ? { uploadedAt: parsedReportDate } : {}),
      },
    });

    // 2. Deterministic file naming using report.id
    const cleanExt = path.extname(req.file.originalname).toLowerCase();
    const finalFilename = `${report.id}${cleanExt}`;
    const finalFilePath = path.join(uploadDir, finalFilename);
    fs.renameSync(req.file.path, finalFilePath);

    // Update with permanent secure streaming URL
    const updatedReport = await prisma.medicalReport.update({
      where: { id: report.id },
      data: {
        fileUrl: `/api/medical/reports/${report.id}/file`,
      },
    });

    // 3-7. Extract text, clinical measurements, generate explanation & persist cache
    const { analysisPayload, clinicalData, explanation, hasAbnormalities } =
      await runAndCacheReportAnalysis({
        report: updatedReport,
        filePath: finalFilePath,
        mimeType: req.file.mimetype,
        fileName: req.file.originalname,
        fileSize: req.file.size,
        fileHash,
        duplicateReport,
        patientGender: patient.gender,
      });

    // 8. Connect to patient's health timeline via MedicalRecord
    let timelineDiagnosis = "Normal Diagnostic Findings";
    if (hasAbnormalities) {
      const abnormalCount = clinicalData.measurements.filter(
        (m) => m.status !== "NORMAL" && m.status !== "INCOMPATIBLE_UNIT"
      ).length;
      timelineDiagnosis = `${abnormalCount} Out-of-Range Clinical Parameter${
        abnormalCount > 1 ? "s" : ""
      } Flagged`;
    } else if (clinicalData.totalExtracted === 0) {
      timelineDiagnosis = "Laboratory / Diagnostic Document Processed";
    }

    const medicalRecord = await prisma.medicalRecord.create({
      data: {
        patientId: patient.id,
        title: `Report Analysis: ${reportTitle}`,
        diagnosis: timelineDiagnosis,
        description: JSON.stringify({
          reportId: updatedReport.id,
          reportTitle: updatedReport.title,
          reportType: updatedReport.reportType,
          totalExtracted: clinicalData.totalExtracted,
          hasAbnormalities,
          aiProvider: explanation.provider,
          isAiGenerated: explanation.isAiGenerated,
          disclaimer: explanation.disclaimer,
          summaryExcerpt:
            typeof explanation.summary === "string"
              ? explanation.summary.slice(0, 300)
              : "",
        }),
        recordedAt: parsedReportDate || new Date(),
      },
    });

    return res.status(201).json({
      success: true,
      message: duplicateReport
        ? "Medical report uploaded (duplicate content detected) and linked to health timeline."
        : "Medical report uploaded, analyzed, and linked to health timeline.",
      isDuplicate: Boolean(duplicateReport),
      duplicateOfReportId: duplicateReport ? duplicateReport.id : null,
      duplicateNotice: analysisPayload.duplicateNotice,
      report: updatedReport,
      analysis: analysisPayload,
      timelineRecordId: medicalRecord.id,
    });
  } catch (error) {
    if (req.file && fs.existsSync(req.file.path)) {
      try { fs.unlinkSync(req.file.path); } catch {}
    }
    return handleError(res, error, "Failed to upload and analyze medical report.");
  }
};

// GET /api/medical/reports
// Returns patient's reports with analysis summary badges
const getMyMedicalReports = async (req, res) => {
  try {
    const patient = await getPatient(req.user.userId);
    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found.",
      });
    }

    const reports = await prisma.medicalReport.findMany({
      where: { patientId: patient.id },
      orderBy: { uploadedAt: "desc" },
      take: 200,
    });

    const enrichedReports = reports.map((rep) => {
      const cachePath = path.join(uploadDir, `${rep.id}_analysis.json`);
      let analysisSummary = null;
      if (fs.existsSync(cachePath)) {
        try {
          const raw = JSON.parse(fs.readFileSync(cachePath, "utf8"));
          analysisSummary = {
            status: raw.status,
            totalExtracted: raw.extractedFacts?.totalExtracted || 0,
            hasAbnormalities: raw.extractedFacts?.hasAbnormalities || false,
            provider: raw.aiInterpretation?.provider,
            isAiGenerated: raw.aiInterpretation?.isAiGenerated,
          };
        } catch {}
      }
      return {
        ...rep,
        analysisSummary,
      };
    });

    return res.json({ success: true, count: enrichedReports.length, reports: enrichedReports });
  } catch (error) {
    return handleError(res, error, "Unable to retrieve medical reports.");
  }
};

// GET /api/medical/reports/:id/file
// Secure streaming endpoint with ownership and role-based doctor authorization
const getReportFile = async (req, res) => {
  try {
    const { id } = req.params;
    const report = await prisma.medicalReport.findUnique({
      where: { id },
      include: {
        patient: { select: { id: true, userId: true, gender: true } },
      },
    });

    if (!report) {
      return res.status(404).json({
        success: false,
        message: "Medical report not found.",
      });
    }

    const isOwner = req.user.role === "PATIENT" && report.patient.userId === req.user.userId;
    const isAdmin = req.user.role === "SYSTEM_ADMIN";
    let isAuthorizedDoctor = false;

    if (req.user.role === "DOCTOR") {
      const doctor = await prisma.doctorProfile.findUnique({
        where: { userId: req.user.userId },
        select: { id: true },
      });

      if (doctor) {
        const appointment = await prisma.appointment.findFirst({
          where: {
            doctorId: doctor.id,
            patientId: report.patientId,
          },
        });
        if (appointment) {
          isAuthorizedDoctor = true;
        } else {
          const consent = await prisma.consent.findFirst({
            where: {
              patientId: report.patientId,
              granted: true,
            },
          });
          if (consent) isAuthorizedDoctor = true;
        }
      }
    }

    if (!isOwner && !isAuthorizedDoctor && !isAdmin) {
      return res.status(403).json({
        success: false,
        message:
          req.user.role === "DOCTOR"
            ? "Doctor is not authorized to access this patient's medical reports without an active appointment or consent."
            : "You are not authorized to access this medical report.",
      });
    }

    const files = fs.readdirSync(uploadDir);
    const matchedFile = files.find((f) => f.startsWith(`${report.id}.`) || f === report.id);

    if (!matchedFile) {
      return res.status(404).json({
        success: false,
        message: "Physical report file not found in storage.",
      });
    }

    const filePath = path.join(uploadDir, matchedFile);
    const ext = path.extname(matchedFile).toLowerCase();
    const mimeTypes = {
      ".pdf": "application/pdf",
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".jfif": "image/jpeg",
      ".webp": "image/webp",
    };
    const contentType = mimeTypes[ext] || "application/octet-stream";

    res.setHeader("Content-Type", contentType);
    res.setHeader(
      "Content-Disposition",
      `inline; filename="${encodeURIComponent(report.title || "medical_report")}${ext}"`
    );
    res.setHeader("Cache-Control", "private, no-cache, no-store, must-revalidate");

    return fs.createReadStream(filePath).pipe(res);
  } catch (error) {
    return handleError(res, error, "Unable to retrieve report file.");
  }
};

// GET /api/medical/reports/:id/analysis
// Retrieves structured facts, reference ranges, and AI interpretation
const getReportAnalysis = async (req, res) => {
  try {
    const { id } = req.params;
    const report = await prisma.medicalReport.findUnique({
      where: { id },
      include: {
        patient: { select: { id: true, userId: true, gender: true } },
      },
    });

    if (!report) {
      return res.status(404).json({
        success: false,
        message: "Medical report not found.",
      });
    }

    const isOwner = req.user.role === "PATIENT" && report.patient.userId === req.user.userId;
    const isAdmin = req.user.role === "SYSTEM_ADMIN";
    let isAuthorizedDoctor = false;

    if (req.user.role === "DOCTOR") {
      const doctor = await prisma.doctorProfile.findUnique({
        where: { userId: req.user.userId },
        select: { id: true },
      });

      if (doctor) {
        const appointment = await prisma.appointment.findFirst({
          where: {
            doctorId: doctor.id,
            patientId: report.patientId,
          },
        });
        if (appointment) {
          isAuthorizedDoctor = true;
        } else {
          const consent = await prisma.consent.findFirst({
            where: {
              patientId: report.patientId,
              granted: true,
            },
          });
          if (consent) isAuthorizedDoctor = true;
        }
      }
    }

    if (!isOwner && !isAuthorizedDoctor && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to view this report analysis.",
      });
    }

    const language = typeof req.query?.language === "string" ? req.query.language.trim() : "English";

    const cachePath = path.join(uploadDir, `${report.id}_analysis.json`);
    if (fs.existsSync(cachePath)) {
      try {
        const rawJson = fs.readFileSync(cachePath, "utf8");
        const analysis = await localizeAnalysisPayload(JSON.parse(rawJson), language);
        return res.json({
          success: true,
          report,
          analysis,
        });
      } catch {}
    }

    const files = fs.readdirSync(uploadDir);
    const matchedFile = files.find((f) => f.startsWith(`${report.id}.`) || f === report.id);

    if (matchedFile) {
      const filePath = path.join(uploadDir, matchedFile);
      const ext = path.extname(matchedFile).toLowerCase();
      const mimeTypes = {
        ".pdf": "application/pdf",
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".jfif": "image/jpeg",
        ".webp": "image/webp",
      };
      const mimeType = mimeTypes[ext] || "application/pdf";

      const { analysisPayload } = await runAndCacheReportAnalysis({
        report,
        filePath,
        mimeType,
        patientGender: report.patient.gender,
      });

      return res.json({
        success: true,
        report,
        analysis: await localizeAnalysisPayload(analysisPayload, language),
      });
    }

    const metadataOnlyAnalysis = await localizeAnalysisPayload(
      {
        reportId: report.id,
        title: report.title,
        status: "METADATA_ONLY",
        extraction: {
          hasReadableText: false,
          error:
            "This document was registered via external URL and has not been processed through the optical intelligence pipeline.",
        },
        extractedFacts: { measurements: [], totalExtracted: 0 },
        aiInterpretation: {
          summary:
            "No local document is stored for optical extraction. Upload the physical PDF or image to extract laboratory values and receive AI explanation.",
          disclaimer:
            "Medical Disclaimer: This AI Medical Report Intelligence interpretation provides educational decision support only. It is not a clinical diagnosis.",
        },
      },
      language
    );

    return res.json({
      success: true,
      report,
      analysis: metadataOnlyAnalysis,
    });
  } catch (error) {
    return handleError(res, error, "Unable to retrieve report analysis.");
  }
};

// POST /api/medical/reports/:id/retry
// Re-runs optical extraction and AI explanation
const retryReportAnalysis = async (req, res) => {
  try {
    const { id } = req.params;
    const report = await prisma.medicalReport.findUnique({
      where: { id },
      include: {
        patient: { select: { id: true, userId: true, gender: true } },
      },
    });

    if (!report) {
      return res.status(404).json({
        success: false,
        message: "Medical report not found.",
      });
    }

    if (req.user.role === "PATIENT" && report.patient.userId !== req.user.userId) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to retry analysis on this report.",
      });
    }

    const files = fs.readdirSync(uploadDir);
    const matchedFile = files.find((f) => f.startsWith(`${report.id}.`) || f === report.id);

    if (!matchedFile) {
      return res.status(404).json({
        success: false,
        message: "Cannot re-analyze: physical file is not stored locally.",
      });
    }

    const filePath = path.join(uploadDir, matchedFile);
    const ext = path.extname(matchedFile).toLowerCase();
    const mimeTypes = {
      ".pdf": "application/pdf",
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".jfif": "image/jpeg",
      ".webp": "image/webp",
    };
    const mimeType = mimeTypes[ext] || "application/pdf";

    const { analysisPayload } = await runAndCacheReportAnalysis({
      report,
      filePath,
      mimeType,
      patientGender: report.patient.gender,
    });

    const language = typeof req.body?.language === "string" ? req.body.language.trim() : "English";

    return res.json({
      success: true,
      message: "Report re-analyzed successfully.",
      analysis: await localizeAnalysisPayload(analysisPayload, language),
    });
  } catch (error) {
    return handleError(res, error, "Failed to retry report analysis.");
  }
};

// GET /api/medical/prescriptions
const getMyPrescriptions = async (req, res) => {
  try {
    const patient = await getPatient(req.user.userId);
    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found.",
      });
    }

    const prescriptions = await prisma.prescription.findMany({
      where: { patientId: patient.id },
      include: {
        medicine: {
          select: {
            id: true,
            name: true,
            genericName: true,
            strength: true,
            dosageForm: true,
          },
        },
      },
      orderBy: { prescribedAt: "desc" },
      take: 200,
    });

    return res.json({
      success: true,
      count: prescriptions.length,
      prescriptions,
    });
  } catch (error) {
    return handleError(res, error, "Unable to retrieve prescriptions.");
  }
};

// POST /api/medical/prescriptions
const createPrescription = async (req, res) => {
  try {
    const { patientUserId, patientId, medicineId, dosage, frequency, duration } = req.body;

    if (!medicineId || typeof medicineId !== "string" || !medicineId.trim()) {
      return res.status(400).json({
        success: false,
        message: "Medicine ID is required.",
      });
    }

    const doctor = await prisma.doctorProfile.findUnique({
      where: { userId: req.user.userId },
      select: { id: true },
    });

    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: "Doctor profile not found.",
      });
    }

    let patient = null;
    if (patientId) {
      patient = await prisma.patientProfile.findUnique({
        where: { id: patientId },
      });
    } else if (patientUserId) {
      patient = await getPatient(patientUserId);
    }

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found.",
      });
    }

    const medicine = await prisma.medicine.findUnique({
      where: { id: medicineId },
      select: { id: true },
    });

    if (!medicine) {
      return res.status(404).json({
        success: false,
        message: "Medicine not found.",
      });
    }

    const prescription = await prisma.prescription.create({
      data: {
        patientId: patient.id,
        medicineId,
        dosage: typeof dosage === "string" ? dosage.trim() || null : null,
        frequency: typeof frequency === "string" ? frequency.trim() || null : null,
        duration: typeof duration === "string" ? duration.trim() || null : null,
      },
      include: {
        medicine: {
          select: { id: true, name: true, strength: true, dosageForm: true },
        },
      },
    });

    return res.status(201).json({
      success: true,
      message: "Prescription created successfully.",
      prescription,
    });
  } catch (error) {
    return handleError(res, error, "Unable to create prescription.");
  }
};

// GET /api/medical/patient/:patientId/summary
// Doctors view patient clinical history and reports when authorized
const getPatientClinicalSummary = async (req, res) => {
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
        where: { doctorId: doctor.id, patientId: patientId },
      });

      if (!appointment) {
        const consent = await prisma.consent.findFirst({
          where: { patientId: patientId, granted: true },
        });
        if (!consent) {
          return res.status(403).json({
            success: false,
            message:
              "Doctor is not authorized to access this patient's clinical summary without an active appointment or consent.",
          });
        }
      }
    }

    const patient = await prisma.patientProfile.findUnique({
      where: { id: patientId },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
        medicalRecords: { orderBy: { recordedAt: "desc" }, take: 20 },
        medicalReports: { orderBy: { uploadedAt: "desc" }, take: 20 },
        riskAssessments: { orderBy: { createdAt: "desc" }, take: 20 },
        prescriptions: {
          include: { medicine: true },
          orderBy: { prescribedAt: "desc" },
          take: 20,
        },
      },
    });

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: "Patient profile not found.",
      });
    }

    let screeningSummary = null;
    try {
      screeningSummary = await getPatientScreeningSummary(patientId);
    } catch (err) {
      console.warn("Could not load screening summary for doctor view:", err);
    }

    const enrichedReports = (patient.medicalReports || []).map((rep) => {
      const cachePath = path.join(uploadDir, `${rep.id}_analysis.json`);
      let analysisSummary = null;
      if (fs.existsSync(cachePath)) {
        try {
          const raw = JSON.parse(fs.readFileSync(cachePath, "utf8"));
          analysisSummary = {
            status: raw.status,
            totalExtracted: raw.extractedFacts?.totalExtracted || 0,
            hasAbnormalities: raw.extractedFacts?.hasAbnormalities || false,
            provider: raw.aiInterpretation?.provider,
            isAiGenerated: raw.aiInterpretation?.isAiGenerated,
          };
        } catch {}
      }
      return {
        ...rep,
        analysisSummary,
      };
    });

    return res.json({
      success: true,
      patient: {
        ...patient,
        medicalReports: enrichedReports,
      },
      screening: screeningSummary,
    });
  } catch (error) {
    return handleError(res, error, "Unable to fetch patient clinical summary.");
  }
};

// GET /api/medical/medicines
const getMedicinesList = async (req, res) => {
  try {
    const medicines = await prisma.medicine.findMany({
      orderBy: { name: "asc" },
      take: 100,
    });
    return res.json({
      success: true,
      count: medicines.length,
      medicines,
    });
  } catch (error) {
    return handleError(res, error, "Unable to fetch medicines catalog.");
  }
};

module.exports = {
  uploadReportMiddleware,
  uploadMedicalReport,
  getReportFile,
  getReportAnalysis,
  retryReportAnalysis,
  createMedicalRecord,
  getMyMedicalRecords,
  createMedicalReport,
  getMyMedicalReports,
  getMyPrescriptions,
  createPrescription,
  getPatientClinicalSummary,
  getMedicinesList,
};
