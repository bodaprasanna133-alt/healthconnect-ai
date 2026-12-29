import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { connectSocket } from "../../../lib/socket";
import {
  Activity,
  Ambulance,
  CalendarDays,
  FileText,
  Hospital,
  Pill,
  Stethoscope,
  ArrowRight,
  ShieldCheck,
  Navigation,
  Home,
  PhoneCall,
  Clock,
  Sparkles,
  PlusCircle,
  TrendingUp,
  CheckCircle2,
  AlertTriangle,
  HeartPulse,
  Info,
  RefreshCw,
} from "lucide-react";
import PatientSidebar from "../../layout/PatientSidebar";
import { useAuth } from "../../../context/AuthContext";
import api, { resolveAssetUrl } from "../../../lib/api";
import "./PatientDashboard.css";

export default function PatientDashboard() {
  const { user } = useAuth();
  const [activeAmbulanceTrip, setActiveAmbulanceTrip] = useState(null);
  const [activeEmergency, setActiveEmergency] = useState(null);
  const [upcomingAppointments, setUpcomingAppointments] = useState([]);
  const [appointmentCounts, setAppointmentCounts] = useState({ total: 0, pending: 0, confirmed: 0 });
  const [recordsCount, setRecordsCount] = useState({ records: 0, reports: 0, prescriptions: 0 });
  const [patientProfile, setPatientProfile] = useState(null);
  const [screeningData, setScreeningData] = useState(null);
  const [screeningLoading, setScreeningLoading] = useState(false);
  const [screeningError, setScreeningError] = useState("");
  const [runningScreening, setRunningScreening] = useState(false);
  const [completionRequests, setCompletionRequests] = useState([]);
  const [devOtps, setDevOtps] = useState({});
  const [completedBanner, setCompletedBanner] = useState("");
  const [bedDiscovery, setBedDiscovery] = useState(null);
  const [bedWardFilter, setBedWardFilter] = useState("");

  const refreshPatientAppointments = useCallback(async () => {
    if (user?.role !== "PATIENT") return;
    try {
      const apptRes = await api.get("/appointments/my");
      if (apptRes.data?.success && Array.isArray(apptRes.data.appointments)) {
        const all = apptRes.data.appointments;
        const pending = all.filter((a) => a.status === "PENDING").length;
        const confirmed = all.filter((a) => a.status === "CONFIRMED" || a.status === "SCHEDULED").length;
        setAppointmentCounts({
          total: all.length,
          pending,
          confirmed,
        });

        const upcoming = all
          .filter((a) => a.status === "PENDING" || a.status === "CONFIRMED" || a.status === "SCHEDULED")
          .sort((a, b) => new Date(a.appointmentAt) - new Date(b.appointmentAt))
          .slice(0, 4);
        setUpcomingAppointments(upcoming);

        const pendingVerification = all.filter(
          (a) => a.status === "CONFIRMED" && a.completionStatus === "OTP_SENT"
        );
        setCompletionRequests(pendingVerification);
      }
    } catch {
      // Ignore polling error
    }
  }, [user?.role]);

  useEffect(() => {
    if (user?.role !== "PATIENT") return undefined;
    const socket = connectSocket();

    const handleCompletionRequested = (payload) => {
      if (payload?.appointmentId && payload?.devOtp) {
        setDevOtps((prev) => ({ ...prev, [payload.appointmentId]: payload.devOtp }));
      }
      refreshPatientAppointments();
    };
    socket.on("appointment:completion_requested", handleCompletionRequested);

    socket.on("appointment:completion_verified", () => {
      setCompletedBanner("Consultation Completed");
      refreshPatientAppointments();
      setTimeout(() => setCompletedBanner(""), 8000);
    });

    const intervalId = setInterval(() => {
      refreshPatientAppointments();
    }, 15000);

    const handleEmergencyRealtime = () => {
      refreshPatientAppointments();
    };
    socket.on("emergency:notifications-updated", handleEmergencyRealtime);
    socket.on("emergency:update", handleEmergencyRealtime);
    socket.on("trip:status_update", handleEmergencyRealtime);

    return () => {
      clearInterval(intervalId);
      socket.off("appointment:completion_requested", handleCompletionRequested);
      socket.off("emergency:notifications-updated", handleEmergencyRealtime);
      socket.off("emergency:update", handleEmergencyRealtime);
      socket.off("trip:status_update", handleEmergencyRealtime);
    };
  }, [user?.role, refreshPatientAppointments]);

  const [cancellingEmergency, setCancellingEmergency] = useState(false);
  const [bedConfirmHospital, setBedConfirmHospital] = useState(null);
  const [submittingBedRequest, setSubmittingBedRequest] = useState(false);
  const [bedRequestSuccess, setBedRequestSuccess] = useState(null);
  const [bedRequestError, setBedRequestError] = useState("");

  async function handleCancelEmergency(emergencyId) {
    const reason = window.prompt("Please enter a mandatory reason for cancelling this emergency:");
    if (!reason || !reason.trim()) return;
    if (!window.confirm("Are you sure you want to cancel this emergency request?")) return;
    setCancellingEmergency(true);
    try {
      const res = await api.patch(`/emergencies/${emergencyId}/cancel`, { reason: reason.trim() });
      if (res.data?.success) {
        await refreshPatientAppointments();
      }
    } catch (err) {
      alert(err.response?.data?.message || "Unable to cancel emergency request.");
    } finally {
      setCancellingEmergency(false);
    }
  }

  const loadEmergencyBedDiscovery = useCallback(async () => {
    if (user?.role !== "PATIENT") return;
    try {
      const q = bedWardFilter ? `?ward=${encodeURIComponent(bedWardFilter)}` : "";
      const res = await api.get(`/emergencies/bed-discovery${q}`);
      if (res.data?.success) {
        setBedDiscovery(res.data);
      }
    } catch {
      setBedDiscovery(null);
    }
  }, [user?.role, bedWardFilter]);

  useEffect(() => {
    loadEmergencyBedDiscovery();
  }, [loadEmergencyBedDiscovery]);

  useEffect(() => {
    let active = true;

    async function loadDashboardData() {
      try {
        // 1. Check for ongoing ambulance trip
        if (user?.role === "PATIENT") {
          try {
            const tripRes = await api.get("/ambulances/my");
            if (active && tripRes.data?.success && Array.isArray(tripRes.data.trips)) {
              const ongoing = tripRes.data.trips.find(
                (t) => t.status !== "COMPLETED" && t.status !== "CANCELLED"
              );
              if (ongoing) setActiveAmbulanceTrip(ongoing);
            }
          } catch {
            // Ignore if error
          }

          // 2. Fetch appointments (include both PENDING awaiting doctor confirmation and CONFIRMED)
          try {
            const apptRes = await api.get("/appointments/my");
            if (active && apptRes.data?.success && Array.isArray(apptRes.data.appointments)) {
              const all = apptRes.data.appointments;
              const pending = all.filter((a) => a.status === "PENDING").length;
              const confirmed = all.filter((a) => a.status === "CONFIRMED" || a.status === "SCHEDULED").length;
              setAppointmentCounts({
                total: all.length,
                pending,
                confirmed,
              });

              const upcoming = all
                .filter((a) => a.status === "PENDING" || a.status === "CONFIRMED" || a.status === "SCHEDULED")
                .sort((a, b) => new Date(a.appointmentAt) - new Date(b.appointmentAt))
                .slice(0, 4);
              setUpcomingAppointments(upcoming);
              setCompletionRequests(
                all.filter((a) => a.status === "CONFIRMED" && a.completionStatus === "OTP_SENT")
              );
            }
          } catch {
            // Ignore if error
          }

          // 3. Fetch medical record counts
          try {
            const [recRes, repRes, rxRes] = await Promise.allSettled([
              api.get("/medical/records"),
              api.get("/medical/reports"),
              api.get("/medical/prescriptions"),
            ]);
            if (active) {
              setRecordsCount({
                records: recRes.status === "fulfilled" && recRes.value.data?.records ? recRes.value.data.records.length : 0,
                reports: repRes.status === "fulfilled" && repRes.value.data?.reports ? repRes.value.data.reports.length : 0,
                prescriptions: rxRes.status === "fulfilled" && rxRes.value.data?.prescriptions ? rxRes.value.data.prescriptions.length : 0,
              });
            }
          } catch {
            // Ignore
          }

          // 4. Fetch patient profile for blood group & details
          try {
            const profRes = await api.get("/patients/profile");
            if (active && profRes.data?.success && profRes.data.patient) {
              setPatientProfile(profRes.data.patient);
            }
          } catch {
            // Ignore
          }

          // 5. Fetch health screening summary & clinical risk indicators
          try {
            setScreeningLoading(true);
            const screenRes = await api.get("/health-ai/screening/dashboard");
            if (active && screenRes.data?.success && screenRes.data.screening) {
              setScreeningData(screenRes.data.screening);
            }
          } catch (err) {
            console.warn("Could not load health screening data for dashboard:", err);
          } finally {
            if (active) setScreeningLoading(false);
          }
        }
      } catch {
        // Ignore
      }
    }

    loadDashboardData();

    return () => {
      active = false;
    };
  }, [user?.role]);

  const handleQuickRunScreening = async () => {
    try {
      setRunningScreening(true);
      setScreeningError("");
      const res = await api.post("/health-ai/screening/run");
      if (res.data?.success) {
        const screenRes = await api.get("/health-ai/screening/dashboard");
        if (screenRes.data?.success && screenRes.data.screening) {
          setScreeningData(screenRes.data.screening);
        }
      }
    } catch (err) {
      setScreeningError(err.response?.data?.message || "Failed to run risk assessment.");
    } finally {
      setRunningScreening(false);
    }
  };

  return (
    <div className="hc-dashboard-layout">
      {/* 1. Compact Vertical Sidebar */}
      <PatientSidebar />

      {/* 2. Main Dashboard Content Zone */}
      <main className="hc-dashboard-main">
        {/* Top Emergency Active Beacon Banner (if ongoing trip exists) */}
        {activeAmbulanceTrip && (
          <div className="dashboard-active-trip-banner">
            <div className="active-trip-left">
              <span className="hc-pulse-indicator emergency" />
              <div>
                <strong>Active Emergency Response in Progress</strong>
                <p>
                  Ambulance <b>{activeAmbulanceTrip.ambulance?.vehicleNo || "Assigned"}</b> &bull; Status:{" "}
                  <span>{activeAmbulanceTrip.status.replaceAll("_", " ")}</span>
                </p>
              </div>
            </div>
            <Link
              to={`/ambulance/track/${activeAmbulanceTrip.id}`}
              state={{ tripId: activeAmbulanceTrip.id, trip: activeAmbulanceTrip }}
              className="track-live-action"
            >
              <Navigation size={16} />
              <span>Track Live GPS Telemetry</span>
            </Link>
          </div>
        )}

        {/* Header Greeting & Patient Status Bar */}
        <section className="dashboard-header-bar">
          <div className="greeting-col">
            <div className="greeting-badge">
              <Sparkles size={14} className="sparkle-icon" />
              <span>CONNECTED CARE &mdash; PATIENT PORTAL</span>
            </div>
            <h1>Good day, {user?.name?.split(" ")[0] || "Patient"}</h1>
            <p>Your unified healthcare pathway and real-time medical services are ready.</p>
          </div>

          <div className="patient-quick-vitals">
            {patientProfile?.bloodGroup && (
              <div className="vital-chip">
                <span className="chip-label">Blood Group</span>
                <span className="chip-val">{patientProfile.bloodGroup}</span>
              </div>
            )}
            <div className="vital-chip">
              <span className="chip-label">Active Consultations</span>
              <span className="chip-val">
                {appointmentCounts.pending + appointmentCounts.confirmed}
                {appointmentCounts.pending > 0 && ` (${appointmentCounts.pending} Pending)`}
              </span>
            </div>
            <div className="vital-chip">
              <span className="chip-label">Status</span>
              <span className="chip-val verified">
                <ShieldCheck size={14} /> Verified Patient
              </span>
            </div>
            <Link to="/emergency" className="dashboard-sos-btn">
              <PhoneCall size={16} />
              <span>Emergency SOS</span>
            </Link>
          </div>
        </section>

        {/* Emergency Bed Discovery (Active Emergency Mode Only) */}
        {bedDiscovery && (
          <section className="dash-card" style={{ marginBottom: "20px", border: "1px solid #fecaca", background: "#fff5f5" }}>
            <div className="dash-card-header" style={{ flexWrap: "wrap", gap: "10px" }}>
              <div>
                <h2 style={{ color: "#991b1b", display: "flex", alignItems: "center", gap: "8px" }}>
                  <Hospital size={20} /> Emergency Bed Discovery
                </h2>
                <p style={{ margin: "4px 0 0", fontSize: "12px", color: "#7f1d1d" }}>
                  Verified hospitals with approved live bed capacity • Last updated:{" "}
                  {new Date(bedDiscovery.lastUpdated).toLocaleTimeString()}
                </p>
              </div>
              <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                <select
                  value={bedWardFilter}
                  onChange={(e) => setBedWardFilter(e.target.value)}
                  style={{ padding: "6px 10px", borderRadius: "8px", border: "1px solid #fca5a5", fontSize: "12px" }}
                >
                  <option value="">All Bed Types</option>
                  <option value="EMERGENCY">Emergency</option>
                  <option value="ICU">ICU</option>
                  <option value="CCU">CCU / Cardiac ICU</option>
                  <option value="GENERAL">General Ward</option>
                </select>
                <button
                  type="button"
                  onClick={loadEmergencyBedDiscovery}
                  style={{ padding: "6px 10px", borderRadius: "8px", border: "1px solid #fca5a5", background: "#ffffff", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}
                >
                  Refresh
                </button>
              </div>
            </div>

            {bedDiscovery.reservedBed && (
              <div style={{ marginTop: "10px", padding: "12px", borderRadius: "10px", background: "#ecfdf5", border: "1px solid #a7f3d0", color: "#065f46", fontSize: "13px" }}>
                <strong>Emergency Hospital Confirmation:</strong> Bed <strong>{bedDiscovery.reservedBed.bedNumber}</strong> ({bedDiscovery.reservedBed.ward}) is{" "}
                <strong>{bedDiscovery.reservedBed.status}</strong>
                {bedDiscovery.reservedBed.reservedUntil
                  ? ` until ${new Date(bedDiscovery.reservedBed.reservedUntil).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                  : ""}
                .
              </div>
            )}

            {bedDiscovery.hospitals?.length === 0 ? (
              <p style={{ fontSize: "13px", color: "#7f1d1d", marginTop: "8px" }}>
                No verified hospitals with approved available beds match your filter. (Hospital bed inventories must be approved by System Admin before appearing here.)
              </p>
            ) : (
              <div style={{ display: "grid", gap: "10px", marginTop: "10px" }}>
                {bedDiscovery.hospitals.map((h) => (
                  <div key={h.id} style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "12px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: "14px", color: "#0f172a" }}>
                        {h.name} {h.distanceKm != null ? `• ${h.distanceKm} km` : ""}{" "}
                        {h.estimatedTravelMinutes != null ? `(~${h.estimatedTravelMinutes} min approx.)` : ""}
                      </div>
                      <div style={{ fontSize: "12px", color: "#475569" }}>
                        {h.address || h.city || "Verified Hospital"} • {h.phone || "Emergency Desk"}
                      </div>
                      {h.suitabilityReason && (
                        <div style={{ fontSize: "12px", color: h.hasRequiredBed ? "#059669" : "#b45309", fontWeight: 600, marginTop: "2px" }}>
                          {h.suitabilityReason}
                        </div>
                      )}
                      <div style={{ fontSize: "12px", color: "#0f766e", marginTop: "4px", fontWeight: 600 }}>
                        Available: {h.availableBeds}/{h.totalBeds} • ICU: {h.wards?.ICU?.available || 0} • CCU: {h.wards?.CCU?.available || 0} • Emergency: {h.wards?.EMERGENCY?.available || 0}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={submittingBedRequest}
                      onClick={() => {
                        setBedRequestError("");
                        setBedConfirmHospital(h);
                      }}
                      style={{ padding: "8px 12px", borderRadius: "8px", border: "none", background: "#07858D", color: "#ffffff", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}
                    >
                      Request Emergency Bed
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Phase 13.2: Bed Request Confirmation Dialog */}
        {bedConfirmHospital && (
          <div style={{ position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: "16px" }}>
            <div style={{ background: "#ffffff", borderRadius: "12px", maxWidth: "440px", width: "100%", padding: "20px", boxShadow: "0 20px 25px -5px rgba(0,0,0,0.1)" }}>
              <h3 style={{ margin: "0 0 8px", color: "#0f172a" }}>Confirm Emergency Bed Request</h3>
              <p style={{ margin: "0 0 12px", fontSize: "14px", color: "#475569" }}>
                <strong>Hospital:</strong> {bedConfirmHospital.name}<br />
                <strong>Requested Ward:</strong> {bedWardFilter || "EMERGENCY"}<br />
                <strong>Emergency ID:</strong> {bedDiscovery.emergencyId}
              </p>
              {bedRequestError && (
                <div style={{ marginBottom: "10px", padding: "8px 10px", borderRadius: "6px", background: "#fef2f2", color: "#b91c1c", fontSize: "13px" }}>
                  {bedRequestError}
                </div>
              )}
              <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
                <button
                  type="button"
                  disabled={submittingBedRequest}
                  onClick={() => setBedConfirmHospital(null)}
                  style={{ padding: "8px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#ffffff", cursor: "pointer" }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submittingBedRequest}
                  onClick={async () => {
                    setSubmittingBedRequest(true);
                    setBedRequestError("");
                    try {
                      const res = await api.patch(`/emergencies/${bedDiscovery.emergencyId}/hospital`, {
                        hospitalId: bedConfirmHospital.id,
                        ward: bedWardFilter || "EMERGENCY",
                      });
                      if (res.data?.success) {
                        setBedRequestSuccess({
                          emergencyId: bedDiscovery.emergencyId,
                          hospitalName: bedConfirmHospital.name,
                          ward: bedWardFilter || "EMERGENCY",
                          status: res.data.emergency?.status || "HOSPITAL_ASSIGNED",
                          submittedAt: new Date().toLocaleString(),
                        });
                        setBedConfirmHospital(null);
                        await loadEmergencyBedDiscovery();
                        await refreshPatientAppointments();
                      }
                    } catch (err) {
                      setBedRequestError(err.response?.data?.message || "Unable to submit emergency bed request.");
                    } finally {
                      setSubmittingBedRequest(false);
                    }
                  }}
                  style={{ padding: "8px 14px", borderRadius: "8px", border: "none", background: "#07858D", color: "#ffffff", fontWeight: 600, cursor: "pointer" }}
                >
                  {submittingBedRequest ? "Submitting..." : "Submit Request"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Phase 13.2: Bed Request Success Popup */}
        {bedRequestSuccess && (
          <div style={{ position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: "16px" }}>
            <div style={{ background: "#ffffff", borderRadius: "12px", maxWidth: "460px", width: "100%", padding: "20px", border: "1px solid #86efac" }}>
              <h3 style={{ margin: "0 0 8px", color: "#166534" }}>Emergency Bed Request Sent!</h3>
              <p style={{ margin: "0 0 12px", fontSize: "14px", color: "#334155" }}>
                Your emergency bed request has been successfully sent to {bedRequestSuccess.hospitalName}. The hospital has been notified. You can track your request status below.
              </p>
              <div style={{ background: "#f0fdf4", padding: "10px 12px", borderRadius: "8px", fontSize: "13px", color: "#166534", marginBottom: "14px" }}>
                <div><strong>Emergency ID:</strong> {bedRequestSuccess.emergencyId}</div>
                <div><strong>Hospital:</strong> {bedRequestSuccess.hospitalName}</div>
                <div><strong>Requested Ward:</strong> {bedRequestSuccess.ward}</div>
                <div><strong>Status:</strong> {bedRequestSuccess.status}</div>
                <div><strong>Submitted:</strong> {bedRequestSuccess.submittedAt}</div>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <button
                  type="button"
                  onClick={() => setBedRequestSuccess(null)}
                  style={{ padding: "8px 16px", borderRadius: "8px", border: "none", background: "#166534", color: "#ffffff", fontWeight: 600, cursor: "pointer" }}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Phase 6: Hospital Emergency Notification & Response Status */}
        {activeEmergency && (activeEmergency.hospitalNotifications?.length > 0 || activeEmergency.hospital) && (
          <section className="dash-card" style={{ marginBottom: "20px", border: "1px solid #bfdbfe", background: "#eff6ff" }}>
            <div className="card-header">
              <h2>
                <Hospital size={20} /> Hospital Emergency Responses
              </h2>
              <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                <span className="pill-count">
                  {activeEmergency.hospitalNotifications?.length || 0} notified
                </span>
                {!["COMPLETED", "RESOLVED", "CANCELLED"].includes(activeEmergency.status) &&
                  activeEmergency.reservedBed?.status !== "OCCUPIED" && (
                    <button
                      type="button"
                      className="btn-secondary-sm"
                      style={{ color: "#b91c1c", borderColor: "#fecaca" }}
                      disabled={cancellingEmergency}
                      onClick={() => handleCancelEmergency(activeEmergency.id)}
                    >
                      {cancellingEmergency ? "Cancelling..." : "Cancel Emergency"}
                    </button>
                  )}
              </div>
            </div>

            {activeEmergency.hospital && (
              <div
                style={{
                  marginBottom: "12px",
                  padding: "12px",
                  borderRadius: "8px",
                  background: "#ecfdf5",
                  border: "1px solid #86efac",
                  color: "#166534",
                }}
              >
                <div>
                  <strong>Confirmed Receiving Hospital:</strong> {activeEmergency.hospital.name}
                  {activeEmergency.hospital.city ? ` (${activeEmergency.hospital.city})` : ""}
                  {activeEmergency.hospital.phone ? ` • ${activeEmergency.hospital.phone}` : ""}
                </div>
                {activeEmergency.hospital.address && (
                  <div className="muted-sm" style={{ marginTop: "4px", color: "#166534" }}>
                    Address: {activeEmergency.hospital.address}
                    {activeEmergency.hospital.city ? `, ${activeEmergency.hospital.city}` : ""}
                  </div>
                )}
                {activeEmergency.reservedBed && (
                  <div className="muted-sm" style={{ marginTop: "4px", color: "#166534" }}>
                    <strong>Confirmed Ward & Bed:</strong> {activeEmergency.reservedBed.ward} • Bed{" "}
                    {activeEmergency.reservedBed.bedNumber} ({activeEmergency.reservedBed.status})
                  </div>
                )}
                {(() => {
                  const acceptedNotif = activeEmergency.hospitalNotifications?.find(
                    (n) => n.hospitalId === activeEmergency.hospitalId && n.status === "ACCEPTED"
                  );
                  const etaMin =
                    acceptedNotif?.distanceKm != null
                      ? Math.max(3, Math.round((Number(acceptedNotif.distanceKm) / 30) * 60))
                      : null;
                  const mapDest = encodeURIComponent(
                    `${activeEmergency.hospital.name} ${activeEmergency.hospital.address || ""} ${activeEmergency.hospital.city || ""}`.trim()
                  );
                  return (
                    <div style={{ marginTop: "8px", display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
                      {etaMin != null && (
                        <span className="muted-sm" style={{ color: "#166534" }}>
                          Approx. Travel Time: ~{etaMin} min (estimate)
                        </span>
                      )}
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${mapDest}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="muted-sm"
                        style={{ color: "#0369a1", fontWeight: 600, textDecoration: "underline" }}
                      >
                        Open Map Navigation →
                      </a>
                    </div>
                  );
                })()}
              </div>
            )}

            {activeEmergency.hospitalNotifications?.length > 0 && (
              <div className="bed-discovery-grid">
                {activeEmergency.hospitalNotifications.map((notif) => (
                  <div key={notif.id} className="bed-discovery-card">
                    <div className="bed-discovery-top">
                      <div>
                        <strong>{notif.hospital?.name || "Hospital"}</strong>
                        <p className="muted-sm">
                          Ward: {notif.requiredWard || "EMERGENCY"} • Priority: {notif.triagePriority || "HIGH"}
                          {notif.distanceKm != null ? ` • ~${notif.distanceKm} km` : ""}
                        </p>
                      </div>
                      <span
                        className={`status-pill ${(notif.status || "PENDING").toLowerCase()}`}
                      >
                        {notif.status}
                      </span>
                    </div>
                    {notif.status === "REJECTED" && notif.rejectionReason && (
                      <p className="muted-sm" style={{ marginTop: "6px", color: "#b91c1c" }}>
                        Reason: {notif.rejectionReason}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Phase 9.3: Backend-confirmed Emergency Timeline */}
            <div style={{ marginTop: "14px", paddingTop: "12px", borderTop: "1px solid #dbeafe" }}>
              <strong className="muted-sm" style={{ display: "block", marginBottom: "8px", color: "#1e3a8a" }}>
                Emergency Timeline
              </strong>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                {[
                  { label: "Emergency requested", done: Boolean(activeEmergency.createdAt) },
                  { label: "Hospitals notified", done: (activeEmergency.hospitalNotifications?.length || 0) > 0 },
                  { label: "Hospital accepted", done: activeEmergency.status === "HOSPITAL_ACCEPTED" || Boolean(activeEmergency.hospitalId) },
                  { label: "Bed reserved", done: Boolean(activeEmergency.reservedBed) },
                  { label: "Ambulance assigned", done: Boolean(activeEmergency.ambulanceTrip) },
                  { label: "Ambulance arrived", done: ["ARRIVED", "COMPLETED"].includes(activeEmergency.ambulanceTrip?.status) },
                  { label: "Patient admitted", done: activeEmergency.reservedBed?.status === "OCCUPIED" || activeEmergency.status === "COMPLETED" },
                ].map((step) => (
                  <span
                    key={step.label}
                    className="muted-sm"
                    style={{
                      padding: "4px 10px",
                      borderRadius: "999px",
                      background: step.done ? "#dcfce7" : "#f1f5f9",
                      color: step.done ? "#166534" : "#64748b",
                      fontWeight: step.done ? 600 : 400,
                    }}
                  >
                    {step.done ? "✓ " : "○ "}
                    {step.label}
                  </span>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Consultation Completed Banner */}
        {completedBanner && (
          <div className="dash-card" style={{ marginBottom: "16px", border: "1px solid #86efac", background: "#f0fdf4", color: "#166534", display: "flex", alignItems: "center", gap: "10px", padding: "14px 18px" }}>
            <CheckCircle2 size={20} />
            <strong>{completedBanner}</strong>
          </div>
        )}

        {/* Consultation Completion Verification (Patient shares OTP with Doctor) */}
        {completionRequests.length > 0 && (
          <section className="dash-card" style={{ marginBottom: "20px", border: "1px solid #99f6e4", background: "#f0fdfa" }}>
            <div className="dash-card-header" style={{ marginBottom: "12px" }}>
              <div>
                <h2 style={{ color: "#0f766e", display: "flex", alignItems: "center", gap: "8px" }}>
                  <ShieldCheck size={20} /> Consultation Completion Verification
                </h2>
                <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#115e59" }}>
                  Share this 6-digit completion OTP with your doctor to confirm your consultation is complete.
                </p>
              </div>
            </div>
            <div style={{ display: "grid", gap: "12px" }}>
              {completionRequests.map((appt) => {
                const docName = appt.doctor?.user?.name || "Doctor";
                const docPhoto = resolveAssetUrl(appt.doctor?.profilePhotoUrl || appt.doctor?.user?.profilePhotoUrl);
                const expiresText = appt.completionOtpExpiresAt
                  ? `Expires at ${new Date(appt.completionOtpExpiresAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                  : "Valid for 10 minutes";
                return (
                  <div
                    key={appt.id}
                    style={{
                      background: "#ffffff",
                      border: "1px solid #cbd5e1",
                      borderRadius: "12px",
                      padding: "14px",
                      display: "flex",
                      flexDirection: "column",
                      gap: "10px",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        <div style={{ width: "42px", height: "42px", borderRadius: "999px", overflow: "hidden", background: "#e2e8f0", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                          {docPhoto ? (
                            <img src={docPhoto} alt={docName} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                          ) : (
                            <Stethoscope size={18} color="#0f766e" />
                          )}
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: "15px", color: "#0f172a" }}>Dr. {docName}</div>
                          <div style={{ fontSize: "12px", color: "#475569" }}>
                            {appt.hospital?.name ? `${appt.hospital.name} • ` : ""}
                            {new Date(appt.appointmentAt).toLocaleString()} • {appt.consultationType || "HOSPITAL"}
                          </div>
                        </div>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        <span style={{ fontSize: "11px", fontWeight: 700, padding: "4px 8px", borderRadius: "999px", background: "#fef3c7", color: "#92400e" }}>
                          Pending Verification
                        </span>
                        <span style={{ fontSize: "12px", fontWeight: 600, color: "#0f766e" }}>{expiresText}</span>
                      </div>
                    </div>

                    {devOtps[appt.id] ? (
                      <div style={{ fontSize: "14px", padding: "10px 14px", borderRadius: "8px", background: "#fefce8", border: "1px solid #fde047", color: "#854d0e", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
                        <span><strong>In-App Completion OTP:</strong></span>
                        <span style={{ fontSize: "20px", fontWeight: 800, letterSpacing: "4px", color: "#0f172a" }}>{devOtps[appt.id]}</span>
                      </div>
                    ) : (
                      <div style={{ fontSize: "13px", padding: "10px 12px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #e2e8f0", color: "#334155", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
                        <span>Your doctor requested consultation completion. Click to display your in-app OTP.</span>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const res = await api.post(`/appointments/${appt.id}/completion-otp/send`);
                              if (res.data?.devOtp) {
                                setDevOtps((prev) => ({ ...prev, [appt.id]: res.data.devOtp }));
                              }
                            } catch {
                              // Cooldown or error
                            }
                          }}
                          style={{ padding: "6px 12px", borderRadius: "8px", border: "none", background: "#07858D", color: "#ffffff", fontWeight: 600, fontSize: "12px", cursor: "pointer" }}
                        >
                          Show Completion OTP
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Phase 13.2: Bed Request Confirmation Dialog */}
        {bedConfirmHospital && (
          <div style={{ position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: "16px" }}>
            <div style={{ background: "#ffffff", borderRadius: "12px", maxWidth: "440px", width: "100%", padding: "20px", boxShadow: "0 20px 25px -5px rgba(0,0,0,0.1)" }}>
              <h3 style={{ margin: "0 0 8px", color: "#0f172a" }}>Confirm Emergency Bed Request</h3>
              <p style={{ margin: "0 0 12px", fontSize: "14px", color: "#475569" }}>
                <strong>Hospital:</strong> {bedConfirmHospital.name}<br />
                <strong>Requested Ward:</strong> {bedWardFilter || "EMERGENCY"}<br />
                <strong>Emergency ID:</strong> {bedDiscovery.emergencyId}
              </p>
              {bedRequestError && (
                <div style={{ marginBottom: "10px", padding: "8px 10px", borderRadius: "6px", background: "#fef2f2", color: "#b91c1c", fontSize: "13px" }}>
                  {bedRequestError}
                </div>
              )}
              <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
                <button
                  type="button"
                  disabled={submittingBedRequest}
                  onClick={() => setBedConfirmHospital(null)}
                  style={{ padding: "8px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#ffffff", cursor: "pointer" }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submittingBedRequest}
                  onClick={async () => {
                    setSubmittingBedRequest(true);
                    setBedRequestError("");
                    try {
                      const res = await api.patch(`/emergencies/${bedDiscovery.emergencyId}/hospital`, {
                        hospitalId: bedConfirmHospital.id,
                        ward: bedWardFilter || "EMERGENCY",
                      });
                      if (res.data?.success) {
                        setBedRequestSuccess({
                          emergencyId: bedDiscovery.emergencyId,
                          hospitalName: bedConfirmHospital.name,
                          ward: bedWardFilter || "EMERGENCY",
                          status: res.data.emergency?.status || "HOSPITAL_ASSIGNED",
                          submittedAt: new Date().toLocaleString(),
                        });
                        setBedConfirmHospital(null);
                        await loadEmergencyBedDiscovery();
                        await refreshPatientAppointments();
                      }
                    } catch (err) {
                      setBedRequestError(err.response?.data?.message || "Unable to submit emergency bed request.");
                    } finally {
                      setSubmittingBedRequest(false);
                    }
                  }}
                  style={{ padding: "8px 14px", borderRadius: "8px", border: "none", background: "#07858D", color: "#ffffff", fontWeight: 600, cursor: "pointer" }}
                >
                  {submittingBedRequest ? "Submitting..." : "Submit Request"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Phase 13.2: Bed Request Success Popup */}
        {bedRequestSuccess && (
          <div style={{ position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: "16px" }}>
            <div style={{ background: "#ffffff", borderRadius: "12px", maxWidth: "460px", width: "100%", padding: "20px", border: "1px solid #86efac" }}>
              <h3 style={{ margin: "0 0 8px", color: "#166534" }}>Emergency Bed Request Sent!</h3>
              <p style={{ margin: "0 0 12px", fontSize: "14px", color: "#334155" }}>
                Your emergency bed request has been successfully sent to {bedRequestSuccess.hospitalName}. The hospital has been notified. You can track your request status below.
              </p>
              <div style={{ background: "#f0fdf4", padding: "10px 12px", borderRadius: "8px", fontSize: "13px", color: "#166534", marginBottom: "14px" }}>
                <div><strong>Emergency ID:</strong> {bedRequestSuccess.emergencyId}</div>
                <div><strong>Hospital:</strong> {bedRequestSuccess.hospitalName}</div>
                <div><strong>Requested Ward:</strong> {bedRequestSuccess.ward}</div>
                <div><strong>Status:</strong> {bedRequestSuccess.status}</div>
                <div><strong>Submitted:</strong> {bedRequestSuccess.submittedAt}</div>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <button
                  type="button"
                  onClick={() => setBedRequestSuccess(null)}
                  style={{ padding: "8px 16px", borderRadius: "8px", border: "none", background: "#166534", color: "#ffffff", fontWeight: 600, cursor: "pointer" }}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Phase 6: Hospital Emergency Notification & Response Status */}
        {activeEmergency && (activeEmergency.hospitalNotifications?.length > 0 || activeEmergency.hospital) && (
          <section className="dash-card" style={{ marginBottom: "20px", border: "1px solid #bfdbfe", background: "#eff6ff" }}>
            <div className="card-header">
              <h2>
                <Hospital size={20} /> Hospital Emergency Responses
              </h2>
              <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                <span className="pill-count">
                  {activeEmergency.hospitalNotifications?.length || 0} notified
                </span>
                {!["COMPLETED", "RESOLVED", "CANCELLED"].includes(activeEmergency.status) &&
                  activeEmergency.reservedBed?.status !== "OCCUPIED" && (
                    <button
                      type="button"
                      className="btn-secondary-sm"
                      style={{ color: "#b91c1c", borderColor: "#fecaca" }}
                      disabled={cancellingEmergency}
                      onClick={() => handleCancelEmergency(activeEmergency.id)}
                    >
                      {cancellingEmergency ? "Cancelling..." : "Cancel Emergency"}
                    </button>
                  )}
              </div>
            </div>

            {activeEmergency.hospital && (
              <div
                style={{
                  marginBottom: "12px",
                  padding: "12px",
                  borderRadius: "8px",
                  background: "#ecfdf5",
                  border: "1px solid #86efac",
                  color: "#166534",
                }}
              >
                <div>
                  <strong>Confirmed Receiving Hospital:</strong> {activeEmergency.hospital.name}
                  {activeEmergency.hospital.city ? ` (${activeEmergency.hospital.city})` : ""}
                  {activeEmergency.hospital.phone ? ` • ${activeEmergency.hospital.phone}` : ""}
                </div>
                {activeEmergency.hospital.address && (
                  <div className="muted-sm" style={{ marginTop: "4px", color: "#166534" }}>
                    Address: {activeEmergency.hospital.address}
                    {activeEmergency.hospital.city ? `, ${activeEmergency.hospital.city}` : ""}
                  </div>
                )}
                {activeEmergency.reservedBed && (
                  <div className="muted-sm" style={{ marginTop: "4px", color: "#166534" }}>
                    <strong>Confirmed Ward & Bed:</strong> {activeEmergency.reservedBed.ward} • Bed{" "}
                    {activeEmergency.reservedBed.bedNumber} ({activeEmergency.reservedBed.status})
                  </div>
                )}
                {(() => {
                  const acceptedNotif = activeEmergency.hospitalNotifications?.find(
                    (n) => n.hospitalId === activeEmergency.hospitalId && n.status === "ACCEPTED"
                  );
                  const etaMin =
                    acceptedNotif?.distanceKm != null
                      ? Math.max(3, Math.round((Number(acceptedNotif.distanceKm) / 30) * 60))
                      : null;
                  const mapDest = encodeURIComponent(
                    `${activeEmergency.hospital.name} ${activeEmergency.hospital.address || ""} ${activeEmergency.hospital.city || ""}`.trim()
                  );
                  return (
                    <div style={{ marginTop: "8px", display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
                      {etaMin != null && (
                        <span className="muted-sm" style={{ color: "#166534" }}>
                          Approx. Travel Time: ~{etaMin} min (estimate)
                        </span>
                      )}
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${mapDest}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="muted-sm"
                        style={{ color: "#0369a1", fontWeight: 600, textDecoration: "underline" }}
                      >
                        Open Map Navigation →
                      </a>
                    </div>
                  );
                })()}
              </div>
            )}

            {activeEmergency.hospitalNotifications?.length > 0 && (
              <div className="bed-discovery-grid">
                {activeEmergency.hospitalNotifications.map((notif) => (
                  <div key={notif.id} className="bed-discovery-card">
                    <div className="bed-discovery-top">
                      <div>
                        <strong>{notif.hospital?.name || "Hospital"}</strong>
                        <p className="muted-sm">
                          Ward: {notif.requiredWard || "EMERGENCY"} • Priority: {notif.triagePriority || "HIGH"}
                          {notif.distanceKm != null ? ` • ~${notif.distanceKm} km` : ""}
                        </p>
                      </div>
                      <span
                        className={`status-pill ${(notif.status || "PENDING").toLowerCase()}`}
                      >
                        {notif.status}
                      </span>
                    </div>
                    {notif.status === "REJECTED" && notif.rejectionReason && (
                      <p className="muted-sm" style={{ marginTop: "6px", color: "#b91c1c" }}>
                        Reason: {notif.rejectionReason}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Phase 9.3: Backend-confirmed Emergency Timeline */}
            <div style={{ marginTop: "14px", paddingTop: "12px", borderTop: "1px solid #dbeafe" }}>
              <strong className="muted-sm" style={{ display: "block", marginBottom: "8px", color: "#1e3a8a" }}>
                Emergency Timeline
              </strong>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                {[
                  { label: "Emergency requested", done: Boolean(activeEmergency.createdAt) },
                  { label: "Hospitals notified", done: (activeEmergency.hospitalNotifications?.length || 0) > 0 },
                  { label: "Hospital accepted", done: activeEmergency.status === "HOSPITAL_ACCEPTED" || Boolean(activeEmergency.hospitalId) },
                  { label: "Bed reserved", done: Boolean(activeEmergency.reservedBed) },
                  { label: "Ambulance assigned", done: Boolean(activeEmergency.ambulanceTrip) },
                  { label: "Ambulance arrived", done: ["ARRIVED", "COMPLETED"].includes(activeEmergency.ambulanceTrip?.status) },
                  { label: "Patient admitted", done: activeEmergency.reservedBed?.status === "OCCUPIED" || activeEmergency.status === "COMPLETED" },
                ].map((step) => (
                  <span
                    key={step.label}
                    className="muted-sm"
                    style={{
                      padding: "4px 10px",
                      borderRadius: "999px",
                      background: step.done ? "#dcfce7" : "#f1f5f9",
                      color: step.done ? "#166534" : "#64748b",
                      fontWeight: step.done ? 600 : 400,
                    }}
                  >
                    {step.done ? "✓ " : "○ "}
                    {step.label}
                  </span>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Dashboard 2-Column Grid */}
        <div className="dashboard-content-columns">
          {/* Column 1: Priority Consultations, Triage, Services */}
          <div className="dashboard-primary-col">
            {/* Upcoming Appointments Card */}
            <div className="dash-card appointments-overview-card">
              <div className="card-header-flex">
                <div className="title-stack">
                  <CalendarDays size={20} className="icon-teal" />
                  <h2>Upcoming &amp; Pending Consultations</h2>
                  {appointmentCounts.pending > 0 && (
                    <span className="appt-pending-counter-pill">
                      {appointmentCounts.pending} Awaiting Confirmation
                    </span>
                  )}
                </div>
                <Link to="/appointments/new" className="schedule-link">
                  <PlusCircle size={15} />
                  <span>New Appointment</span>
                </Link>
              </div>

              {upcomingAppointments.length === 0 ? (
                <div className="appointments-empty-state">
                  <CalendarDays size={36} className="empty-icon" />
                  <p>You have no pending or confirmed consultations scheduled.</p>
                  <Link to="/doctors" className="book-first-btn">
                    Find a Doctor &amp; Schedule Visit
                  </Link>
                </div>
              ) : (
                <div className="appointments-list">
                  {upcomingAppointments.map((appt) => {
                    const statusKey = String(appt.status || "pending").toLowerCase();
                    const statusLabel =
                      appt.status === "PENDING"
                        ? "Awaiting Doctor Confirmation"
                        : appt.status === "CONFIRMED"
                        ? "Confirmed"
                        : appt.status;
                    const dateFormatted = appt.appointmentAt
                      ? new Date(appt.appointmentAt).toLocaleString("en-IN", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })
                      : "Date TBD";

                    return (
                      <div key={appt.id} className="appointment-item-row">
                        <div className="appt-avatar">
                          <Stethoscope size={18} />
                        </div>
                        <div className="appt-details">
                          <strong>Dr. {appt.doctor?.user?.name || "Specialist"}</strong>
                          <span>{appt.doctor?.specialization || "Clinical Practice"}</span>
                          {appt.reason && (
                            <span className="appt-reason-preview">
                              Reason: {appt.reason}
                            </span>
                          )}
                          <div className="appt-time-meta">
                            <Clock size={13} />
                            <span>{dateFormatted}</span>
                          </div>
                        </div>
                        <div className="appt-status-col">
                          <span className={`appt-status-badge status-${statusKey}`}>
                            {statusLabel}
                          </span>
                          <Link to="/appointments" className="view-link">Manage</Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* AI Health Screening Pathway Highlight Card */}
            <div className="dash-card ai-triage-pathway-card">
              <div className="triage-card-inner">
                <div className="triage-icon-wrap">
                  <Activity size={26} />
                </div>
                <div className="triage-copy">
                  <span className="triage-tag">CLINICAL TRIAGE</span>
                  <h3>Feeling unwell? Launch AI Symptom Screening</h3>
                  <p>
                    Report symptoms in plain terms. Our clinical engine checks for critical red flags,
                    assesses urgency, and directs you to appropriate specialists or emergency care.
                  </p>
                </div>
                <Link to="/health-ai?tab=screening" className="triage-launch-btn">
                  <span>Start Screening</span>
                  <ArrowRight size={16} />
                </Link>
              </div>
            </div>

            {/* AI Health Screening & Clinical Risk Indicators Card */}
            <div className="dash-card health-screening-card">
              <div className="card-header-flex">
                <div className="title-stack">
                  <HeartPulse size={20} className="icon-teal" />
                  <div>
                    <h2>AI Health Screening &amp; Clinical Risk Indicators</h2>
                    <p className="screening-subtext">
                      Evidence-based organ panel evaluations and laboratory telemetry from your verified reports.
                    </p>
                  </div>
                </div>
                <div className="screening-header-actions">
                  <button
                    type="button"
                    className="btn-run-screening-mini"
                    onClick={handleQuickRunScreening}
                    disabled={runningScreening}
                    title="Run fresh risk analysis across all uploaded reports"
                  >
                    <RefreshCw size={13} className={runningScreening ? "spin" : ""} />
                    <span>{runningScreening ? "Evaluating..." : "Run Assessment"}</span>
                  </button>
                  <Link to="/health-ai?tab=health-screening" className="screening-view-all-link">
                    <span>Full Screening</span>
                    <ArrowRight size={13} />
                  </Link>
                </div>
              </div>

              {screeningError && (
                <div className="screening-dash-alert">
                  <AlertTriangle size={14} />
                  <span>{screeningError}</span>
                </div>
              )}

              {screeningLoading && !screeningData ? (
                <div className="screening-dash-loading">
                  <RefreshCw size={16} className="spin" />
                  <span>Loading clinical biomarkers and risk status...</span>
                </div>
              ) : (
                <div className="screening-body">
                  {/* Summary Metric Ribbon */}
                  <div className="screening-ribbon">
                    <div className="ribbon-item">
                      <span className="ribbon-label">Reports Analyzed</span>
                      <strong className="ribbon-val">
                        {screeningData?.totalReportsAnalyzed ?? 0}
                      </strong>
                    </div>
                    <div className="ribbon-item">
                      <span className="ribbon-label">Tested Indicators</span>
                      <strong className="ribbon-val">
                        {screeningData?.indicators?.filter((i) => i.status !== "UNAVAILABLE").length ?? 0}
                        <span className="ribbon-sub"> / {screeningData?.indicators?.length ?? 14}</span>
                      </strong>
                    </div>
                    <div className="ribbon-item">
                      <span className="ribbon-label">Flagged Biomarkers</span>
                      <strong className={`ribbon-val ${
                        (screeningData?.indicators?.filter((i) => i.status !== "NORMAL" && i.status !== "UNAVAILABLE").length ?? 0) > 0
                          ? "alert"
                          : "good"
                      }`}>
                        {screeningData?.indicators?.filter((i) => i.status !== "NORMAL" && i.status !== "UNAVAILABLE").length ?? 0}
                      </strong>
                    </div>
                    <div className="ribbon-item">
                      <span className="ribbon-label">Last Assessed</span>
                      <strong className="ribbon-val small">
                        {screeningData?.lastAssessedAt
                          ? new Date(screeningData.lastAssessedAt).toLocaleDateString("en-IN", {
                              day: "numeric",
                              month: "short",
                            })
                          : "Not evaluated"}
                      </strong>
                    </div>
                  </div>

                  {/* 5 Core Organ Risk Panels */}
                  <div className="screening-panels-label">ORGAN &amp; METABOLIC RISK PANELS</div>
                  <div className="screening-panels-grid">
                    {[
                      { key: "CARDIOMETABOLIC", label: "Cardiometabolic", icon: "❤️" },
                      { key: "RENAL", label: "Renal Function", icon: "🧪" },
                      { key: "HEMATOLOGIC", label: "Hematologic", icon: "🩸" },
                      { key: "HEPATIC", label: "Hepatic / Liver", icon: "🧬" },
                      { key: "THYROID", label: "Thyroid Endocrine", icon: "⚖️" },
                    ].map(({ key, label, icon }) => {
                      const assessment = screeningData?.latestAssessments?.[key];
                      const level = assessment?.riskLevel || "INSUFFICIENT_DATA";
                      const levelClass = level.toLowerCase();
                      const factorsCount = assessment?.contributingFactors?.length || 0;

                      return (
                        <div key={key} className={`risk-panel-tile risk-${levelClass}`}>
                          <div className="panel-top">
                            <span className="panel-icon">{icon}</span>
                            <span className="panel-name">{label}</span>
                          </div>
                          <div className="panel-bottom">
                            <span className={`risk-pill pill-${levelClass}`}>
                              {level === "INSUFFICIENT_DATA"
                                ? "Insufficient Data"
                                : `${level} Risk`}
                            </span>
                            <span className="panel-meta">
                              {level === "INSUFFICIENT_DATA"
                                ? "Biomarkers not ordered"
                                : factorsCount > 0
                                ? `${factorsCount} flagged factor${factorsCount > 1 ? "s" : ""}`
                                : "Within standard limits"}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Key Available Indicators vs Unavailable */}
                  <div className="screening-panels-label">KEY LABORATORY INDICATORS SNAPSHOT</div>
                  <div className="biomarkers-compact-grid">
                    {(screeningData?.indicators || []).slice(0, 6).map((ind) => {
                      const isUnavailable = ind.status === "UNAVAILABLE";
                      const isNormal = ind.status === "NORMAL";

                      return (
                        <div
                          key={ind.name}
                          className={`biomarker-chip ${isUnavailable ? "unavailable" : isNormal ? "normal" : "flagged"}`}
                        >
                          <div className="b-header">
                            <span className="b-name">{ind.name}</span>
                            <span className={`b-status-badge ${ind.status.toLowerCase()}`}>
                              {isUnavailable ? "Not Tested" : ind.status}
                            </span>
                          </div>
                          <div className="b-body">
                            {isUnavailable ? (
                              <span className="b-empty-val">&mdash;</span>
                            ) : (
                              <div className="b-val-row">
                                <span className="b-val">{ind.latestValue}</span>
                                <span className="b-unit">{ind.unit}</span>
                              </div>
                            )}
                            <span className="b-range">
                              {ind.referenceRange ? `Ref: ${ind.referenceRange}` : "Range TBD"}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Clinical Disclaimer Callout */}
                  <div className="screening-clinical-disclaimer">
                    <Info size={13} className="disclaimer-icon" />
                    <span>
                      <b>Clinical Decision Support Only:</b> Screening does not calculate predictive probabilities or establish medical diagnoses. Evaluated exclusively from verified lab report values and patient records.
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Healthcare Services Pathway Explorer */}
            <div className="dash-card services-explorer-card">
              <div className="card-header-flex">
                <div className="title-stack">
                  <Hospital size={20} className="icon-blue" />
                  <h2>Healthcare Services Explorer</h2>
                </div>
              </div>

              <div className="services-compact-grid">
                <Link to="/doctors" className="service-tile teal">
                  <div className="tile-icon">
                    <Stethoscope size={22} />
                  </div>
                  <strong>Specialist Doctors</strong>
                  <span>Browse credentials, fees & clinic hours</span>
                </Link>

                <Link to="/hospitals" className="service-tile blue">
                  <div className="tile-icon">
                    <Hospital size={22} />
                  </div>
                  <strong>Hospital Network</strong>
                  <span>Locate casualty wards, trauma & ICUs</span>
                </Link>

                <Link to="/home-visits" className="service-tile purple">
                  <div className="tile-icon">
                    <Home size={22} />
                  </div>
                  <strong>Doctor Home Visits</strong>
                  <span>Request eligible bedside physician care</span>
                </Link>

                <Link to="/costs" className="service-tile green">
                  <div className="tile-icon">
                    <Pill size={22} />
                  </div>
                  <strong>Medicine Prices</strong>
                  <span>Compare generic prices across pharmacies</span>
                </Link>
              </div>
            </div>
          </div>

          {/* Column 2: Health Locker, Emergency Fleet, Affordability */}
          <div className="dashboard-secondary-col">
            {/* Medical Records Locker Quick Status */}
            <div className="dash-card records-locker-card">
              <div className="card-header-flex">
                <div className="title-stack">
                  <FileText size={18} className="icon-blue" />
                  <h3>Digital Health Locker</h3>
                </div>
                <Link to="/medical" className="records-view-link">
                  View All
                </Link>
              </div>
              <p className="card-sub-p">Secure encrypted clinical records linked to your profile.</p>

              <div className="records-count-grid">
                <div className="count-box">
                  <span className="count-number">{recordsCount.records}</span>
                  <span className="count-label">Diagnoses</span>
                </div>
                <div className="count-box">
                  <span className="count-number">{recordsCount.reports}</span>
                  <span className="count-label">Lab Reports</span>
                </div>
                <div className="count-box">
                  <span className="count-number">{recordsCount.prescriptions}</span>
                  <span className="count-label">Prescriptions</span>
                </div>
              </div>

              <Link to="/medical" className="manage-records-btn">
                <span>Manage Medical Records</span>
                <ArrowRight size={15} />
              </Link>
            </div>

            {/* Emergency Ambulance Dispatch Shortcut */}
            <div className="dash-card emergency-dispatch-card">
              <div className="card-header-flex">
                <div className="title-stack">
                  <Ambulance size={18} className="icon-red" />
                  <h3>Emergency Ambulance</h3>
                </div>
              </div>
              <p className="card-sub-p">
                Rapid ALS & BLS medical vehicles dispatched with live GPS telemetry.
              </p>

              <div className="emergency-options-row">
                <Link to="/ambulance" className="dispatch-action-btn">
                  <Ambulance size={16} />
                  <span>Book Ambulance</span>
                </Link>
                <Link to="/ambulance/track" className="track-action-btn">
                  <Navigation size={16} />
                  <span>Track Fleet</span>
                </Link>
              </div>

              <div className="emergency-direct-call">
                <PhoneCall size={14} className="icon-red" />
                <span>Critical trauma emergency? Dial <b>112</b> directly.</span>
              </div>
            </div>

            {/* Affordability & Government Schemes Card */}
            <div className="dash-card schemes-discovery-card">
              <div className="card-header-flex">
                <div className="title-stack">
                  <Pill size={18} className="icon-mint" />
                  <h3>Cost & Schemes</h3>
                </div>
              </div>
              <p className="card-sub-p">
                Discover government healthcare schemes and compare surgical procedure estimates.
              </p>

              <div className="schemes-tag-cloud">
                <span className="scheme-tag">PM-JAY Eligible</span>
                <span className="scheme-tag">Aarogyasri</span>
                <span className="scheme-tag">Generic Subsidy</span>
              </div>

              <Link to="/costs" className="explore-schemes-btn">
                <span>Explore Healthcare Schemes</span>
                <ArrowRight size={15} />
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
