import { useState, useEffect, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import {
  Hospital,
  AlertTriangle,
  Ambulance,
  PhoneCall,
  CheckCircle2,
  XCircle,
  Clock,
  Radio,
  User,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Send,
  X,
  FileText,
  Navigation,
} from "lucide-react";
import Navbar from "../../Navbar";
import api, { resolveAssetUrl } from "../../../lib/api";
import { connectSocket } from "../../../lib/socket";
import { useAuth } from "../../../context/AuthContext";
import "./HospitalAdminDashboard.css";

export default function HospitalAdminDashboard() {
  const { user } = useAuth();
  const [hospital, setHospital] = useState(null);
  const [emergencies, setEmergencies] = useState([]);
  const [ambulances, setAmbulances] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  // Filter tab for requests: all, pending, dispatched, resolved
  const [statusFilter, setStatusFilter] = useState("all");
  const [adminSection, setAdminSection] = useState("triage");
  const [overview, setOverview] = useState(null);
  const [newAmbNo, setNewAmbNo] = useState("");
  const [newAmbType, setNewAmbType] = useState("BLS");
  const [savingAmb, setSavingAmb] = useState(false);
  const [togglingAmbId, setTogglingAmbId] = useState(null);
  const [hospitalDrivers, setHospitalDrivers] = useState([]);
  const [sharedDrivers, setSharedDrivers] = useState([]);
  const [hospForm, setHospForm] = useState({ phone: "", address: "", city: "", state: "", emergencyAvailable: true });
  const [savingHosp, setSavingHosp] = useState(false);

  // Staff search & add state
  const [staffSearchQ, setStaffSearchQ] = useState("");
  const [staffSearchResults, setStaffSearchResults] = useState([]);
  const [staffDept, setStaffDept] = useState("Emergency Medicine");
  const [searchingStaff, setSearchingStaff] = useState(false);

  // Beds & Wards state
  const [beds, setBeds] = useState([]);
  const [wardFilter, setWardFilter] = useState("ALL");
  const [newBedForm, setNewBedForm] = useState({ ward: "EMERGENCY", bedNumber: "", oxygenSupported: true });
  const [savingBed, setSavingBed] = useState(false);
  const [admitBed, setAdmitBed] = useState(null);
  const [patientSearchQ, setPatientSearchQ] = useState("");
  const [patientSearchResults, setPatientSearchResults] = useState([]);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [admitForm, setAdmitForm] = useState({ admittingDoctorId: "", admittingDoctor: "", department: "", admissionReason: "" });
  const [transferBed, setTransferBed] = useState(null);
  const [transferTargetId, setTransferTargetId] = useState("");
  const [transferReason, setTransferReason] = useState("");
  const [dischargeBed, setDischargeBed] = useState(null);
  const [dischargeForm, setDischargeForm] = useState({ dischargingDoctor: "", diagnosisSummary: "", dischargeSummary: "" });

  // Clinical Triage Assessment state
  const [triageHistory, setTriageHistory] = useState([]);
  const [reviewHistory, setReviewHistory] = useState([]);
  const [allocatedBed, setAllocatedBed] = useState(null);
  const [drawerError, setDrawerError] = useState("");
  const [drawerSuccess, setDrawerSuccess] = useState("");
  const [vitalsForm, setVitalsForm] = useState({
    bpSystolic: "",
    bpDiastolic: "",
    heartRate: "",
    spo2: "",
    respiratoryRate: "",
    temperature: "",
    consciousnessLevel: "ALERT",
    painScore: "",
    symptoms: "",
    medicalHistory: "",
    allergies: "",
    assignedLevel: "",
    overrideReason: "",
  });

  // Ambulance assignment modal state
  const [assigningEmergency, setAssigningEmergency] = useState(null);
  const [selectedAmbulanceId, setSelectedAmbulanceId] = useState("");
  const [submittingAssign, setSubmittingAssign] = useState(false);

  // Reject confirmation state
  const [rejectingEmergencyId, setRejectingEmergencyId] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [submittingReject, setSubmittingReject] = useState(false);

  // Emergency Details Drawer state
  const [detailEmergency, setDetailEmergency] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [triageSeverity, setTriageSeverity] = useState("URGENT");
  const [triageReason, setTriageReason] = useState("");
  const [triageBusy, setTriageBusy] = useState(false);

  const socketRef = useRef(null);

  // Fetch hospital data, requests, and fleet
  const loadDashboardData = useCallback(async (isSilent = false) => {
    if (!isSilent) setRefreshing(true);
    setError("");

    try {
      const [emergenciesRes, ambulancesRes, overviewRes, bedsRes, driversRes] = await Promise.all([
        api.get("/emergencies/hospital"),
        api.get("/ambulances/hospital"),
        api.get("/hospitals/admin/overview").catch(() => ({ data: null })),
        api.get("/hospitals/admin/beds").catch(() => ({ data: null })),
        api.get("/hospitals/admin/drivers").catch(() => ({ data: null })),
      ]);

      if (emergenciesRes.data?.success) {
        setEmergencies(emergenciesRes.data.emergencies || []);
        if (emergenciesRes.data.hospital) {
          setHospital(emergenciesRes.data.hospital);
        }
      }

      if (ambulancesRes.data?.success) {
        setAmbulances(ambulancesRes.data.ambulances || []);
        if (!hospital && ambulancesRes.data.hospital) {
          setHospital(ambulancesRes.data.hospital);
        }
      }

      if (overviewRes?.data?.success) {
        setOverview(overviewRes.data);
        if (overviewRes.data.hospital) {
          setHospForm({
            phone: overviewRes.data.hospital.phone || "",
            address: overviewRes.data.hospital.address || "",
            city: overviewRes.data.hospital.city || "",
            state: overviewRes.data.hospital.state || "",
            emergencyAvailable: Boolean(overviewRes.data.hospital.emergencyAvailable),
          });
        }
      }
      if (bedsRes?.data?.success) {
        setBeds(bedsRes.data.beds || []);
      }
      if (driversRes?.data?.success) {
        setHospitalDrivers(driversRes.data.drivers || []);
        setSharedDrivers(driversRes.data.sharedDrivers || []);
      }
    } catch (err) {
      console.error("Load hospital admin data error:", err);
      setError(
        err.response?.data?.message ||
          "Unable to load hospital triage requests and ambulance fleet."
      );
    } finally {
      setLoading(false);
      if (!isSilent) setRefreshing(false);
    }
  }, [hospital]);

  // Initial load & Polling fallback every 6 seconds
  useEffect(() => {
    loadDashboardData();

    const interval = setInterval(() => {
      loadDashboardData(true);
    }, 6000);

    return () => clearInterval(interval);
  }, [loadDashboardData]);

  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Real-time Socket.IO synchronization
  useEffect(() => {
    if (!hospital?.id) return;

    const socket = connectSocket();
    socketRef.current = socket;

    socket.emit("join-hospital", hospital.id);

    function handleEmergencyUpdate() {
      loadDashboardData(true);
    }

    socket.on("emergency:new", handleEmergencyUpdate);
    socket.on("emergency:update", handleEmergencyUpdate);
    socket.on("emergency:hospital-notified", handleEmergencyUpdate);
    socket.on("trip:status_update", handleEmergencyUpdate);

    return () => {
      if (socket) {
        socket.emit("leave-hospital", hospital.id);
        socket.off("emergency:new", handleEmergencyUpdate);
        socket.off("emergency:update", handleEmergencyUpdate);
        socket.off("emergency:hospital-notified", handleEmergencyUpdate);
        socket.off("trip:status_update", handleEmergencyUpdate);
      }
    };
  }, [hospital?.id, loadDashboardData]);

  async function handleAddAmbulance(e) {
    e.preventDefault();
    if (!newAmbNo.trim()) return;
    setSavingAmb(true);
    setError("");
    try {
      const res = await api.post("/hospitals/admin/ambulances", {
        vehicleNo: newAmbNo.trim(),
        ambulanceType: newAmbType,
      });
      if (res.data?.success) {
        setSuccessMessage("Ambulance added to fleet.");
        setNewAmbNo("");
        await loadDashboardData(true);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to add ambulance.");
    } finally {
      setSavingAmb(false);
    }
  }

  async function handleReviewDriver(driverId, decision) {
    setError("");
    let reason = "";
    if (decision === "REJECT") {
      reason = window.prompt("Enter mandatory reason for rejecting this driver:") || "";
      if (!reason.trim()) {
        setError("Rejection reason is required.");
        return;
      }
    }
    try {
      const res = await api.patch(`/hospitals/admin/drivers/${driverId}/review`, { decision, reason: reason.trim() });
      if (res.data?.success) {
        setSuccessMessage(res.data.message || "Driver updated.");
        await loadDashboardData(true);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to review driver.");
    }
  }

  async function handleAssignDriverToAmbulance(ambulanceId, driverId) {
    setError("");
    try {
      const res = await api.patch(`/hospitals/admin/ambulances/${ambulanceId}/assign-driver`, {
        driverId: driverId || null,
      });
      if (res.data?.success) {
        setSuccessMessage(res.data.message || "Driver assignment updated.");
        await loadDashboardData(true);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to assign driver.");
    }
  }

  async function handleToggleAmbulance(amb, targetStatus) {
    if (togglingAmbId) return;
    setTogglingAmbId(amb.id);
    setError("");
    const nextStatus = targetStatus || (amb.status === "AVAILABLE" ? "OFFLINE" : "AVAILABLE");
    try {
      const res = await api.patch(`/hospitals/admin/ambulances/${amb.id}`, {
        status: nextStatus,
      });
      if (res.data?.success) {
        setSuccessMessage(`Ambulance ${amb.vehicleNo} marked ${nextStatus}.`);
        await loadDashboardData(true);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to update ambulance.");
    } finally {
      setTogglingAmbId(null);
    }
  }

  async function handleSearchDoctors(e) {
    e.preventDefault();
    if (!staffSearchQ.trim()) return;
    setSearchingStaff(true);
    setError("");
    try {
      const res = await api.get(`/hospitals/admin/doctors/search?q=${encodeURIComponent(staffSearchQ.trim())}`);
      if (res.data?.success) {
        setStaffSearchResults(res.data.doctors || []);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to search doctors.");
    } finally {
      setSearchingStaff(false);
    }
  }

  async function handleAddDoctorToStaff(doctorId) {
    setError("");
    try {
      const res = await api.post("/hospitals/admin/staff", {
        doctorId,
        department: staffDept,
      });
      if (res.data?.success) {
        setSuccessMessage("Doctor added to hospital staff and verified.");
        setStaffSearchResults([]);
        setStaffSearchQ("");
        await loadDashboardData(true);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to add doctor to staff.");
    }
  }

  async function handleReviewAffiliation(affiliationId, decision) {
    setError("");
    let reason = "";
    if (decision === "REJECT") {
      reason = window.prompt("Enter mandatory reason for rejecting this doctor affiliation:") || "";
      if (!reason.trim()) {
        setError("A rejection reason is required.");
        return;
      }
    }
    try {
      const res = await api.patch(`/hospitals/admin/affiliations/${affiliationId}/review`, {
        decision,
        reason: reason.trim(),
      });
      if (res.data?.success) {
        setSuccessMessage(res.data.message || "Affiliation updated.");
        await loadDashboardData(true);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to review affiliation.");
    }
  }

  async function handleRemoveDoctorFromStaff(doctorId) {
    setError("");
    try {
      const res = await api.delete(`/hospitals/admin/staff/${doctorId}`);
      if (res.data?.success) {
        setSuccessMessage("Doctor affiliation removed.");
        await loadDashboardData(true);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to remove doctor affiliation.");
    }
  }

  async function handleSaveHospitalSettings(e) {
    e.preventDefault();
    setSavingHosp(true);
    setError("");
    try {
      const res = await api.patch("/hospitals/admin/profile", hospForm);
      if (res.data?.success) {
        setSuccessMessage("Hospital settings updated.");
        await loadDashboardData(true);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to update hospital settings.");
    } finally {
      setSavingHosp(false);
    }
  }

  async function handleSearchPatients(e) {
    e.preventDefault();
    if (!patientSearchQ.trim()) return;
    setError("");
    try {
      const res = await api.get(`/hospitals/admin/patients/search?q=${encodeURIComponent(patientSearchQ.trim())}`);
      if (res.data?.success) {
        setPatientSearchResults(res.data.patients || []);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to search patients.");
    }
  }

  async function handleAdmitPatient(e) {
    e.preventDefault();
    if (!admitBed || !selectedPatient) return;
    setSavingBed(true);
    setError("");
    try {
      const res = await api.post(`/hospitals/admin/beds/${admitBed.id}/admit`, {
        patientId: selectedPatient.id,
        patientName: selectedPatient.user?.name || "Patient",
        admittingDoctorId: admitForm.admittingDoctorId,
        admittingDoctor: admitForm.admittingDoctor,
        department: admitForm.department || admitBed.ward,
        admissionReason: admitForm.admissionReason,
      });
      if (res.data?.success) {
        setSuccessMessage(res.data.message || "Patient admitted.");
        setAdmitBed(null);
        setSelectedPatient(null);
        setPatientSearchResults([]);
        setPatientSearchQ("");
        setAdmitForm({ admittingDoctorId: "", admittingDoctor: "", department: "", admissionReason: "" });
        await loadDashboardData(true);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to admit patient.");
    } finally {
      setSavingBed(false);
    }
  }

  async function handleTransferPatient(e) {
    e.preventDefault();
    if (!transferBed || !transferTargetId) return;
    setSavingBed(true);
    setError("");
    try {
      const res = await api.post(`/hospitals/admin/beds/${transferBed.id}/transfer`, {
        targetBedId: transferTargetId,
        reason: transferReason,
      });
      if (res.data?.success) {
        setSuccessMessage(res.data.message || "Patient transferred.");
        setTransferBed(null);
        setTransferTargetId("");
        setTransferReason("");
        await loadDashboardData(true);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to transfer patient.");
    } finally {
      setSavingBed(false);
    }
  }

  async function handleDischargePatient(e) {
    e.preventDefault();
    if (!dischargeBed) return;
    setSavingBed(true);
    setError("");
    try {
      const res = await api.post(`/hospitals/admin/beds/${dischargeBed.id}/discharge`, dischargeForm);
      if (res.data?.success) {
        setSuccessMessage(res.data.message || "Patient discharged.");
        setDischargeBed(null);
        setDischargeForm({ dischargingDoctor: "", diagnosisSummary: "", dischargeSummary: "" });
        await loadDashboardData(true);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to discharge patient.");
    } finally {
      setSavingBed(false);
    }
  }

  async function handleCreateBed(e) {
    e.preventDefault();
    if (!newBedForm.bedNumber.trim()) return;
    setSavingBed(true);
    setError("");
    try {
      const res = await api.post("/hospitals/admin/beds", newBedForm);
      if (res.data?.success) {
        setSuccessMessage("Bed added to hospital ward.");
        setNewBedForm((p) => ({ ...p, bedNumber: "" }));
        await loadDashboardData(true);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to add bed.");
    } finally {
      setSavingBed(false);
    }
  }

  async function handleUpdateBedStatus(bed, status, emergencyObj) {
    setError("");
    try {
      const res = await api.patch(`/hospitals/admin/beds/${bed.id}`, {
        status,
        patientName: emergencyObj?.patient?.user?.name || bed.patientName || "Admitted Patient",
        emergencyId: emergencyObj?.id || bed.emergencyId || null,
      });
      if (res.data?.success) {
        setSuccessMessage(res.data.message || "Bed status updated.");
        await loadDashboardData(true);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to update bed status.");
    }
  }

  async function handleSubmitClinicalTriage(e) {
    e.preventDefault();
    if (!detailEmergency || triageBusy) return;
    setDrawerError("");
    setDrawerSuccess("");

    const hasAnyVital =
      vitalsForm.bpSystolic !== "" ||
      vitalsForm.bpDiastolic !== "" ||
      vitalsForm.heartRate !== "" ||
      vitalsForm.spo2 !== "" ||
      vitalsForm.respiratoryRate !== "" ||
      vitalsForm.temperature !== "" ||
      vitalsForm.painScore !== "";
    if (!hasAnyVital && !vitalsForm.symptoms.trim()) {
      setDrawerError("Please enter at least one vital sign or symptom before recording triage.");
      return;
    }

    setTriageBusy(true);
    setError("");
    try {
      const res = await api.post(`/hospitals/admin/emergencies/${detailEmergency.id}/triage-assessment`, vitalsForm);
      if (res.data?.success) {
        setDrawerSuccess(res.data.message || "Clinical triage recorded.");
        setSuccessMessage(res.data.message || "Clinical triage recorded.");
        if (res.data.assessment) {
          setTriageHistory((prev) => [res.data.assessment, ...prev]);
        }
        await openEmergencyDetails(detailEmergency.id);
        await loadDashboardData(true);
      }
    } catch (err) {
      const msg = err.response?.data?.message || "Unable to record clinical triage.";
      setDrawerError(msg);
      setError(msg);
    } finally {
      setTriageBusy(false);
    }
  }

  function handleExportCsv() {
    const rows = [
      ["Emergency ID", "Patient", "Priority", "Status", "Created At"],
      ...emergencies.map((em) => [
        em.id,
        em.patient?.user?.name || "Unknown",
        em.priority || "URGENT",
        em.status,
        new Date(em.createdAt).toISOString(),
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `hospital-emergencies-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function openEmergencyDetails(emergencyId) {
    setDetailLoading(true);
    setError("");
    try {
      const [res, triageRes] = await Promise.all([
        api.get(`/emergencies/${emergencyId}`),
        api.get(`/hospitals/admin/emergencies/${emergencyId}/triage-assessments`).catch(() => ({ data: null })),
      ]);
      if (res.data?.success && res.data.emergency) {
        setDetailEmergency(res.data.emergency);
        setTriageSeverity(res.data.emergency.priority || "URGENT");
        setTriageReason("");
        setVitalsForm((p) => ({
          ...p,
          symptoms: res.data.emergency.symptoms || "",
          overrideReason: "",
          assignedLevel: "",
        }));
      }
      if (triageRes?.data?.success) {
        setTriageHistory(triageRes.data.assessments || []);
        setReviewHistory(triageRes.data.reviewHistory || []);
        setAllocatedBed(triageRes.data.allocatedBed || null);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load emergency details.");
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleTriageAction(emergencyId, action, nextSeverity) {
    if (triageBusy) return;
    setDrawerError("");
    setDrawerSuccess("");
    if (action !== "CONFIRM" && !triageReason.trim()) {
      const msg = "Please enter a clinical reason before changing or escalating triage priority.";
      setDrawerError(msg);
      setError(msg);
      return;
    }
    setTriageBusy(true);
    setError("");
    try {
      const res = await api.patch(`/emergencies/${emergencyId}/triage`, {
        action,
        severity: nextSeverity,
        reason: triageReason.trim(),
      });
      if (res.data?.success) {
        const msg = res.data.message || "Triage updated.";
        setDrawerSuccess(msg);
        setSuccessMessage(msg);
        setTriageReason("");
        await openEmergencyDetails(emergencyId);
        await loadDashboardData(true);
      }
    } catch (err) {
      const msg = err.response?.data?.message || "Unable to update triage priority.";
      setDrawerError(msg);
      setError(msg);
    } finally {
      setTriageBusy(false);
    }
  }

  // Accept emergency request
  async function handleAccept(emergencyId) {
    setError("");
    setSuccessMessage("");
    try {
      const res = await api.patch(`/emergencies/${emergencyId}/accept`);
      if (res.data?.success) {
        setSuccessMessage("Emergency request accepted for intake.");
        await loadDashboardData(true);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Failed to accept emergency request.");
      await loadDashboardData(true);
    }
  }

  // Reject emergency request
  async function handleReject(emergencyId) {
    if (!emergencyId) return;
    setSubmittingReject(true);
    setError("");
    setSuccessMessage("");
    try {
      const res = await api.patch(`/emergencies/${emergencyId}/reject`, {
        reason: rejectReason || "Hospital diversion / capacity limits",
      });
      if (res.data?.success) {
        setSuccessMessage("Emergency request rejected/diverted.");
        setRejectingEmergencyId(null);
        setRejectReason("");
        await loadDashboardData(true);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Failed to reject emergency request.");
    } finally {
      setSubmittingReject(false);
    }
  }

  // Open assign modal
  function openAssignModal(emergency) {
    setAssigningEmergency(emergency);
    setSelectedAmbulanceId("");
    setError("");
    setSuccessMessage("");
  }

  // Assign ambulance to emergency
  async function handleAssignAmbulance(e) {
    e.preventDefault();
    if (!assigningEmergency || !selectedAmbulanceId) return;

    setSubmittingAssign(true);
    setError("");
    setSuccessMessage("");

    try {
      const res = await api.post(
        `/emergencies/${assigningEmergency.id}/assign-ambulance`,
        { ambulanceId: selectedAmbulanceId }
      );

      if (res.data?.success) {
        setSuccessMessage(
          res.data.message || "Ambulance dispatched successfully."
        );
        setAssigningEmergency(null);
        setSelectedAmbulanceId("");
        await loadDashboardData(true);
      }
    } catch (err) {
      console.error("Assign ambulance error:", err);
      setError(
        err.response?.data?.message ||
          "Unable to assign ambulance. Please ensure the vehicle is available."
      );
    } finally {
      setSubmittingAssign(false);
    }
  }

  // Metrics calculation
  const pendingCount = emergencies.filter(
    (e) => e.status === "REQUESTED" || e.status === "HOSPITAL_ASSIGNED"
  ).length;

  const dispatchedCount = emergencies.filter(
    (e) => e.status === "AMBULANCE_ASSIGNED"
  ).length;

  const availableAmbulances = ambulances.filter((a) => a.status === "AVAILABLE");
  const onTripAmbulances = ambulances.filter((a) => a.status === "ON_TRIP");

  // Filtered emergency requests list
  const filteredEmergencies = emergencies.filter((em) => {
    if (statusFilter === "pending") {
      return em.status === "REQUESTED" || em.status === "HOSPITAL_ASSIGNED";
    }
    if (statusFilter === "dispatched") {
      return em.status === "AMBULANCE_ASSIGNED";
    }
    if (statusFilter === "resolved") {
      return (
        em.status === "COMPLETED" ||
        em.status === "RESOLVED" ||
        em.status === "CANCELLED"
      );
    }
    return true;
  });

  return (
    <>
      <Navbar />

      <main className="hosp-admin-page">
        {/* Top Header Hero */}
        <section className="hosp-admin-hero">
          <div className="hosp-admin-hero-content">
            <div className="hosp-hero-icon">
              <Hospital size={30} />
            </div>
            <div>
              <span className="hosp-admin-badge">
                HOSPITAL EMERGENCY COMMAND &bull; {hospital?.city || "Verified Facility"}
              </span>
              <h1>{hospital?.name || "Hospital Admin Command Center"}</h1>
              <p>
                Real-time emergency triage queue, rapid dispatch management, and
                hospital ambulance fleet oversight.
              </p>
            </div>
          </div>

          <button
            type="button"
            className="hosp-admin-refresh-btn"
            onClick={() => loadDashboardData(false)}
            disabled={refreshing}
          >
            <RefreshCw size={15} className={refreshing ? "hosp-spin" : ""} />
            {refreshing ? "Updating..." : "Refresh"}
          </button>
        </section>

        {/* Prototype Alert Disclaimer */}
        <div className="hosp-disclaimer-card" role="note">
          <ShieldCheck size={18} />
          <div>
            <strong>Prototype Simulation Notice:</strong> This emergency command center
            operates in high-fidelity prototype simulation mode. Dial <strong>112</strong> for
            real-world emergency medical dispatch in India.
          </div>
        </div>

        {/* Notification Banners */}
        {error && (
          <div className="hosp-notice-banner error" role="alert">
            <AlertTriangle size={18} />
            <span>{error}</span>
          </div>
        )}

        {successMessage && (
          <div className="hosp-notice-banner success" role="status">
            <CheckCircle2 size={18} />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Command Center Module Tabs */}
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "18px" }}>
          {[
            { id: "triage", label: "Command & Triage" },
            { id: "beds", label: "Beds & Wards" },
            { id: "fleet", label: "Fleet & Ambulances" },
            { id: "drivers", label: "Drivers" },
            { id: "staff", label: "Staff" },
            { id: "analytics", label: "Reports & Analytics" },
            { id: "settings", label: "Settings & Audit" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setAdminSection(tab.id)}
              style={{
                padding: "8px 14px",
                borderRadius: "8px",
                border: adminSection === tab.id ? "none" : "1px solid #cbd5e1",
                background: adminSection === tab.id ? "#07858D" : "#ffffff",
                color: adminSection === tab.id ? "#ffffff" : "#334155",
                fontWeight: 600,
                fontSize: "13px",
                cursor: "pointer",
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Metrics Grid */}
        <div className="hosp-metrics-grid">
          <div className="hosp-metric-box urgent">
            <div className="hosp-metric-icon urgent">
              <AlertTriangle size={22} />
            </div>
            <div className="hosp-metric-details">
              <span className="hosp-metric-num">{pendingCount}</span>
              <span className="hosp-metric-lbl">Pending Triage</span>
            </div>
          </div>

          <div className="hosp-metric-box active">
            <div className="hosp-metric-icon active">
              <Ambulance size={22} />
            </div>
            <div className="hosp-metric-details">
              <span className="hosp-metric-num">{dispatchedCount}</span>
              <span className="hosp-metric-lbl">Active Dispatches</span>
            </div>
          </div>

          <div className="hosp-metric-box available">
            <div className="hosp-metric-icon available">
              <CheckCircle2 size={22} />
            </div>
            <div className="hosp-metric-details">
              <span className="hosp-metric-num">{availableAmbulances.length}</span>
              <span className="hosp-metric-lbl">Available Fleet</span>
            </div>
          </div>

          <div className="hosp-metric-box on-trip">
            <div className="hosp-metric-icon on-trip">
              <Radio size={22} />
            </div>
            <div className="hosp-metric-details">
              <span className="hosp-metric-num">{onTripAmbulances.length}</span>
              <span className="hosp-metric-lbl">Ambulances En Route</span>
            </div>
          </div>
        </div>

        {adminSection === "beds" && (
          <section className="hosp-card" style={{ marginBottom: "24px" }}>
            <div className="hosp-card-header" style={{ flexWrap: "wrap", gap: "10px" }}>
              <div>
                <h2>Hospital Bed &amp; Ward Management</h2>
                <p>
                  Total: {beds.length} • Available: {beds.filter((b) => b.status === "AVAILABLE").length} • Occupied: {beds.filter((b) => b.status === "OCCUPIED").length} • Reserved: {beds.filter((b) => b.status === "RESERVED").length} • Maintenance: {beds.filter((b) => b.status === "MAINTENANCE").length}
                  {" • "}Inventory Status: <strong>{hospital?.bedInventoryStatus || "PENDING"}</strong>
                </p>
              </div>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                <button
                  type="button"
                  onClick={async () => {
                    setError("");
                    try {
                      const res = await api.post("/hospitals/admin/beds/submit-approval");
                      if (res.data?.success) {
                        setSuccessMessage(res.data.message);
                        await loadDashboardData(true);
                      }
                    } catch (err) {
                      setError(err.response?.data?.message || "Unable to submit inventory for approval.");
                    }
                  }}
                  style={{ padding: "8px 12px", borderRadius: "8px", border: "1px solid #07858D", background: "#f0fdfa", color: "#0f766e", fontWeight: 600, fontSize: "12px", cursor: "pointer" }}
                >
                  Submit for Approval
                </button>
                <select
                  value={wardFilter}
                  onChange={(e) => setWardFilter(e.target.value)}
                  style={{ padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px" }}
                >
                  <option value="ALL">All Wards</option>
                  <option value="EMERGENCY">Emergency Ward</option>
                  <option value="ICU">ICU</option>
                  <option value="CCU">CCU / Cardiac ICU</option>
                  <option value="NICU">NICU</option>
                  <option value="GENERAL">General Ward</option>
                  <option value="ISOLATION">Isolation Ward</option>
                  <option value="CRITICAL_CARE">Critical Care</option>
                  <option value="PRIVATE">Private Room</option>
                  <option value="SEMI_PRIVATE">Semi-Private Room</option>
                </select>
              </div>
            </div>

            <form onSubmit={handleCreateBed} style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginBottom: "16px", alignItems: "center" }}>
              <select
                value={newBedForm.ward}
                onChange={(e) => setNewBedForm((p) => ({ ...p, ward: e.target.value }))}
                style={{ padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px" }}
              >
                <option value="EMERGENCY">Emergency Ward</option>
                <option value="ICU">ICU</option>
                <option value="GENERAL">General Ward</option>
                <option value="ISOLATION">Isolation Ward</option>
                <option value="CRITICAL_CARE">Critical Care</option>
              </select>
              <input
                type="text"
                placeholder="Bed No (e.g. ER-01)"
                value={newBedForm.bedNumber}
                onChange={(e) => setNewBedForm((p) => ({ ...p, bedNumber: e.target.value }))}
                required
                style={{ padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px", minWidth: "150px" }}
              />
              <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "13px" }}>
                <input
                  type="checkbox"
                  checked={newBedForm.oxygenSupported}
                  onChange={(e) => setNewBedForm((p) => ({ ...p, oxygenSupported: e.target.checked }))}
                />
                <span>O2 Supported</span>
              </label>
              <button
                type="submit"
                disabled={savingBed}
                style={{ padding: "8px 14px", borderRadius: "8px", border: "none", background: "#07858D", color: "#ffffff", fontWeight: 600, fontSize: "13px", cursor: "pointer" }}
              >
                {savingBed ? "Adding..." : "+ Add Bed"}
              </button>
            </form>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))", gap: "12px" }}>
              {beds
                .filter((b) => wardFilter === "ALL" || b.ward === wardFilter)
                .map((bed) => {
                  const bg =
                    bed.status === "AVAILABLE"
                      ? "#ecfdf5"
                      : bed.status === "OCCUPIED"
                      ? "#fef2f2"
                      : bed.status === "RESERVED"
                      ? "#fffbeb"
                      : "#f1f5f9";
                  const border =
                    bed.status === "AVAILABLE"
                      ? "#a7f3d0"
                      : bed.status === "OCCUPIED"
                      ? "#fecaca"
                      : bed.status === "RESERVED"
                      ? "#fde68a"
                      : "#cbd5e1";
                  return (
                    <div key={bed.id} style={{ padding: "12px", borderRadius: "10px", background: bg, border: `1px solid ${border}`, display: "grid", gap: "6px", fontSize: "13px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700 }}>
                        <span>{bed.bedNumber}</span>
                        <span>{bed.status}</span>
                      </div>
                      <div style={{ fontSize: "12px", color: "#475569" }}>
                        {bed.ward} {bed.oxygenSupported ? "• O2" : ""}
                      </div>
                      {bed.patientName && (
                        <div style={{ fontSize: "12px", color: "#0f172a", display: "grid", gap: "2px" }}>
                          <div><strong>Patient:</strong> {bed.patientName}</div>
                          {bed.patientId && <div style={{ fontSize: "11px", color: "#475569" }}>ID: {bed.patientId}</div>}
                          {bed.admittingDoctor && <div style={{ fontSize: "11px", color: "#475569" }}>Dr. {bed.admittingDoctor}</div>}
                        </div>
                      )}
                      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "4px" }}>
                        {bed.status === "AVAILABLE" && (
                          <button
                            type="button"
                            onClick={() => {
                              setAdmitBed(bed);
                              setSelectedPatient(null);
                              setAdmitForm({ admittingDoctorId: "", admittingDoctor: "", department: bed.ward, admissionReason: "" });
                              loadDashboardData(true);
                            }}
                            style={{ padding: "4px 8px", borderRadius: "6px", border: "none", background: "#07858D", color: "#ffffff", fontSize: "11px", fontWeight: 600, cursor: "pointer" }}
                          >
                            Occupy / Admit
                          </button>
                        )}
                        {bed.status === "OCCUPIED" && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setTransferBed(bed);
                                setTransferTargetId("");
                                setTransferReason("");
                              }}
                              style={{ padding: "4px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#ffffff", fontSize: "11px", fontWeight: 600, cursor: "pointer" }}
                            >
                              Transfer
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDischargeBed(bed);
                                setDischargeForm({ dischargingDoctor: bed.admittingDoctor || "", diagnosisSummary: "", dischargeSummary: "" });
                              }}
                              style={{ padding: "4px 8px", borderRadius: "6px", border: "1px solid #fecaca", background: "#fef2f2", color: "#b91c1c", fontSize: "11px", fontWeight: 600, cursor: "pointer" }}
                            >
                              Discharge
                            </button>
                          </>
                        )}
                        {bed.status !== "OCCUPIED" && bed.status !== "AVAILABLE" && (
                          <button type="button" onClick={() => handleUpdateBedStatus(bed, "AVAILABLE")} style={{ padding: "4px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#ffffff", fontSize: "11px", fontWeight: 600, cursor: "pointer" }}>
                            Make Available
                          </button>
                        )}
                        {bed.status === "AVAILABLE" && (
                          <button type="button" onClick={() => handleUpdateBedStatus(bed, "RESERVED")} style={{ padding: "4px 8px", borderRadius: "6px", border: "1px solid #fde68a", background: "#fffbeb", color: "#92400e", fontSize: "11px", fontWeight: 600, cursor: "pointer" }}>
                            Reserve
                          </button>
                        )}
                        {bed.status === "AVAILABLE" && (
                          <button type="button" onClick={() => handleUpdateBedStatus(bed, "MAINTENANCE")} style={{ padding: "4px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "#ffffff", fontSize: "11px", fontWeight: 600, cursor: "pointer" }}>
                            Maintenance
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          </section>
        )}

        {adminSection === "fleet" && (
          <section className="hosp-card" style={{ marginBottom: "24px" }}>
            <div className="hosp-card-header">
              <div>
                <h2>Fleet &amp; Ambulance Management</h2>
                <p>Add ambulances, toggle unit availability, and monitor active dispatches.</p>
              </div>
            </div>
            <form onSubmit={handleAddAmbulance} style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginBottom: "16px" }}>
              <input
                type="text"
                placeholder="Vehicle No (e.g. TS09EM1234)"
                value={newAmbNo}
                onChange={(e) => setNewAmbNo(e.target.value)}
                required
                style={{ padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px", minWidth: "200px" }}
              />
              <select
                value={newAmbType}
                onChange={(e) => setNewAmbType(e.target.value)}
                style={{ padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px" }}
              >
                <option value="BLS">Basic Life Support (BLS)</option>
                <option value="ALS">Advanced Life Support (ALS)</option>
                <option value="ICU">Mobile ICU</option>
              </select>
              <button
                type="submit"
                disabled={savingAmb}
                style={{ padding: "8px 16px", borderRadius: "8px", border: "none", background: "#07858D", color: "#ffffff", fontWeight: 600, fontSize: "13px", cursor: "pointer" }}
              >
                {savingAmb ? "Adding..." : "+ Add Ambulance"}
              </button>
            </form>
            <div style={{ display: "grid", gap: "10px" }}>
              {ambulances.map((amb) => (
                <div key={amb.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px", borderRadius: "10px", border: "1px solid #e2e8f0", flexWrap: "wrap", gap: "10px" }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: "14px" }}>{amb.vehicleNo} ({amb.ambulanceType || "BLS"})</div>
                    <div style={{ fontSize: "12px", color: "#64748b" }}>
                      Status: <strong>{amb.status || "AVAILABLE"}</strong> • Driver:{" "}
                      <strong>{amb.driver?.user?.name || "No driver assigned"}</strong>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
                    <select
                      value={amb.driverId || ""}
                      onChange={(e) => handleAssignDriverToAmbulance(amb.id, e.target.value)}
                      style={{ padding: "6px 8px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "12px" }}
                    >
                      <option value="">Unassigned</option>
                      {hospitalDrivers
                        .filter((d) => d.verificationStatus === "VERIFIED")
                        .map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.user?.name} (Verified)
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      disabled={togglingAmbId === amb.id}
                      onClick={() => handleToggleAmbulance(amb, amb.status === "AVAILABLE" ? "OFFLINE" : "AVAILABLE")}
                      style={{ padding: "6px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#ffffff", fontWeight: 600, fontSize: "12px", cursor: "pointer" }}
                    >
                      {togglingAmbId === amb.id ? "Updating..." : amb.status === "AVAILABLE" ? "Mark Unavailable" : "Make Available"}
                    </button>
                    {amb.status !== "MAINTENANCE" && (
                      <button
                        type="button"
                        disabled={togglingAmbId === amb.id}
                        onClick={() => handleToggleAmbulance(amb, "MAINTENANCE")}
                        style={{ padding: "6px 12px", borderRadius: "8px", border: "1px solid #fde68a", background: "#fffbeb", color: "#92400e", fontWeight: 600, fontSize: "12px", cursor: "pointer" }}
                      >
                        Maintenance
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {adminSection === "drivers" && (
          <div style={{ display: "grid", gap: "20px", marginBottom: "24px" }}>
            <section className="hosp-card">
              <div className="hosp-card-header">
                <div>
                  <h2>Hospital Ambulance Drivers</h2>
                  <p>Verify drivers, review licences, and manage hospital-affiliated drivers.</p>
                </div>
              </div>
              {hospitalDrivers.length === 0 ? (
                <p style={{ color: "#64748b", fontSize: "14px" }}>No ambulance drivers affiliated with your hospital yet.</p>
              ) : (
                <div style={{ display: "grid", gap: "10px" }}>
                  {hospitalDrivers.map((drv) => (
                    <div key={drv.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px", borderRadius: "10px", border: "1px solid #e2e8f0", flexWrap: "wrap", gap: "10px" }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: "14px" }}>
                          {drv.user?.name} • <span style={{ color: drv.verificationStatus === "VERIFIED" ? "#059669" : drv.verificationStatus === "REJECTED" ? "#b91c1c" : "#d97706" }}>{drv.verificationStatus}</span>
                        </div>
                        <div style={{ fontSize: "12px", color: "#475569" }}>
                          Licence: {drv.licenseNo || "N/A"} • {drv.isOnline ? "Online" : "Offline"} • {drv.user?.phone || drv.user?.email}
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                        {drv.verificationStatus !== "VERIFIED" && (
                          <button type="button" onClick={() => handleReviewDriver(drv.id, "APPROVE")} style={{ padding: "6px 12px", borderRadius: "6px", border: "none", background: "#059669", color: "#fff", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}>
                            Verify Driver
                          </button>
                        )}
                        {drv.verificationStatus !== "REJECTED" && (
                          <button type="button" onClick={() => handleReviewDriver(drv.id, "REJECT")} style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #fecaca", background: "#fef2f2", color: "#b91c1c", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}>
                            Reject
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="hosp-card">
              <div className="hosp-card-header">
                <div>
                  <h2>Shared Driver Network</h2>
                  <p>Verified ambulance drivers across HealthConnect partner hospitals.</p>
                </div>
              </div>
              {sharedDrivers.length === 0 ? (
                <p style={{ color: "#64748b", fontSize: "14px" }}>No external verified drivers available in the shared network.</p>
              ) : (
                <div style={{ display: "grid", gap: "10px" }}>
                  {sharedDrivers.map((drv) => (
                    <div key={drv.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px", borderRadius: "10px", border: "1px solid #e2e8f0", flexWrap: "wrap", gap: "10px" }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: "14px" }}>{drv.user?.name} • VERIFIED</div>
                        <div style={{ fontSize: "12px", color: "#475569" }}>
                          Experience: {drv.experienceYears ?? 0} yrs • {drv.isOnline ? "Available / Online" : "Offline"}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {adminSection === "staff" && (
          <section className="hosp-card" style={{ marginBottom: "24px" }}>
            <div className="hosp-card-header">
              <div>
                <h2>Hospital Staff &amp; Affiliated Doctors</h2>
                <p>Search registered doctors by email, phone, or medical registration number to add them to your hospital.</p>
              </div>
            </div>

            <form onSubmit={handleSearchDoctors} style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginBottom: "14px" }}>
              <input
                type="text"
                placeholder="Search doctor by email, phone, name, or reg no..."
                value={staffSearchQ}
                onChange={(e) => setStaffSearchQ(e.target.value)}
                style={{ padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px", minWidth: "240px", flex: 1 }}
              />
              <input
                type="text"
                placeholder="Department"
                value={staffDept}
                onChange={(e) => setStaffDept(e.target.value)}
                style={{ padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px", width: "180px" }}
              />
              <button
                type="submit"
                disabled={searchingStaff}
                style={{ padding: "8px 16px", borderRadius: "8px", border: "none", background: "#07858D", color: "#ffffff", fontWeight: 600, fontSize: "13px", cursor: "pointer" }}
              >
                {searchingStaff ? "Searching..." : "+ Add Staff"}
              </button>
            </form>

            {staffSearchResults.length > 0 && (
              <div style={{ marginBottom: "16px", padding: "12px", borderRadius: "10px", background: "#f0fdfa", border: "1px solid #99f6e4", display: "grid", gap: "8px" }}>
                <strong style={{ fontSize: "13px", color: "#0f766e" }}>Matching Registered Doctors</strong>
                {staffSearchResults.map((doc) => (
                  <div key={doc.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#ffffff", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", flexWrap: "wrap", gap: "8px" }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: "14px" }}>Dr. {doc.user?.name}</div>
                      <div style={{ fontSize: "12px", color: "#475569" }}>{doc.specialization} • {doc.qualification} • {doc.user?.email}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAddDoctorToStaff(doc.id)}
                      style={{ padding: "6px 12px", borderRadius: "8px", border: "none", background: "#07858D", color: "#ffffff", fontWeight: 600, fontSize: "12px", cursor: "pointer" }}
                    >
                      Add &amp; Verify
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: "grid", gap: "12px" }}>
              {(overview?.staff?.pendingDoctors || []).length > 0 && (
                <div style={{ padding: "12px", borderRadius: "10px", background: "#fffbeb", border: "1px solid #fde68a", display: "grid", gap: "8px" }}>
                  <strong style={{ fontSize: "13px", color: "#92400e" }}>
                    Pending Affiliation Requests ({overview.staff.pendingDoctors.length})
                  </strong>
                  {overview.staff.pendingDoctors.map((doc) => (
                    <div key={doc.affiliationId} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px", borderRadius: "8px", background: "#ffffff", border: "1px solid #fcd34d", flexWrap: "wrap", gap: "10px" }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: "14px" }}>Dr. {doc.name}</div>
                        <div style={{ fontSize: "12px", color: "#475569" }}>
                          {doc.specialization} • {doc.qualification} • {doc.department || "General"}
                          {doc.registrationNumber ? ` • Reg: ${doc.registrationNumber}` : ""}
                        </div>
                        <div style={{ fontSize: "11px", color: "#64748b" }}>{doc.email} • {doc.phone || "No phone"}</div>
                      </div>
                      <div style={{ display: "flex", gap: "6px" }}>
                        <button
                          type="button"
                          onClick={() => handleReviewAffiliation(doc.affiliationId, "APPROVE")}
                          style={{ padding: "6px 12px", borderRadius: "6px", border: "none", background: "#059669", color: "#ffffff", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}
                        >
                          Verify / Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewAffiliation(doc.affiliationId, "REJECT")}
                          style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #fecaca", background: "#fef2f2", color: "#b91c1c", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <strong style={{ fontSize: "13px", color: "#0f172a" }}>
                Verified Doctors ({(overview?.staff?.doctors || []).length})
              </strong>
              {(overview?.staff?.doctors || []).length === 0 ? (
                <p style={{ color: "#64748b", fontSize: "14px" }}>No verified doctor affiliations found for this hospital.</p>
              ) : (
                overview.staff.doctors.map((doc) => (
                  <div key={doc.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px", borderRadius: "10px", border: "1px solid #e2e8f0", flexWrap: "wrap", gap: "10px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                      <div style={{ width: "40px", height: "40px", borderRadius: "999px", overflow: "hidden", background: "#e2e8f0", display: "flex", alignItems: "center", justifyContent: "center" }}>
                        {doc.profilePhotoUrl ? (
                          <img src={resolveAssetUrl(doc.profilePhotoUrl)} alt={doc.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                        ) : (
                          <User size={18} color="#475569" />
                        )}
                      </div>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: "14px" }}>Dr. {doc.name}</div>
                        <div style={{ fontSize: "12px", color: "#64748b" }}>{doc.specialization} • {doc.department || "General"}</div>
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                      <span style={{ fontSize: "12px", color: "#475569" }}>{doc.phone || doc.email}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveDoctorFromStaff(doc.id)}
                        style={{ padding: "5px 10px", borderRadius: "6px", border: "1px solid #fecaca", background: "#fef2f2", color: "#b91c1c", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        {adminSection === "analytics" && (
          <section className="hosp-card" style={{ marginBottom: "24px" }}>
            <div className="hosp-card-header" style={{ flexWrap: "wrap", gap: "10px" }}>
              <div>
                <h2>Reports &amp; Emergency Analytics</h2>
                <p>Live PostgreSQL metrics for emergency triage, priority distribution, and fleet utilization.</p>
              </div>
              <button
                type="button"
                onClick={handleExportCsv}
                style={{ padding: "8px 14px", borderRadius: "8px", border: "none", background: "#07858D", color: "#ffffff", fontWeight: 600, fontSize: "13px", cursor: "pointer" }}
              >
                Download CSV Report
              </button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "12px" }}>
              <div style={{ padding: "14px", borderRadius: "10px", background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                <div style={{ fontSize: "12px", color: "#64748b" }}>Total Emergencies</div>
                <div style={{ fontSize: "24px", fontWeight: 800, color: "#0f172a" }}>{overview?.metrics?.totalEmergencies ?? emergencies.length}</div>
              </div>
              <div style={{ padding: "14px", borderRadius: "10px", background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                <div style={{ fontSize: "12px", color: "#64748b" }}>Completion Rate</div>
                <div style={{ fontSize: "24px", fontWeight: 800, color: "#0f766e" }}>{overview?.metrics?.completionRate ?? 0}%</div>
              </div>
              <div style={{ padding: "14px", borderRadius: "10px", background: "#fef2f2", border: "1px solid #fecaca" }}>
                <div style={{ fontSize: "12px", color: "#991b1b" }}>CRITICAL Cases</div>
                <div style={{ fontSize: "24px", fontWeight: 800, color: "#b91c1c" }}>{overview?.metrics?.priorityBreakdown?.CRITICAL ?? 0}</div>
              </div>
              <div style={{ padding: "14px", borderRadius: "10px", background: "#fffbeb", border: "1px solid #fde68a" }}>
                <div style={{ fontSize: "12px", color: "#92400e" }}>URGENT Cases</div>
                <div style={{ fontSize: "24px", fontWeight: 800, color: "#b45309" }}>{overview?.metrics?.priorityBreakdown?.URGENT ?? 0}</div>
              </div>
            </div>
          </section>
        )}

        {adminSection === "settings" && (
          <div style={{ display: "grid", gap: "20px", marginBottom: "24px" }}>
            <section className="hosp-card">
              <div className="hosp-card-header">
                <div>
                  <h2>Hospital Profile &amp; Emergency Availability</h2>
                  <p>Update your hospital contact details and 24/7 emergency intake status.</p>
                </div>
              </div>
              <form onSubmit={handleSaveHospitalSettings} style={{ display: "grid", gap: "12px" }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "10px" }}>
                  <input type="text" placeholder="Phone" value={hospForm.phone} onChange={(e) => setHospForm((p) => ({ ...p, phone: e.target.value }))} style={{ padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px" }} />
                  <input type="text" placeholder="Address" value={hospForm.address} onChange={(e) => setHospForm((p) => ({ ...p, address: e.target.value }))} style={{ padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px" }} />
                  <input type="text" placeholder="City" value={hospForm.city} onChange={(e) => setHospForm((p) => ({ ...p, city: e.target.value }))} style={{ padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px" }} />
                  <input type="text" placeholder="State" value={hospForm.state} onChange={(e) => setHospForm((p) => ({ ...p, state: e.target.value }))} style={{ padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px" }} />
                </div>
                <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", fontWeight: 600 }}>
                  <input type="checkbox" checked={hospForm.emergencyAvailable} onChange={(e) => setHospForm((p) => ({ ...p, emergencyAvailable: e.target.checked }))} />
                  <span>Emergency Unit Active (24/7 Intake)</span>
                </label>
                <div>
                  <button type="submit" disabled={savingHosp} style={{ padding: "8px 16px", borderRadius: "8px", border: "none", background: "#07858D", color: "#ffffff", fontWeight: 600, fontSize: "13px", cursor: "pointer" }}>
                    {savingHosp ? "Saving..." : "Save Hospital Settings"}
                  </button>
                </div>
              </form>
            </section>

            <section className="hosp-card">
              <div className="hosp-card-header">
                <div>
                  <h2>Recent Audit Logs</h2>
                  <p>System and administrative activity records.</p>
                </div>
              </div>
              <div style={{ display: "grid", gap: "8px", fontSize: "13px" }}>
                {(overview?.auditLogs || []).length === 0 ? (
                  <p style={{ color: "#64748b" }}>No audit logs recorded yet.</p>
                ) : (
                  overview.auditLogs.map((log) => (
                    <div key={log.id} style={{ padding: "10px", borderRadius: "8px", border: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
                      <span><strong>{log.action}</strong> • {log.entityType || "System"}</span>
                      <span style={{ color: "#64748b" }}>{new Date(log.createdAt).toLocaleString()}</span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        )}

        {/* Main Layout: 2 Columns */}
        <div className="hosp-admin-layout" style={{ display: adminSection === "triage" ? undefined : "none" }}>
          {/* Left / Main Column: Emergency Triage Queue */}
          <div className="hosp-queue-column">
            <section className="hosp-card">
              <div className="hosp-card-header">
                <div>
                  <h2>Emergency Triage Queue</h2>
                  <p>Incoming patient distress signals linked to your emergency unit.</p>
                </div>

                <div className="hosp-filter-tabs">
                  <button
                    type="button"
                    className={`hosp-tab-btn ${statusFilter === "all" ? "active" : ""}`}
                    onClick={() => setStatusFilter("all")}
                  >
                    All ({emergencies.length})
                  </button>
                  <button
                    type="button"
                    className={`hosp-tab-btn ${statusFilter === "pending" ? "active" : ""}`}
                    onClick={() => setStatusFilter("pending")}
                  >
                    Pending ({pendingCount})
                  </button>
                  <button
                    type="button"
                    className={`hosp-tab-btn ${statusFilter === "dispatched" ? "active" : ""}`}
                    onClick={() => setStatusFilter("dispatched")}
                  >
                    Dispatched ({dispatchedCount})
                  </button>
                  <button
                    type="button"
                    className={`hosp-tab-btn ${statusFilter === "resolved" ? "active" : ""}`}
                    onClick={() => setStatusFilter("resolved")}
                  >
                    Completed
                  </button>
                </div>
              </div>

              {loading ? (
                <div className="hosp-loading-state">
                  <div className="hosp-spinner" />
                  <p>Loading emergency dispatch queue...</p>
                </div>
              ) : filteredEmergencies.length === 0 ? (
                <div className="hosp-empty-state">
                  <CheckCircle2 size={40} className="hosp-empty-icon" />
                  <h3>No Emergency Requests In Queue</h3>
                  <p>
                    All incoming distress signals have been processed or none match the selected filter.
                  </p>
                </div>
              ) : (
                <div className="hosp-emergency-list">
                  {filteredEmergencies.map((em) => {
                    const isPending =
                      em.status === "REQUESTED" || em.status === "HOSPITAL_ASSIGNED";
                    const isDispatched = em.status === "AMBULANCE_ASSIGNED";
                    const isResolved =
                      em.status === "COMPLETED" ||
                      em.status === "RESOLVED" ||
                      em.status === "CANCELLED";

                    return (
                      <div
                        key={em.id}
                        className={`hosp-emergency-item ${em.priority?.toLowerCase() || "high"} ${
                          isResolved ? "resolved" : ""
                        }`}
                        onClick={() => openEmergencyDetails(em.id)}
                        style={{ cursor: "pointer" }}
                      >
                        <div className="hosp-em-header">
                          <div className="hosp-em-title-row">
                            <span
                              className={`hosp-priority-badge ${
                                em.priority?.toLowerCase() || "high"
                              }`}
                            >
                              {em.priority || "HIGH"} PRIORITY
                            </span>
                            <span
                              className={`hosp-status-badge ${em.status?.toLowerCase()}`}
                            >
                              {em.status.replaceAll("_", " ")}
                            </span>
                            <span className="hosp-time-tag">
                              <Clock size={13} />
                              {new Date(em.createdAt).toLocaleTimeString()}
                            </span>
                          </div>

                          <div className="hosp-patient-row">
                            <div className="hosp-patient-meta">
                              <User size={16} />
                              <strong>
                                {em.patient?.user?.name || "Anonymous Patient"}
                              </strong>
                            </div>
                            {em.patient?.user?.phone && (
                              <a
                                href={`tel:${em.patient.user.phone}`}
                                className="hosp-patient-phone-link"
                              >
                                <PhoneCall size={14} />
                                {em.patient.user.phone}
                              </a>
                            )}
                          </div>
                        </div>

                        <div className="hosp-em-body">
                          <div className="hosp-symptoms-text">
                            <strong>Reported Symptoms / Emergency:</strong>
                            <p>{em.symptoms || "Emergency assistance requested"}</p>
                          </div>

                          {em.latitude && em.longitude && (
                            <div className="hosp-coords-row">
                              <MapPin size={15} />
                              <span>
                                Coordinates: {Number(em.latitude).toFixed(4)},{" "}
                                {Number(em.longitude).toFixed(4)}
                              </span>
                            </div>
                          )}

                          {/* If ambulance already assigned, show ambulance & driver details */}
                          {em.ambulanceTrip && (
                            <div className="hosp-assigned-vehicle-box">
                              <div className="hosp-assigned-vehicle-title">
                                <Ambulance size={16} />
                                <span>
                                  Assigned Unit:{" "}
                                  <strong>
                                    {em.ambulanceTrip.ambulance?.vehicleNo}
                                  </strong>{" "}
                                  ({em.ambulanceTrip.ambulance?.ambulanceType})
                                </span>
                              </div>
                              <div className="hosp-assigned-driver-row">
                                <User size={14} />
                                <span>
                                  Driver:{" "}
                                  {em.ambulanceTrip.ambulance?.driver?.user?.name ||
                                    "Paramedic assigned"}
                                </span>
                                {em.ambulanceTrip.ambulance?.driver?.user?.phone && (
                                  <a
                                    href={`tel:${em.ambulanceTrip.ambulance.driver.user.phone}`}
                                    className="hosp-mini-call"
                                  >
                                    <PhoneCall size={12} />
                                    {em.ambulanceTrip.ambulance.driver.user.phone}
                                  </a>
                                )}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Action Toolbar */}
                        <div className="hosp-em-actions" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="hosp-btn-assign"
                            style={{ background: "#f8fafc", color: "#0f172a", border: "1px solid #cbd5e1" }}
                            onClick={() => openEmergencyDetails(em.id)}
                          >
                            <FileText size={16} /> View Details
                          </button>
                          {isPending && (
                            <>
                              {em.requestType === "BED_REQUEST" &&
                                em.status !== "HOSPITAL_ACCEPTED" &&
                                em.hospitalNotifications?.[0]?.status !== "ACCEPTED" &&
                                (em.hospitalNotifications?.[0]?.status === "PENDING" ||
                                  em.status === "REQUESTED") && (
                                <button
                                  type="button"
                                  className="hosp-btn-accept"
                                  onClick={() => handleAccept(em.id)}
                                >
                                  <CheckCircle2 size={16} /> Accept Emergency
                                </button>
                              )}

                              <button
                                type="button"
                                className="hosp-btn-assign"
                                onClick={() => openAssignModal(em)}
                              >
                                <Ambulance size={16} /> Assign Ambulance
                              </button>

                              <button
                                type="button"
                                className="hosp-btn-reject"
                                onClick={() => setRejectingEmergencyId(em.id)}
                              >
                                <XCircle size={16} /> Divert / Reject
                              </button>
                            </>
                          )}

                          {isDispatched && em.ambulanceTrip && (
                            <Link
                              to={`/ambulance/track/${em.ambulanceTrip.id}`}
                              className="hosp-btn-track"
                            >
                              <Navigation size={16} /> Track Ambulance Live
                            </Link>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Right Column: Hospital Fleet & Paramedic Drivers */}
          <div className="hosp-fleet-column">
            <section className="hosp-card">
              <div className="hosp-card-header">
                <div>
                  <h2>Ambulance Fleet & Drivers</h2>
                  <p>Real-time vehicle status and driver readiness.</p>
                </div>
                <Ambulance size={22} className="hosp-accent-icon" />
              </div>

              {ambulances.length === 0 ? (
                <div className="hosp-empty-state">
                  <Ambulance size={36} className="hosp-empty-icon" />
                  <p>No ambulances currently registered to this hospital.</p>
                </div>
              ) : (
                <div className="hosp-fleet-list">
                  {ambulances.map((amb) => {
                    const isAvail = amb.status === "AVAILABLE";
                    const isOnTrip = amb.status === "ON_TRIP";

                    return (
                      <div
                        key={amb.id}
                        className={`hosp-fleet-item ${amb.status.toLowerCase()}`}
                      >
                        <div className="hosp-fleet-top">
                          <div>
                            <span className="hosp-reg-num">{amb.vehicleNo}</span>
                            <span className="hosp-amb-type">
                              {amb.ambulanceType}
                            </span>
                          </div>
                          <span
                            className={`hosp-fleet-status ${amb.status.toLowerCase()}`}
                          >
                            {amb.status.replaceAll("_", " ")}
                          </span>
                        </div>

                        {amb.driver ? (
                          <div className="hosp-fleet-driver-info">
                            <div className="hosp-driver-name">
                              <User size={14} />
                              <strong>{amb.driver.user?.name || "No driver assigned"}</strong>
                            </div>
                            {amb.driver.user?.phone && (
                              <a
                                href={`tel:${amb.driver.user.phone}`}
                                className="hosp-driver-phone"
                              >
                                <PhoneCall size={12} />
                                {amb.driver.user.phone}
                              </a>
                            )}
                            <div className="hosp-driver-lic">
                              License: {amb.driver.licenseNo}
                            </div>
                          </div>
                        ) : (
                          <div className="hosp-no-driver-notice">
                            No driver currently assigned to this vehicle
                          </div>
                        )}

                        {isOnTrip && amb.trips && amb.trips.length > 0 && (
                          <div className="hosp-fleet-trip-link">
                            <Link to={`/ambulance/track/${amb.trips[0].id}`}>
                              View Live Trip Status &rarr;
                            </Link>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>

        {/* Modal: Assign Hospital Ambulance */}
        {assigningEmergency && (
          <div className="hosp-modal-overlay">
            <div className="hosp-modal-card" role="dialog" aria-modal="true">
              <div className="hosp-modal-header">
                <div>
                  <h3>Dispatch Ambulance</h3>
                  <p>Select an available unit from your hospital fleet.</p>
                </div>
                <button
                  type="button"
                  className="hosp-modal-close"
                  onClick={() => setAssigningEmergency(null)}
                >
                  <X size={20} />
                </button>
              </div>

              <div className="hosp-modal-em-summary">
                <div>
                  <strong>Patient:</strong>{" "}
                  {assigningEmergency.patient?.user?.name || "Emergency Patient"}
                </div>
                <div>
                  <strong>Symptoms:</strong> {assigningEmergency.symptoms}
                </div>
                <div>
                  <strong>Priority:</strong> {assigningEmergency.priority}
                </div>
              </div>

              {availableAmbulances.length === 0 ? (
                <div className="hosp-modal-no-amb">
                  <AlertTriangle size={24} />
                  <p>
                    No ambulances are currently <strong>AVAILABLE</strong> in your hospital fleet.
                    Please wait for an active unit to complete its trip or arrange medical diversion.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleAssignAmbulance}>
                  <label htmlFor="ambulance-select" className="hosp-field-label">
                    Select Available Ambulance Unit:
                  </label>
                  <div className="hosp-amb-selection-list">
                    {availableAmbulances.map((amb) => (
                      <label
                        key={amb.id}
                        className={`hosp-amb-radio-card ${
                          selectedAmbulanceId === amb.id ? "selected" : ""
                        }`}
                      >
                        <input
                          type="radio"
                          name="selectedAmbulance"
                          value={amb.id}
                          checked={selectedAmbulanceId === amb.id}
                          onChange={() => setSelectedAmbulanceId(amb.id)}
                          required
                        />
                        <div className="hosp-radio-content">
                          <div className="hosp-radio-top">
                            <span className="hosp-radio-veh">{amb.vehicleNo}</span>
                            <span className="hosp-radio-type">{amb.ambulanceType}</span>
                          </div>
                          <div className="hosp-radio-driver">
                            <User size={13} />
                            <span>
                              Driver: {amb.driver?.user?.name || "No driver assigned"} &bull;{" "}
                              {amb.driver?.user?.phone || "No phone on file"}
                            </span>
                          </div>
                        </div>
                      </label>
                    ))}
                  </div>

                  <div className="hosp-modal-actions">
                    <button
                      type="button"
                      className="hosp-modal-cancel-btn"
                      onClick={() => setAssigningEmergency(null)}
                      disabled={submittingAssign}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="hosp-modal-confirm-btn"
                      disabled={!selectedAmbulanceId || submittingAssign}
                    >
                      <Send size={16} />
                      {submittingAssign ? "Dispatching Unit..." : "Confirm & Dispatch"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}

        {/* Modal: Divert / Reject Emergency */}
        {rejectingEmergencyId && (
          <div className="hosp-modal-overlay">
            <div className="hosp-modal-card" role="dialog" aria-modal="true">
              <div className="hosp-modal-header">
                <div>
                  <h3>Divert / Reject Emergency</h3>
                  <p>Specify medical reason for diverting this emergency.</p>
                </div>
                <button
                  type="button"
                  className="hosp-modal-close"
                  onClick={() => setRejectingEmergencyId(null)}
                >
                  <X size={20} />
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleReject(rejectingEmergencyId);
                }}
              >
                <label htmlFor="reject-reason" className="hosp-field-label">
                  Reason for Rejection / Diversion:
                </label>
                <textarea
                  id="reject-reason"
                  rows={4}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="e.g. ICU bed capacity reached, trauma bay diversion to regional center"
                  required
                  className="hosp-textarea"
                />

                <div className="hosp-modal-actions">
                  <button
                    type="button"
                    className="hosp-modal-cancel-btn"
                    onClick={() => setRejectingEmergencyId(null)}
                    disabled={submittingReject}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="hosp-modal-reject-confirm-btn"
                    disabled={submittingReject}
                  >
                    {submittingReject ? "Diverting..." : "Confirm Rejection"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Drawer: Emergency Details */}
        {(detailLoading || detailEmergency) && (
          <div
            className="hosp-modal-overlay"
            onClick={() => !detailLoading && setDetailEmergency(null)}
            style={{ justifyContent: "flex-end", padding: 0 }}
          >
            <div
              className="hosp-modal-card"
              onClick={(e) => e.stopPropagation()}
              style={{
                width: "100%",
                maxWidth: "560px",
                height: "100vh",
                maxHeight: "100vh",
                borderRadius: 0,
                overflowY: "auto",
                display: "flex",
                flexDirection: "column",
                gap: "14px",
              }}
            >
              <div className="hosp-modal-header">
                <div>
                  <h3>Emergency Case Details</h3>
                  <p>{detailEmergency ? `ID: ${detailEmergency.id}` : "Loading emergency record..."}</p>
                </div>
                <button
                  type="button"
                  className="hosp-modal-close"
                  onClick={() => setDetailEmergency(null)}
                >
                  <X size={20} />
                </button>
              </div>

              {detailLoading ? (
                <div style={{ padding: "24px", textAlign: "center", color: "#64748b" }}>
                  Loading patient & triage details...
                </div>
              ) : detailEmergency ? (
                <div style={{ display: "grid", gap: "14px", paddingBottom: "20px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "12px", padding: "12px", background: "#f8fafc", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
                    <div style={{ width: "48px", height: "48px", borderRadius: "999px", overflow: "hidden", background: "#e2e8f0", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      {detailEmergency.patient?.user?.profilePhotoUrl ? (
                        <img
                          src={resolveAssetUrl(detailEmergency.patient.user.profilePhotoUrl)}
                          alt={detailEmergency.patient?.user?.name || "Patient"}
                          style={{ width: "100%", height: "100%", objectFit: "cover" }}
                        />
                      ) : (
                        <User size={22} color="#475569" />
                      )}
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: "16px", color: "#0f172a" }}>
                        {detailEmergency.patient?.user?.name || "Patient"}
                      </div>
                      <div style={{ fontSize: "13px", color: "#475569" }}>
                        {detailEmergency.patient?.user?.phone || "No phone on record"}
                        {detailEmergency.patient?.user?.phoneVerified ? " • Verified" : ""}
                      </div>
                    </div>
                  </div>

                  <div style={{ padding: "12px", borderRadius: "10px", border: "1px solid #e2e8f0", display: "grid", gap: "6px", fontSize: "13px" }}>
                    <div><strong>Status:</strong> {detailEmergency.status}</div>
                    <div><strong>Triage Priority:</strong> {detailEmergency.severity || "URGENT"}</div>
                    <div><strong>Requested At:</strong> {new Date(detailEmergency.createdAt).toLocaleString()}</div>
                    <div><strong>Symptoms / Description:</strong> {detailEmergency.description || "Not provided"}</div>
                    <div><strong>Blood Group:</strong> {detailEmergency.patient?.bloodGroup || "Not available"}</div>
                    <div><strong>Emergency Contact:</strong> {detailEmergency.patient?.emergencyContact || "Not available"}</div>
                    {detailEmergency.aiExplanation && (
                      <div style={{ marginTop: "4px", padding: "8px", background: "#f0fdfa", borderRadius: "8px", color: "#115e59" }}>
                        <strong>AI Triage & Decision Log:</strong>
                        <div style={{ whiteSpace: "pre-wrap", marginTop: "4px" }}>{detailEmergency.aiExplanation}</div>
                      </div>
                    )}
                  </div>

                  {detailEmergency.latitude != null && detailEmergency.longitude != null && (
                    <div style={{ padding: "12px", borderRadius: "10px", border: "1px solid #e2e8f0", fontSize: "13px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                      <span>
                        <MapPin size={14} style={{ verticalAlign: "middle", marginRight: "4px" }} />
                        GPS: {Number(detailEmergency.latitude).toFixed(5)}, {Number(detailEmergency.longitude).toFixed(5)}
                      </span>
                      <a
                        href={`https://www.google.com/maps?q=${detailEmergency.latitude},${detailEmergency.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        style={{ color: "#07858D", fontWeight: 600, textDecoration: "none" }}
                      >
                        Open in Google Maps
                      </a>
                    </div>
                  )}

                  {/* Clinical Triage Assessment (5-Level Protocol) */}
                  <form onSubmit={handleSubmitClinicalTriage} style={{ padding: "12px", borderRadius: "10px", border: "1px solid #e2e8f0", display: "grid", gap: "8px" }}>
                    <strong style={{ fontSize: "13px" }}>Clinical Triage Assessment (5-Level Protocol)</strong>
                    {drawerError && (
                      <div style={{ padding: "8px 10px", borderRadius: "8px", background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: "12px" }}>
                        {drawerError}
                      </div>
                    )}
                    {drawerSuccess && (
                      <div style={{ padding: "8px 10px", borderRadius: "8px", background: "#ecfdf5", border: "1px solid #a7f3d0", color: "#047857", fontSize: "12px" }}>
                        {drawerSuccess}
                      </div>
                    )}
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "6px" }}>
                      <input type="number" placeholder="SBP (mmHg)" value={vitalsForm.bpSystolic} onChange={(e) => setVitalsForm((p) => ({ ...p, bpSystolic: e.target.value }))} style={{ padding: "6px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "12px" }} />
                      <input type="number" placeholder="DBP (mmHg)" value={vitalsForm.bpDiastolic} onChange={(e) => setVitalsForm((p) => ({ ...p, bpDiastolic: e.target.value }))} style={{ padding: "6px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "12px" }} />
                      <input type="number" placeholder="HR (bpm)" value={vitalsForm.heartRate} onChange={(e) => setVitalsForm((p) => ({ ...p, heartRate: e.target.value }))} style={{ padding: "6px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "12px" }} />
                      <input type="number" placeholder="SpO2 (%)" value={vitalsForm.spo2} onChange={(e) => setVitalsForm((p) => ({ ...p, spo2: e.target.value }))} style={{ padding: "6px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "12px" }} />
                      <input type="number" placeholder="RR (/min)" value={vitalsForm.respiratoryRate} onChange={(e) => setVitalsForm((p) => ({ ...p, respiratoryRate: e.target.value }))} style={{ padding: "6px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "12px" }} />
                      <input type="number" step="0.1" placeholder="Temp (°C)" value={vitalsForm.temperature} onChange={(e) => setVitalsForm((p) => ({ ...p, temperature: e.target.value }))} style={{ padding: "6px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "12px" }} />
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
                      <select value={vitalsForm.consciousnessLevel} onChange={(e) => setVitalsForm((p) => ({ ...p, consciousnessLevel: e.target.value }))} style={{ padding: "6px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "12px" }}>
                        <option value="ALERT">Alert (A)</option>
                        <option value="VOICE">Voice (V)</option>
                        <option value="PAIN">Pain (P)</option>
                        <option value="UNRESPONSIVE">Unresponsive (U)</option>
                      </select>
                      <input type="number" min="0" max="10" placeholder="Pain (0-10)" value={vitalsForm.painScore} onChange={(e) => setVitalsForm((p) => ({ ...p, painScore: e.target.value }))} style={{ padding: "6px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "12px" }} />
                    </div>
                    <input type="text" placeholder="Allergies / Medical History" value={vitalsForm.allergies} onChange={(e) => setVitalsForm((p) => ({ ...p, allergies: e.target.value }))} style={{ padding: "6px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "12px" }} />
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
                      <select value={vitalsForm.assignedLevel} onChange={(e) => setVitalsForm((p) => ({ ...p, assignedLevel: e.target.value }))} style={{ padding: "6px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "12px" }}>
                        <option value="">Auto-Recommend (1-5)</option>
                        <option value="1">Level 1: Resuscitation</option>
                        <option value="2">Level 2: Emergency</option>
                        <option value="3">Level 3: Urgent</option>
                        <option value="4">Level 4: Less Urgent</option>
                        <option value="5">Level 5: Non-Urgent</option>
                      </select>
                      <input type="text" placeholder="Override Reason (if changed)" value={vitalsForm.overrideReason} onChange={(e) => setVitalsForm((p) => ({ ...p, overrideReason: e.target.value }))} style={{ padding: "6px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "12px" }} />
                    </div>
                    <button type="submit" disabled={triageBusy} style={{ padding: "8px 12px", borderRadius: "8px", border: "none", background: "#07858D", color: "#ffffff", fontWeight: 600, fontSize: "12px", cursor: "pointer" }}>
                      {triageBusy ? "Recording..." : "Record Clinical Triage"}
                    </button>
                    {allocatedBed && (
                      <div style={{ fontSize: "12px", color: "#0f766e", fontWeight: 600 }}>
                        Allocated Bed: {allocatedBed.bedNumber} ({allocatedBed.ward})
                      </div>
                    )}
                    {triageHistory.length > 0 && (
                      <div style={{ fontSize: "12px", color: "#334155", borderTop: "1px solid #e2e8f0", paddingTop: "10px", display: "grid", gap: "8px" }}>
                        <div style={{ padding: "10px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #cbd5e1", display: "grid", gap: "6px" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "4px" }}>
                            <strong>Latest Assessment: Level {triageHistory[0].assignedLevel} (Recommended: Level {triageHistory[0].recommendedLevel})</strong>
                            <span style={{ color: "#64748b" }}>{new Date(triageHistory[0].createdAt).toLocaleString()}</span>
                          </div>
                          <div style={{ color: "#475569" }}>
                            Assessed by: <strong>{triageHistory[0].assessorName || "Clinician"}</strong>
                            {hospital?.name ? ` • ${hospital.name}` : ""}
                          </div>
                          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", fontSize: "11px" }}>
                            {(triageHistory[0].bpSystolic != null || triageHistory[0].bpDiastolic != null) && (
                              <span><strong>BP:</strong> {triageHistory[0].bpSystolic ?? "—"}/{triageHistory[0].bpDiastolic ?? "—"} mmHg</span>
                            )}
                            {triageHistory[0].heartRate != null && <span><strong>HR:</strong> {triageHistory[0].heartRate} bpm</span>}
                            {triageHistory[0].spo2 != null && <span><strong>SpO2:</strong> {triageHistory[0].spo2}%</span>}
                            {triageHistory[0].respiratoryRate != null && <span><strong>RR:</strong> {triageHistory[0].respiratoryRate}/min</span>}
                            {triageHistory[0].temperature != null && <span><strong>Temp:</strong> {triageHistory[0].temperature}°C</span>}
                            {triageHistory[0].consciousnessLevel && <span><strong>AVPU:</strong> {triageHistory[0].consciousnessLevel}</span>}
                            {triageHistory[0].painScore != null && <span><strong>Pain:</strong> {triageHistory[0].painScore}/10</span>}
                          </div>
                          {triageHistory[0].allergies && (
                            <div><strong>Allergies / History:</strong> {triageHistory[0].allergies}</div>
                          )}
                          {triageHistory[0].overrideReason && (
                            <div><strong>Override Reason:</strong> {triageHistory[0].overrideReason}</div>
                          )}
                          {Array.isArray(triageHistory[0].redFlags) && triageHistory[0].redFlags.length > 0 && (
                            <div style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
                              {triageHistory[0].redFlags.map((rf, idx) => (
                                <span key={idx} style={{ padding: "2px 6px", borderRadius: "6px", background: "#fef2f2", color: "#b91c1c", border: "1px solid #fecaca", fontSize: "11px", fontWeight: 600 }}>
                                  {rf}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        {triageHistory.length > 1 && (
                          <details>
                            <summary style={{ cursor: "pointer", fontWeight: 600, color: "#07858D" }}>
                              Assessment History ({triageHistory.length} total)
                            </summary>
                            <div style={{ display: "grid", gap: "6px", marginTop: "6px" }}>
                              {triageHistory.slice(1).map((item) => (
                                <div key={item.id} style={{ padding: "8px", borderRadius: "6px", border: "1px solid #e2e8f0", background: "#ffffff", display: "grid", gap: "4px", fontSize: "11px" }}>
                                  <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "4px" }}>
                                    <strong>Level {item.assignedLevel} (Rec: {item.recommendedLevel}) • {item.assessorName || "Clinician"}</strong>
                                    <span style={{ color: "#64748b" }}>{new Date(item.createdAt).toLocaleString()}</span>
                                  </div>
                                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                                    {(item.bpSystolic != null || item.bpDiastolic != null) && (
                                      <span>BP: {item.bpSystolic ?? "—"}/{item.bpDiastolic ?? "—"}</span>
                                    )}
                                    {item.heartRate != null && <span>HR: {item.heartRate}</span>}
                                    {item.spo2 != null && <span>SpO2: {item.spo2}%</span>}
                                    {item.respiratoryRate != null && <span>RR: {item.respiratoryRate}</span>}
                                    {item.temperature != null && <span>Temp: {item.temperature}°C</span>}
                                    {item.painScore != null && <span>Pain: {item.painScore}/10</span>}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </details>
                        )}
                      </div>
                    )}
                  </form>

                  {/* Triage Review & Override */}
                  <div style={{ padding: "12px", borderRadius: "10px", border: "1px solid #e2e8f0", display: "grid", gap: "8px" }}>
                    <strong style={{ fontSize: "13px" }}>Clinical Triage Review</strong>
                    {drawerError && (
                      <div style={{ padding: "8px 10px", borderRadius: "8px", background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: "12px" }}>
                        {drawerError}
                      </div>
                    )}
                    {drawerSuccess && (
                      <div style={{ padding: "8px 10px", borderRadius: "8px", background: "#ecfdf5", border: "1px solid #a7f3d0", color: "#047857", fontSize: "12px" }}>
                        {drawerSuccess}
                      </div>
                    )}
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      <select
                        value={triageSeverity}
                        onChange={(e) => setTriageSeverity(e.target.value)}
                        style={{ padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px" }}
                      >
                        <option value="CRITICAL">CRITICAL</option>
                        <option value="URGENT">URGENT</option>
                        <option value="MODERATE">MODERATE</option>
                        <option value="LOW">LOW</option>
                      </select>
                      <button
                        type="button"
                        disabled={triageBusy}
                        onClick={() => handleTriageAction(detailEmergency.id, "CONFIRM", detailEmergency.severity)}
                        style={{ padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#ffffff", fontWeight: 600, fontSize: "13px", cursor: "pointer" }}
                      >
                        Confirm Triage
                      </button>
                      <button
                        type="button"
                        disabled={triageBusy}
                        onClick={() => handleTriageAction(detailEmergency.id, "ESCALATE", "CRITICAL")}
                        style={{ padding: "8px 12px", borderRadius: "8px", border: "none", background: "#dc2626", color: "#ffffff", fontWeight: 600, fontSize: "13px", cursor: "pointer" }}
                      >
                        Escalate to CRITICAL
                      </button>
                    </div>
                    <input
                      type="text"
                      placeholder="Mandatory reason for changing/escalating priority"
                      value={triageReason}
                      onChange={(e) => setTriageReason(e.target.value)}
                      style={{ padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px" }}
                    />
                    <button
                      type="button"
                      disabled={triageBusy}
                      onClick={() => handleTriageAction(detailEmergency.id, "CHANGE", triageSeverity)}
                      style={{ padding: "8px 12px", borderRadius: "8px", border: "none", background: "#07858D", color: "#ffffff", fontWeight: 600, fontSize: "13px", cursor: "pointer" }}
                    >
                      {triageBusy ? "Updating..." : "Change Priority"}
                    </button>
                    {reviewHistory.length > 0 && (
                      <div style={{ borderTop: "1px solid #e2e8f0", paddingTop: "8px", display: "grid", gap: "4px", fontSize: "11px", color: "#334155" }}>
                        <strong>Triage Review History ({reviewHistory.length})</strong>
                        {reviewHistory.map((rev) => (
                          <div key={rev.id} style={{ padding: "6px 8px", borderRadius: "6px", background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                            <div>
                              <strong>{rev.metadata?.action || rev.action}</strong>: {rev.metadata?.previousPriority || "—"} → <strong>{rev.metadata?.newPriority || "—"}</strong> • {rev.metadata?.reviewerName || "Clinician"}
                            </div>
                            {rev.metadata?.reason && <div>Reason: {rev.metadata.reason}</div>}
                            <div style={{ color: "#64748b" }}>{new Date(rev.createdAt).toLocaleString()}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Quick Actions */}
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    {detailEmergency.status === "REQUESTED" && (
                      <button
                        type="button"
                        className="hosp-btn-accept"
                        onClick={() => handleAccept(detailEmergency.id)}
                      >
                        <CheckCircle2 size={16} /> Accept Emergency
                      </button>
                    )}
                    {(detailEmergency.status === "REQUESTED" || detailEmergency.status === "HOSPITAL_ASSIGNED") && (
                      <>
                        <button
                          type="button"
                          className="hosp-btn-assign"
                          onClick={() => {
                            setDetailEmergency(null);
                            openAssignModal(detailEmergency);
                          }}
                        >
                          <Ambulance size={16} /> Assign Ambulance
                        </button>
                        <button
                          type="button"
                          className="hosp-btn-reject"
                          onClick={() => {
                            setDetailEmergency(null);
                            setRejectingEmergencyId(detailEmergency.id);
                          }}
                        >
                          <XCircle size={16} /> Divert / Reject
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        )}
        {/* Modal: Admit Patient to Bed */}
        {admitBed && (
          <div className="hosp-modal-overlay" onClick={() => setAdmitBed(null)}>
            <div className="hosp-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: "520px", width: "100%" }}>
              <div className="hosp-modal-header">
                <div>
                  <h3>Admit Patient to {admitBed.bedNumber}</h3>
                  <p>Ward: {admitBed.ward}</p>
                </div>
                <button type="button" className="hosp-modal-close" onClick={() => setAdmitBed(null)}><X size={20} /></button>
              </div>
              <form onSubmit={handleSearchPatients} style={{ display: "flex", gap: "8px", marginBottom: "12px" }}>
                <input
                  type="text"
                  placeholder="Search patient by name, phone, or ID..."
                  value={patientSearchQ}
                  onChange={(e) => setPatientSearchQ(e.target.value)}
                  style={{ flex: 1, padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px" }}
                />
                <button type="submit" style={{ padding: "8px 14px", borderRadius: "8px", border: "none", background: "#07858D", color: "#fff", fontWeight: 600, fontSize: "13px", cursor: "pointer" }}>
                  Search
                </button>
              </form>
              {patientSearchResults.length > 0 && (
                <div style={{ display: "grid", gap: "6px", marginBottom: "12px", maxHeight: "150px", overflowY: "auto" }}>
                  {patientSearchResults.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedPatient(p)}
                      style={{
                        textAlign: "left",
                        padding: "8px 10px",
                        borderRadius: "8px",
                        border: selectedPatient?.id === p.id ? "2px solid #07858D" : "1px solid #cbd5e1",
                        background: selectedPatient?.id === p.id ? "#f0fdfa" : "#fff",
                        cursor: "pointer",
                        fontSize: "12px",
                      }}
                    >
                      <strong>{p.user?.name}</strong> • {p.user?.phone || p.user?.email} • ID: {p.id}
                    </button>
                  ))}
                </div>
              )}
              {selectedPatient && (
                <form onSubmit={handleAdmitPatient} style={{ display: "grid", gap: "10px" }}>
                  <div style={{ padding: "8px 10px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #e2e8f0", fontSize: "12px" }}>
                    <strong>Selected:</strong> {selectedPatient.user?.name} ({selectedPatient.gender || "N/A"}) • {selectedPatient.user?.phone || "No phone"}
                  </div>
                  {(overview?.staff?.doctors || []).length === 0 ? (
                    <div style={{ padding: "8px 10px", borderRadius: "8px", background: "#fffbeb", border: "1px solid #fde68a", color: "#92400e", fontSize: "12px" }}>
                      No verified doctors affiliated with this hospital yet. Approve a doctor in the <strong>Staff</strong> tab first.
                    </div>
                  ) : (
                    <select
                      value={admitForm.admittingDoctorId}
                      onChange={(e) => {
                        const doc = (overview?.staff?.doctors || []).find((d) => d.id === e.target.value);
                        setAdmitForm((p) => ({
                          ...p,
                          admittingDoctorId: e.target.value,
                          admittingDoctor: doc?.name || "",
                          department: doc?.department || p.department,
                        }));
                      }}
                      required
                      style={{ padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px" }}
                    >
                      <option value="">Select Affiliated Doctor (Required)</option>
                      {(overview?.staff?.doctors || []).map((doc) => (
                        <option key={doc.id} value={doc.id}>
                          Dr. {doc.name} — {doc.specialization} ({doc.department || "General"})
                        </option>
                      ))}
                    </select>
                  )}
                  <input type="text" placeholder="Department" value={admitForm.department} onChange={(e) => setAdmitForm((p) => ({ ...p, department: e.target.value }))} style={{ padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px" }} />
                  <input type="text" placeholder="Admission Reason / Diagnosis" value={admitForm.admissionReason} onChange={(e) => setAdmitForm((p) => ({ ...p, admissionReason: e.target.value }))} required style={{ padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px" }} />
                  <button type="submit" disabled={savingBed} style={{ padding: "10px", borderRadius: "8px", border: "none", background: "#07858D", color: "#fff", fontWeight: 600, fontSize: "13px", cursor: "pointer" }}>
                    {savingBed ? "Admitting..." : "Confirm Admission"}
                  </button>
                </form>
              )}
            </div>
          </div>
        )}

        {/* Modal: Transfer Patient */}
        {transferBed && (
          <div className="hosp-modal-overlay" onClick={() => setTransferBed(null)}>
            <div className="hosp-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: "460px", width: "100%" }}>
              <div className="hosp-modal-header">
                <div>
                  <h3>Transfer {transferBed.patientName}</h3>
                  <p>From {transferBed.bedNumber} ({transferBed.ward})</p>
                </div>
                <button type="button" className="hosp-modal-close" onClick={() => setTransferBed(null)}><X size={20} /></button>
              </div>
              <form onSubmit={handleTransferPatient} style={{ display: "grid", gap: "10px" }}>
                <select value={transferTargetId} onChange={(e) => setTransferTargetId(e.target.value)} required style={{ padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px" }}>
                  <option value="">Select Available Target Bed</option>
                  {beds.filter((b) => b.status === "AVAILABLE" && b.id !== transferBed.id).map((b) => (
                    <option key={b.id} value={b.id}>{b.bedNumber} ({b.ward})</option>
                  ))}
                </select>
                <input type="text" placeholder="Transfer Reason" value={transferReason} onChange={(e) => setTransferReason(e.target.value)} style={{ padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px" }} />
                <button type="submit" disabled={savingBed} style={{ padding: "10px", borderRadius: "8px", border: "none", background: "#07858D", color: "#fff", fontWeight: 600, fontSize: "13px", cursor: "pointer" }}>
                  {savingBed ? "Transferring..." : "Confirm Transfer"}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Discharge Patient */}
        {dischargeBed && (
          <div className="hosp-modal-overlay" onClick={() => setDischargeBed(null)}>
            <div className="hosp-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: "460px", width: "100%" }}>
              <div className="hosp-modal-header">
                <div>
                  <h3>Discharge {dischargeBed.patientName}</h3>
                  <p>Bed {dischargeBed.bedNumber} ({dischargeBed.ward})</p>
                </div>
                <button type="button" className="hosp-modal-close" onClick={() => setDischargeBed(null)}><X size={20} /></button>
              </div>
              <form onSubmit={handleDischargePatient} style={{ display: "grid", gap: "10px" }}>
                <input type="text" placeholder="Discharging Doctor" value={dischargeForm.dischargingDoctor} onChange={(e) => setDischargeForm((p) => ({ ...p, dischargingDoctor: e.target.value }))} required style={{ padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px" }} />
                <input type="text" placeholder="Final Diagnosis Summary" value={dischargeForm.diagnosisSummary} onChange={(e) => setDischargeForm((p) => ({ ...p, diagnosisSummary: e.target.value }))} required style={{ padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px" }} />
                <textarea placeholder="Discharge Summary & Follow-up" rows={3} value={dischargeForm.dischargeSummary} onChange={(e) => setDischargeForm((p) => ({ ...p, dischargeSummary: e.target.value }))} required style={{ padding: "8px 10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px" }} />
                <button type="submit" disabled={savingBed} style={{ padding: "10px", borderRadius: "8px", border: "none", background: "#b91c1c", color: "#fff", fontWeight: 600, fontSize: "13px", cursor: "pointer" }}>
                  {savingBed ? "Discharging..." : "Confirm Discharge & Release Bed"}
                </button>
              </form>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
