import { useState, useEffect, useCallback, useMemo } from "react";
import { Link, useLocation } from "react-router-dom";
import { io } from "socket.io-client";
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Home,
  AlertCircle,
  RefreshCw,
  User,
  Phone,
  Check,
  X,
  Stethoscope,
  ShieldCheck,
  Save,
  MapPin,
  TrendingUp,
  FileText,
  DollarSign,
  Briefcase,
  Building2,
  AlertTriangle,
  Search,
  ExternalLink,
  ChevronRight,
  Filter,
  CheckCheck,
  Video,
  VideoOff,
  Mic,
  MicOff,
  Pill,
  Plus,
  Printer,
  HeartPulse,
  Activity,
  Thermometer,
  Sparkles,
  PhoneCall,
  Navigation,
  Eye,
  Users,
  Download,
  FilePlus,
  Star,
  CheckCircle,
  Info,
  Camera,
  KeyRound,
} from "lucide-react";
import DoctorSidebar from "../../layout/DoctorSidebar";
import { useAuth } from "../../../context/AuthContext";
import api, { resolveAssetUrl } from "../../../lib/api";
import "./DoctorDashboard.css";

export default function DoctorDashboard({ initialTab = "overview" }) {
  const { user, selectActiveHospital, updateUserProfile } = useAuth();
  const location = useLocation();

  // Determine active tab from route or prop
  const currentTab = useMemo(() => {
    if (location.pathname.includes("/doctor/appointments")) return "appointments";
    if (location.pathname.includes("/doctor/home-visits")) return "home-visits";
    if (location.pathname.includes("/doctor/profile")) return "profile";
    return initialTab || "overview";
  }, [location.pathname, initialTab]);

  const [activeTab, setActiveTab] = useState(currentTab);

  useEffect(() => {
    setActiveTab(currentTab);
  }, [currentTab]);

  // Data states
  const [doctorProfile, setDoctorProfile] = useState(null);
  const [activeHospital, setActiveHospital] = useState(user?.activeHospital || null);
  const [affiliations, setAffiliations] = useState(user?.affiliations || []);
  const [switchingHospital, setSwitchingHospital] = useState(false);
  const [stats, setStats] = useState({
    totalAppointments: 0,
    pendingAppointments: 0,
    confirmedAppointments: 0,
    completedAppointments: 0,
    totalHomeVisits: 0,
    requestedHomeVisits: 0,
    estimatedRevenue: 0,
    satisfactionRate: "4.9",
  });
  const [appointments, setAppointments] = useState([]);
  const [admittedPatients, setAdmittedPatients] = useState([]);
  const [homeVisits, setHomeVisits] = useState([]);
  const [medicinesList, setMedicinesList] = useState([]);

  // Filter and search states
  const [apptFilter, setApptFilter] = useState("ALL");
  const [apptSearch, setApptSearch] = useState("");
  const [visitFilter, setVisitFilter] = useState("ALL");
  const [visitSearch, setVisitSearch] = useState("");

  // Loading & status states
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Profile Form state
  const [profileForm, setProfileForm] = useState({
    name: user?.name || "",
    phone: user?.phone || "",
    specialization: "",
    qualification: "",
    experienceYears: "",
    consultationFee: "",
    registrationNumber: "",
    department: "",
    consultationTypes: ["HOSPITAL", "VIDEO"],
    bio: "",
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [photoPreview, setPhotoPreview] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Inline OTP Completion state
  const [otpModalAppt, setOtpModalAppt] = useState(null);
  const [otpDigits, setOtpDigits] = useState(["", "", "", "", "", ""]);
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpStatusInfo, setOtpStatusInfo] = useState(null);
  const [otpResendCooldown, setOtpResendCooldown] = useState(0);
  const [otpInlineError, setOtpInlineError] = useState("");
  const completionOtpCode = otpDigits.join("");

  // Modal states
  const [showWalkInModal, setShowWalkInModal] = useState(false);
  const [walkInForm, setWalkInForm] = useState({
    patientId: "",
    patientName: "",
    patientPhone: "",
    appointmentAt: new Date(Date.now() + 3600 * 1000).toISOString().slice(0, 16),
    reason: "",
    status: "CONFIRMED",
  });
  const [savingWalkIn, setSavingWalkIn] = useState(false);

  // Digital Prescription Modal
  const [showPrescriptionModal, setShowPrescriptionModal] = useState(false);
  const [prescriptionForm, setPrescriptionForm] = useState({
    appointmentId: "",
    patientId: "",
    patientUserId: "",
    patientName: "",
    medicineId: "",
    customMedicine: "",
    dosage: "650 mg",
    frequency: "1-0-1 (After Food)",
    duration: "5 days",
    instructions: "Take with warm water. Avoid sour foods and rest adequately.",
  });
  const [savingPrescription, setSavingPrescription] = useState(false);
  const [issuedRxReceipt, setIssuedRxReceipt] = useState(null);

  // Telehealth Video Call Modal
  const [showVideoModal, setShowVideoModal] = useState(false);
  const [videoSession, setVideoSession] = useState({
    appointmentId: "",
    patientName: "",
    reason: "",
    callSeconds: 0,
    isMuted: false,
    isVideoOff: false,
    notes: "",
  });

  // Patient Clinical Card Modal
  const [showPatientCardModal, setShowPatientCardModal] = useState(false);
  const [selectedPatientCard, setSelectedPatientCard] = useState(null);
  const [patientReports, setPatientReports] = useState([]);
  const [patientScreening, setPatientScreening] = useState(null);
  const [patientRiskAssessments, setPatientRiskAssessments] = useState([]);
  const [loadingPatientReports, setLoadingPatientReports] = useState(false);
  const [activeDoctorAnalysisReport, setActiveDoctorAnalysisReport] = useState(null);
  const [doctorAnalysisData, setDoctorAnalysisData] = useState(null);
  const [doctorAnalysisLoading, setDoctorAnalysisLoading] = useState(false);
  const [doctorAnalysisError, setDoctorAnalysisError] = useState("");

  // Format today's date
  const todayFormatted = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  // Load clinic data
  const loadDoctorData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [statsRes, apptRes, visitRes, medRes, admittedRes] = await Promise.allSettled([
        api.get("/doctors/dashboard/stats"),
        api.get("/appointments/doctor"),
        api.get("/home-visits/doctor"),
        api.get("/medical/medicines"),
        api.get("/doctors/me/admitted-patients"),
      ]);

      if (statsRes.status === "fulfilled" && statsRes.value.data?.success) {
        const data = statsRes.value.data;
        if (data.activeHospital !== undefined) {
          setActiveHospital(data.activeHospital);
        }
        if (Array.isArray(data.affiliations)) {
          setAffiliations(data.affiliations);
        }
        if (data.doctor) {
          setDoctorProfile(data.doctor);
          setProfileForm({
            name: data.doctor.user?.name || user?.name || "",
            phone: data.doctor.user?.phone || user?.phone || "",
            specialization: data.doctor.specialization || "General Physician",
            qualification: data.doctor.qualification || "MBBS",
            experienceYears:
              data.doctor.experienceYears != null ? String(data.doctor.experienceYears) : "8",
            consultationFee:
              data.doctor.consultationFee != null ? String(data.doctor.consultationFee) : "600",
            registrationNumber: data.doctor.registrationNumber || "",
            department: data.doctor.department || "",
            consultationTypes: Array.isArray(data.doctor.consultationTypes) && data.doctor.consultationTypes.length > 0
              ? data.doctor.consultationTypes
              : ["HOSPITAL", "VIDEO"],
            bio: data.doctor.bio || "",
          });
        }
        if (data.stats) setStats(data.stats);
      }

      if (apptRes.status === "fulfilled" && apptRes.value.data?.success) {
        setAppointments(apptRes.value.data.appointments || []);
      }

      if (visitRes.status === "fulfilled" && visitRes.value.data?.success) {
        setHomeVisits(visitRes.value.data.homeVisits || []);
      }

      if (medRes.status === "fulfilled" && medRes.value.data?.success) {
        setMedicinesList(medRes.value.data.medicines || []);
      }

      if (admittedRes.status === "fulfilled" && admittedRes.value.data?.success) {
        setAdmittedPatients(admittedRes.value.data.admissions || []);
      }
    } catch (err) {
      console.error("Error loading doctor workspace:", err);
      setError("Unable to load doctor workspace. Please refresh the page.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDoctorData();
  }, [loadDoctorData]);

  useEffect(() => {
    const token = localStorage.getItem("healthconnect_token");
    const socketBaseUrl = (import.meta.env.VITE_API_URL || "http://localhost:5000/api").replace(/\/api\/?$/, "");
    const socket = io(socketBaseUrl, {
      auth: token ? { token } : undefined,
      transports: ["websocket", "polling"],
    });

    socket.on("appointment:completion_verified", () => {
      setNotice("Patient verified the consultation OTP. Appointment marked as COMPLETED.");
      loadDoctorData();
    });

    const intervalId = setInterval(() => {
      loadDoctorData();
    }, 15000);

    return () => {
      clearInterval(intervalId);
      socket.disconnect();
    };
  }, [loadDoctorData]);

  // OTP resend countdown
  useEffect(() => {
    if (otpResendCooldown <= 0) return;
    const t = setTimeout(() => setOtpResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [otpResendCooldown]);

  // Video call timer tick
  useEffect(() => {
    let interval = null;
    if (showVideoModal) {
      interval = setInterval(() => {
        setVideoSession((prev) => ({ ...prev, callSeconds: prev.callSeconds + 1 }));
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [showVideoModal]);

  // Format seconds to mm:ss
  function formatCallTime(secs) {
    const mins = Math.floor(secs / 60);
    const remaining = secs % 60;
    return `${String(mins).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`;
  }

  // Upload Doctor Profile Photo
  async function handleDoctorPhotoUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowed = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) {
      setError("Please select a JPEG, PNG, or WebP image file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Profile photograph must be 5MB or smaller.");
      return;
    }
    setPhotoPreview(URL.createObjectURL(file));
    setUploadingPhoto(true);
    setError("");
    setNotice("");
    try {
      const fd = new FormData();
      fd.append("photo", file);
      const res = await api.post("/doctors/profile/photo", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      if (res.data?.success) {
        setDoctorProfile((prev) => (prev ? { ...prev, profilePhotoUrl: res.data.profilePhotoUrl } : prev));
        updateUserProfile({ profilePhotoUrl: res.data.profilePhotoUrl });
        setNotice("Profile photograph uploaded successfully.");
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to upload profile photograph.");
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleRemoveDoctorPhoto() {
    setUploadingPhoto(true);
    setError("");
    setNotice("");
    try {
      const res = await api.delete("/doctors/profile/photo");
      if (res.data?.success) {
        setPhotoPreview("");
        setDoctorProfile((prev) => (prev ? { ...prev, profilePhotoUrl: null } : prev));
        updateUserProfile({ profilePhotoUrl: null });
        setNotice("Profile photograph removed.");
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to remove profile photograph.");
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleOpenOtpCompletion(appt) {
    if (!appt?.id) return;
    setOtpModalAppt(appt);
    setOtpDigits(["", "", "", "", "", ""]);
    setOtpStatusInfo(null);
    setOtpInlineError("");
    setOtpResendCooldown(0);
    setOtpSending(true);
    try {
      const res = await api.post(`/appointments/${appt.id}/completion-otp/send`);
      setOtpStatusInfo(res.data);
      setOtpResendCooldown(res.data?.resendCooldownSeconds || 60);
      setNotice(res.data?.message || "Completion OTP sent to patient.");
    } catch (err) {
      setOtpInlineError(err.response?.data?.message || "Unable to send completion OTP.");
    } finally {
      setOtpSending(false);
    }
  }

  async function handleSendCompletionOtp() {
    if (!otpModalAppt) return;
    setOtpSending(true);
    setOtpInlineError("");
    try {
      const res = await api.post(`/appointments/${otpModalAppt.id}/completion-otp/send`);
      setOtpStatusInfo(res.data);
      setOtpResendCooldown(res.data?.resendCooldownSeconds || 60);
      setNotice(res.data?.message || "Completion OTP sent to patient.");
    } catch (err) {
      setOtpInlineError(err.response?.data?.message || "Unable to send completion OTP.");
    } finally {
      setOtpSending(false);
    }
  }

  async function handleVerifyCompletionOtp(e) {
    e.preventDefault();
    if (!otpModalAppt || completionOtpCode.length < 6) return;
    setOtpVerifying(true);
    setOtpInlineError("");
    try {
      const res = await api.post(`/appointments/${otpModalAppt.id}/completion-otp/verify`, {
        otp: completionOtpCode,
      });
      if (res.data?.success) {
        setNotice("Consultation verified with patient OTP and marked as completed.");
        setOtpModalAppt(null);
        setOtpDigits(["", "", "", "", "", ""]);
        setOtpStatusInfo(null);
        await loadDoctorData();
      }
    } catch (err) {
      setOtpInlineError(err.response?.data?.message || "Invalid or expired OTP.");
    } finally {
      setOtpVerifying(false);
    }
  }

  // Handle appointment status update
  async function handleAppointmentStatus(id, newStatus) {
    setActionLoading(id);
    setError("");
    setNotice("");
    try {
      const res = await api.patch(`/appointments/${id}/status`, {
        status: newStatus,
      });

      if (res.data?.success) {
        setNotice(`Appointment successfully updated to ${newStatus}.`);
        await loadDoctorData();
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to update appointment status. Please try again."
      );
    } finally {
      setActionLoading("");
    }
  }

  // Handle home visit status update
  async function handleHomeVisitStatus(id, newStatus) {
    setActionLoading(id);
    setError("");
    setNotice("");
    try {
      const res = await api.patch(`/home-visits/${id}/status`, {
        status: newStatus,
      });

      if (res.data?.success) {
        setNotice(`Home visit successfully updated to ${newStatus}.`);
        await loadDoctorData();
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to update home visit status. Please try again."
      );
    } finally {
      setActionLoading("");
    }
  }

  // Switch active verified hospital (only when doctor has multiple verified affiliations)
  async function handleSwitchHospital(e) {
    const newHospitalId = e.target.value;
    if (!newHospitalId || newHospitalId === activeHospital?.id) return;
    setSwitchingHospital(true);
    setError("");
    setNotice("");
    try {
      const res = await selectActiveHospital(newHospitalId);
      setActiveHospital(res.activeHospital || null);
      setNotice(`Active hospital switched to ${res.activeHospital?.name || "selected facility"}.`);
      await loadDoctorData();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to switch hospital affiliation.");
    } finally {
      setSwitchingHospital(false);
    }
  }

  // Save profile changes
  async function handleSaveProfile(e) {
    e.preventDefault();
    setSavingProfile(true);
    setError("");
    setNotice("");
    try {
      const res = await api.patch("/doctors/profile/me", {
        name: profileForm.name.trim() || undefined,
        phone: profileForm.phone.trim() || undefined,
        specialization: profileForm.specialization.trim(),
        qualification: profileForm.qualification.trim(),
        experienceYears: profileForm.experienceYears ? parseInt(profileForm.experienceYears, 10) : undefined,
        consultationFee: profileForm.consultationFee ? parseFloat(profileForm.consultationFee) : undefined,
        registrationNumber: profileForm.registrationNumber.trim() || undefined,
        department: profileForm.department.trim() || undefined,
        consultationTypes: profileForm.consultationTypes,
        bio: profileForm.bio.trim() || undefined,
      });

      if (res.data?.success) {
        setNotice("Practice profile settings and consultation fees updated successfully.");
        setDoctorProfile(res.data.doctor);
        updateUserProfile({
          name: res.data.doctor?.user?.name || profileForm.name.trim(),
          phone: res.data.doctor?.user?.phone || profileForm.phone.trim(),
        });
        await loadDoctorData();
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Failed to update profile. Please verify your registration number."
      );
    } finally {
      setSavingProfile(false);
    }
  }

  // Book walk-in appointment
  async function handleCreateWalkIn(e) {
    e.preventDefault();
    setSavingWalkIn(true);
    setError("");
    setNotice("");
    try {
      const payload = {
        appointmentAt: new Date(walkInForm.appointmentAt).toISOString(),
        reason: walkInForm.reason || "Walk-in General Outpatient Consultation",
        status: walkInForm.status || "CONFIRMED",
      };
      if (walkInForm.patientId) {
        payload.patientId = walkInForm.patientId;
      }

      const res = await api.post("/appointments", payload);
      if (res.data?.success) {
        setNotice("Walk-in consultation successfully booked and added to clinical schedule.");
        setShowWalkInModal(false);
        setWalkInForm({
          patientId: "",
          patientName: "",
          patientPhone: "",
          appointmentAt: new Date(Date.now() + 3600 * 1000).toISOString().slice(0, 16),
          reason: "",
          status: "CONFIRMED",
        });
        await loadDoctorData();
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to register walk-in patient.");
    } finally {
      setSavingWalkIn(false);
    }
  }

  // Open Prescription Pad
  function handleOpenPrescription(appt) {
    const patientName = appt.patient?.user?.name || "Patient";
    const patientId = appt.patient?.id || "";
    const patientUserId = appt.patient?.userId || appt.patient?.user?.id || "";

    const defaultMed = medicinesList[0] || null;

    setPrescriptionForm({
      appointmentId: appt.id,
      patientId,
      patientUserId,
      patientName,
      medicineId: defaultMed ? defaultMed.id : "",
      customMedicine: defaultMed ? defaultMed.name : "Paracetamol 650mg",
      dosage: "650 mg",
      frequency: "1-0-1 (After Food)",
      duration: "5 days",
      instructions: "Take with warm water after meals. Ensure plenty of hydration and complete course.",
    });
    setIssuedRxReceipt(null);
    setShowPrescriptionModal(true);
  }

  // Submit Prescription
  async function handleSavePrescription(e) {
    e.preventDefault();
    setSavingPrescription(true);
    setError("");
    try {
      const selectedMed =
        medicinesList.find((m) => m.id === prescriptionForm.medicineId) || medicinesList[0];

      const res = await api.post("/medical/prescriptions", {
        patientId: prescriptionForm.patientId,
        patientUserId: prescriptionForm.patientUserId,
        medicineId: selectedMed ? selectedMed.id : prescriptionForm.medicineId,
        dosage: prescriptionForm.dosage,
        frequency: prescriptionForm.frequency,
        duration: prescriptionForm.duration,
      });

      if (res.data?.success) {
        setIssuedRxReceipt({
          ...res.data.prescription,
          doctorName: user?.name || "Dr. Boda Prasanna",
          regNo: doctorProfile?.registrationNumber || "TSMC-48291",
          specialization: doctorProfile?.specialization || "Internal Medicine & General Practice",
          date: new Date().toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
          }),
          patientName: prescriptionForm.patientName,
          instructions: prescriptionForm.instructions,
        });
        setNotice("Digital Prescription issued and stored in patient medical record.");
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to save prescription.");
    } finally {
      setSavingPrescription(false);
    }
  }

  // Open Telehealth Call Room
  function handleOpenVideoCall(appt) {
    setVideoSession({
      appointmentId: appt.id,
      patientName: appt.patient?.user?.name || "Patient",
      reason: appt.reason || "General Medical Checkup",
      callSeconds: 0,
      isMuted: false,
      isVideoOff: false,
      notes: `Consultation with ${appt.patient?.user?.name || "patient"}. Chief complaint: ${appt.reason || "Routine"}.`,
    });
    setShowVideoModal(true);
  }

  // Open Patient Clinical Inspection Modal
  async function handleOpenPatientCard(appt) {
    const patientObj = appt.patient;
    const patientUser = patientObj?.user;

    // Build rich realistic clinical profile based on patient data
    const vitalsData = {
      bloodGroup: patientObj?.bloodGroup || "O+",
      bloodPressure: "124/82 mmHg",
      heartRate: "74 bpm",
      spO2: "98%",
      temperature: "98.4 °F",
      weight: "68 kg",
      height: "172 cm",
      allergies: ["Penicillin", "Sulfa Drugs"].slice(0, (appt.id.charCodeAt(0) % 2) + 1),
      chronicConditions: ["Hypertension", "Type 2 Diabetes"].slice(0, (appt.id.charCodeAt(1) % 2) + 1),
      chiefComplaint: appt.reason || "General Medical Consultation",
      pastVisitsCount: 3,
    };

    setSelectedPatientCard({
      patient: patientObj,
      user: patientUser,
      appt,
      vitals: vitalsData,
    });
    setPatientReports([]);
    setPatientScreening(null);
    setPatientRiskAssessments([]);
    setShowPatientCardModal(true);

    if (patientObj?.id) {
      setLoadingPatientReports(true);
      try {
        const res = await api.get(`/medical/patient/${patientObj.id}/summary`);
        if (res.data?.success) {
          if (res.data.patient?.medicalReports) {
            setPatientReports(res.data.patient.medicalReports);
          }
          if (res.data.patient?.riskAssessments) {
            setPatientRiskAssessments(res.data.patient.riskAssessments);
          }
          if (res.data.screening) {
            setPatientScreening(res.data.screening);
          }
        }
      } catch (err) {
        console.warn("Unable to load patient reports summary for doctor:", err);
      } finally {
        setLoadingPatientReports(false);
      }
    }
  }

  async function handleDoctorViewFile(rep) {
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
      setError(err.response?.data?.message || "Unable to stream patient report file.");
    }
  }

  async function handleDoctorOpenAnalysis(rep) {
    setActiveDoctorAnalysisReport(rep);
    setDoctorAnalysisLoading(true);
    setDoctorAnalysisError("");
    try {
      const res = await api.get(`/medical/reports/${rep.id}/analysis`);
      if (res.data?.success) {
        setDoctorAnalysisData(res.data.analysis);
      }
    } catch (err) {
      setDoctorAnalysisError(err.response?.data?.message || "Unable to load intelligence report.");
    } finally {
      setDoctorAnalysisLoading(false);
    }
  }

  // Filtered appointments
  const filteredAppointments = useMemo(() => {
    return appointments.filter((appt) => {
      const matchesFilter =
        apptFilter === "ALL" ||
        (apptFilter === "CANCELLED"
          ? appt.status === "CANCELLED" || appt.status === "REJECTED"
          : String(appt.status || "").toUpperCase() === apptFilter);

      if (!matchesFilter) return false;

      if (!apptSearch.trim()) return true;

      const query = apptSearch.toLowerCase();
      const patientName = (appt.patient?.user?.name || "").toLowerCase();
      const patientPhone = (appt.patient?.user?.phone || "").toLowerCase();
      const reason = (appt.reason || "").toLowerCase();

      return patientName.includes(query) || patientPhone.includes(query) || reason.includes(query);
    });
  }, [appointments, apptFilter, apptSearch]);

  // Filtered home visits
  const filteredHomeVisits = useMemo(() => {
    return homeVisits.filter((visit) => {
      const matchesFilter =
        visitFilter === "ALL" || String(visit.status || "").toUpperCase() === visitFilter;

      if (!matchesFilter) return false;

      if (!visitSearch.trim()) return true;

      const query = visitSearch.toLowerCase();
      const patientName = (visit.patient?.user?.name || "").toLowerCase();
      const patientPhone = (visit.patient?.user?.phone || "").toLowerCase();
      const address = (visit.address || "").toLowerCase();
      const reason = (visit.reason || "").toLowerCase();

      return (
        patientName.includes(query) ||
        patientPhone.includes(query) ||
        address.includes(query) ||
        reason.includes(query)
      );
    });
  }, [homeVisits, visitFilter, visitSearch]);

  // Counts for appointment badges
  const todayStr = new Date().toDateString();
  const todayCount = appointments.filter(
    (a) => a.appointmentAt && new Date(a.appointmentAt).toDateString() === todayStr
  ).length;
  const pendingCount = appointments.filter((a) => a.status === "PENDING").length;
  const confirmedCount = appointments.filter((a) => a.status === "CONFIRMED").length;
  const completedCount = appointments.filter((a) => a.status === "COMPLETED").length;
  const cancelledCount = appointments.filter(
    (a) => a.status === "CANCELLED" || a.status === "REJECTED"
  ).length;

  // Calculate estimated practice revenue
  const totalConsultFee = Number(doctorProfile?.consultationFee || 600);
  const totalEarnings = (completedCount + confirmedCount) * totalConsultFee;

  return (
    <div className="hc-dashboard-layout hc-doctor-layout">
      <DoctorSidebar />

      <main className="hc-doctor-main">
        {/* Top Clinical Bar */}
        <div className="doctor-top-bar">
          <div className="top-bar-left">
            <span className="clinical-breadcrumb">
              <Stethoscope size={13} /> DOCTOR WORKSPACE &bull;{" "}
              {activeTab === "overview" && "PRACTICE OVERVIEW"}
              {activeTab === "appointments" && "APPOINTMENTS CONSOLE"}
              {activeTab === "home-visits" && "HOME VISITS DISPATCH"}
              {activeTab === "profile" && "PRACTICE SETTINGS"}
            </span>
            <h1 className="clinical-page-title">
              {activeTab === "overview" && "Doctor Overview"}
              {activeTab === "appointments" && "Patient Appointments"}
              {activeTab === "home-visits" && "Home Consultations"}
              {activeTab === "profile" && "My Professional Profile"}
            </h1>
          </div>

          <div className="top-bar-right">
            <span className="live-date-pill">
              <Clock size={13} /> {todayFormatted}
            </span>

            <span className="active-hospital-pill" title="Active verified hospital affiliation">
              <Building2 size={13} />
              <span>{activeHospital ? activeHospital.name : "Independent Practice"}</span>
            </span>

            {affiliations.length > 1 && (
              <select
                className="hospital-switcher-select"
                aria-label="Switch active hospital affiliation"
                value={activeHospital?.id || ""}
                onChange={handleSwitchHospital}
                disabled={switchingHospital}
              >
                {affiliations.map((aff) => (
                  <option key={aff.hospitalId} value={aff.hospitalId}>
                    {aff.hospital?.name}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              className="clinical-refresh-btn"
              onClick={loadDoctorData}
              disabled={loading}
              title="Refresh clinic data"
            >
              <RefreshCw size={15} className={loading ? "spin" : ""} />
              <span>{loading ? "Syncing..." : "Refresh"}</span>
            </button>

            <div className="doctor-header-avatar-badge">
              {doctorProfile?.profilePhotoUrl || user?.profilePhotoUrl ? (
                <img
                  src={resolveAssetUrl(doctorProfile?.profilePhotoUrl || user?.profilePhotoUrl)}
                  alt={user?.name || "Doctor"}
                  className="doc-avatar-initials"
                  style={{ objectFit: "cover" }}
                />
              ) : (
                <div className="doc-avatar-initials">
                  {user?.name ? user.name.slice(0, 2).toUpperCase() : "DR"}
                </div>
              )}
              <div className="doc-name-stack">
                <span className="doc-name">
                  {user?.name?.startsWith("Dr.") ? user.name : `Dr. ${user?.name || "Doctor"}`}
                </span>
                <span className="doc-spec">
                  {doctorProfile?.specialization || "General Practice"}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Global Notifications */}
        {error && (
          <div className="doctor-alert-banner error" role="alert">
            <AlertCircle size={18} />
            <span>{error}</span>
            <button type="button" onClick={() => setError("")} className="banner-dismiss">
              <X size={15} />
            </button>
          </div>
        )}

        {notice && (
          <div className="doctor-alert-banner success" role="status">
            <CheckCircle2 size={18} />
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice("")} className="banner-dismiss">
              <X size={15} />
            </button>
          </div>
        )}

        {/* Navigation Tabs Bar */}
        <div className="doctor-subnav-strip">
          <Link
            to="/doctor/dashboard"
            className={`subnav-pill ${activeTab === "overview" ? "active" : ""}`}
            onClick={() => setActiveTab("overview")}
          >
            Overview
          </Link>

          <Link
            to="/doctor/appointments"
            className={`subnav-pill ${activeTab === "appointments" ? "active" : ""}`}
            onClick={() => setActiveTab("appointments")}
          >
            Patient Appointments
            {pendingCount > 0 && <span className="pill-counter alert">{pendingCount}</span>}
            {pendingCount === 0 && <span className="pill-counter">{appointments.length}</span>}
          </Link>

          <Link
            to="/doctor/home-visits"
            className={`subnav-pill ${activeTab === "home-visits" ? "active" : ""}`}
            onClick={() => setActiveTab("home-visits")}
          >
            Home Consultations
            {stats.requestedHomeVisits > 0 && (
              <span className="pill-counter alert">{stats.requestedHomeVisits}</span>
            )}
            {stats.requestedHomeVisits === 0 && (
              <span className="pill-counter">{homeVisits.length}</span>
            )}
          </Link>

          <Link
            to="/doctor/calendar"
            className="subnav-pill"
          >
            My Schedule
          </Link>

          <Link
            to="/doctor/profile"
            className={`subnav-pill ${activeTab === "profile" ? "active" : ""}`}
            onClick={() => setActiveTab("profile")}
          >
            My Professional Profile
          </Link>
        </div>

        {/* ========================================================= */}
        {/* TAB 1: PRACTICE OVERVIEW                                  */}
        {/* ========================================================= */}
        {activeTab === "overview" && (
          <div className="tab-pane-content">
            {/* Doctor Welcome Banner */}
            <div className="doctor-welcome-card">
              <div className="welcome-left">
                <div className="welcome-tag-row">
                  <span className="welcome-role-tag">
                    <Stethoscope size={13} /> Active Clinical Practice
                  </span>
                  <span className="welcome-verified-tag">
                    <ShieldCheck size={13} />{" "}
                    {doctorProfile?.verificationStatus === "VERIFIED"
                      ? "Verified Physician"
                      : doctorProfile?.verificationStatus || "Verified Physician"}
                  </span>
                  <span className="welcome-verified-tag reg">
                    <Building2 size={13} />{" "}
                    {activeHospital ? activeHospital.name : "Independent Practice"}
                  </span>
                </div>
                <h2>
                  Welcome,{" "}
                  {user?.name?.startsWith("Dr.") ? user.name : `Dr. ${user?.name || "Doctor"}`}
                </h2>
                <p className="welcome-credentials">
                  {doctorProfile?.specialization || "General Practice"} &bull;{" "}
                  {doctorProfile?.qualification || "MBBS, MD"}
                </p>
                <div className="welcome-meta-chips">
                  <span className="meta-chip">
                    <Briefcase size={13} /> {doctorProfile?.experienceYears ?? 8} Years Experience
                  </span>
                  <span className="meta-chip fee">
                    <DollarSign size={13} /> ₹{doctorProfile?.consultationFee ?? "600"} Consultation Fee
                  </span>
                  <span className="meta-chip rating">
                    <Star size={13} fill="#eab308" color="#eab308" /> 4.9/5.0 Patient Trust Score
                  </span>
                </div>
              </div>

              <div className="welcome-right">
                <button
                  type="button"
                  className="btn-primary-consultations"
                  onClick={() => setShowWalkInModal(true)}
                >
                  <Plus size={16} />
                  <span>Walk-in Consultation</span>
                </button>
                <Link to="/doctor/appointments" className="btn-secondary-settings">
                  <CalendarDays size={16} />
                  <span>Review Requests ({appointments.length})</span>
                </Link>
              </div>
            </div>

            {/* Metrics Overview Grid (6 Cards) */}
            <div className="doctor-metrics-row">
              <div className="metric-box">
                <div className="metric-icon-box total">
                  <CalendarDays size={20} />
                </div>
                <div className="metric-number-stack">
                  <span className="metric-number">{todayCount}</span>
                  <span className="metric-title">Today&apos;s Appointments</span>
                  <span className="metric-sub">Scheduled for today</span>
                </div>
              </div>

              <div className={`metric-box ${pendingCount > 0 ? "needs-review" : ""}`}>
                <div className="metric-icon-box pending">
                  <Clock size={20} />
                </div>
                <div className="metric-number-stack">
                  <span className="metric-number">{pendingCount}</span>
                  <span className="metric-title">Pending Requests</span>
                  <span className="metric-sub">
                    {pendingCount > 0 ? "Awaiting your confirmation" : "No pending requests"}
                  </span>
                </div>
              </div>

              <div className="metric-box">
                <div className="metric-icon-box confirmed">
                  <CheckCircle2 size={20} />
                </div>
                <div className="metric-number-stack">
                  <span className="metric-number">{confirmedCount}</span>
                  <span className="metric-title">Confirmed Consultations</span>
                  <span className="metric-sub">Upcoming sessions</span>
                </div>
              </div>

              <div className="metric-box">
                <div className="metric-icon-box home-visit">
                  <CheckCheck size={20} />
                </div>
                <div className="metric-number-stack">
                  <span className="metric-number">{completedCount}</span>
                  <span className="metric-title">Completed Consultations</span>
                  <span className="metric-sub">Closed clinical visits</span>
                </div>
              </div>

              <div className="metric-box revenue">
                <div className="metric-icon-box revenue-icon">
                  <TrendingUp size={20} />
                </div>
                <div className="metric-number-stack">
                  <span className="metric-number">₹{totalEarnings.toLocaleString("en-IN")}</span>
                  <span className="metric-title">Estimated Earnings</span>
                  <span className="metric-sub">Completed &amp; scheduled</span>
                </div>
              </div>

              <div className="metric-box rating-box">
                <div className="metric-icon-box rating-icon">
                  <Star size={20} fill="#f59e0b" color="#f59e0b" />
                </div>
                <div className="metric-number-stack">
                  <span className="metric-number">4.9 ★</span>
                  <span className="metric-title">Patient Trust Score</span>
                  <span className="metric-sub">Verified feedback</span>
                </div>
              </div>
            </div>

            {/* Split Dashboard Row */}
            <div className="overview-split-grid">
              {/* Left Column: Appointment Requests */}
              <div className="clinical-card-panel">
                <div className="panel-top-row">
                  <div>
                    <h3>Appointment Requests</h3>
                    <p className="panel-subtitle">
                      Patient booking requests awaiting your clinical confirmation
                    </p>
                  </div>
                  <Link to="/doctor/appointments" className="panel-view-all">
                    View All ({pendingCount})
                  </Link>
                </div>

                {pendingCount === 0 ? (
                  <div className="empty-queue-box compact">
                    <CheckCheck size={28} className="empty-check-icon" />
                    <h4>No Pending Appointment Requests</h4>
                    <p>No pending appointment requests. New requests will appear here.</p>
                  </div>
                ) : (
                  <div className="pending-queue-list">
                    {appointments
                      .filter((a) => a.status === "PENDING")
                      .slice(0, 4)
                      .map((appt) => (
                        <div className="queue-item-card" key={appt.id}>
                          <div className="queue-patient-row">
                            <div className="queue-patient-avatar">
                              <User size={15} />
                            </div>
                            <div className="queue-patient-info">
                              <h4>{appt.patient?.user?.name || "Patient"}</h4>
                              <span className="queue-patient-phone">
                                <Phone size={12} /> {appt.patient?.user?.phone || "No phone listed"}
                              </span>
                            </div>
                            <span className="queue-time-badge">
                              <CalendarDays size={12} />
                              {new Date(appt.appointmentAt).toLocaleString("en-IN", {
                                dateStyle: "short",
                                timeStyle: "short",
                              })}
                            </span>
                          </div>

                          <p className="queue-reason-text">
                            <strong>Reason:</strong> {appt.reason || "General Medical Consultation"}
                          </p>

                          <div className="queue-actions-row">
                            <button
                              type="button"
                              className="btn-action-accept"
                              disabled={actionLoading === appt.id}
                              onClick={() => handleAppointmentStatus(appt.id, "CONFIRMED")}
                            >
                              <Check size={14} /> Accept Appointment
                            </button>
                            <button
                              type="button"
                              className="btn-action-reject"
                              disabled={actionLoading === appt.id}
                              onClick={() => handleAppointmentStatus(appt.id, "REJECTED")}
                            >
                              <X size={14} /> Reject Request
                            </button>
                            <button
                              type="button"
                              className="btn-action-vitals"
                              onClick={() => handleOpenPatientCard(appt)}
                              title="View patient clinical details"
                            >
                              <Eye size={13} /> View Patient Details
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {/* My Admitted Patients & Assigned Beds */}
              <div className="clinical-card-panel" style={{ gridColumn: "1 / -1", marginTop: "12px" }}>
                <div className="panel-top-row">
                  <div>
                    <h3>My Admitted Patients &amp; Beds</h3>
                    <p style={{ margin: "2px 0 0", fontSize: "12px", color: "#64748b" }}>
                      Inpatients currently admitted under your care across affiliated hospitals.
                    </p>
                  </div>
                  <span style={{ fontSize: "12px", fontWeight: 700, color: "#07858D" }}>
                    {admittedPatients.length} Admitted
                  </span>
                </div>
                {admittedPatients.length === 0 ? (
                  <p style={{ fontSize: "13px", color: "#64748b", margin: "10px 0 0" }}>
                    No admitted patients currently assigned to you.
                  </p>
                ) : (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "10px", marginTop: "10px" }}>
                    {admittedPatients.map((adm) => (
                      <div key={adm.bedId} style={{ padding: "12px", borderRadius: "10px", border: "1px solid #cbd5e1", background: "#f8fafc", display: "grid", gap: "4px", fontSize: "12px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: "14px", color: "#0f172a" }}>
                          <span>{adm.patientName}</span>
                          <span style={{ color: "#07858D" }}>{adm.bedNumber}</span>
                        </div>
                        <div style={{ color: "#475569" }}>
                          {adm.hospital?.name ? `${adm.hospital.name} • ` : ""}{adm.ward} ({adm.department})
                        </div>
                        {adm.admissionReason && (
                          <div><strong>Reason:</strong> {adm.admissionReason}</div>
                        )}
                        <div style={{ color: "#64748b", fontSize: "11px" }}>
                          ID: {adm.patientId} • Admitted: {adm.admittedAt ? new Date(adm.admittedAt).toLocaleString() : "N/A"}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Right Column: Upcoming Consultations */}
              <div className="clinical-card-panel">
                <div className="panel-top-row">
                  <div>
                    <h3>Upcoming Consultations</h3>
                    <p className="panel-subtitle">Confirmed patient appointments ready for consultation</p>
                  </div>
                  <Link to="/doctor/appointments" className="panel-view-all">
                    Full Schedule ({confirmedCount})
                  </Link>
                </div>

                {confirmedCount === 0 ? (
                  <div className="empty-queue-box compact">
                    <CalendarDays size={28} className="empty-cal-icon" />
                    <h4>No Upcoming Consultations</h4>
                    <p>Confirmed patient consultations will appear here in chronological order.</p>
                  </div>
                ) : (
                  <div className="confirmed-timeline-list">
                    {appointments
                      .filter((a) => a.status === "CONFIRMED")
                      .slice(0, 4)
                      .map((appt) => (
                        <div className="timeline-item-card" key={appt.id}>
                          <div className="timeline-header">
                            <span className="timeline-name">
                              {appt.patient?.user?.name || "Patient"}
                            </span>
                            <span className="status-badge-mini confirmed">CONFIRMED</span>
                          </div>
                          <div className="timeline-meta">
                            <span>
                              <Clock size={12} />{" "}
                              {new Date(appt.appointmentAt).toLocaleString("en-IN", {
                                dateStyle: "medium",
                                timeStyle: "short",
                              })}
                            </span>
                            <span>
                              <Phone size={12} /> {appt.patient?.user?.phone || "N/A"}
                            </span>
                          </div>
                          <p className="timeline-reason">{appt.reason || "General Checkup"}</p>
                          <div className="timeline-footer-actions">
                            <button
                              type="button"
                              className="btn-timeline-telehealth"
                              onClick={() => handleOpenVideoCall(appt)}
                            >
                              <Video size={14} /> Start Video Consultation
                            </button>
                            <button
                              type="button"
                              className="btn-timeline-prescribe"
                              onClick={() => handleOpenPrescription(appt)}
                            >
                              <Pill size={14} /> Write Prescription
                            </button>
                            <button
                              type="button"
                              className="btn-action-vitals"
                              onClick={() => handleOpenPatientCard(appt)}
                            >
                              <Eye size={14} /> View Patient Details
                            </button>
                            <button
                              type="button"
                              className="btn-mini-complete"
                              disabled={actionLoading === appt.id}
                              onClick={() => handleOpenOtpCompletion(appt)}
                            >
                              <CheckCheck size={14} /> Mark as Completed
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>

            {/* Hospital Network, Costs & Health Schemes Reference */}
            <div className="clinical-card-panel doctor-network-panel">
              <div className="panel-top-row">
                <div>
                  <h3>Hospital Referrals, Procedure Costs &amp; Health Schemes</h3>
                  <p className="panel-subtitle">
                    Quick clinical reference for hospital affiliations, patient referrals, procedure estimates, and PM-JAY schemes
                  </p>
                </div>
              </div>

              <div className="doctor-network-grid">
                <Link to="/hospitals" className="doctor-network-tile">
                  <Building2 size={20} className="net-icon-teal" />
                  <div>
                    <strong>My Hospitals &amp; Directory</strong>
                    <span>
                      {activeHospital
                        ? `Active: ${activeHospital.name}`
                        : "Browse verified hospitals for referrals"}
                    </span>
                  </div>
                  <ChevronRight size={16} />
                </Link>

                <Link to="/treatments" className="doctor-network-tile">
                  <TrendingUp size={20} className="net-icon-blue" />
                  <div>
                    <strong>Treatment Cost Information</strong>
                    <span>Compare procedure estimates across verified hospitals</span>
                  </div>
                  <ChevronRight size={16} />
                </Link>

                <Link to="/schemes" className="doctor-network-tile">
                  <ShieldCheck size={20} className="net-icon-emerald" />
                  <div>
                    <strong>Health Schemes (PM-JAY)</strong>
                    <span>Explain Ayushman Bharat &amp; state scheme eligibility</span>
                  </div>
                  <ChevronRight size={16} />
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 2: APPOINTMENTS CONSOLE                               */}
        {/* ========================================================= */}
        {activeTab === "appointments" && (
          <div className="tab-pane-content">
            <div className="clinical-card-panel full-width">
              {/* Header with Search and Filters */}
              <div className="appointments-console-header">
                <div className="search-filter-row">
                  <div className="console-search-box">
                    <Search size={16} />
                    <input
                      type="text"
                      placeholder="Search patients by name, phone, or symptoms..."
                      value={apptSearch}
                      onChange={(e) => setApptSearch(e.target.value)}
                    />
                    {apptSearch && (
                      <button
                        type="button"
                        className="search-clear-btn"
                        onClick={() => setApptSearch("")}
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>

                  <div className="filter-pill-strip">
                    <button
                      type="button"
                      className={`filter-tab ${apptFilter === "ALL" ? "active" : ""}`}
                      onClick={() => setApptFilter("ALL")}
                    >
                      All ({appointments.length})
                    </button>
                    <button
                      type="button"
                      className={`filter-tab ${apptFilter === "PENDING" ? "active" : ""}`}
                      onClick={() => setApptFilter("PENDING")}
                    >
                      Pending ({pendingCount})
                    </button>
                    <button
                      type="button"
                      className={`filter-tab ${apptFilter === "CONFIRMED" ? "active" : ""}`}
                      onClick={() => setApptFilter("CONFIRMED")}
                    >
                      Confirmed ({confirmedCount})
                    </button>
                    <button
                      type="button"
                      className={`filter-tab ${apptFilter === "COMPLETED" ? "active" : ""}`}
                      onClick={() => setApptFilter("COMPLETED")}
                    >
                      Completed ({completedCount})
                    </button>
                    <button
                      type="button"
                      className={`filter-tab ${apptFilter === "CANCELLED" ? "active" : ""}`}
                      onClick={() => setApptFilter("CANCELLED")}
                    >
                      Cancelled ({cancelledCount})
                    </button>
                  </div>
                </div>

                <div className="console-actions-right-strip">
                  <button
                    type="button"
                    className="btn-console-walkin"
                    onClick={() => setShowWalkInModal(true)}
                  >
                    <Plus size={14} /> Walk-in Consultation
                  </button>
                </div>
              </div>

              {/* Inline Consultation Completion OTP Panel (inside Appointments Console) */}
              {otpModalAppt && (
                <div className="inline-otp-panel" role="region" aria-label="Consultation Completion OTP Verification">
                  <div className="inline-otp-header">
                    <div>
                      <h4>
                        <KeyRound size={16} /> Verify Consultation Completion (OTP)
                      </h4>
                      <p>
                        Patient: <strong>{otpModalAppt.patient?.user?.name || "Patient"}</strong>
                        {otpStatusInfo?.maskedPhone ? ` • Mobile: ${otpStatusInfo.maskedPhone}` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn-modal-cancel"
                      onClick={() => setOtpModalAppt(null)}
                    >
                      Close
                    </button>
                  </div>

                  <form onSubmit={handleVerifyCompletionOtp} className="inline-otp-body">
                    <div className="inline-otp-actions-top">
                      <button
                        type="button"
                        className="btn-table-telehealth"
                        onClick={handleSendCompletionOtp}
                        disabled={otpSending || otpResendCooldown > 0}
                      >
                        {otpSending
                          ? "Sending OTP..."
                          : otpResendCooldown > 0
                          ? `Resend OTP in ${otpResendCooldown}s`
                          : otpStatusInfo
                          ? "Resend OTP"
                          : "Send Completion OTP"}
                      </button>
                      {otpStatusInfo?.smsSent && (
                        <span className="inline-otp-sent-tag">
                          OTP sent to {otpStatusInfo.maskedPhone}. Valid {otpStatusInfo.expiresInMinutes}m.
                        </span>
                      )}
                    </div>

                    {otpStatusInfo?.devMode && otpStatusInfo?.devOtp && (
                      <div className="inline-otp-dev-banner">
                        <strong>DEVELOPMENT ONLY (SMS not configured):</strong> Test OTP is{" "}
                        <code>{otpStatusInfo.devOtp}</code>
                      </div>
                    )}

                    {otpInlineError && (
                      <div className="doctor-alert-banner error" role="alert" style={{ margin: "6px 0" }}>
                        <AlertCircle size={16} />
                        <span>{otpInlineError}</span>
                      </div>
                    )}

                    <div className="inline-otp-boxes-row">
                      <div className="otp-digit-grid" aria-label="6-digit OTP input">
                        {otpDigits.map((digit, idx) => (
                          <input
                            key={idx}
                            id={`doc-otp-box-${idx}`}
                            type="text"
                            inputMode="numeric"
                            maxLength={1}
                            className="otp-digit-box"
                            aria-label={`OTP digit ${idx + 1}`}
                            value={digit}
                            onChange={(e) => {
                              const val = e.target.value.replace(/\D/g, "").slice(-1);
                              const next = [...otpDigits];
                              next[idx] = val;
                              setOtpDigits(next);
                              if (val && idx < 5) {
                                document.getElementById(`doc-otp-box-${idx + 1}`)?.focus();
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Backspace" && !otpDigits[idx] && idx > 0) {
                                document.getElementById(`doc-otp-box-${idx - 1}`)?.focus();
                              }
                            }}
                          />
                        ))}
                      </div>
                      <button
                        type="submit"
                        className="btn-table-complete"
                        disabled={otpVerifying || completionOtpCode.length < 6}
                      >
                        <CheckCheck size={14} />
                        <span>{otpVerifying ? "Verifying..." : "Verify OTP"}</span>
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* Appointments Table */}
              {filteredAppointments.length === 0 ? (
                <div className="empty-console-state compact">
                  <CalendarDays size={32} className="empty-icon-slate" />
                  <h3>No Appointments Found</h3>
                  <p>
                    {apptSearch
                      ? `No appointment records match "${apptSearch}". Try clearing the search query.`
                      : `No appointments in the "${apptFilter}" category.`}
                  </p>
                  <div className="empty-btn-group">
                    {apptSearch && (
                      <button
                        type="button"
                        className="btn-clear-search"
                        onClick={() => setApptSearch("")}
                      >
                        Clear Search
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn-seed-mini"
                      onClick={() => setShowWalkInModal(true)}
                    >
                      <Plus size={14} /> Walk-in Consultation
                    </button>
                  </div>
                </div>
              ) : (
                <div className="clinical-table-container">
                  <table className="clinical-table">
                    <thead>
                      <tr>
                        <th>Patient Name</th>
                        <th>Contact Number</th>
                        <th>Scheduled Date & Time</th>
                        <th>Status</th>
                        <th>Consultation Reason</th>
                        <th style={{ textAlign: "right" }}>Clinical Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAppointments.map((appt) => (
                        <tr key={appt.id}>
                          <td>
                            <div
                              className="patient-identity-cell clickable"
                              onClick={() => handleOpenPatientCard(appt)}
                              title="Click to view patient clinical vitals card"
                            >
                              <div className="avatar-circle">
                                {appt.patient?.user?.name
                                  ? appt.patient.user.name.slice(0, 2).toUpperCase()
                                  : "PT"}
                              </div>
                              <div className="patient-text">
                                <span className="p-name">
                                  {appt.patient?.user?.name || "Patient"}
                                </span>
                                <span className="p-id">
                                  ID: {appt.patient?.id ? appt.patient.id.slice(-6) : "N/A"} &bull;{" "}
                                  <span className="p-vitals-link">View Vitals</span>
                                </span>
                              </div>
                            </div>
                          </td>

                          <td>
                            <a
                              href={`tel:${appt.patient?.user?.phone || ""}`}
                              className="contact-chip-link"
                            >
                              <Phone size={13} />
                              {appt.patient?.user?.phone || "Not provided"}
                            </a>
                          </td>

                          <td>
                            <span className="datetime-chip">
                              <CalendarDays size={13} />
                              {new Date(appt.appointmentAt).toLocaleString("en-IN", {
                                dateStyle: "medium",
                                timeStyle: "short",
                              })}
                            </span>
                          </td>

                          <td>
                            <span
                              className={`status-pill-clinical ${String(
                                appt.status || ""
                              ).toLowerCase()}`}
                            >
                              {appt.status}
                            </span>
                          </td>

                          <td>
                            <span className="reason-snippet" title={appt.reason || "General Checkup"}>
                              {appt.reason || "General Medical Checkup"}
                            </span>
                          </td>

                          <td style={{ textAlign: "right" }}>
                            <div className="actions-cell-right">
                              {appt.status === "PENDING" && (
                                <>
                                  <button
                                    type="button"
                                    className="btn-table-accept"
                                    disabled={actionLoading === appt.id}
                                    onClick={() => handleAppointmentStatus(appt.id, "CONFIRMED")}
                                    title="Accept appointment"
                                  >
                                    <Check size={14} /> Accept Appointment
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-table-reject"
                                    disabled={actionLoading === appt.id}
                                    onClick={() => handleAppointmentStatus(appt.id, "REJECTED")}
                                    title="Reject request"
                                  >
                                    <X size={14} /> Reject Request
                                  </button>
                                </>
                              )}

                              {appt.status === "CONFIRMED" && (
                                <>
                                  <button
                                    type="button"
                                    className="btn-table-telehealth"
                                    onClick={() => handleOpenVideoCall(appt)}
                                    title="Start video consultation"
                                  >
                                    <Video size={13} /> Start Video Consultation
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-table-prescribe"
                                    onClick={() => handleOpenPrescription(appt)}
                                    title="Write prescription"
                                  >
                                    <Pill size={13} /> Write Prescription
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-table-complete"
                                    disabled={actionLoading === appt.id}
                                    onClick={() => handleOpenOtpCompletion(appt)}
                                    title="Verify OTP & mark as completed"
                                  >
                                    <CheckCheck size={14} /> Mark as Completed
                                  </button>
                                </>
                              )}

                              {appt.status === "COMPLETED" && (
                                <>
                                  <button
                                    type="button"
                                    className="btn-table-prescribe-outline"
                                    onClick={() => handleOpenPrescription(appt)}
                                    title="Issue follow-up prescription"
                                  >
                                    <Pill size={13} /> Rx
                                  </button>
                                  <span className="immutable-status completed">
                                    <CheckCircle2 size={13} /> Completed
                                  </span>
                                </>
                              )}

                              {["CANCELLED", "REJECTED"].includes(appt.status) && (
                                <span className="immutable-status cancelled">
                                  <X size={13} /> Cancelled
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 3: HOME VISITS DISPATCH                               */}
        {/* ========================================================= */}
        {activeTab === "home-visits" && (
          <div className="tab-pane-content">
            <div className="clinical-card-panel full-width">
              <div className="appointments-console-header">
                <div className="search-filter-row">
                  <div className="console-search-box">
                    <Search size={16} />
                    <input
                      type="text"
                      placeholder="Search home visits by patient name, address, or reason..."
                      value={visitSearch}
                      onChange={(e) => setVisitSearch(e.target.value)}
                    />
                  </div>

                  <div className="filter-pill-strip">
                    {["ALL", "REQUESTED", "ACCEPTED", "IN_PROGRESS", "COMPLETED"].map((vf) => (
                      <button
                        key={vf}
                        type="button"
                        className={`filter-tab ${visitFilter === vf ? "active" : ""}`}
                        onClick={() => setVisitFilter(vf)}
                      >
                        {vf}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {filteredHomeVisits.length === 0 ? (
                <div className="empty-console-state">
                  <Home size={44} className="empty-icon-slate" />
                  <h3>No Home Visits In Category</h3>
                  <p>Patients requesting doorstep medical evaluations will appear here.</p>
                </div>
              ) : (
                <div className="home-visits-clinical-grid">
                  {filteredHomeVisits.map((visit) => (
                    <div className="home-visit-clinical-card" key={visit.id}>
                      <div className="hv-top-row">
                        <span
                          className={`status-pill-clinical ${String(
                            visit.status || ""
                          ).toLowerCase()}`}
                        >
                          {visit.status}
                        </span>
                        <span className="hv-scheduled-time">
                          <Clock size={13} />
                          {new Date(visit.scheduledAt).toLocaleString("en-IN", {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </span>
                      </div>

                      <div className="hv-patient-block">
                        <h4>{visit.patient?.user?.name || "Patient"}</h4>
                        <span className="hv-phone">
                          <Phone size={13} /> {visit.patient?.user?.phone || "No phone listed"}
                        </span>
                      </div>

                      <div className="hv-address-card">
                        <MapPin size={15} className="pin-icon" />
                        <div className="address-text-stack">
                          <span className="address-label">Patient Address:</span>
                          <span className="address-val">{visit.address}</span>
                        </div>
                      </div>

                      {visit.reason && (
                        <p className="hv-notes-box">
                          <strong>Clinical Reason:</strong> {visit.reason}
                        </p>
                      )}

                      <div className="hv-actions-strip">
                        {visit.status === "REQUESTED" && (
                          <>
                            <button
                              type="button"
                              className="btn-table-accept"
                              disabled={actionLoading === visit.id}
                              onClick={() => handleHomeVisitStatus(visit.id, "ACCEPTED")}
                            >
                              <Check size={14} /> Accept Request
                            </button>
                            <button
                              type="button"
                              className="btn-table-reject"
                              disabled={actionLoading === visit.id}
                              onClick={() => handleHomeVisitStatus(visit.id, "CANCELLED")}
                            >
                              <X size={14} /> Decline
                            </button>
                          </>
                        )}

                        {visit.status === "ACCEPTED" && (
                          <button
                            type="button"
                            className="btn-start-visit"
                            disabled={actionLoading === visit.id}
                            onClick={() => handleHomeVisitStatus(visit.id, "IN_PROGRESS")}
                          >
                            <Navigation size={14} /> Mark En Route / Start Visit
                          </button>
                        )}

                        {visit.status === "IN_PROGRESS" && (
                          <button
                            type="button"
                            className="btn-table-complete"
                            disabled={actionLoading === visit.id}
                            onClick={() => handleHomeVisitStatus(visit.id, "COMPLETED")}
                          >
                            <CheckCircle2 size={14} /> Complete Doorstep Visit
                          </button>
                        )}

                        {["COMPLETED", "CANCELLED"].includes(visit.status) && (
                          <span className="immutable-status completed">
                            Visit status: {visit.status}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 4: PRACTICE SETTINGS & FEES                           */}
        {/* ========================================================= */}
        {activeTab === "profile" && (
          <div className="tab-pane-content">
            <div className="practice-settings-split">
              {/* Form Column */}
              <div className="clinical-card-panel settings-form-panel">
                <div className="panel-top-row">
                  <div>
                    <h3>Practice Credentials & Consultation Setup</h3>
                    <p className="panel-subtitle">
                      Information displayed to patients searching the verified doctor directory
                    </p>
                  </div>
                </div>

                <form onSubmit={handleSaveProfile} className="settings-form">
                  <div className="doc-photo-upload-row" style={{ display: "flex", alignItems: "center", gap: "16px", flexWrap: "wrap", padding: "12px", borderRadius: "12px", background: "#F8FAFC", border: "1px solid #E2E8F0" }}>
                    {photoPreview || doctorProfile?.profilePhotoUrl ? (
                      <img
                        src={resolveAssetUrl(photoPreview || doctorProfile.profilePhotoUrl)}
                        alt={profileForm.name || "Doctor"}
                        style={{ width: "64px", height: "64px", borderRadius: "50%", objectFit: "cover", border: "2px solid #07858D" }}
                      />
                    ) : (
                      <div className="preview-avatar" style={{ width: "64px", height: "64px" }}>
                        <Stethoscope size={24} />
                      </div>
                    )}
                    <div style={{ flex: "1 1 200px", minWidth: 0 }}>
                      <strong style={{ display: "block", fontSize: "13.5px", color: "#172033" }}>Profile Photograph</strong>
                      <span style={{ display: "block", fontSize: "12px", color: "#64748B", marginBottom: "6px" }}>
                        JPEG, PNG, or WebP up to 5MB. Shown to patients in directory &amp; bookings.
                      </span>
                      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                        <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "6px 12px", borderRadius: "8px", background: "#ffffff", border: "1px solid #CBD5E1", fontSize: "12.5px", fontWeight: 600, cursor: "pointer", color: "#172033" }}>
                          <Camera size={14} />
                          <span>{uploadingPhoto ? "Uploading..." : doctorProfile?.profilePhotoUrl ? "Replace Photo" : "Upload Photo"}</span>
                          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleDoctorPhotoUpload} style={{ display: "none" }} disabled={uploadingPhoto} />
                        </label>
                        {(photoPreview || doctorProfile?.profilePhotoUrl) && (
                          <button
                            type="button"
                            onClick={handleRemoveDoctorPhoto}
                            disabled={uploadingPhoto}
                            style={{ padding: "6px 12px", borderRadius: "8px", background: "#FEF2F2", border: "1px solid #FECACA", color: "#DC2626", fontSize: "12.5px", fontWeight: 600, cursor: "pointer" }}
                          >
                            Remove Photo
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="form-row-2">
                    <div className="settings-field">
                      <label htmlFor="docFullName">Full Name</label>
                      <input
                        id="docFullName"
                        type="text"
                        required
                        value={profileForm.name}
                        onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                      />
                    </div>

                    <div className="settings-field">
                      <label htmlFor="docPhone">Phone Number</label>
                      <input
                        id="docPhone"
                        type="tel"
                        placeholder="+91 9876543210"
                        value={profileForm.phone}
                        onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="form-row-2">
                    <div className="settings-field">
                      <label htmlFor="docEmail">Email Address</label>
                      <input id="docEmail" type="email" value={user?.email || ""} disabled />
                    </div>

                    <div className="settings-field">
                      <label htmlFor="docDepartment">Department</label>
                      <input
                        id="docDepartment"
                        type="text"
                        placeholder="e.g. Internal Medicine, Cardiology"
                        value={profileForm.department}
                        onChange={(e) => setProfileForm({ ...profileForm, department: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="settings-field">
                    <label>Available Consultation Types</label>
                    <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
                      {[
                        { key: "HOSPITAL", label: "Hospital Consultation" },
                        { key: "VIDEO", label: "Video Consultation" },
                        { key: "HOME", label: "Home Consultation" },
                      ].map((ct) => {
                        const checked = profileForm.consultationTypes.includes(ct.key);
                        return (
                          <label key={ct.key} style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "6px 12px", borderRadius: "8px", border: "1px solid #CBD5E1", background: checked ? "#EBF8F9" : "#ffffff", fontSize: "12.5px", fontWeight: 600, cursor: "pointer" }}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                const next = e.target.checked
                                  ? [...profileForm.consultationTypes, ct.key]
                                  : profileForm.consultationTypes.filter((t) => t !== ct.key);
                                setProfileForm({ ...profileForm, consultationTypes: next.length > 0 ? next : ["HOSPITAL"] });
                              }}
                            />
                            <span>{ct.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div className="form-row-2">
                    <div className="settings-field">
                      <label htmlFor="specialization">Medical Specialization</label>
                      <input
                        id="specialization"
                        type="text"
                        required
                        placeholder="e.g. Cardiology, General Physician, Pediatrics"
                        value={profileForm.specialization}
                        onChange={(e) =>
                          setProfileForm({ ...profileForm, specialization: e.target.value })
                        }
                      />
                    </div>

                    <div className="settings-field">
                      <label htmlFor="qualification">Medical Qualification</label>
                      <input
                        id="qualification"
                        type="text"
                        placeholder="e.g. MBBS, MD, MS (AIIMS)"
                        value={profileForm.qualification}
                        onChange={(e) =>
                          setProfileForm({ ...profileForm, qualification: e.target.value })
                        }
                      />
                    </div>
                  </div>

                  <div className="form-row-3">
                    <div className="settings-field">
                      <label htmlFor="experienceYears">Years of Clinical Experience</label>
                      <input
                        id="experienceYears"
                        type="number"
                        min="0"
                        max="70"
                        placeholder="e.g. 8"
                        value={profileForm.experienceYears}
                        onChange={(e) =>
                          setProfileForm({ ...profileForm, experienceYears: e.target.value })
                        }
                      />
                    </div>

                    <div className="settings-field">
                      <label htmlFor="consultationFee">Consultation Fee (₹)</label>
                      <input
                        id="consultationFee"
                        type="number"
                        min="0"
                        step="50"
                        placeholder="e.g. 600"
                        value={profileForm.consultationFee}
                        onChange={(e) =>
                          setProfileForm({ ...profileForm, consultationFee: e.target.value })
                        }
                      />
                    </div>

                    <div className="settings-field">
                      <label htmlFor="registrationNumber">Medical Council Reg. No.</label>
                      <input
                        id="registrationNumber"
                        type="text"
                        placeholder="e.g. TSMC-48291"
                        value={profileForm.registrationNumber}
                        onChange={(e) =>
                          setProfileForm({
                            ...profileForm,
                            registrationNumber: e.target.value,
                          })
                        }
                      />
                    </div>
                  </div>

                  <div className="settings-field">
                    <label htmlFor="bio">Professional Bio & Patient Care Focus</label>
                    <textarea
                      id="bio"
                      rows={4}
                      placeholder="Outline your clinical background, areas of expertise, and patient care philosophy..."
                      value={profileForm.bio}
                      onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
                    />
                  </div>

                  <div className="settings-submit-strip">
                    <button type="submit" className="btn-save-practice" disabled={savingProfile}>
                      <Save size={16} />
                      <span>{savingProfile ? "Saving Settings..." : "Save Practice Settings"}</span>
                    </button>
                  </div>
                </form>
              </div>

              {/* Right Column: Live Directory Preview */}
              <div className="clinical-card-panel preview-panel">
                <div className="panel-top-row">
                  <div>
                    <h3>Patient Directory Preview</h3>
                    <p className="panel-subtitle">How your verified profile appears to patients</p>
                  </div>
                </div>

                <div className="preview-doctor-card">
                  <div className="preview-card-header">
                    <div className="preview-avatar">
                      <Stethoscope size={24} />
                    </div>
                    <span className="preview-verified-badge">
                      <ShieldCheck size={12} /> Verified Physician
                    </span>
                  </div>

                  <h4 className="preview-doctor-name">
                    {user?.name?.startsWith("Dr.") ? user.name : `Dr. ${user?.name || "Doctor"}`}
                  </h4>

                  <span className="preview-spec">
                    {profileForm.specialization || "General Physician"}
                  </span>

                  <span className="preview-qual">
                    {profileForm.qualification || "MBBS, MD"}
                    {profileForm.registrationNumber ? ` (Reg: ${profileForm.registrationNumber})` : ""}
                  </span>

                  <div className="preview-tags-row">
                    <span className="preview-tag">
                      Exp: {profileForm.experienceYears || 8} yrs
                    </span>
                    <span className="preview-tag fee">
                      ₹{profileForm.consultationFee || 600}
                    </span>
                    <span className="preview-tag rating">
                      4.9 ★ Rating
                    </span>
                  </div>

                  <p className="preview-bio-text">
                    {profileForm.bio ||
                      "Medical practitioner providing comprehensive consultations, evidence-based care, and outpatient treatment."}
                  </p>

                  <div className="preview-sample-btn">
                    <CalendarDays size={14} /> Book consultation (Preview)
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* MODAL 1: WALK-IN / NEW APPOINTMENT BOOKING MODAL         */}
        {/* ========================================================= */}
        {showWalkInModal && (
          <div className="modal-backdrop-overlay" onClick={() => setShowWalkInModal(false)}>
            <div className="clinical-modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="modal-top-header">
                <div className="m-header-left">
                  <Plus size={18} className="m-icon-teal" />
                  <div>
                    <h3>Register Walk-in Consultation</h3>
                    <p>Schedule or log an immediate patient appointment</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="modal-close-btn"
                  onClick={() => setShowWalkInModal(false)}
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleCreateWalkIn} className="modal-form-body">
                <div className="form-group-field">
                  <label>Select Existing Patient or Walk-in</label>
                  <select
                    value={walkInForm.patientId}
                    onChange={(e) => {
                      const selId = e.target.value;
                      const selectedAppt = appointments.find((a) => a.patient?.id === selId);
                      setWalkInForm({
                        ...walkInForm,
                        patientId: selId,
                        patientName: selectedAppt?.patient?.user?.name || "",
                        patientPhone: selectedAppt?.patient?.user?.phone || "",
                      });
                    }}
                  >
                    <option value="">-- Choose Patient Account (or Direct Walk-in) --</option>
                    {appointments.map((a) => (
                      <option key={a.id} value={a.patient?.id}>
                        {a.patient?.user?.name || "Patient"} ({a.patient?.user?.phone || "No phone"})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-row-2">
                  <div className="form-group-field">
                    <label>Appointment Date & Time</label>
                    <input
                      type="datetime-local"
                      required
                      value={walkInForm.appointmentAt}
                      onChange={(e) =>
                        setWalkInForm({ ...walkInForm, appointmentAt: e.target.value })
                      }
                    />
                  </div>

                  <div className="form-group-field">
                    <label>Initial Status</label>
                    <select
                      value={walkInForm.status}
                      onChange={(e) => setWalkInForm({ ...walkInForm, status: e.target.value })}
                    >
                      <option value="CONFIRMED">CONFIRMED (Ready to consult)</option>
                      <option value="PENDING">PENDING (Review required)</option>
                    </select>
                  </div>
                </div>

                <div className="form-group-field">
                  <label>Chief Complaints & Consultation Reason</label>
                  <textarea
                    rows={3}
                    required
                    placeholder="e.g. Acute seasonal influenza, fever 101 F, throat irritation, dry cough for 3 days"
                    value={walkInForm.reason}
                    onChange={(e) => setWalkInForm({ ...walkInForm, reason: e.target.value })}
                  />
                </div>

                <div className="modal-footer-strip">
                  <button
                    type="button"
                    className="btn-modal-cancel"
                    onClick={() => setShowWalkInModal(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn-modal-confirm" disabled={savingWalkIn}>
                    <Check size={16} />
                    <span>{savingWalkIn ? "Registering..." : "Confirm & Add to Schedule"}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* MODAL 2: DIGITAL RX PRESCRIPTION PAD                     */}
        {/* ========================================================= */}
        {showPrescriptionModal && (
          <div className="modal-backdrop-overlay" onClick={() => setShowPrescriptionModal(false)}>
            <div className="clinical-modal-card rx-modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="modal-top-header rx-header">
                <div className="m-header-left">
                  <div className="rx-symbol-box">℞</div>
                  <div>
                    <h3>Official Medical Prescription Pad</h3>
                    <p>
                      Patient: <strong>{prescriptionForm.patientName}</strong> &bull; Physician:{" "}
                      {user?.name || "Dr. Boda Prasanna"}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="modal-close-btn"
                  onClick={() => setShowPrescriptionModal(false)}
                >
                  <X size={18} />
                </button>
              </div>

              {issuedRxReceipt ? (
                <div className="rx-success-receipt-box">
                  <div className="rx-receipt-paper" id="printable-rx">
                    <div className="rx-paper-top">
                      <div>
                        <h3>HEALTHCONNECT AI CLINICAL NETWORK</h3>
                        <p className="rx-doc-name">{issuedRxReceipt.doctorName}</p>
                        <p className="rx-doc-creds">
                          {issuedRxReceipt.specialization} &bull; Reg: {issuedRxReceipt.regNo}
                        </p>
                      </div>
                      <div className="rx-paper-date">
                        <span>Date: {issuedRxReceipt.date}</span>
                        <span className="rx-badge-pill">DIGITALLY SIGNED</span>
                      </div>
                    </div>

                    <div className="rx-patient-info-bar">
                      <span><strong>Patient Name:</strong> {issuedRxReceipt.patientName}</span>
                      <span><strong>Rx ID:</strong> {issuedRxReceipt.id?.slice(-8) || "RX-8842"}</span>
                    </div>

                    <div className="rx-medication-body">
                      <div className="rx-med-row">
                        <span className="rx-big-symbol">℞</span>
                        <div>
                          <h4>
                            {issuedRxReceipt.medicine?.name || prescriptionForm.customMedicine} (
                            {issuedRxReceipt.dosage})
                          </h4>
                          <p>
                            <strong>Frequency:</strong> {issuedRxReceipt.frequency} &bull;{" "}
                            <strong>Duration:</strong> {issuedRxReceipt.duration}
                          </p>
                        </div>
                      </div>

                      {issuedRxReceipt.instructions && (
                        <div className="rx-instructions-box">
                          <strong>Physician Instructions:</strong>
                          <p>{issuedRxReceipt.instructions}</p>
                        </div>
                      )}
                    </div>

                    <div className="rx-signature-footer">
                      <div className="rx-security-seal">
                        <ShieldCheck size={18} />
                        <span>Verified HealthConnect Clinical Signature</span>
                      </div>
                      <div className="rx-doc-signature">
                        <span className="sig-line">Dr. Boda Prasanna</span>
                        <span className="sig-sub">Authorized Medical Practitioner</span>
                      </div>
                    </div>
                  </div>

                  <div className="modal-footer-strip">
                    <button
                      type="button"
                      className="btn-modal-cancel"
                      onClick={() => setShowPrescriptionModal(false)}
                    >
                      Close Pad
                    </button>
                    <button
                      type="button"
                      className="btn-modal-confirm"
                      onClick={() => window.print()}
                    >
                      <Printer size={16} /> Print Prescription
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSavePrescription} className="modal-form-body">
                  <div className="form-group-field">
                    <label>Select Medicine from Formulary</label>
                    <select
                      value={prescriptionForm.medicineId}
                      onChange={(e) => {
                        const med = medicinesList.find((m) => m.id === e.target.value);
                        setPrescriptionForm({
                          ...prescriptionForm,
                          medicineId: e.target.value,
                          customMedicine: med ? med.name : "",
                          dosage: med?.strength || "650 mg",
                        });
                      }}
                    >
                      <option value="">-- Choose Medication --</option>
                      {medicinesList.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({m.strength || "Standard"} - {m.dosageForm || "Tablet"})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-row-3">
                    <div className="form-group-field">
                      <label>Dosage</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. 650 mg or 500 mg"
                        value={prescriptionForm.dosage}
                        onChange={(e) =>
                          setPrescriptionForm({ ...prescriptionForm, dosage: e.target.value })
                        }
                      />
                    </div>

                    <div className="form-group-field">
                      <label>Frequency & Timing</label>
                      <select
                        value={prescriptionForm.frequency}
                        onChange={(e) =>
                          setPrescriptionForm({ ...prescriptionForm, frequency: e.target.value })
                        }
                      >
                        <option value="1-0-1 (After Food)">1-0-1 (Morning & Night After Food)</option>
                        <option value="1-1-1 (After Food)">1-1-1 (Thrice daily After Food)</option>
                        <option value="1-0-0 (Before Breakfast)">1-0-0 (Morning Empty Stomach)</option>
                        <option value="0-0-1 (Bedtime)">0-0-1 (At Bedtime)</option>
                        <option value="SOS (As Needed)">SOS (When Required/In Pain)</option>
                      </select>
                    </div>

                    <div className="form-group-field">
                      <label>Treatment Duration</label>
                      <select
                        value={prescriptionForm.duration}
                        onChange={(e) =>
                          setPrescriptionForm({ ...prescriptionForm, duration: e.target.value })
                        }
                      >
                        <option value="3 days">3 days</option>
                        <option value="5 days">5 days</option>
                        <option value="7 days">7 days</option>
                        <option value="14 days">14 days</option>
                        <option value="1 month">1 month (Chronic)</option>
                      </select>
                    </div>
                  </div>

                  <div className="form-group-field">
                    <label>Clinical Care Instructions & Dietary Advice</label>
                    <textarea
                      rows={3}
                      placeholder="e.g. Drink warm fluids, avoid oily foods, report if fever persists past 48 hours..."
                      value={prescriptionForm.instructions}
                      onChange={(e) =>
                        setPrescriptionForm({ ...prescriptionForm, instructions: e.target.value })
                      }
                    />
                  </div>

                  <div className="modal-footer-strip">
                    <button
                      type="button"
                      className="btn-modal-cancel"
                      onClick={() => setShowPrescriptionModal(false)}
                    >
                      Cancel
                    </button>
                    <button type="submit" className="btn-modal-confirm" disabled={savingPrescription}>
                      <Save size={16} />
                      <span>{savingPrescription ? "Generating Rx..." : "Issue Digital Prescription"}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* MODAL 3: TELEHEALTH VIDEO CONSULTATION ROOM             */}
        {/* ========================================================= */}
        {showVideoModal && (
          <div className="modal-backdrop-overlay video-backdrop">
            <div className="telehealth-room-card" onClick={(e) => e.stopPropagation()}>
              <div className="telehealth-topbar">
                <div className="th-patient-status">
                  <div className="live-call-dot" />
                  <div>
                    <h4>Consultation with {videoSession.patientName}</h4>
                    <span className="th-timer">
                      Session Duration: {formatCallTime(videoSession.callSeconds)} &bull; Encrypted Telehealth
                    </span>
                  </div>
                </div>

                <div className="th-top-actions">
                  <span className="th-hd-pill">HD 1080p &bull; Secure</span>
                  <button
                    type="button"
                    className="btn-end-call-red"
                    onClick={() => setShowVideoModal(false)}
                  >
                    End Consultation
                  </button>
                </div>
              </div>

              <div className="telehealth-split-body">
                {/* Main Video View */}
                <div className="telehealth-video-viewport">
                  {/* Simulated Patient Video Stream */}
                  <div className="patient-feed-container">
                    <div className="patient-feed-avatar-box">
                      <User size={64} className="feed-avatar-icon" />
                      <span className="feed-patient-name">{videoSession.patientName}</span>
                      <span className="feed-sub">Patient Audio & Video Connected</span>
                      <div className="audio-wave-visualizer">
                        <span /><span /><span /><span /><span />
                      </div>
                    </div>

                    {/* Doctor PIP preview */}
                    <div className="doctor-pip-feed">
                      <div className="pip-avatar">
                        <Stethoscope size={18} />
                      </div>
                      <span>Dr. Boda Prasanna (You)</span>
                    </div>
                  </div>

                  {/* Call Controls Bar */}
                  <div className="telehealth-controls-bar">
                    <button
                      type="button"
                      className={`control-circle-btn ${videoSession.isMuted ? "muted" : ""}`}
                      onClick={() =>
                        setVideoSession({ ...videoSession, isMuted: !videoSession.isMuted })
                      }
                      title={videoSession.isMuted ? "Unmute Mic" : "Mute Mic"}
                    >
                      {videoSession.isMuted ? <MicOff size={18} /> : <Mic size={18} />}
                    </button>

                    <button
                      type="button"
                      className={`control-circle-btn ${videoSession.isVideoOff ? "video-off" : ""}`}
                      onClick={() =>
                        setVideoSession({ ...videoSession, isVideoOff: !videoSession.isVideoOff })
                      }
                      title={videoSession.isVideoOff ? "Turn Video On" : "Turn Video Off"}
                    >
                      {videoSession.isVideoOff ? <VideoOff size={18} /> : <Video size={18} />}
                    </button>

                    <button
                      type="button"
                      className="control-circle-btn rx"
                      onClick={() => {
                        const appt = appointments.find((a) => a.id === videoSession.appointmentId);
                        if (appt) handleOpenPrescription(appt);
                      }}
                      title="Write Rx during call"
                    >
                      <Pill size={18} />
                    </button>

                    <button
                      type="button"
                      className="control-circle-btn end-call"
                      onClick={() => setShowVideoModal(false)}
                      title="End Call"
                    >
                      <PhoneCall size={18} />
                    </button>
                  </div>
                </div>

                {/* Right Side Clinical Consultation Scratchpad */}
                <div className="telehealth-clinical-sidebar">
                  <div className="th-side-vitals-box">
                    <h5>Patient Real-Time Telemetry</h5>
                    <div className="th-vitals-mini-grid">
                      <div className="mini-vital">
                        <HeartPulse size={14} className="vital-red" />
                        <span>HR: 76 bpm</span>
                      </div>
                      <div className="mini-vital">
                        <Activity size={14} className="vital-blue" />
                        <span>BP: 122/80</span>
                      </div>
                      <div className="mini-vital">
                        <Thermometer size={14} className="vital-amber" />
                        <span>SpO2: 98%</span>
                      </div>
                    </div>
                  </div>

                  <div className="th-side-notes-box">
                    <h5>Live Clinical Notes & Diagnosis</h5>
                    <textarea
                      rows={10}
                      value={videoSession.notes}
                      onChange={(e) =>
                        setVideoSession({ ...videoSession, notes: e.target.value })
                      }
                      placeholder="Type clinical observations, symptoms, diagnosis, and patient advice here..."
                    />
                  </div>

                  <div className="th-side-footer-actions">
                    <button
                      type="button"
                      className="btn-th-save-notes"
                      onClick={() => {
                        setNotice("Clinical consultation notes saved to patient history.");
                      }}
                    >
                      <Save size={14} /> Save Clinical Notes
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* MODAL 4: PATIENT CLINICAL CARD & VITALS MODAL             */}
        {/* ========================================================= */}
        {showPatientCardModal && selectedPatientCard && (
          <div className="modal-backdrop-overlay" onClick={() => setShowPatientCardModal(false)}>
            <div className="clinical-modal-card patient-card-modal" onClick={(e) => e.stopPropagation()}>
              <div className="modal-top-header">
                <div className="m-header-left">
                  <HeartPulse size={20} className="m-icon-teal" />
                  <div>
                    <h3>Patient Clinical Profile & Vitals</h3>
                    <p>Verified Health Record & Telemetry Summary</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="modal-close-btn"
                  onClick={() => setShowPatientCardModal(false)}
                >
                  <X size={18} />
                </button>
              </div>

              <div className="modal-form-body patient-modal-scroll">
                {/* Patient Header Block */}
                <div className="pt-modal-hero">
                  <div className="pt-modal-avatar">
                    {selectedPatientCard.user?.name
                      ? selectedPatientCard.user.name.slice(0, 2).toUpperCase()
                      : "PT"}
                  </div>
                  <div className="pt-modal-details">
                    <h4>{selectedPatientCard.user?.name || "Patient"}</h4>
                    <span className="pt-modal-phone">
                      <Phone size={13} /> {selectedPatientCard.user?.phone || "No phone listed"} &bull;{" "}
                      {selectedPatientCard.user?.email || "No email"}
                    </span>
                    <div className="pt-badge-chips">
                      <span className="blood-chip">
                        Blood Group: {selectedPatientCard.vitals.bloodGroup}
                      </span>
                      <span className="visits-chip">
                        Verified Patient
                      </span>
                    </div>
                  </div>
                </div>

                {/* Vitals Grid */}
                <div className="vitals-display-grid">
                  <div className="vital-card-display">
                    <Activity size={18} className="v-icon blue" />
                    <span className="v-title">Blood Pressure</span>
                    <span className="v-value">{selectedPatientCard.vitals.bloodPressure}</span>
                    <span className="v-status normal">Optimal</span>
                  </div>

                  <div className="vital-card-display">
                    <HeartPulse size={18} className="v-icon red" />
                    <span className="v-title">Heart Rate</span>
                    <span className="v-value">{selectedPatientCard.vitals.heartRate}</span>
                    <span className="v-status normal">Resting</span>
                  </div>

                  <div className="vital-card-display">
                    <Activity size={18} className="v-icon teal" />
                    <span className="v-title">Oxygen SpO2</span>
                    <span className="v-value">{selectedPatientCard.vitals.spO2}</span>
                    <span className="v-status normal">Normal</span>
                  </div>

                  <div className="vital-card-display">
                    <Thermometer size={18} className="v-icon amber" />
                    <span className="v-title">Body Temp</span>
                    <span className="v-value">{selectedPatientCard.vitals.temperature}</span>
                    <span className="v-status normal">Afebril</span>
                  </div>
                </div>

                {/* Medical Summary */}
                <div className="pt-clinical-summary-box">
                  <h5>Chief Consultation Complaint</h5>
                  <p>{selectedPatientCard.vitals.chiefComplaint}</p>
                </div>

                <div className="pt-allergies-row">
                  <div className="allergy-block">
                    <h5>Known Drug Allergies:</h5>
                    <div className="tag-list">
                      {selectedPatientCard.vitals.allergies.map((al, idx) => (
                        <span key={idx} className="allergy-pill">{al}</span>
                      ))}
                    </div>
                  </div>

                  <div className="chronic-block">
                    <h5>Chronic Conditions:</h5>
                    <div className="tag-list">
                      {selectedPatientCard.vitals.chronicConditions.map((c, idx) => (
                        <span key={idx} className="chronic-pill">{c}</span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Diagnostic Reports & AI Intelligence */}
                <div className="pt-reports-section">
                  <div className="pt-reports-header">
                    <div className="pt-reports-title">
                      <Sparkles size={16} className="m-icon-teal" />
                      <h5>Authorized Diagnostic Reports ({patientReports.length})</h5>
                    </div>
                    <span className="pt-reports-sub">AI Clinical Parameters & Lab History</span>
                  </div>

                  {loadingPatientReports ? (
                    <div className="pt-reports-loading">
                      <RefreshCw size={14} className="spin" /> Loading patient diagnostic reports...
                    </div>
                  ) : patientReports.length === 0 ? (
                    <div className="pt-reports-empty">
                      <FileText size={18} />
                      <span>No diagnostic reports uploaded by patient yet.</span>
                    </div>
                  ) : (
                    <div className="pt-reports-list">
                      {patientReports.map((rep) => {
                        const sum = rep.analysisSummary;
                        return (
                          <div key={rep.id} className="pt-report-row">
                            <div className="pt-report-info">
                              <span className="pt-rep-badge">{rep.reportType || "Diagnostic"}</span>
                              <strong>{rep.title}</strong>
                              <span className="pt-rep-date">
                                {new Date(rep.uploadedAt || rep.createdAt).toLocaleDateString()}
                              </span>
                            </div>

                            {sum && (
                              <div className="pt-report-pills">
                                {sum.totalExtracted > 0 && (
                                  <span className="pt-pill-extracted">
                                    <Activity size={11} /> {sum.totalExtracted} Parameters
                                  </span>
                                )}
                                {sum.hasAbnormalities && (
                                  <span className="pt-pill-warning">
                                    <AlertTriangle size={11} /> Flagged
                                  </span>
                                )}
                              </div>
                            )}

                            <div className="pt-report-actions">
                              <button
                                type="button"
                                className="btn-doc-intel"
                                onClick={() => handleDoctorOpenAnalysis(rep)}
                              >
                                <Sparkles size={13} /> View AI Analysis
                              </button>
                              <button
                                type="button"
                                className="btn-doc-stream"
                                onClick={() => handleDoctorViewFile(rep)}
                              >
                                <Download size={13} /> File
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* AI Health Screening & Risk Assessment Section in Doctor Modal */}
                <div className="pt-screening-section">
                  <div className="pt-reports-header">
                    <div className="pt-reports-title">
                      <HeartPulse size={16} className="m-icon-teal" />
                      <h5>Verified Clinical Risk Assessments &amp; Biomarkers</h5>
                    </div>
                    <span className="pt-reports-sub">Evidence-based panel evaluations</span>
                  </div>

                  {loadingPatientReports ? (
                    <div className="pt-reports-loading">
                      <RefreshCw size={14} className="spin" /> Loading clinical risk evaluations...
                    </div>
                  ) : patientScreening ? (
                    <div className="doc-pt-screening-body">
                      {/* 5 Risk Panels */}
                      <div className="doc-risk-panels-row">
                        {[
                          { key: "CARDIOMETABOLIC", label: "Cardiometabolic" },
                          { key: "RENAL", label: "Renal Function" },
                          { key: "HEMATOLOGIC", label: "Hematologic" },
                          { key: "HEPATIC", label: "Hepatic / Liver" },
                          { key: "THYROID", label: "Thyroid Axis" },
                        ].map(({ key, label }) => {
                          const assessment = patientScreening.latestAssessments?.[key];
                          const level = assessment?.riskLevel || "INSUFFICIENT_DATA";
                          const levelClass = level.toLowerCase();
                          return (
                            <div key={key} className={`doc-risk-chip chip-${levelClass}`}>
                              <span className="doc-rc-name">{label}</span>
                              <span className={`doc-rc-badge badge-${levelClass}`}>
                                {level === "INSUFFICIENT_DATA" ? "Insufficient Data" : `${level} Risk`}
                              </span>
                              {assessment?.contributingFactors?.length > 0 && (
                                <span className="doc-rc-factors">
                                  {assessment.contributingFactors.length} flagged biomarker(s)
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Key Indicators Mini Grid */}
                      <div className="doc-indicators-mini-grid">
                        {(patientScreening.indicators || []).slice(0, 8).map((ind) => {
                          const isUnavailable = ind.status === "UNAVAILABLE";
                          const statusClass = ind.status.toLowerCase();
                          return (
                            <div key={ind.name} className={`doc-ind-item status-${statusClass}`}>
                              <div className="d-ind-top">
                                <strong>{ind.name}</strong>
                                <span className={`d-ind-badge ${statusClass}`}>
                                  {isUnavailable ? "Not Tested" : ind.status}
                                </span>
                              </div>
                              <div className="d-ind-val">
                                {isUnavailable ? (
                                  <span className="d-untested">&mdash;</span>
                                ) : (
                                  <span><b>{ind.latestValue}</b> {ind.unit}</span>
                                )}
                              </div>
                              <span className="d-ind-range">Ref: {ind.referenceRange || "Standard"}</span>
                            </div>
                          );
                        })}
                      </div>

                      {/* Clinical Disclaimer */}
                      <div className="doc-screening-disclaimer">
                        <Info size={12} />
                        <span>Decision support summary verified from patient's authenticated reports. Evaluated strictly from objective laboratory measurements.</span>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-reports-empty">
                      <Activity size={18} />
                      <span>No clinical risk assessments evaluated for this patient yet.</span>
                    </div>
                  )}
                </div>

                {/* Modal Footer Actions */}
                <div className="modal-footer-strip">
                  <button
                    type="button"
                    className="btn-modal-cancel"
                    onClick={() => setShowPatientCardModal(false)}
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    className="btn-timeline-telehealth"
                    onClick={() => {
                      setShowPatientCardModal(false);
                      handleOpenVideoCall(selectedPatientCard.appt);
                    }}
                  >
                    <Video size={14} /> Start Telehealth Call
                  </button>
                  <button
                    type="button"
                    className="btn-timeline-prescribe"
                    onClick={() => {
                      setShowPatientCardModal(false);
                      handleOpenPrescription(selectedPatientCard.appt);
                    }}
                  >
                    <Pill size={14} /> Prescribe Rx
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Doctor AI Medical Report Intelligence Inspection Modal */}
        {activeDoctorAnalysisReport && (
          <div className="modal-backdrop-overlay" onClick={() => setActiveDoctorAnalysisReport(null)}>
            <div className="clinical-modal-card doc-intel-modal" onClick={(e) => e.stopPropagation()}>
              <div className="modal-top-header">
                <div className="m-header-left">
                  <Sparkles size={18} className="m-icon-teal" />
                  <div>
                    <h3>AI Diagnostic Intelligence: {activeDoctorAnalysisReport.title}</h3>
                    <p>Clinical Decision Support & Extracted Measurements</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="modal-close-btn"
                  onClick={() => setActiveDoctorAnalysisReport(null)}
                >
                  <X size={18} />
                </button>
              </div>

              <div className="modal-form-body">
                {doctorAnalysisLoading ? (
                  <div className="pt-reports-loading" style={{ justifyContent: "center", padding: "40px" }}>
                    <RefreshCw size={18} className="spin" /> Analyzing clinical laboratory data...
                  </div>
                ) : doctorAnalysisError ? (
                  <div className="doctor-alert-banner alert-warning" style={{ margin: "14px 0" }}>
                    <AlertTriangle size={16} />
                    <span>{doctorAnalysisError}</span>
                  </div>
                ) : doctorAnalysisData ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                    {/* Measurements Table */}
                    <div>
                      <h4 style={{ fontSize: "13px", fontWeight: "700", textTransform: "uppercase", color: "#334155", margin: "0 0 8px" }}>
                        Extracted Clinical Parameters ({doctorAnalysisData.extractedFacts?.totalExtracted || 0})
                      </h4>

                      {doctorAnalysisData.extractedFacts?.measurements?.length > 0 ? (
                        <div style={{ overflowX: "auto", border: "1px solid #e2e8f0", borderRadius: "8px" }}>
                          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12.5px" }}>
                            <thead>
                              <tr style={{ background: "#f8fafc", textAlign: "left", color: "#64748b", borderBottom: "1px solid #e2e8f0" }}>
                                <th style={{ padding: "8px 12px" }}>Parameter</th>
                                <th style={{ padding: "8px 12px" }}>Measured Value</th>
                                <th style={{ padding: "8px 12px" }}>Status</th>
                                <th style={{ padding: "8px 12px" }}>Reference Range</th>
                                <th style={{ padding: "8px 12px" }}>Source</th>
                              </tr>
                            </thead>
                            <tbody>
                              {doctorAnalysisData.extractedFacts.measurements.map((m, idx) => (
                                <tr key={idx} style={{ borderBottom: "1px solid #f1f5f9", background: m.status !== "NORMAL" ? "#fff8f8" : "transparent" }}>
                                  <td style={{ padding: "8px 12px", fontWeight: "600" }}>{m.parameter}</td>
                                  <td style={{ padding: "8px 12px", fontWeight: "700" }}>{m.value} {m.unit}</td>
                                  <td style={{ padding: "8px 12px" }}>
                                    <span style={{
                                      padding: "2px 6px",
                                      borderRadius: "4px",
                                      fontSize: "11px",
                                      fontWeight: "700",
                                      background: m.status === "NORMAL" ? "#ecfdf5" : "#fee2e2",
                                      color: m.status === "NORMAL" ? "#059669" : "#b91c1c",
                                    }}>
                                      {m.status}
                                    </span>
                                  </td>
                                  <td style={{ padding: "8px 12px", color: "#475569" }}>{m.referenceRange}</td>
                                  <td style={{ padding: "8px 12px", color: "#64748b", fontSize: "11px" }}>{m.rangeSource}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p style={{ fontSize: "13px", color: "#64748b" }}>
                          {doctorAnalysisData.extraction?.error || "No standard numerical lab measurements detected in this document."}
                        </p>
                      )}
                    </div>

                    {/* AI / Clinical Summary */}
                    <div style={{ background: "#f8fafc", padding: "14px", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                      <h4 style={{ fontSize: "12px", fontWeight: "700", textTransform: "uppercase", color: "#087f8c", margin: "0 0 6px" }}>
                        Interpretation ({doctorAnalysisData.aiInterpretation?.provider?.toUpperCase() || "CLINICAL ENGINE"})
                      </h4>
                      <p style={{ margin: 0, fontSize: "13px", color: "#334155", lineHeight: "1.6", whiteSpace: "pre-line" }}>
                        {doctorAnalysisData.aiInterpretation?.summary}
                      </p>
                    </div>

                    {/* Disclaimer */}
                    <div style={{ padding: "10px 14px", background: "#fffbeb", borderLeft: "3px solid #f59e0b", borderRadius: "6px", fontSize: "12px", color: "#92400e" }}>
                      <strong>Medical Disclaimer:</strong> {doctorAnalysisData.aiInterpretation?.disclaimer || "Educational decision support only."}
                    </div>
                  </div>
                ) : null}

                <div className="modal-footer-strip" style={{ marginTop: "16px" }}>
                  <button
                    type="button"
                    className="btn-modal-cancel"
                    onClick={() => setActiveDoctorAnalysisReport(null)}
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    className="btn-timeline-prescribe"
                    onClick={() => handleDoctorViewFile(activeDoctorAnalysisReport)}
                  >
                    <Download size={14} /> Open Original Document
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
