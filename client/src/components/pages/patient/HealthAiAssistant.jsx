import { useState, useEffect, useCallback, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Sparkles,
  Send,
  AlertTriangle,
  PhoneCall,
  ArrowLeft,
  RefreshCw,
  Info,
  ShieldCheck,
  ShieldAlert,
  FileText,
  User,
  Bot,
  Clock,
  Ambulance,
  Stethoscope,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  TrendingUp,
  HeartPulse,
  CheckCircle2,
  Calendar,
  MessageSquareHeart,
  ClipboardCheck,
  Upload,
  Mic,
  MicOff,
  Volume2,
  Square,
} from "lucide-react";
import Navbar from "../../Navbar";
import api from "../../../lib/api";
import "./HealthAiAssistant.css";

const DEFAULT_SUGGESTIONS = [
  "What is HbA1c, and why is it tested?",
  "My blood pressure is 140/90 mmHg. What does it mean?",
  "Explain my uploaded lab reports.",
  "What is the difference between CBC and lipid profile?",
];

const SPEECH_LOCALE_MAP = {
  "Auto (Match my message)": "en-IN",
  English: "en-IN",
  Hindi: "hi-IN",
  Telugu: "te-IN",
  Tamil: "ta-IN",
  Kannada: "kn-IN",
  Malayalam: "ml-IN",
  Marathi: "mr-IN",
  Bengali: "bn-IN",
  Spanish: "es-ES",
  French: "fr-FR",
  Arabic: "ar-SA",
};

const PRIMARY_ACTIONS = [
  {
    id: "chat",
    title: "Ask Health AI",
    subtitle: "Get clear, easy-to-read answers about health and your lab reports.",
    bullets: [
      "Ask medical questions",
      "Understand medical terminology",
      "Explain uploaded reports",
    ],
    cta: "Start Chat",
    icon: MessageSquareHeart,
    featured: true,
    tone: "teal",
  },
  {
    id: "screening",
    title: "Check My Symptoms",
    subtitle: "Describe how you feel in everyday words for safety triage guidance.",
    bullets: [
      "Enter symptoms in simple language",
      "Receive an appropriate triage explanation",
      "Spot emergency warning signs early",
    ],
    cta: "Check Symptoms",
    icon: Stethoscope,
    featured: true,
    tone: "blue",
  },
  {
    id: "health-screening",
    title: "Understand My Health",
    subtitle: "Review your lab results, abnormal flags, and organ health checks.",
    bullets: [
      "View laboratory results",
      "Understand abnormal findings",
      "View evidence-based health screening",
    ],
    cta: "View Health Check",
    icon: HeartPulse,
    featured: false,
    tone: "mint",
  },
  {
    id: "trends",
    title: "Track My Health",
    subtitle: "See your past lab reports and compare compatible test values over time.",
    bullets: [
      "View report history",
      "Compare laboratory results",
      "View longitudinal trends",
    ],
    cta: "View History & Trends",
    icon: TrendingUp,
    featured: false,
    tone: "indigo",
  },
];

function renderInlineFormatting(text) {
  const parts = String(text || "").split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return <em key={idx}>{part.slice(1, -1)}</em>;
    }
    return <span key={idx}>{part}</span>;
  });
}

function FormattedMessage({ text }) {
  const lines = String(text || "").split("\n");
  return (
    <div className="bubble-text">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={idx} className="bubble-spacer" />;
        }
        if (trimmed.startsWith("#### ")) {
          return (
            <h5 key={idx} className="bubble-h5">
              {renderInlineFormatting(trimmed.slice(5))}
            </h5>
          );
        }
        if (trimmed.startsWith("### ")) {
          return (
            <h4 key={idx} className="bubble-h4">
              {renderInlineFormatting(trimmed.slice(4))}
            </h4>
          );
        }
        if (trimmed.startsWith("- ")) {
          return (
            <p key={idx} className="bubble-bullet">
              <span aria-hidden="true">&bull; </span>
              <span>{renderInlineFormatting(trimmed.slice(2))}</span>
            </p>
          );
        }
        return <p key={idx}>{renderInlineFormatting(trimmed)}</p>;
      })}
    </div>
  );
}

const VALID_VIEWS = ["home", "chat", "screening", "health-screening", "trends"];

