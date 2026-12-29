import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import {
  FileText,
  Upload,
  PlusCircle,
  FileCheck,
  Pill,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  ArrowLeft,
  Search,
  ExternalLink,
  ClipboardList,
  Sparkles,
  ShieldAlert,
  FileDown,
  Activity,
  FileBadge,
  Info,
  X,
  Eye,
  TrendingUp,
  HeartPulse,
} from "lucide-react";
import Navbar from "../../Navbar";
import api from "../../../lib/api";
import "./MedicalRecords.css";

export default function MedicalRecords() {
  const [activeTab, setActiveTab] = useState("records"); // "records" | "reports" | "prescriptions"

  const [records, setRecords] = useState([]);
  const [reports, setReports] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [riskAssessments, setRiskAssessments] = useState([]);
  const [trends, setTrends] = useState([]);
  const [selectedTrendParam, setSelectedTrendParam] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);

  // New Record Form State
  const [recordForm, setRecordForm] = useState({
    title: "",
    diagnosis: "",
    description: "",
    recordedAt: new Date().toISOString().slice(0, 10),
  });

  // New Report Form State
  const [uploadMode, setUploadMode] = useState("file"); // "file" | "url"
  const [selectedFile, setSelectedFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [reportTitle, setReportTitle] = useState("");
  const [reportType, setReportType] = useState("Blood Test");
  const [legacyUrl, setLegacyUrl] = useState("");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [processingStage, setProcessingStage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // AI Intelligence Modal State
  const [activeAnalysisReport, setActiveAnalysisReport] = useState(null);
  const [analysisData, setAnalysisData] = useState(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState("");
  const [showRawText, setShowRawText] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [reportLanguage, setReportLanguage] = useState("English");

  const fileInputRef = useRef(null);

  const fetchMedicalData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [recRes, repRes, presRes, screenRes] = await Promise.allSettled([
        api.get("/medical/records"),
        api.get("/medical/reports"),
        api.get("/medical/prescriptions"),
        api.get("/health-ai/screening/dashboard"),
      ]);

      if (recRes.status === "fulfilled" && recRes.value.data?.success) {
        setRecords(recRes.value.data.records || []);
      }
      if (repRes.status === "fulfilled" && repRes.value.data?.success) {
        setReports(repRes.value.data.reports || []);
      }
      if (presRes.status === "fulfilled" && presRes.value.data?.success) {
        setPrescriptions(presRes.value.data.prescriptions || []);
      }
      if (screenRes.status === "fulfilled" && screenRes.value.data?.success && screenRes.value.data.screening) {
        const sc = screenRes.value.data.screening;
        setRiskAssessments(sc.assessmentHistory || []);
        setTrends(sc.trends || []);
        if (sc.trends?.length > 0 && !selectedTrendParam) {
          setSelectedTrendParam(sc.trends[0].parameter);
        }
      }
    } catch (err) {
      console.error("Fetch medical data error:", err);
      setError(
        err.response?.data?.message ||
          "Unable to load medical records. Please check your connection."
      );
    } finally {
      setLoading(false);
    }
  }, [selectedTrendParam]);

  // Unified Chronological Timeline merging MedicalRecords and RiskAssessments
  const combinedTimeline = useMemo(() => {
    const list = [];
    (records || []).forEach((r) => {
      list.push({
        type: "RECORD",
        id: `rec-${r.id}`,
        raw: r,
        date: new Date(r.recordedAt || r.createdAt),
      });
    });
    (riskAssessments || []).forEach((ra) => {
      list.push({
        type: "RISK_ASSESSMENT",
        id: `risk-${ra.id}`,
        raw: ra,
        date: new Date(ra.createdAt),
      });
    });
    list.sort((a, b) => b.date - a.date);
    return list;
  }, [records, riskAssessments]);

  useEffect(() => {
    fetchMedicalData();
  }, [fetchMedicalData]);

  // Handle Drag & Drop
  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelection(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      handleFileSelection(e.target.files[0]);
    }
  };

  const handleFileSelection = (file) => {
    const allowed = [
      "application/pdf",
      "image/jpeg",
      "image/jpg",
      "image/png",
      "image/webp",
    ];
    if (!allowed.includes(file.type)) {
      setError("Please select a valid PDF or image file (PNG, JPG, WebP).");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("File size exceeds 10MB limit. Please upload a smaller file.");
      return;
    }
    setError("");
    setSelectedFile(file);
    if (!reportTitle) {
      const cleanName = file.name.replace(/\.[^/.]+$/, "").replace(/[-_]/g, " ");
      setReportTitle(cleanName);
    }
  };

  async function handleAddRecord(e) {
    e.preventDefault();
    if (!recordForm.title) return;
    setSubmitting(true);
    setError("");
    setSuccess("");

    try {
      const res = await api.post("/medical/records", recordForm);
      if (res.data?.success) {
        setSuccess("Medical record added successfully to your health timeline.");
        setRecordForm({
          title: "",
          diagnosis: "",
          description: "",
          recordedAt: new Date().toISOString().slice(0, 10),
        });
        setShowAddModal(false);
        fetchMedicalData();
      }
    } catch (err) {
      setError(err.response?.data?.message || "Failed to create medical record.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAddReport(e) {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (uploadMode === "url") {
      if (!reportTitle || !legacyUrl) {
        setError("Report title and file URL are required.");
        return;
      }
      setSubmitting(true);
      try {
        const res = await api.post("/medical/reports", {
          title: reportTitle,
          fileUrl: legacyUrl,
          reportType,
        });
        if (res.data?.success) {
          setSuccess("Diagnostic report metadata saved successfully.");
          resetReportForm();
          setShowAddModal(false);
          fetchMedicalData();
        }
      } catch (err) {
        setError(err.response?.data?.message || "Failed to save report.");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Physical File Upload with AI Intelligence
    if (!selectedFile) {
      setError("Please select a medical report file (PDF, PNG, JPG, or WebP).");
      return;
    }

    setSubmitting(true);
    setUploadProgress(10);
    setProcessingStage("Uploading encrypted medical document...");

    const formData = new FormData();
    formData.append("file", selectedFile);
    formData.append("title", reportTitle || selectedFile.name);
    formData.append("reportType", reportType);

    try {
      const res = await api.post("/medical/reports/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total) {
            const percentCompleted = Math.round(
              (progressEvent.loaded * 60) / progressEvent.total
            );
            setUploadProgress(percentCompleted);
            if (percentCompleted >= 60) {
              setProcessingStage(
                "Running OCR & extracting clinical parameters..."
              );
            }
          }
        },
      });

      setUploadProgress(90);
      setProcessingStage("Generating AI interpretation & clinical review...");

      if (res.data?.success) {
        setUploadProgress(100);
        setSuccess("Report uploaded, analyzed, and linked to your health timeline!");
        resetReportForm();
        setShowAddModal(false);
        await fetchMedicalData();

        // Automatically open the report intelligence modal for instant feedback
        if (res.data.analysis) {
          setActiveAnalysisReport(res.data.report);
          setAnalysisData(res.data.analysis);
        }
      }
    } catch (err) {
      console.error("Upload error:", err);
      setError(
        err.response?.data?.message ||
          "Failed to process and analyze medical report. Please check file clarity and try again."
      );
    } finally {
      setSubmitting(false);
      setUploadProgress(0);
      setProcessingStage("");
    }
  }

  const resetReportForm = () => {
    setSelectedFile(null);
    setReportTitle("");
    setReportType("Blood Test");
    setLegacyUrl("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // Securely view/stream physical file with JWT authentication
  const handleViewOriginalFile = async (rep) => {
    if (!rep.fileUrl) return;

    if (rep.fileUrl.startsWith("http://") || rep.fileUrl.startsWith("https://")) {
      window.open(rep.fileUrl, "_blank", "noopener,noreferrer");
      return;
    }

    try {
      const res = await api.get(`/medical/reports/${rep.id}/file`, {
        responseType: "blob",
      });
      const contentType = res.headers["content-type"] || "application/pdf";
      const blob = new Blob([res.data], { type: contentType });
      const blobUrl = window.URL.createObjectURL(blob);
      window.open(blobUrl, "_blank");
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to download or stream report file."
      );
    }
  };

  // Open Intelligence Modal
  const handleOpenAnalysis = async (rep) => {
    setActiveAnalysisReport(rep);
    setAnalysisLoading(true);
    setAnalysisError("");
    setShowRawText(false);

    try {
      const res = await api.get(
        `/medical/reports/${rep.id}/analysis?language=${encodeURIComponent(reportLanguage)}`
      );
      if (res.data?.success) {
        setAnalysisData(res.data.analysis);
      }
    } catch (err) {
      setAnalysisError(
        err.response?.data?.message ||
          "Unable to load intelligence report for this document."
      );
    } finally {
      setAnalysisLoading(false);
    }
  };

  // Re-run Analysis
  const handleRetryAnalysis = async (reportId) => {
    setRetrying(true);
    setAnalysisError("");
    try {
      const res = await api.post(`/medical/reports/${reportId}/retry`, {
        language: reportLanguage,
      });
      if (res.data?.success) {
        setAnalysisData(res.data.analysis);
        setSuccess("Report re-analyzed successfully.");
        fetchMedicalData();
      }
    } catch (err) {
      setAnalysisError(
        err.response?.data?.message || "Failed to re-analyze report."
      );
    } finally {
      setRetrying(false);
    }
  };

  // Open intelligence for timeline record
  const handleOpenTimelineIntelligence = (rec) => {
    try {
      const parsed = JSON.parse(rec.description);
      if (parsed.reportId) {
        const matched = reports.find((r) => r.id === parsed.reportId);
        if (matched) {
          handleOpenAnalysis(matched);
          return;
        }
      }
    } catch {}
    setActiveTab("reports");
  };

  return (
    <>
      <Navbar />

      <main className="med-records-page">
        {/* Top Header */}
        <div className="mr-top-bar">
          <Link to="/dashboard" className="mr-back-link">
            <ArrowLeft size={16} />
            Back to Dashboard
          </Link>

          <button
            type="button"
            className="mr-new-btn"
            onClick={() => {
              setShowAddModal(!showAddModal);
              setError("");
              setSuccess("");
            }}
          >
            <PlusCircle size={16} />
            {showAddModal
              ? "Close Form"
              : activeTab === "reports"
              ? "Upload Diagnostic Report"
              : "Add Medical Record"}
          </button>
        </div>

        {/* Hero Section */}
        <section className="mr-hero">
          <div className="mr-hero-icon">
            <FileText size={30} />
          </div>
          <div className="mr-hero-content">
            <div className="mr-hero-badge-row">
              <span className="mr-hero-tag">DIGITAL HEALTH PASSPORT</span>
              <span className="mr-ai-chip">
                <Sparkles size={12} /> AI REPORT INTELLIGENCE ENABLED
              </span>
            </div>
            <h1>Medical Records & Diagnostic Intelligence</h1>
            <p>
              Securely store diagnostic reports, extract clinical measurements with
              OCR, and understand your lab findings with plain-language AI explanations.
            </p>
          </div>
        </section>

        {/* Feedback Alert */}
        {error && (
          <div className="mr-alert mr-alert-error" role="alert">
            <AlertTriangle size={18} />
            <span>{error}</span>
            <button
              type="button"
              className="mr-alert-close"
              onClick={() => setError("")}
            >
              <X size={15} />
            </button>
          </div>
        )}

        {success && (
          <div className="mr-alert mr-alert-success" role="status">
            <CheckCircle2 size={18} />
            <span>{success}</span>
            <button
              type="button"
              className="mr-alert-close"
              onClick={() => setSuccess("")}
            >
              <X size={15} />
            </button>
          </div>
        )}

        {/* Modal / Inline Add Form */}
        {showAddModal && (
          <section className="mr-card mr-form-card">
            <div className="mr-card-header">
              <div>
                <h2>
                  {activeTab === "reports"
                    ? "Upload Diagnostic Report & Run AI Intelligence"
                    : "Add Personal Medical Record"}
                </h2>
                <p>
                  Stored securely under your encrypted profile with role-based access
                  control.
                </p>
              </div>
              <ClipboardList size={22} className="mr-accent-icon" />
            </div>

            {activeTab === "reports" ? (
              <form onSubmit={handleAddReport} className="mr-form">
                {/* Upload Mode Selector */}
                <div className="mr-mode-toggle">
                  <button
                    type="button"
                    className={`mr-mode-btn ${uploadMode === "file" ? "active" : ""}`}
                    onClick={() => setUploadMode("file")}
                  >
                    <Upload size={14} /> Physical File Upload (OCR & AI Analysis)
                  </button>
                  <button
                    type="button"
                    className={`mr-mode-btn ${uploadMode === "url" ? "active" : ""}`}
                    onClick={() => setUploadMode("url")}
                  >
                    <ExternalLink size={14} /> Cloud Link (Metadata Only)
                  </button>
                </div>

                <div className="mr-form-row">
                  <div className="mr-form-group">
                    <label htmlFor="rep-title">Report Title *</label>
                    <input
                      id="rep-title"
                      type="text"
                      placeholder="e.g. Complete Blood Count (CBC) Panel"
                      value={reportTitle}
                      onChange={(e) => setReportTitle(e.target.value)}
                      required
                    />
                  </div>

                  <div className="mr-form-group">
                    <label htmlFor="rep-type">Report Category *</label>
                    <select
                      id="rep-type"
                      value={reportType}
                      onChange={(e) => setReportType(e.target.value)}
                    >
                      <option value="Blood Test">Blood Test / Pathology</option>
                      <option value="Biochemistry">Biochemistry / Lipid / Renal</option>
                      <option value="X-Ray">X-Ray Imaging</option>
                      <option value="MRI / CT Scan">MRI / CT Scan</option>
                      <option value="ECG / Cardiology">ECG / Cardiology</option>
                      <option value="Discharge Summary">Discharge Summary</option>
                      <option value="Other">Other Diagnostic Document</option>
                    </select>
                  </div>
                </div>

                {uploadMode === "file" ? (
                  <div className="mr-form-group">
                    <label>Report File (PDF or Image, max 10MB) *</label>
                    <div
                      className={`mr-dropzone ${dragActive ? "drag-active" : ""} ${
                        selectedFile ? "has-file" : ""
                      }`}
                      onDragEnter={handleDrag}
                      onDragLeave={handleDrag}
                      onDragOver={handleDrag}
                      onDrop={handleDrop}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".pdf,image/png,image/jpeg,image/jpg,image/webp"
                        style={{ display: "none" }}
                        onChange={handleFileChange}
                      />
                      {selectedFile ? (
                        <div className="mr-dropzone-selected">
                          <FileBadge size={36} className="mr-file-icon" />
                          <div>
                            <strong>{selectedFile.name}</strong>
                            <p>
                              {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB •{" "}
                              {selectedFile.type || "Document"}
                            </p>
                          </div>
                          <span className="mr-change-chip">Click to change</span>
                        </div>
                      ) : (
                        <div className="mr-dropzone-prompt">
                          <Upload size={32} className="mr-upload-icon" />
                          <p className="mr-drop-title">
                            Drag & drop your medical document here, or{" "}
                            <span>browse files</span>
                          </p>
                          <p className="mr-drop-hint">
                            Supports PDF, PNG, JPG, JPEG, and WebP (up to 10MB)
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="mr-form-group">
                    <label htmlFor="rep-url">Secure Cloud URL *</label>
                    <input
                      id="rep-url"
                      type="url"
                      placeholder="https://drive.google.com/... or cloud document link"
                      value={legacyUrl}
                      onChange={(e) => setLegacyUrl(e.target.value)}
                      required
                    />
                  </div>
                )}

                {/* Upload Progress Bar */}
                {submitting && uploadMode === "file" && (
                  <div className="mr-progress-card">
                    <div className="mr-progress-header">
                      <span className="mr-progress-label">
                        <Activity size={14} className="mr-spin" /> {processingStage}
                      </span>
                      <span className="mr-progress-percent">{uploadProgress}%</span>
                    </div>
                    <div className="mr-progress-track">
                      <div
                        className="mr-progress-fill"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                    <p className="mr-progress-note">
                      Extracting lab parameters line-by-line and applying verified
                      clinical reference ranges. Please wait.
                    </p>
                  </div>
                )}

                <div className="mr-form-actions">
                  <button
                    type="submit"
                    className="mr-submit-btn"
                    disabled={submitting}
                  >
                    {uploadMode === "file" ? <Sparkles size={16} /> : <Upload size={16} />}
                    {submitting
                      ? "Processing Report..."
                      : uploadMode === "file"
                      ? "Upload & Run AI Intelligence"
                      : "Save Report Link"}
                  </button>
                  <button
                    type="button"
                    className="mr-cancel-btn"
                    onClick={() => {
                      setShowAddModal(false);
                      resetReportForm();
                    }}
                    disabled={submitting}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleAddRecord} className="mr-form">
                <div className="mr-form-row">
                  <div className="mr-form-group">
                    <label htmlFor="rec-title">Record Title / Condition *</label>
                    <input
                      id="rec-title"
                      type="text"
                      placeholder="e.g. Hypertension Check-up"
                      value={recordForm.title}
                      onChange={(e) =>
                        setRecordForm({ ...recordForm, title: e.target.value })
                      }
                      required
                    />
                  </div>

                  <div className="mr-form-group">
                    <label htmlFor="rec-date">Date of Consultation *</label>
                    <input
                      id="rec-date"
                      type="date"
                      value={recordForm.recordedAt}
                      onChange={(e) =>
                        setRecordForm({ ...recordForm, recordedAt: e.target.value })
                      }
                      required
                    />
                  </div>
                </div>

                <div className="mr-form-group">
                  <label htmlFor="rec-diag">Clinical Diagnosis</label>
                  <input
                    id="rec-diag"
                    type="text"
                    placeholder="e.g. Stage 1 Essential Hypertension"
                    value={recordForm.diagnosis}
                    onChange={(e) =>
                      setRecordForm({ ...recordForm, diagnosis: e.target.value })
                    }
                  />
                </div>

                <div className="mr-form-group">
                  <label htmlFor="rec-desc">Clinical Notes & Observations</label>
                  <textarea
                    id="rec-desc"
                    rows={3}
                    placeholder="Blood pressure 135/85, recommended dietary changes and salt restriction..."
                    value={recordForm.description}
                    onChange={(e) =>
                      setRecordForm({ ...recordForm, description: e.target.value })
                    }
                  />
                </div>

                <div className="mr-form-actions">
                  <button
                    type="submit"
                    className="mr-submit-btn"
                    disabled={submitting}
                  >
                    <FileCheck size={16} />
                    {submitting ? "Saving Record..." : "Save Medical Record"}
                  </button>
                  <button
                    type="button"
                    className="mr-cancel-btn"
                    onClick={() => setShowAddModal(false)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </section>
        )}

        {/* Navigation Tabs */}
        <div className="mr-tabs-bar">
          <button
            type="button"
            className={`mr-tab ${activeTab === "records" ? "active" : ""}`}
            onClick={() => setActiveTab("records")}
          >
            <FileText size={16} />
            <span>Health Timeline &amp; Records ({combinedTimeline.length})</span>
          </button>

          <button
            type="button"
            className={`mr-tab ${activeTab === "reports" ? "active" : ""}`}
            onClick={() => setActiveTab("reports")}
          >
            <Sparkles size={16} />
            <span>Diagnostic Reports &amp; Intelligence ({reports.length})</span>
          </button>

          <button
            type="button"
            className={`mr-tab ${activeTab === "trends" ? "active" : ""}`}
            onClick={() => setActiveTab("trends")}
          >
            <TrendingUp size={16} />
            <span>Laboratory Trends &amp; Biomarkers ({trends.length})</span>
          </button>

          <button
            type="button"
            className={`mr-tab ${activeTab === "prescriptions" ? "active" : ""}`}
            onClick={() => setActiveTab("prescriptions")}
          >
            <Pill size={16} />
            <span>Prescriptions ({prescriptions.length})</span>
          </button>
        </div>

        {/* Tab Content */}
        <section className="mr-card mr-content-card">
          <div className="mr-card-header">
            <div>
              <h2>
                {activeTab === "records"
                  ? "Clinical Records & Unified Health Timeline"
                  : activeTab === "reports"
                  ? "Diagnostic Laboratory Reports & AI Intelligence"
                  : activeTab === "trends"
                  ? "Longitudinal Laboratory Trends & Biomarker Progress"
                  : "Verified Doctor Prescriptions"}
              </h2>
              <p>
                {activeTab === "records"
                  ? "Chronological history of diagnoses, AI report extractions, and evidence-based clinical risk evaluations."
                  : activeTab === "reports"
                  ? "Pathology and radiology documents with OCR extraction and clinical decision support."
                  : activeTab === "trends"
                  ? "Longitudinal changes across dated reports with verified unit compatibility."
                  : "Digital medication schedules authorized by registered doctors."}
              </p>
              {activeTab === "reports" && (
                <div style={{ marginTop: "8px", display: "flex", alignItems: "center", gap: "8px" }}>
                  <label htmlFor="med-report-lang" style={{ fontSize: "13px", fontWeight: 600, color: "#334155" }}>
                    Report Language:
                  </label>
                  <select
                    id="med-report-lang"
                    value={reportLanguage}
                    onChange={(e) => setReportLanguage(e.target.value)}
                    style={{ padding: "5px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px", background: "#ffffff" }}
                  >
                    <option value="English">English</option>
                    <option value="Hindi">Hindi (हिन्दी)</option>
                    <option value="Telugu">Telugu (తెలుగు)</option>
                    <option value="Tamil">Tamil (தமிழ்)</option>
                    <option value="Kannada">Kannada (ಕನ್ನಡ)</option>
                    <option value="Malayalam">Malayalam (മലയാളം)</option>
                    <option value="Marathi">Marathi (मराठी)</option>
                    <option value="Bengali">Bengali (বাংলা)</option>
                    <option value="Spanish">Spanish (Español)</option>
                    <option value="French">French (Français)</option>
                    <option value="Arabic">Arabic (العربية)</option>
                  </select>
                </div>
              )}
            </div>

            <button
              type="button"
              className="mr-refresh-btn"
              onClick={fetchMedicalData}
              disabled={loading}
              title="Refresh records"
            >
              <RefreshCw size={15} className={loading ? "mr-spin" : ""} />
              Refresh
            </button>
          </div>

          {loading ? (
            <div className="mr-loading">
              <div className="mr-spinner" />
              <p>Loading your medical history...</p>
            </div>
          ) : activeTab === "records" ? (
            combinedTimeline.length === 0 ? (
              <div className="mr-empty-state">
                <FileText size={38} className="mr-empty-icon" />
                <h3>No Clinical Records or Timeline Events</h3>
                <p>
                  Start your unified health passport by adding medical records or
                  uploading lab diagnostic reports.
                </p>
                <button
                  type="button"
                  className="mr-empty-cta"
                  onClick={() => setShowAddModal(true)}
                >
                  <PlusCircle size={16} /> Add Medical Record
                </button>
              </div>
            ) : (
              <div className="mr-grid">
                {combinedTimeline.map((item) => {
                  if (item.type === "RISK_ASSESSMENT") {
                    const risk = item.raw;
                    const levelClass = (risk.riskLevel || "").toLowerCase();
                    return (
                      <div
                        key={item.id}
                        className={`mr-item-card mr-timeline-risk-card card-${levelClass}`}
                      >
                        <div className="mr-item-top">
                          <span className="mr-tag mr-tag-risk">
                            <HeartPulse size={11} /> AI CLINICAL RISK ASSESSMENT
                          </span>
                          <span className="mr-date-tag">
                            <Calendar size={13} />
                            {item.date.toLocaleDateString()}
                          </span>
                        </div>

                        <div className="mr-risk-card-head">
                          <h3>{risk.riskType} Panel Assessment</h3>
                          <span className={`mr-risk-level-badge badge-${levelClass}`}>
                            {risk.riskLevel === "INSUFFICIENT_DATA"
                              ? "Insufficient Data"
                              : `${risk.riskLevel} Risk`}
                          </span>
                        </div>

                        <p className="mr-risk-summary-text">
                          {risk.explanationSummary || risk.explanation}
                        </p>

                        {risk.contributingFactors?.length > 0 && (
                          <div className="mr-risk-factors-strip">
                            <strong>Flagged Parameters ({risk.contributingFactors.length}):</strong>
                            <div className="mr-factors-chips">
                              {risk.contributingFactors.map((cf, cfIdx) => (
                                <span key={cfIdx} className="mr-factor-chip">
                                  {cf.parameter}: <b>{cf.value} {cf.unit}</b> ({cf.status})
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="mr-risk-footer">
                          {risk.sources?.length > 0 && (
                            <span className="mr-risk-source-label">
                              Report: {risk.sources[0].reportTitle}
                            </span>
                          )}
                          <Link to="/health-ai?tab=health-screening" className="mr-view-full-screening-link">
                            <HeartPulse size={13} /> Full Assessment Details
                          </Link>
                        </div>
                      </div>
                    );
                  }

                  // Standard Clinical Record
                  const rec = item.raw;
                  const isReportIntelligence = rec.title.startsWith("Report Analysis:");
                  let parsedDesc = null;
                  if (isReportIntelligence && rec.description) {
                    try {
                      parsedDesc = JSON.parse(rec.description);
                    } catch {}
                  }

                  return (
                    <div
                      key={rec.id}
                      className={`mr-item-card ${
                        isReportIntelligence ? "mr-timeline-report-card" : ""
                      }`}
                    >
                      <div className="mr-item-top">
                        {isReportIntelligence ? (
                          <span className="mr-tag mr-tag-ai">
                            <Sparkles size={11} /> AI REPORT INTELLIGENCE
                          </span>
                        ) : (
                          <span className="mr-tag mr-tag-rec">CLINICAL RECORD</span>
                        )}
                        <span className="mr-date-tag">
                          <Calendar size={13} />
                          {new Date(
                            rec.recordedAt || rec.createdAt
                          ).toLocaleDateString()}
                        </span>
                      </div>

                      <h3>{rec.title}</h3>

                      {rec.diagnosis && (
                        <div
                          className={`mr-diag-box ${
                            isReportIntelligence &&
                            rec.diagnosis.includes("Flagged")
                              ? "mr-diag-flagged"
                              : ""
                          }`}
                        >
                          <strong>
                            {isReportIntelligence
                              ? "Clinical Finding:"
                              : "Diagnosis:"}
                          </strong>
                          <span>{rec.diagnosis}</span>
                        </div>
                      )}

                      {parsedDesc ? (
                        <div className="mr-timeline-intel-box">
                          {parsedDesc.summaryExcerpt && (
                            <p className="mr-intel-excerpt">
                              {parsedDesc.summaryExcerpt}
                            </p>
                          )}
                          <div className="mr-intel-footer">
                            <span className="mr-provider-badge">
                              Engine: {parsedDesc.aiProvider || "Clinical Engine"}
                            </span>
                            <button
                              type="button"
                              className="mr-view-intel-btn"
                              onClick={() => handleOpenTimelineIntelligence(rec)}
                            >
                              <Sparkles size={13} /> View Intelligence
                            </button>
                          </div>
                        </div>
                      ) : (
                        rec.description && (
                          <p className="mr-desc-text">{rec.description}</p>
                        )
                      )}
                    </div>
                  );
                })}
              </div>
            )
          ) : activeTab === "reports" ? (
            reports.length === 0 ? (
              <div className="mr-empty-state">
                <Upload size={38} className="mr-empty-icon" />
                <h3>No Diagnostic Reports Uploaded</h3>
                <p>
                  Upload your blood tests, pathology panels, and scans. HealthConnect AI
                  will extract parameters and provide plain-language explanations.
                </p>
                <button
                  type="button"
                  className="mr-empty-cta"
                  onClick={() => {
                    setShowAddModal(true);
                    setUploadMode("file");
                  }}
                >
                  <Sparkles size={16} /> Upload & Analyze Report
                </button>
              </div>
            ) : (
              <div className="mr-grid">
                {reports.map((rep) => {
                  const summary = rep.analysisSummary;
                  const hasPhysicalFile = rep.fileUrl?.includes("/api/medical/reports/");

                  return (
                    <div key={rep.id} className="mr-item-card mr-report-card">
                      <div className="mr-item-top">
                        <span className="mr-tag mr-tag-rep">
                          {rep.reportType || "DIAGNOSTIC REPORT"}
                        </span>
                        <span className="mr-date-tag">
                          <Calendar size={13} />
                          {new Date(
                            rep.uploadedAt || rep.createdAt
                          ).toLocaleDateString()}
                        </span>
                      </div>

                      <h3>{rep.title}</h3>

                      {/* Analysis Status Badges */}
                      {summary && (
                        <div className="mr-rep-status-row">
                          {summary.totalExtracted > 0 ? (
                            <span className="mr-status-pill mr-status-extracted">
                              <Activity size={12} />
                              {summary.totalExtracted} Parameter
                              {summary.totalExtracted > 1 ? "s" : ""} Extracted
                            </span>
                          ) : (
                            <span className="mr-status-pill mr-status-neutral">
                              <Info size={12} /> Document Processed
                            </span>
                          )}

                          {summary.hasAbnormalities && (
                            <span className="mr-status-pill mr-status-warning">
                              <AlertTriangle size={12} /> Flagged Findings
                            </span>
                          )}
                        </div>
                      )}

                      {/* Action Buttons */}
                      <div className="mr-report-actions-grid">
                        <button
                          type="button"
                          className="mr-intel-btn"
                          onClick={() => handleOpenAnalysis(rep)}
                        >
                          <Sparkles size={15} /> AI Intelligence
                        </button>

                        <button
                          type="button"
                          className="mr-file-btn"
                          onClick={() => handleViewOriginalFile(rep)}
                        >
                          <FileDown size={15} /> Original File
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : activeTab === "prescriptions" ? (
            prescriptions.length === 0 ? (
            <div className="mr-empty-state">
              <Pill size={38} className="mr-empty-icon" />
              <h3>No Prescriptions on File</h3>
              <p>
                When a verified doctor issues a digital prescription during your
                consultation, it will appear here automatically.
              </p>
              <Link to="/doctors" className="mr-empty-cta">
                <Search size={16} /> Consult a Doctor
              </Link>
            </div>
          ) : (
            <div className="mr-grid">
              {prescriptions.map((pres) => (
                <div key={pres.id} className="mr-item-card">
                  <div className="mr-item-top">
                    <span className="mr-tag mr-tag-pres">RX PRESCRIPTION</span>
                    <span className="mr-date-tag">
                      <Calendar size={13} />
                      {new Date(
                        pres.prescribedAt || pres.createdAt
                      ).toLocaleDateString()}
                    </span>
                  </div>

                  <h3>{pres.medicine?.name || "Prescribed Medication"}</h3>

                  <div className="mr-pres-details">
                    {pres.dosage && (
                      <div className="mr-pres-field">
                        <span>Dosage:</span> <b>{pres.dosage}</b>
                      </div>
                    )}
                    {pres.frequency && (
                      <div className="mr-pres-field">
                        <span>Frequency:</span> <b>{pres.frequency}</b>
                      </div>
                    )}
                    {pres.duration && (
                      <div className="mr-pres-field">
                        <span>Duration:</span> <b>{pres.duration}</b>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
            )
          ) : (
            /* activeTab === "trends" */
            <div className="mr-trends-tab-content">
              {trends.length === 0 ? (
                <div className="mr-empty-state">
                  <TrendingUp size={38} className="mr-empty-icon" />
                  <h3>No Laboratory Parameter Trends Available</h3>
                  <p>
                    Longitudinal comparison requires diagnostic reports with compatible laboratory units.
                    Upload pathology or biochemistry reports to track your biomarkers over time.
                  </p>
                </div>
              ) : (
                <div className="mr-trends-deep-wrapper">
                  {/* Biomarker Selector Strip */}
                  <div className="mr-trends-selector">
                    <label>Select Tracked Biomarker:</label>
                    <div className="mr-trends-chips">
                      {trends.map((t) => (
                        <button
                          key={t.parameter}
                          type="button"
                          className={`mr-trend-chip-btn ${selectedTrendParam === t.parameter ? "active" : ""}`}
                          onClick={() => setSelectedTrendParam(t.parameter)}
                        >
                          <strong>{t.parameter}</strong>
                          <span className="mr-trend-chip-count">{t.dataPointsCount} tested</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {(() => {
                    const currentTrend =
                      trends.find((t) => t.parameter === selectedTrendParam) || trends[0];
                    if (!currentTrend) return null;
                    const dirClass = currentTrend.trendDirection.toLowerCase();

                    return (
                      <div className="mr-trend-panel-card">
                        <div className="mr-trend-metrics-grid">
                          <div className="mr-tm-box">
                            <span className="mr-tm-label">Biomarker</span>
                            <strong>{currentTrend.parameter}</strong>
                            <span className="mr-tm-sub">Unit: {currentTrend.unit}</span>
                          </div>

                          <div className="mr-tm-box">
                            <span className="mr-tm-label">Unit Compatibility</span>
                            <span className={`mr-compat-pill ${currentTrend.isCompatible ? "valid" : "invalid"}`}>
                              <CheckCircle2 size={13} />
                              {currentTrend.isCompatible ? `Compatible (${currentTrend.unit})` : "Mismatched Units"}
                            </span>
                            <span className="mr-tm-sub">
                              {currentTrend.isCompatible ? "Safe for longitudinal comparison" : "Units varied across reports"}
                            </span>
                          </div>

                          <div className="mr-tm-box">
                            <span className="mr-tm-label">Observed Trajectory</span>
                            <span className={`mr-dir-pill dir-${dirClass}`}>
                              <TrendingUp size={13} /> {currentTrend.trendDirection}
                            </span>
                            <span className="mr-tm-sub">
                              {currentTrend.delta != null
                                ? `Net delta: ${currentTrend.delta > 0 ? "+" : ""}${currentTrend.delta} ${currentTrend.unit}`
                                : "Single observation baseline"}
                            </span>
                          </div>

                          <div className="mr-tm-box">
                            <span className="mr-tm-label">Latest Measured Value</span>
                            <strong className="mr-tm-latest">{currentTrend.latestValue} {currentTrend.unit}</strong>
                            <span className="mr-tm-sub">Ref: {currentTrend.referenceRange || "Clinical standard"}</span>
                          </div>
                        </div>

                        {/* Historical Observations Table */}
                        <div className="mr-obs-table-block">
                          <h4>Tested Readings ({currentTrend.history?.length || 0})</h4>
                          <div className="mr-table-scroll">
                            <table className="mr-clean-table">
                              <thead>
                                <tr>
                                  <th>Date Tested</th>
                                  <th>Report Title</th>
                                  <th>Measured Value</th>
                                  <th>Status</th>
                                  <th>Intelligence Action</th>
                                </tr>
                              </thead>
                              <tbody>
                                {(currentTrend.history || []).map((h, hIdx) => {
                                  const matchingReport = reports.find((r) => r.id === h.reportId);
                                  return (
                                    <tr key={hIdx}>
                                      <td><b>{new Date(h.date).toLocaleDateString()}</b></td>
                                      <td>{h.reportTitle}</td>
                                      <td>
                                        <span className="mr-val-bold">{h.value} {h.unit}</span>
                                      </td>
                                      <td>
                                        <span className={`mr-status-pill status-${(h.status || "").toLowerCase()}`}>
                                          {h.status || "Recorded"}
                                        </span>
                                      </td>
                                      <td>
                                        {matchingReport ? (
                                          <button
                                            type="button"
                                            className="mr-btn-inline-intel"
                                            onClick={() => handleOpenAnalysis(matchingReport)}
                                          >
                                            <Sparkles size={12} /> View Report Intelligence
                                          </button>
                                        ) : (
                                          <Link to="/medical" className="mr-btn-inline-intel">
                                            <FileText size={12} /> View Report
                                          </Link>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          )}
        </section>

        {/* AI Medical Report Intelligence Modal */}
        {activeAnalysisReport && (
          <div className="mr-modal-backdrop" onClick={() => setActiveAnalysisReport(null)}>
            <div
              className="mr-modal-container"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-labelledby="ai-modal-title"
            >
              {/* Modal Header */}
              <div className="mr-modal-header">
                <div>
                  <div className="mr-modal-badge-row">
                    <span className="mr-modal-category">
                      {activeAnalysisReport.reportType || "Diagnostic Report"}
                    </span>
                    <span className="mr-modal-ai-tag">
                      <Sparkles size={13} /> AI Clinical Intelligence
                    </span>
                  </div>
                  <h2 id="ai-modal-title">{activeAnalysisReport.title}</h2>
                </div>
                <button
                  type="button"
                  className="mr-modal-close-btn"
                  onClick={() => setActiveAnalysisReport(null)}
                >
                  <X size={20} />
                </button>
              </div>

              {/* Modal Content */}
              <div className="mr-modal-body">
                {analysisLoading ? (
                  <div className="mr-loading mr-modal-loading">
                    <div className="mr-spinner" />
                    <p>Loading clinical intelligence...</p>
                  </div>
                ) : analysisError ? (
                  <div className="mr-alert mr-alert-error">
                    <AlertTriangle size={18} />
                    <span>{analysisError}</span>
                  </div>
                ) : analysisData ? (
                  <>
                    {/* Top Stat Row */}
                    <div className="mr-stat-row">
                      <div className="mr-stat-card">
                        <span className="mr-stat-label">Extracted Parameters</span>
                        <strong className="mr-stat-val">
                          {analysisData.extractedFacts?.totalExtracted || 0}
                        </strong>
                      </div>

                      <div className="mr-stat-card">
                        <span className="mr-stat-label">Out of Range</span>
                        <strong
                          className={`mr-stat-val ${
                            analysisData.extractedFacts?.hasAbnormalities
                              ? "mr-val-warn"
                              : "mr-val-ok"
                          }`}
                        >
                          {analysisData.extractedFacts?.measurements?.filter(
                            (m) => m.status !== "NORMAL"
                          ).length || 0}
                        </strong>
                      </div>

                      <div className="mr-stat-card">
                        <span className="mr-stat-label">Extraction Method</span>
                        <strong className="mr-stat-val mr-stat-small">
                          {analysisData.extraction?.method === "tesseract_ocr"
                            ? "Optical OCR (Image)"
                            : analysisData.extraction?.method === "pdf_text_extraction"
                            ? "Digital PDF Parser"
                            : "Metadata Only"}
                        </strong>
                      </div>

                      <div className="mr-stat-card">
                        <span className="mr-stat-label">Intelligence Engine</span>
                        <strong className="mr-stat-val mr-stat-small">
                          {analysisData.aiInterpretation?.provider?.toUpperCase() ||
                            "CLINICAL"}
                        </strong>
                      </div>
                    </div>

                    {/* Section 1: Extracted Clinical Facts */}
                    <div className="mr-intel-section">
                      <div className="mr-intel-section-title">
                        <div className="mr-sec-heading">
                          <Activity size={18} className="mr-accent-icon" />
                          <h3>Extracted Laboratory Measurements</h3>
                        </div>
                        <span className="mr-sec-badge">VERIFIED EXTRACTED FACTS</span>
                      </div>

                      {analysisData.extractedFacts?.measurements?.length > 0 ? (
                        <div className="mr-table-wrapper">
                          <table className="mr-measurements-table">
                            <thead>
                              <tr>
                                <th>Clinical Parameter</th>
                                <th>Measured Value</th>
                                <th>Status</th>
                                <th>Reference Range</th>
                                <th>Range Source</th>
                              </tr>
                            </thead>
                            <tbody>
                              {analysisData.extractedFacts.measurements.map(
                                (m, idx) => (
                                  <tr
                                    key={idx}
                                    className={
                                      m.status !== "NORMAL"
                                        ? "mr-row-flagged"
                                        : ""
                                    }
                                  >
                                    <td>
                                      <strong>{m.parameter}</strong>
                                      {m.description && (
                                        <p className="mr-param-desc">
                                          {m.description}
                                        </p>
                                      )}
                                    </td>
                                    <td>
                                      <span className="mr-val-badge">
                                        {m.value} {m.unit}
                                      </span>
                                    </td>
                                    <td>
                                      <span
                                        className={`mr-status-badge mr-status-${m.status?.toLowerCase()}`}
                                      >
                                        {m.status}
                                      </span>
                                    </td>
                                    <td>
                                      <span className="mr-range-text">
                                        {m.referenceRange}
                                      </span>
                                    </td>
                                    <td>
                                      <span className="mr-source-tag">
                                        {m.rangeSource}
                                      </span>
                                    </td>
                                  </tr>
                                )
                              )}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="mr-empty-panel">
                          <Info size={22} className="mr-info-icon" />
                          <div>
                            <strong>No Standard Lab Parameters Formatted</strong>
                            <p>
                              {analysisData.extraction?.error ||
                                "This document did not match standard tabular blood or biochemistry parameters. For imaging or discharge notes, review the plain-language summary below."}
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Expandable Raw Text Snippet */}
                      {analysisData.extraction?.rawSnippet && (
                        <div className="mr-snippet-toggle-box">
                          <button
                            type="button"
                            className="mr-snippet-btn"
                            onClick={() => setShowRawText(!showRawText)}
                          >
                            <Eye size={14} />
                            {showRawText
                              ? "Hide Raw Document Text"
                              : "Inspect Extracted Document Text Layer"}
                          </button>
                          {showRawText && (
                            <pre className="mr-raw-snippet">
                              {analysisData.extraction.rawSnippet}
                            </pre>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Section 2: AI Plain-Language Interpretation */}
                    <div className="mr-intel-section">
                      <div className="mr-intel-section-title">
                        <div className="mr-sec-heading">
                          <Sparkles size={18} className="mr-accent-icon" />
                          <h3>AI Plain-Language Interpretation</h3>
                        </div>
                        <span className="mr-sec-badge mr-sec-ai">
                          {analysisData.aiInterpretation?.isAiGenerated
                            ? "AI-GENERATED DECISION SUPPORT"
                            : "CLINICAL KNOWLEDGE ENGINE"}
                        </span>
                      </div>

                      {analysisData.aiInterpretation?.notice && (
                        <div className="mr-notice-banner">
                          <Info size={15} />
                          <span>{analysisData.aiInterpretation.notice}</span>
                        </div>
                      )}

                      <div className="mr-explanation-box">
                        <div className="mr-explanation-text">
                          {analysisData.aiInterpretation?.summary
                            ?.split("\n\n")
                            .map((paragraph, pIdx) => {
                              if (paragraph.startsWith("### ")) {
                                return (
                                  <h4 key={pIdx} className="mr-expl-h3">
                                    {paragraph.replace("### ", "")}
                                  </h4>
                                );
                              }
                              if (paragraph.startsWith("#### ")) {
                                return (
                                  <h5 key={pIdx} className="mr-expl-h4">
                                    {paragraph.replace("#### ", "")}
                                  </h5>
                                );
                              }
                              return (
                                <p key={pIdx} className="mr-expl-p">
                                  {paragraph}
                                </p>
                              );
                            })}
                        </div>
                      </div>
                    </div>

                    {/* Section 3: Prominent Medical Disclaimer */}
                    <div className="mr-disclaimer-box" role="note">
                      <div className="mr-disclaimer-header">
                        <ShieldAlert size={20} className="mr-shield-icon" />
                        <strong>MANDATORY CLINICAL DISCLAIMER</strong>
                      </div>
                      <p>
                        This HealthConnect AI Medical Report Intelligence feature
                        provides educational decision support only. It does not provide
                        a medical diagnosis, treatment plan, or substitute for the clinical
                        judgment of a qualified healthcare professional. If you are
                        experiencing chest pain, severe shortness of breath, sudden weakness,
                        or any critical symptoms, please seek emergency medical attention
                        immediately.
                      </p>
                    </div>
                  </>
                ) : null}
              </div>

              {/* Modal Footer */}
              <div className="mr-modal-footer">
                <button
                  type="button"
                  className="mr-modal-action-btn mr-modal-stream-btn"
                  onClick={() => handleViewOriginalFile(activeAnalysisReport)}
                >
                  <FileDown size={15} /> View Original Document
                </button>

                <button
                  type="button"
                  className="mr-modal-action-btn mr-modal-retry-btn"
                  onClick={() => handleRetryAnalysis(activeAnalysisReport.id)}
                  disabled={retrying}
                >
                  <RefreshCw size={15} className={retrying ? "mr-spin" : ""} />
                  {retrying ? "Re-analyzing..." : "Re-run AI Analysis"}
                </button>

                <button
                  type="button"
                  className="mr-modal-action-btn mr-modal-close-action"
                  onClick={() => setActiveAnalysisReport(null)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