export default function HealthAiAssistant() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialParam = searchParams.get("tab") || searchParams.get("view");
  const [activeView, setActiveView] = useState(
    VALID_VIEWS.includes(initialParam) ? initialParam : "home"
  );

  // Health Screening & Risk Assessment State
  const [screeningData, setScreeningData] = useState(null);
  const [healthScreeningLoading, setHealthScreeningLoading] = useState(false);
  const [healthScreeningError, setHealthScreeningError] = useState("");
  const [runningScreening, setRunningScreening] = useState(false);
  const [indicatorFilter, setIndicatorFilter] = useState("ALL");
  const [showAllBiomarkers, setShowAllBiomarkers] = useState(false);
  const [showPastAssessments, setShowPastAssessments] = useState(false);

  // Report History & Longitudinal Trends State
  const [reportHistory, setReportHistory] = useState([]);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [trendsData, setTrendsData] = useState([]);
  const [trendsLoading, setTrendsLoading] = useState(false);
  const [trendsError, setTrendsError] = useState("");
  const [selectedTrendParam, setSelectedTrendParam] = useState("");

  // AI Chat State
  const [messages, setMessages] = useState(() => {
    try {
      const saved = localStorage.getItem("healthconnect_ai_chat_history");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {}
    return [
      {
        id: "welcome",
        role: "assistant",
        text: "Hello! I am HealthConnect AI. You can ask me about lab tests (like HbA1c, CBC, or Lipid Profile), blood pressure readings, or ask me to explain your uploaded lab reports.\n\nHow can I help you today?",
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        isAiGenerated: false,
      },
    ];
  });

  useEffect(() => {
    try {
      localStorage.setItem("healthconnect_ai_chat_history", JSON.stringify(messages.slice(-50)));
    } catch {}
  }, [messages]);
  const [inputMessage, setInputMessage] = useState("");
  const [includeReports, setIncludeReports] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState("Auto (Match my message)");
  const [isListening, setIsListening] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState(null);
  const recognitionRef = useRef(null);
  const audioRef = useRef(null);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
      }
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (typeof window !== "undefined" && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleToggleVoiceInput = () => {
    const SpeechRecognition =
      typeof window !== "undefined" &&
      (window.SpeechRecognition || window.webkitSpeechRecognition);

    if (!SpeechRecognition) {
      setChatError("Voice input is not supported in this browser. Please use Chrome or Edge.");
      return;
    }

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    setChatError("");
    const recognition = new SpeechRecognition();
    recognition.lang = SPEECH_LOCALE_MAP[selectedLanguage] || "en-IN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      if (transcript) {
        setInputMessage((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };

    recognition.onerror = (event) => {
      if (event.error !== "aborted") {
        setChatError(`Voice input error: ${event.error}. Please check microphone permissions.`);
      }
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  };

  const handleSpeakMessage = async (msgId, text) => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }

    if (speakingMsgId === msgId) {
      setSpeakingMsgId(null);
      return;
    }

    setSpeakingMsgId(msgId);
    try {
      const res = await api.post(
        "/health-ai/tts",
        { text, language: selectedLanguage },
        { responseType: "blob" }
      );
      const audioUrl = URL.createObjectURL(res.data);
      const audio = new Audio(audioUrl);
      audioRef.current = audio;
      audio.onended = () => {
        URL.revokeObjectURL(audioUrl);
        setSpeakingMsgId(null);
        audioRef.current = null;
      };
      audio.onerror = () => {
        URL.revokeObjectURL(audioUrl);
        setSpeakingMsgId(null);
        audioRef.current = null;
      };
      await audio.play();
    } catch {
      if (typeof window !== "undefined" && window.speechSynthesis) {
        const cleanText = String(text || "").replace(/[*_`#]/g, "");
        const targetLocale = SPEECH_LOCALE_MAP[selectedLanguage] || "en-IN";
        const utterance = new SpeechSynthesisUtterance(cleanText);
        utterance.lang = targetLocale;
        utterance.onend = () => setSpeakingMsgId(null);
        utterance.onerror = () => setSpeakingMsgId(null);
        window.speechSynthesis.speak(utterance);
      } else {
        setSpeakingMsgId(null);
        setChatError("Voice playback is not available.");
      }
    }
  };
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState("");
  const [aiStatus, setAiStatus] = useState({
    configured: false,
    provider: "none",
    disclaimer: "",
  });
  const [emergencyAlert, setEmergencyAlert] = useState(null);

  // Symptom Screening State
  const [symptomsInput, setSymptomsInput] = useState("");
  const [screeningResult, setScreeningResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [screeningLoading, setScreeningLoading] = useState(false);
  const [screeningError, setScreeningError] = useState("");
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [showSymptomHistory, setShowSymptomHistory] = useState(false);

  const messagesEndRef = useRef(null);

  const switchView = (viewId) => {
    setActiveView(viewId);
    if (viewId === "home") {
      setSearchParams({});
    } else {
      setSearchParams({ tab: viewId });
    }
  };

  useEffect(() => {
    const t = searchParams.get("tab") || searchParams.get("view");
    if (t && VALID_VIEWS.includes(t)) {
      setActiveView(t);
    } else if (!t) {
      setActiveView("home");
    }
  }, [searchParams]);

  useEffect(() => {
    if (activeView === "chat") {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, chatLoading, activeView]);

  const fetchHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await api.get("/health-ai/risk-history");
      if (res.data?.success) {
        const list = (res.data.assessments || res.data.history || []).filter(
          (item) => item.riskType === "SYMPTOM_SCREENING"
        );
        setHistory(list);
      }
    } catch (err) {
      console.warn("Could not load symptom screening history:", err);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  const loadScreeningDashboard = useCallback(async () => {
    setHealthScreeningLoading(true);
    setHealthScreeningError("");
    try {
      const res = await api.get("/health-ai/screening/dashboard");
      if (res.data?.success && res.data.screening) {
        setScreeningData(res.data.screening);
        if (res.data.screening.trends?.length > 0 && !selectedTrendParam) {
          setSelectedTrendParam(res.data.screening.trends[0].parameter);
        }
      }
    } catch (err) {
      setHealthScreeningError(
        err.response?.data?.message || "Unable to load your health summary right now."
      );
    } finally {
      setHealthScreeningLoading(false);
    }
  }, [selectedTrendParam]);

  const loadTrendsAndReports = useCallback(async () => {
    setTrendsLoading(true);
    setReportsLoading(true);
    setTrendsError("");
    try {
      const [trendsRes, reportsRes] = await Promise.allSettled([
        api.get("/health-ai/screening/trends"),
        api.get("/medical/reports"),
      ]);

      if (trendsRes.status === "fulfilled" && trendsRes.value.data?.success) {
        const list = trendsRes.value.data.trends || [];
        setTrendsData(list);
        if (list.length > 0 && !selectedTrendParam) {
          setSelectedTrendParam(list[0].parameter);
        }
      } else {
        setTrendsError("Unable to load laboratory trends right now.");
      }

      if (reportsRes.status === "fulfilled" && reportsRes.value.data?.success) {
        setReportHistory(reportsRes.value.data.reports || []);
      }
    } catch {
      setTrendsError("Unable to load report history and trends.");
    } finally {
      setTrendsLoading(false);
      setReportsLoading(false);
    }
  }, [selectedTrendParam]);

  const handleRunScreening = async () => {
    setRunningScreening(true);
    setHealthScreeningError("");
    try {
      const res = await api.post("/health-ai/screening/run", {
        language: selectedLanguage,
      });
      if (res.data?.success) {
        await loadScreeningDashboard();
        await loadTrendsAndReports();
      }
    } catch (err) {
      setHealthScreeningError(
        err.response?.data?.message || "Unable to run health check right now."
      );
    } finally {
      setRunningScreening(false);
    }
  };

  useEffect(() => {
    loadScreeningDashboard();
    loadTrendsAndReports();
  }, [loadScreeningDashboard, loadTrendsAndReports]);

  useEffect(() => {
    let active = true;

    async function loadStatus() {
      try {
        const res = await api.get("/health-ai/status");
        if (active && res.data?.success) {
          setAiStatus({
            configured: res.data.aiProviderConfigured,
            provider: res.data.provider,
            disclaimer: res.data.disclaimer,
          });
        }
      } catch (err) {
        console.warn("Could not fetch AI status:", err);
      }
    }

    loadStatus();
    fetchHistory();

    return () => {
      active = false;
    };
  }, [fetchHistory]);

  async function handleSendMessage(e) {
    if (e) e.preventDefault();
    const query = inputMessage.trim();
    if (!query || chatLoading) return;

    const userMsg = {
      id: Date.now().toString(),
      role: "user",
      text: query,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputMessage("");
    setChatLoading(true);
    setChatError("");

    try {
      const res = await api.post("/health-ai/chat", {
        message: query,
        includeReports,
        language: selectedLanguage,
      });

      if (res.data?.success) {
        const assistantMsg = {
          id: (Date.now() + 1).toString(),
          role: "assistant",
          text: res.data.response,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          isAiGenerated: res.data.isAiGenerated,
          provider: res.data.provider,
          notice: res.data.notice,
          emergencyWarning: res.data.emergencyWarning,
          reportsReferenced: res.data.reportsReferenced,
        };

        setMessages((prev) => [...prev, assistantMsg]);

        if (res.data.emergencyWarning?.isEmergency) {
          setEmergencyAlert(res.data.emergencyWarning);
        }
      }
    } catch (err) {
      setChatError(
        err.response?.data?.message ||
          "Unable to send your message. Please check your connection and try again."
      );
    } finally {
      setChatLoading(false);
    }
  }

  async function handleScreenSymptoms(e) {
    e.preventDefault();
    if (!symptomsInput.trim() || symptomsInput.trim().length < 3) {
      setScreeningError("Please describe your symptoms in at least 3 characters.");
      return;
    }

    setScreeningLoading(true);
    setScreeningError("");
    setScreeningResult(null);

    try {
      const res = await api.post("/health-ai/symptom-screening", {
        symptoms: symptomsInput.trim(),
        language: selectedLanguage,
      });

      if (res.data?.success && res.data.assessment) {
        const result = res.data.assessment;
        setScreeningResult(result);
        setSymptomsInput("");
        fetchHistory();

        if (result.urgency === "EMERGENCY") {
          setEmergencyAlert({
            isEmergency: true,
            warning: result.explanation,
          });
        } else {
          setEmergencyAlert(null);
        }
      }
    } catch (err) {
      setScreeningError(
        err.response?.data?.message || "Unable to check your symptoms right now. Please try again."
      );
    } finally {
      setScreeningLoading(false);
    }
  }

  const testedCount =
    screeningData?.indicators?.filter((i) => i.status !== "UNAVAILABLE").length ?? 0;
  const totalIndicatorsCount = screeningData?.indicators?.length ?? 14;
  const flaggedCount =
    screeningData?.indicators?.filter(
      (i) => i.status !== "NORMAL" && i.status !== "UNAVAILABLE" && i.status !== "INCOMPATIBLE_UNIT"
    ).length ?? 0;

  const filteredIndicators = (screeningData?.indicators || []).filter((ind) => {
    if (indicatorFilter === "FLAGGED") {
      return ind.status !== "NORMAL" && ind.status !== "UNAVAILABLE" && ind.status !== "INCOMPATIBLE_UNIT";
    }
    if (indicatorFilter === "NORMAL") {
      return ind.status === "NORMAL";
    }
    if (indicatorFilter === "UNAVAILABLE") {
      return ind.status === "UNAVAILABLE";
    }
    return true;
  });

  const visibleIndicators = showAllBiomarkers
    ? filteredIndicators
    : filteredIndicators.slice(0, 6);

  return (
    <>
      <Navbar />

      <main className="hai-assistant-page">
        {/* Top Navigation & Status */}
        <div className="hai-nav-header">
          <div className="hai-nav-left">
            <Link to="/dashboard" className="hai-back-btn">
              <ArrowLeft size={16} />
              <span>Dashboard</span>
            </Link>
            {activeView !== "home" && (
              <button
                type="button"
                className="hai-home-pill-btn"
                onClick={() => switchView("home")}
              >
                All Health AI Options
              </button>
            )}
          </div>

          <div className="hai-header-actions">
            <div className="hai-provider-badge">
              <span className={`status-dot ${aiStatus.configured ? "active" : "knowledge"}`} />
              <span>
                {aiStatus.configured
                  ? `${aiStatus.provider.toUpperCase()} AI Active`
                  : "Verified Medical Knowledge Mode"}
              </span>
            </div>

            <a href="tel:112" className="hai-emergency-112-link">
              <PhoneCall size={14} />
              <span>Emergency 112</span>
            </a>
          </div>
        </div>

        {/* Prominent Global Emergency Warning Banner */}
        {emergencyAlert && (
          <div className="hai-critical-alert-banner" role="alert">
            <ShieldAlert size={28} className="alert-beacon" />
            <div className="alert-copy">
              <strong>EMERGENCY WARNING — SEEK IMMEDIATE MEDICAL HELP</strong>
              <p>{emergencyAlert.warning}</p>
            </div>
            <div className="alert-buttons">
              <a href="tel:112" className="call-112-action">
                <PhoneCall size={16} /> Call 112 Now
              </a>
              <Link to="/emergency" className="sos-action">
                <Ambulance size={16} /> Open Emergency Help
              </Link>
            </div>
          </div>
        )}

        {/* Concise Header */}
        <section className="hai-page-intro">
          <div className="hero-title-group">
            <div className="hero-icon-pill">
              <Sparkles size={24} />
            </div>
            <div>
              <h1>Health AI</h1>
              <p>
                Simple tools to ask health questions, check symptoms, understand your lab reports, and track changes over time.
              </p>
            </div>
          </div>
        </section>

        {/* Concise Medical Disclaimer */}
        <div className="hai-medical-disclaimer-bar" role="note">
          <Info size={18} className="disclaimer-info-icon" />
          <p>
            <strong>Important:</strong> HealthConnect AI gives educational health information and automated triage only—not a medical diagnosis. For chest pain or pressure, trouble breathing, or sudden weakness, call <strong>112</strong> right away.
          </p>
        </div>

        {/* Single-Level Quick Switcher when inside a tool */}
        {activeView !== "home" && (
          <nav className="hai-quick-nav" aria-label="Health AI Sections">
            {PRIMARY_ACTIONS.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.id}
                  type="button"
                  className={`hai-quick-nav-btn ${activeView === action.id ? "active" : ""}`}
                  onClick={() => switchView(action.id)}
                >
                  <Icon size={16} />
                  <span>{action.title}</span>
                </button>
              );
            })}
          </nav>
        )}

        {/* LANDING VIEW: 4 SIMPLE PRIMARY ACTIONS */}
        {activeView === "home" && (
          <section className="hai-home-section" aria-label="Health AI Primary Actions">
            <div className="hai-home-grid">
              {PRIMARY_ACTIONS.map((action) => {
                const Icon = action.icon;
                return (
                  <article
                    key={action.id}
                    className={`hai-action-card tone-${action.tone} ${action.featured ? "featured" : ""}`}
                  >
                    <div className="hai-action-card-top">
                      <div className={`hai-action-icon tone-${action.tone}`}>
                        <Icon size={24} />
                      </div>
                      {action.featured && (
                        <span className="hai-recommended-badge">Most Used</span>
                      )}
                    </div>

                    <h2>{action.title}</h2>
                    <p className="hai-action-subtitle">{action.subtitle}</p>

                    <ul className="hai-action-bullets">
                      {action.bullets.map((b, idx) => (
                        <li key={idx}>
                          <CheckCircle2 size={15} />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>

                    <button
                      type="button"
                      className={`hai-action-cta ${action.featured ? "primary" : "secondary"}`}
                      onClick={() => switchView(action.id)}
                    >
                      <span>{action.cta}</span>
                      <ChevronRight size={17} />
                    </button>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* Global Reply Language Selector for all Health AI tabs */}
        {activeView !== "home" && (
          <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: "8px", marginBottom: "12px" }}>
            <label htmlFor="hai-global-lang" style={{ fontSize: "13px", fontWeight: 600, color: "#334155" }}>
              Reply Language:
            </label>
            <select
              id="hai-global-lang"
              value={selectedLanguage}
              onChange={(e) => setSelectedLanguage(e.target.value)}
              style={{ padding: "6px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px", background: "#ffffff" }}
            >
              <option value="Auto (Match my message)">Auto (Match my message)</option>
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

        {/* VIEW 1: ASK HEALTH AI */}
        {activeView === "chat" && (
          <div className="hai-chat-layout">
            <div className="hai-chat-main-card">
              <div className="hai-view-topbar">
                <div>
                  <h2>Ask Health AI</h2>
                  <p>Ask about lab tests, blood pressure, or your uploaded reports.</p>
                </div>
                {!aiStatus.configured && (
                  <span className="hai-mode-chip">Verified Knowledge Mode</span>
                )}
              </div>

              <div className="hai-messages-viewport">
                {messages.map((msg) => (
                  <div key={msg.id} className={`hai-chat-bubble-row ${msg.role}`}>
                    <div className="bubble-avatar">
                      {msg.role === "user" ? <User size={18} /> : <Bot size={18} />}
                    </div>
                    <div className="bubble-content-wrap">
                      <div className="bubble-meta">
                        <span className="bubble-sender">
                          {msg.role === "user" ? "You" : "HealthConnect AI"}
                        </span>
                        <span className="bubble-time">{msg.timestamp}</span>
                        {msg.role === "assistant" && (
                          <span className={`source-pill ${msg.isAiGenerated ? "ai" : "kb"}`}>
                            {msg.isAiGenerated ? "AI Response" : "Verified Knowledge"}
                          </span>
                        )}
                      </div>

                      <FormattedMessage text={msg.text} />

                      {msg.reportsReferenced > 0 && (
                        <div className="bubble-reports-badge">
                          <FileText size={13} />
                          <span>Used {msg.reportsReferenced} record(s) from your account</span>
                        </div>
                      )}

                      {msg.notice && (
                        <div className="bubble-notice-note">
                          <Info size={13} />
                          <span>{msg.notice}</span>
                        </div>
                      )}

                      {msg.role === "assistant" && (
                        <div style={{ marginTop: "8px", display: "flex", justifyContent: "flex-end" }}>
                          <button
                            type="button"
                            onClick={() => handleSpeakMessage(msg.id || idx, msg.text)}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "6px",
                              padding: "4px 10px",
                              borderRadius: "999px",
                              border: "1px solid #cbd5e1",
                              background: speakingMsgId === (msg.id || idx) ? "#fee2e2" : "#f8fafc",
                              color: speakingMsgId === (msg.id || idx) ? "#b91c1c" : "#0f172a",
                              fontSize: "12px",
                              fontWeight: 600,
                              cursor: "pointer",
                            }}
                            title={speakingMsgId === (msg.id || idx) ? "Stop voice" : "Listen in selected language"}
                          >
                            {speakingMsgId === (msg.id || idx) ? (
                              <>
                                <Square size={12} />
                                <span>Stop Voice</span>
                              </>
                            ) : (
                              <>
                                <Volume2 size={13} />
                                <span>Voice</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {chatLoading && (
                  <div className="hai-chat-bubble-row assistant">
                    <div className="bubble-avatar">
                      <Bot size={18} />
                    </div>
                    <div className="bubble-content-wrap">
                      <div className="hai-typing-indicator">
                        <span />
                        <span />
                        <span />
                        <em>Checking medical guidance...</em>
                      </div>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Suggested Prompts */}
              <div className="hai-suggested-prompts-bar">
                <span className="prompts-label">Try asking:</span>
                <div className="prompts-scroll-row">
                  {DEFAULT_SUGGESTIONS.map((suggestion, sIdx) => (
                    <button
                      key={sIdx}
                      type="button"
                      className="prompt-chip-btn"
                      onClick={() => setInputMessage(suggestion)}
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>

              {chatError && (
                <div className="hai-chat-error-row" role="alert">
                  <AlertTriangle size={16} />
                  <span>{chatError}</span>
                </div>
              )}

              <form onSubmit={handleSendMessage} className="hai-chat-input-bar">
                <div className="chat-input-wrapper">
                  <input
                    type="text"
                    aria-label="Ask a health question"
                    value={inputMessage}
                    onChange={(e) => setInputMessage(e.target.value)}
                    placeholder="Ask about HbA1c, blood pressure, or 'Explain my uploaded lab reports'..."
                    disabled={chatLoading}
                  />
                  <label className="include-reports-toggle" style={{ gap: "8px" }}>
                    <span>Reply Language:</span>
                    <select
                      value={selectedLanguage}
                      onChange={(e) => setSelectedLanguage(e.target.value)}
                      style={{ padding: "4px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "12px" }}
                    >
                      <option value="Auto (Match my message)">Auto (Match my message)</option>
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
                  </label>
                  <label className="include-reports-toggle">
                    <input
                      type="checkbox"
                      checked={includeReports}
                      onChange={(e) => setIncludeReports(e.target.checked)}
                    />
                    <span>Include my uploaded reports</span>
                  </label>
                </div>

                <button
                  type="button"
                  onClick={handleToggleVoiceInput}
                  disabled={chatLoading}
                  title={isListening ? "Stop listening" : "Speak your question"}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "6px",
                    height: "44px",
                    alignSelf: "flex-start",
                    padding: "0 14px",
                    borderRadius: "10px",
                    border: isListening ? "1px solid #ef4444" : "1px solid #cbd5e1",
                    background: isListening ? "#fee2e2" : "#ffffff",
                    color: isListening ? "#b91c1c" : "#0f172a",
                    fontWeight: 600,
                    fontSize: "13px",
                    cursor: chatLoading ? "not-allowed" : "pointer",
                    whiteSpace: "nowrap",
                    flexShrink: 0,
                  }}
                >
                  {isListening ? <MicOff size={16} /> : <Mic size={16} />}
                  <span>{isListening ? "Listening..." : "Voice"}</span>
                </button>

                <button
                  type="submit"
                  className="chat-send-btn"
                  disabled={chatLoading || !inputMessage.trim()}
                >
                  <Send size={18} />
                  <span>Send</span>
                </button>
              </form>
            </div>

            <aside className="hai-chat-sidebar">
              <div className="sidebar-guide-card">
                <h3>Helpful Topics</h3>
                <ul className="guide-topics-list">
                  <li>
                    <strong>Lab Tests</strong>
                    <span>HbA1c, CBC, Lipid Profile, Creatinine, TSH, Liver tests</span>
                  </li>
                  <li>
                    <strong>Blood Pressure</strong>
                    <span>Ask what readings like 140/90 mmHg mean</span>
                  </li>
                  <li>
                    <strong>Your Reports</strong>
                    <span>Ask &quot;Explain my uploaded lab reports&quot;</span>
                  </li>
                </ul>
              </div>

              <div className="sidebar-guide-card emergency-reminder">
                <PhoneCall size={20} className="icon-red" />
                <h4>Need Urgent Help?</h4>
                <p>
                  If you have chest pain or pressure, trouble breathing, or sudden weakness, do not wait for chat. Call 112 right away.
                </p>
                <a href="tel:112" className="emergency-dial-btn">
                  Call 112 Now
                </a>
              </div>
            </aside>
          </div>
        )}

        {/* VIEW 2: CHECK MY SYMPTOMS */}
        {activeView === "screening" && (
          <div className="hai-screening-layout">
            <div className="hai-screening-main">
              <section className="screening-form-card">
                <div className="screening-header">
                  <div>
                    <h2>Check My Symptoms</h2>
                    <p>Tell us what symptoms you are experiencing.</p>
                  </div>
                  <Stethoscope size={24} className="icon-teal" />
                </div>

                {screeningError && (
                  <div className="screening-alert-error" role="alert">
                    <AlertTriangle size={18} />
                    <span>{screeningError}</span>
                  </div>
                )}

                <form onSubmit={handleScreenSymptoms}>
                  <label htmlFor="symptoms-textarea" className="sr-only">
                    Tell us what symptoms you are experiencing.
                  </label>
                  <textarea
                    id="symptoms-textarea"
                    rows={4}
                    value={symptomsInput}
                    onChange={(e) => setSymptomsInput(e.target.value)}
                    placeholder="Example: Mild headache and low-grade fever since yesterday evening..."
                    required
                  />

                  <div className="screening-submit-row">
                    <span>Automated triage only — not a medical diagnosis</span>
                    <button
                      type="submit"
                      className="run-screening-btn"
                      disabled={screeningLoading || symptomsInput.trim().length < 3}
                    >
                      <ClipboardCheck size={17} />
                      <span>{screeningLoading ? "Checking Symptoms..." : "Check Symptoms"}</span>
                    </button>
                  </div>
                </form>
              </section>

              {/* Symptom Result Output: Urgency, Explanation, Warning Signs, Recommended Action */}
              {screeningResult && (
                <section
                  className={`screening-result-card ${screeningResult.urgency?.toLowerCase()}`}
                  aria-live="polite"
                >
                  <div className="result-header-row">
                    <div className="result-badge-wrap">
                      {screeningResult.urgency === "EMERGENCY" ? (
                        <ShieldAlert size={34} className="icon-emergency" />
                      ) : screeningResult.urgency === "URGENT" ? (
                        <AlertTriangle size={34} className="icon-urgent" />
                      ) : (
                        <ShieldCheck size={34} className="icon-routine" />
                      )}
                      <div>
                        <span className="result-sub-label">Assessment Urgency</span>
                        <h3>
                          {screeningResult.urgency === "EMERGENCY"
                            ? "EMERGENCY — Seek Immediate Care"
                            : screeningResult.urgency === "URGENT"
                            ? "URGENT — See a Doctor Today"
                            : "ROUTINE — Monitor & Consult if Needed"}
                        </h3>
                      </div>
                    </div>
                  </div>

                  {screeningResult.urgency === "EMERGENCY" && (
                    <div className="emergency-escalation-panel" role="alert">
                      <AlertTriangle size={22} />
                      <div className="escalation-copy">
                        <strong>Emergency Warning Signs Detected — Call 112 Immediately</strong>
                        <p>
                          Please seek emergency medical assistance right away. Do not wait to see if symptoms improve. (No ambulance has been dispatched automatically; use Call 112 or the Emergency Help page if you need dispatch.)
                        </p>
                      </div>
                      <div className="escalation-actions">
                        <a href="tel:112" className="call-112-link">
                          <PhoneCall size={15} /> Call 112
                        </a>
                        <Link to="/emergency" className="sos-link">
                          <Ambulance size={15} /> Request Emergency Help
                        </Link>
                      </div>
                    </div>
                  )}

                  <div className="result-detail-block">
                    <h4>Explanation</h4>
                    <p>{screeningResult.explanation}</p>
                  </div>

                  {screeningResult.importantWarningSigns?.length > 0 && (
                    <div className="result-detail-block">
                      <h4>Important Warning Signs</h4>
                      <ul className="warning-signs-list">
                        {screeningResult.importantWarningSigns.map((sign, idx) => (
                          <li key={idx}>{sign}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="result-detail-block recommended-action-box">
                    <h4>Recommended Next Action</h4>
                    <p>
                      {screeningResult.recommendedAction ||
                        (screeningResult.urgency === "EMERGENCY"
                          ? "Call 112 or go to the nearest emergency hospital immediately."
                          : screeningResult.urgency === "URGENT"
                          ? "Book a same-day consultation with a doctor."
                          : "Rest, monitor how you feel, and consult a doctor if symptoms continue.")}
                    </p>
                    {screeningResult.urgency !== "EMERGENCY" && (
                      <Link to="/doctors" className="book-doctor-link">
                        Find a Doctor <ChevronRight size={16} />
                      </Link>
                    )}
                  </div>

                  <details className="hai-expandable-details">
                    <summary>Show triage notes &amp; disclaimer</summary>
                    <div className="expandable-body">
                      <p>
                        This result was generated by automated safety rules (not clinically validated and not a medical diagnosis).
                        Internal triage index: {screeningResult.riskScore} / 100.
                      </p>
                    </div>
                  </details>
                </section>
              )}
            </div>

            {/* Collapsible Previous Screenings */}
            <aside className="hai-screening-history-col">
              <div className="history-card">
                <div className="history-header">
                  <h3>Past Symptom Checks ({history.length})</h3>
                  <button
                    type="button"
                    className="refresh-history-btn"
                    onClick={() => setShowSymptomHistory((v) => !v)}
                    aria-expanded={showSymptomHistory}
                  >
                    {showSymptomHistory ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </button>
                </div>

                {!showSymptomHistory ? (
                  <p className="history-collapsed-hint">
                    Click to view your previous symptom checks.
                  </p>
                ) : loadingHistory ? (
                  <div className="history-loading">
                    <div className="spinner" />
                    <p>Loading history...</p>
                  </div>
                ) : history.length === 0 ? (
                  <div className="history-empty">
                    <Clock size={26} />
                    <p>No symptom checks recorded yet.</p>
                  </div>
                ) : (
                  <div className="history-list">
                    {history.slice(0, 8).map((h) => (
                      <div key={h.id} className="history-item">
                        <div className="item-meta">
                          <span className="item-type">Symptom Check</span>
                          <span className="item-date">
                            {new Date(h.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        <p className="item-explanation">{h.explanation}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </aside>
          </div>
        )}

        {/* VIEW 3: UNDERSTAND MY HEALTH */}
        {activeView === "health-screening" && (
          <div className="hai-screening-full-layout">
            <div className="hai-screen-top-bar">
              <div className="top-bar-stats">
                <div className="top-stat-box">
                  <span className="stat-label">Reports Reviewed</span>
                  <strong className="stat-val">{screeningData?.totalReportsAnalyzed ?? 0}</strong>
                </div>
                <div className="top-stat-box">
                  <span className="stat-label">Tests Found</span>
                  <strong className="stat-val">
                    {testedCount}
                    <span className="stat-sub"> / {totalIndicatorsCount}</span>
                  </strong>
                </div>
                <div className="top-stat-box">
                  <span className="stat-label">Out-of-Range Findings</span>
                  <strong className={`stat-val ${flaggedCount > 0 ? "alert" : "good"}`}>
                    {flaggedCount}
                  </strong>
                </div>
                <div className="top-stat-box">
                  <span className="stat-label">Last Updated</span>
                  <strong className="stat-val status-text">
                    {screeningData?.lastAssessedAt
                      ? new Date(screeningData.lastAssessedAt).toLocaleDateString()
                      : "Not run yet"}
                  </strong>
                </div>
              </div>

              <div className="top-bar-actions">
                <button
                  type="button"
                  className="btn-screen-action-primary"
                  onClick={handleRunScreening}
                  disabled={runningScreening}
                >
                  <RefreshCw size={15} className={runningScreening ? "spin" : ""} />
                  <span>{runningScreening ? "Updating Health Check..." : "Update Health Check"}</span>
                </button>
                <Link to="/medical" className="btn-screen-action-secondary">
                  <Upload size={15} />
                  <span>Upload Lab Report</span>
                </Link>
              </div>
            </div>

            {healthScreeningError && (
              <div className="hai-alert-banner" role="alert">
                <AlertTriangle size={18} />
                <span>{healthScreeningError}</span>
              </div>
            )}

            {healthScreeningLoading && !screeningData ? (
              <div className="hai-view-loading">
                <RefreshCw size={24} className="spin" />
                <p>Loading your lab results and health screening...</p>
              </div>
            ) : (
              <div className="hai-screening-content-flow">
                {screeningData?.totalReportsAnalyzed === 0 && (
                  <div className="hai-empty-callout">
                    <FileText size={28} />
                    <div>
                      <h3>No Lab Reports Uploaded Yet</h3>
                      <p>
                        Upload a blood test or lab report in Medical Records to see your measured values and organ health screening. Missing tests are always marked as Not Tested and never guessed.
                      </p>
                    </div>
                    <Link to="/medical" className="btn-screen-action-primary">
                      Upload Your First Report
                    </Link>
                  </div>
                )}

                <div className="hai-section-header">
                  <div>
                    <h3>Organ Health Summary</h3>
                    <p>
                      Based only on measurements found in your uploaded reports. Panels without test results show Insufficient Data.
                    </p>
                  </div>
                </div>

                <div className="hai-risk-cards-grid">
                  {[
                    { key: "CARDIOMETABOLIC", title: "Heart & Blood Sugar", desc: "Blood sugar, HbA1c, and cholesterol levels." },
                    { key: "RENAL", title: "Kidney Health", desc: "Creatinine and blood urea levels." },
                    { key: "HEMATOLOGIC", title: "Blood Cells & Oxygen", desc: "Hemoglobin, white blood cells, and platelets." },
                    { key: "HEPATIC", title: "Liver Health", desc: "Liver enzymes and bilirubin." },
                    { key: "THYROID", title: "Thyroid Balance", desc: "TSH hormone levels." },
                  ].map(({ key, title, desc }) => {
                    const assessment = screeningData?.latestAssessments?.[key];
                    const level = assessment?.riskLevel || "INSUFFICIENT_DATA";
                    const levelClass = level.toLowerCase();
                    const factors = assessment?.contributingFactors || [];

                    return (
                      <div key={key} className={`hai-risk-card card-${levelClass}`}>
                        <div className="rc-header">
                          <div className="rc-title-group">
                            <div>
                              <h4>{title}</h4>
                              <span className="rc-desc">{desc}</span>
                            </div>
                          </div>
                          <span className={`rc-level-badge badge-${levelClass}`}>
                            {level === "INSUFFICIENT_DATA"
                              ? "INSUFFICIENT DATA"
                              : level === "LOW"
                              ? "Normal Range"
                              : `${level} Attention`}
                          </span>
                        </div>

                        <div className="rc-body">
                          <p className="rc-summary">
                            {assessment?.explanationSummary ||
                              "No lab results found for this area yet."}
                          </p>

                          {factors.length > 0 && (
                            <div className="rc-factors-section">
                              <strong className="factors-title">
                                Findings Contributing to This Result ({factors.length}):
                              </strong>
                              <ul className="factors-list">
                                {factors.map((f, fIdx) => (
                                  <li key={fIdx} className="factor-item">
                                    <div className="factor-headline">
                                      <strong>{f.parameter}</strong>:{" "}
                                      <span className="factor-val">
                                        {f.value} {f.unit}
                                      </span>{" "}
                                      <span className="factor-status">({f.status})</span>
                                    </div>
                                    {f.finding && <p className="factor-note">{f.finding}</p>}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {assessment?.limitations && (
                            <details className="hai-expandable-details">
                              <summary>Technical notes &amp; limitations</summary>
                              <div className="expandable-body">
                                <p>{assessment.limitations}</p>
                              </div>
                            </details>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* 14 Standard Health Indicators */}
                <div className="hai-indicators-section">
                  <div className="indicators-header-row">
                    <div>
                      <h3>Your 14 Key Lab Markers</h3>
                      <p>
                        Tests without measurements on file clearly show <strong>NOT TESTED</strong>.
                      </p>
                    </div>

                    <div className="indicator-filter-pills">
                      {[
                        { key: "ALL", label: `All (${totalIndicatorsCount})` },
                        { key: "FLAGGED", label: `Out of Range (${flaggedCount})` },
                        {
                          key: "NORMAL",
                          label: `Normal (${
                            screeningData?.indicators?.filter((i) => i.status === "NORMAL").length ?? 0
                          })`,
                        },
                        {
                          key: "UNAVAILABLE",
                          label: `Not Tested (${
                            screeningData?.indicators?.filter((i) => i.status === "UNAVAILABLE").length ?? 0
                          })`,
                        },
                      ].map(({ key, label }) => (
                        <button
                          key={key}
                          type="button"
                          className={`filter-pill ${indicatorFilter === key ? "active" : ""}`}
                          onClick={() => {
                            setIndicatorFilter(key);
                            setShowAllBiomarkers(true);
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="indicators-table-wrap">
                    <table className="indicators-table">
                      <thead>
                        <tr>
                          <th>Test Name</th>
                          <th>Your Result</th>
                          <th>Normal Range</th>
                          <th>Status</th>
                          <th>Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleIndicators.map((ind) => {
                          const isUnavailable = ind.status === "UNAVAILABLE";
                          const statusLower = ind.status.toLowerCase();

                          return (
                            <tr key={ind.name} className={`ind-row ${statusLower}`}>
                              <td className="ind-name-col">
                                <strong>{ind.name}</strong>
                                {ind.description && (
                                  <span className="ind-desc">{ind.description}</span>
                                )}
                              </td>
                              <td className="ind-val-col">
                                {isUnavailable ? (
                                  <span className="ind-untested">&mdash;</span>
                                ) : (
                                  <strong>
                                    {ind.latestValue}{" "}
                                    <span className="unit-label">{ind.unit}</span>
                                  </strong>
                                )}
                              </td>
                              <td>
                                <span className="range-text">
                                  {ind.referenceRange || "Standard range"}
                                </span>
                              </td>
                              <td>
                                <span className={`status-tag status-${statusLower}`}>
                                  {isUnavailable
                                    ? "NOT TESTED"
                                    : ind.status === "INCOMPATIBLE_UNIT"
                                    ? "UNIT DIFFERS"
                                    : ind.status}
                                </span>
                              </td>
                              <td>
                                <span className="date-text">
                                  {ind.lastTestedAt
                                    ? new Date(ind.lastTestedAt).toLocaleDateString()
                                    : "Not on file"}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {filteredIndicators.length > 6 && (
                    <button
                      type="button"
                      className="hai-toggle-more-btn"
                      onClick={() => setShowAllBiomarkers((v) => !v)}
                    >
                      {showAllBiomarkers
                        ? "Show Fewer Lab Markers"
                        : `Show All ${filteredIndicators.length} Lab Markers`}
                    </button>
                  )}
                </div>

                {/* Expandable Past Assessments */}
                {screeningData?.assessmentHistory?.length > 0 && (
                  <div className="hai-history-section">
                    <button
                      type="button"
                      className="hai-expand-header-btn"
                      onClick={() => setShowPastAssessments((v) => !v)}
                    >
                      <span>Previous Health Checks ({screeningData.assessmentHistory.length})</span>
                      {showPastAssessments ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                    </button>

                    {showPastAssessments && (
                      <div className="hai-history-grid">
                        {screeningData.assessmentHistory.slice(0, 10).map((hist) => {
                          const levelClass = (hist.riskLevel || "").toLowerCase();
                          return (
                            <div key={hist.id} className={`hist-card hist-${levelClass}`}>
                              <div className="hist-header">
                                <span className="hist-type">{hist.title || hist.riskType}</span>
                                <span className={`hist-level badge-${levelClass}`}>
                                  {hist.riskLevel === "INSUFFICIENT_DATA"
                                    ? "INSUFFICIENT DATA"
                                    : hist.riskLevel}
                                </span>
                              </div>
                              <span className="hist-date">
                                <Calendar size={12} />
                                {new Date(hist.createdAt).toLocaleDateString()}
                              </span>
                              <p className="hist-summary">{hist.explanationSummary}</p>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* VIEW 4: TRACK MY HEALTH */}
        {activeView === "trends" && (
          <div className="hai-trends-full-layout">
            <div className="trends-top-header">
              <div>
                <h2>Track My Health</h2>
                <p>
                  View your uploaded lab reports and compare compatible test results across dates. Incompatible units are never compared.
                </p>
              </div>

              <div className="trends-actions">
                <Link to="/medical" className="btn-goto-reports">
                  <Upload size={15} />
                  <span>Manage &amp; Upload Reports</span>
                </Link>
              </div>
            </div>

            {trendsError && (
              <div className="hai-alert-banner" role="alert">
                <AlertTriangle size={18} />
                <span>{trendsError}</span>
              </div>
            )}

            {/* Report History Summary */}
            <section className="hai-report-history-card">
              <div className="obs-block-header">
                <h3>Your Uploaded Reports ({reportHistory.length})</h3>
                <Link to="/medical" className="obs-action-link">
                  Open Medical Records <ChevronRight size={14} />
                </Link>
              </div>

              {reportsLoading && reportHistory.length === 0 ? (
                <p className="obs-meta">Loading your reports...</p>
              ) : reportHistory.length === 0 ? (
                <p className="obs-meta">No reports uploaded yet.</p>
              ) : (
                <div className="report-history-pills">
                  {reportHistory.slice(0, 6).map((rep) => (
                    <div key={rep.id} className="report-history-chip">
                      <FileText size={15} />
                      <div>
                        <strong>{rep.title}</strong>
                        <span>
                          {new Date(rep.uploadedAt).toLocaleDateString()} &bull;{" "}
                          {rep.analysisSummary?.totalExtracted ?? 0} values extracted
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Longitudinal Trends */}
            {trendsLoading && trendsData.length === 0 ? (
              <div className="hai-view-loading">
                <RefreshCw size={24} className="spin" />
                <p>Loading your lab history and trends...</p>
              </div>
            ) : trendsData.length === 0 ? (
              <div className="trends-empty-card">
                <TrendingUp size={36} className="empty-icon" />
                <h3>No Lab Trends to Compare Yet</h3>
                <p>
                  Upload lab reports from different dates in Medical Records to see how your measurements change over time.
                </p>
                <Link to="/medical" className="btn-upload-first-report">
                  <FileText size={16} /> Upload Your First Report
                </Link>
              </div>
            ) : (
              <div className="trends-view-container">
                <div className="param-selector-strip">
                  <label htmlFor="param-select">Choose a Lab Test to Compare:</label>
                  <div className="param-chips-row">
                    {trendsData.map((t) => (
                      <button
                        key={t.parameter}
                        type="button"
                        className={`param-chip-btn ${selectedTrendParam === t.parameter ? "active" : ""}`}
                        onClick={() => setSelectedTrendParam(t.parameter)}
                      >
                        <strong>{t.parameter}</strong>
                        <span className="param-pts-badge">
                          {t.dataPointsCount} {t.dataPointsCount === 1 ? "result" : "results"}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {(() => {
                  const currentTrend =
                    trendsData.find((t) => t.parameter === selectedTrendParam) || trendsData[0];
                  if (!currentTrend) return null;

                  const dirClass = currentTrend.trendDirection.toLowerCase();

                  return (
                    <div className="trend-deep-dive-card">
                      <div className="trend-hero-grid">
                        <div className="trend-stat-cell">
                          <span className="th-label">Lab Test</span>
                          <h3 className="th-param-name">{currentTrend.parameter}</h3>
                          <span className="th-sub">Unit: {currentTrend.unit}</span>
                        </div>

                        <div className="trend-stat-cell">
                          <span className="th-label">Unit Check</span>
                          <strong className={`th-comp-badge ${currentTrend.isCompatible ? "valid" : "mismatch"}`}>
                            <CheckCircle2 size={14} />
                            {currentTrend.isCompatible
                              ? `Compatible (${currentTrend.unit})`
                              : "Incompatible Units"}
                          </strong>
                          <span className="th-sub">
                            {currentTrend.isCompatible
                              ? "Safe to compare across dates"
                              : "Different units are not compared"}
                          </span>
                        </div>

                        <div className="trend-stat-cell">
                          <span className="th-label">Change Over Time</span>
                          <strong className={`th-dir-badge dir-${dirClass}`}>
                            <TrendingUp size={14} />
                            {currentTrend.trendDirection.replaceAll("_", " ")}
                          </strong>
                          <span className="th-sub">
                            {!currentTrend.isCompatible
                              ? "Comparison disabled"
                              : currentTrend.delta != null
                              ? `Change: ${currentTrend.delta > 0 ? "+" : ""}${currentTrend.delta} ${currentTrend.unit}`
                              : "Needs 2+ dated reports to compare"}
                          </span>
                        </div>

                        <div className="trend-stat-cell">
                          <span className="th-label">Latest Result</span>
                          <strong className="th-latest-val">
                            {currentTrend.latestValue} {currentTrend.history?.[currentTrend.history.length - 1]?.unit || ""}
                          </strong>
                          <span className={`th-status-pill status-${(currentTrend.latestStatus || "").toLowerCase()}`}>
                            {currentTrend.latestStatus || "Recorded"}
                          </span>
                        </div>
                      </div>

                      {currentTrend.comparisonNote && (
                        <div className="hai-alert-banner">
                          <AlertTriangle size={16} />
                          <span>{currentTrend.comparisonNote}</span>
                        </div>
                      )}

                      <div className="trend-observations-block">
                        <div className="obs-block-header">
                          <h4>Results Timeline ({currentTrend.history?.length || 0})</h4>
                          <span className="obs-meta">Oldest to newest</span>
                        </div>

                        <div className="obs-table-wrap">
                          <table className="obs-table">
                            <thead>
                              <tr>
                                <th>Date</th>
                                <th>Report</th>
                                <th>Value</th>
                                <th>Unit</th>
                                <th>Status</th>
                              </tr>
                            </thead>
                            <tbody>
                              {(currentTrend.history || []).map((pt, ptIdx) => (
                                <tr key={ptIdx}>
                                  <td>
                                    <strong>{new Date(pt.date).toLocaleDateString()}</strong>
                                  </td>
                                  <td>{pt.reportTitle}</td>
                                  <td>
                                    <span className="obs-val-cell">{pt.value}</span>
                                  </td>
                                  <td>{pt.unit}</td>
                                  <td>
                                    <span className={`obs-badge status-${(pt.status || "").toLowerCase()}`}>
                                      {pt.status || "Recorded"}
                                    </span>
                                  </td>
                                </tr>
                              ))}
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
      </main>
    </>
  );
}
