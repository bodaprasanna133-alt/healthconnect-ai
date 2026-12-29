import { useState, useEffect, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import {
  Ambulance,
  PhoneCall,
  MapPin,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  LocateFixed,
  Send,
  Radio,
  Hospital,
  User,
  Navigation,
  Clock,
  RefreshCw,
  XCircle,
  Activity,
  Flame,
} from "lucide-react";
import Navbar from "../../Navbar";
import api from "../../../lib/api";
import { connectSocket } from "../../../lib/socket";
import { useAuth } from "../../../context/AuthContext";
import "./DriverDashboard.css";

export default function DriverDashboard() {
  const { user } = useAuth();
  const [activeTrip, setActiveTrip] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Transition & Telemetry states
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [transmittingGps, setTransmittingGps] = useState(false);
  const [manualLat, setManualLat] = useState("");
  const [manualLng, setManualLng] = useState("");

  const socketRef = useRef(null);

  // Load driver's active trip
  const loadDriverActiveTrip = useCallback(async (isSilent = false) => {
    if (!isSilent) setRefreshing(true);
    setError("");

    try {
      const res = await api.get("/ambulances/driver/active-trip");
      if (res.data?.success) {
        setActiveTrip(res.data.trip || null);
      }
    } catch (err) {
      console.error("Fetch driver active trip error:", err);
      setError(
        err.response?.data?.message ||
          "Unable to load active ambulance trip assignment."
      );
    } finally {
      setLoading(false);
      if (!isSilent) setRefreshing(false);
    }
  }, []);

  // Polling every 5 seconds
  useEffect(() => {
    loadDriverActiveTrip();

    const interval = setInterval(() => {
      loadDriverActiveTrip(true);
    }, 5000);

    return () => clearInterval(interval);
  }, [loadDriverActiveTrip]);

  // Real-time socket sync
  useEffect(() => {
    if (!activeTrip?.id) return;

    const socket = connectSocket();
    socketRef.current = socket;

    socket.emit("join-trip", activeTrip.id);

    function handleTripStatusUpdate(data) {
      if (data?.tripId === activeTrip.id) {
        loadDriverActiveTrip(true);
      }
    }

    socket.on("trip:status_update", handleTripStatusUpdate);
    socket.on("driver:dispatch_assigned", () => loadDriverActiveTrip(true));

    return () => {
      if (socket) {
        socket.emit("leave-trip", activeTrip.id);
        socket.off("trip:status_update", handleTripStatusUpdate);
        socket.off("driver:dispatch_assigned");
      }
    };
  }, [activeTrip?.id, loadDriverActiveTrip]);

  // Real-time browser Geolocation watchPosition for active dispatched trips
  useEffect(() => {
    const trackable = ["DISPATCHED", "EN_ROUTE", "PATIENT_PICKED_UP"].includes(
      activeTrip?.status
    );
    if (!activeTrip?.id || !trackable || !navigator.geolocation) return;

    let lastSentAt = 0;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const now = Date.now();
        if (now - lastSentAt < 5000) return;
        lastSentAt = now;
        api
          .post(`/ambulances/trips/${activeTrip.id}/location`, {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
          })
          .catch(() => {});
      },
      () => {},
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [activeTrip?.id, activeTrip?.status]);

  // Strict state machine definitions
  const stepFlow = [
    { key: "ASSIGNED", label: "Assigned", nextAction: "Mark as Dispatched", nextKey: "DISPATCHED" },
    { key: "DISPATCHED", label: "Dispatched", nextAction: "Start Journey (En Route)", nextKey: "EN_ROUTE" },
    { key: "EN_ROUTE", label: "En Route to Patient", nextAction: "Arrived at Patient Location", nextKey: "ARRIVED" },
    { key: "ARRIVED", label: "At Patient Location", nextAction: "Patient Picked Up (To Hospital)", nextKey: "PATIENT_PICKED_UP" },
    { key: "PATIENT_PICKED_UP", label: "Patient Onboard", nextAction: "Trip Completed (Arrived at Hospital)", nextKey: "COMPLETED" },
  ];

  const currentStatus = activeTrip?.status || "ASSIGNED";
  const currentStepObj = stepFlow.find((s) => s.key === currentStatus);
  const nextTarget = currentStepObj?.nextKey;
  const nextActionLabel = currentStepObj?.nextAction;

  // Advance trip status
  async function handleAdvanceStatus(targetStatus) {
    if (!activeTrip?.id || !targetStatus) return;

    setUpdatingStatus(true);
    setError("");
    setSuccessMsg("");

    try {
      const res = await api.patch(`/ambulances/trips/${activeTrip.id}/status`, {
        status: targetStatus,
      });

      if (res.data?.success) {
        setSuccessMsg(`Trip status updated to ${targetStatus}`);
        await loadDriverActiveTrip(true);
      }
    } catch (err) {
      console.error("Update trip status error:", err);
      setError(
        err.response?.data?.message || "Failed to advance trip status."
      );
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function handleAcknowledgeCancellation() {
    if (!activeTrip?.id) return;
    setUpdatingStatus(true);
    setError("");
    setSuccessMsg("");
    try {
      const res = await api.post(
        `/ambulances/trips/${activeTrip.id}/acknowledge-cancellation`
      );
      if (res.data?.success) {
        setSuccessMsg("Cancellation acknowledged. Ambulance is now AVAILABLE.");
        await loadDriverActiveTrip(true);
      }
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to acknowledge trip cancellation."
      );
    } finally {
      setUpdatingStatus(false);
    }
  }

  // Cancel trip
  async function handleCancelTrip() {
    if (!activeTrip?.id) return;
    const confirmCancel = window.confirm(
      "Are you sure you want to cancel this emergency trip?"
    );
    if (!confirmCancel) return;

    setUpdatingStatus(true);
    setError("");
    setSuccessMsg("");

    try {
      const res = await api.patch(`/ambulances/trips/${activeTrip.id}/status`, {
        status: "CANCELLED",
      });

      if (res.data?.success) {
        setSuccessMsg("Trip cancelled successfully.");
        await loadDriverActiveTrip(true);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Failed to cancel trip.");
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function handleAcknowledgeCancellation() {
    if (!activeTrip?.id) return;
    setUpdatingStatus(true);
    setError("");
    setSuccessMsg("");
    try {
      const res = await api.post(
        `/ambulances/trips/${activeTrip.id}/acknowledge-cancellation`
      );
      if (res.data?.success) {
        setSuccessMsg("Cancellation acknowledged. Ambulance is now AVAILABLE.");
        await loadDriverActiveTrip(true);
      }
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to acknowledge trip cancellation."
      );
    } finally {
      setUpdatingStatus(false);
    }
  }

  // Transmit device GPS
  function handleBroadcastDeviceGps() {
    if (!activeTrip?.id) return;

    if (!navigator.geolocation) {
      setError("Geolocation is not supported on this browser.");
      return;
    }

    setTransmittingGps(true);
    setError("");
    setSuccessMsg("");

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;

          const res = await api.post(
            `/ambulances/trips/${activeTrip.id}/location`,
            { latitude: lat, longitude: lng }
          );

          if (res.data?.success) {
            setSuccessMsg("Current GPS telemetry broadcasted successfully.");
            await loadDriverActiveTrip(true);
          }
        } catch (err) {
          setError(
            err.response?.data?.message || "Failed to broadcast GPS coordinates."
          );
        } finally {
          setTransmittingGps(false);
        }
      },
      (geoErr) => {
        setError(`GPS positioning failed: ${geoErr.message}`);
        setTransmittingGps(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  // Manual GPS transmission
  async function handleManualGpsSubmit(e) {
    e.preventDefault();
    if (!activeTrip?.id || !manualLat || !manualLng) return;

    setTransmittingGps(true);
    setError("");
    setSuccessMsg("");

    try {
      const res = await api.post(
        `/ambulances/trips/${activeTrip.id}/location`,
        { latitude: Number(manualLat), longitude: Number(manualLng) }
      );

      if (res.data?.success) {
        setSuccessMsg("Coordinates updated successfully.");
        setManualLat("");
        setManualLng("");
        await loadDriverActiveTrip(true);
      }
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to submit coordinates."
      );
    } finally {
      setTransmittingGps(false);
    }
  }

  // Quick simulation waypoint advance
  async function handleSimulateWaypoint(stepMultiplier = 1) {
    if (!activeTrip?.id) return;

    // Use current or default base coordinates near Hyderabad
    const baseLat = activeTrip.ambulance?.latitude || 17.4265;
    const baseLng = activeTrip.ambulance?.longitude || 78.4116;

    // Shift coordinates slightly
    const nextLat = Number((baseLat + 0.004 * stepMultiplier).toFixed(5));
    const nextLng = Number((baseLng + 0.003 * stepMultiplier).toFixed(5));

    setTransmittingGps(true);
    setError("");
    setSuccessMsg("");

    try {
      const res = await api.post(
        `/ambulances/trips/${activeTrip.id}/location`,
        { latitude: nextLat, longitude: nextLng }
      );

      if (res.data?.success) {
        setSuccessMsg(`Simulated telemetry waypoint transmitted (${nextLat}, ${nextLng})`);
        await loadDriverActiveTrip(true);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Failed to transmit simulation waypoint.");
    } finally {
      setTransmittingGps(false);
    }
  }

  const latestLoc =
    activeTrip?.locations && activeTrip.locations.length > 0
      ? activeTrip.locations[0]
      : activeTrip?.ambulance?.latitude != null
      ? {
          latitude: activeTrip.ambulance.latitude,
          longitude: activeTrip.ambulance.longitude,
          recordedAt: activeTrip.ambulance.updatedAt || activeTrip.createdAt,
        }
      : null;

  return (
    <>
      <Navbar />

      <main className="driver-dash-page">
        {/* Top Header Hero */}
        <section className="driver-dash-hero">
          <div className="driver-hero-content">
            <div className="driver-hero-icon">
              <Ambulance size={32} />
            </div>
            <div>
              <span className="driver-tag">
                PARAMEDIC DISPATCH CONSOLE &bull; UNIT DRIVER
              </span>
              <h1>Welcome, {user?.name || "Driver"}</h1>
              <p>
                Live trip status manager, hospital intake linkage, and continuous GPS
                telemetry transmission.
              </p>
            </div>
          </div>

          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button
              type="button"
              className="driver-refresh-btn"
              onClick={async () => {
                try {
                  const res = await api.patch("/ambulances/driver/availability", { isOnline: true });
                  if (res.data?.success) {
                    setSuccessMessage("You are now ONLINE and eligible for emergency dispatches.");
                    await loadDriverActiveTrip(true);
                  }
                } catch (err) {
                  setError(err.response?.data?.message || "Unable to go online.");
                }
              }}
              style={{ background: "#059669", color: "#ffffff", borderColor: "#059669" }}
            >
              Go Online
            </button>
            <button
              type="button"
              className="driver-refresh-btn"
              onClick={() => loadDriverActiveTrip(false)}
              disabled={refreshing}
            >
              <RefreshCw size={15} className={refreshing ? "driver-spin" : ""} />
              {refreshing ? "Syncing..." : "Sync Console"}
            </button>
          </div>
        </section>

        {/* Prototype Alert */}
        <div className="driver-disclaimer-box">
          <ShieldCheck size={18} />
          <div>
            <strong>Prototype Simulation Mode:</strong> Actions performed here update the
            demo database and emit real-time Socket.IO broadcasts for testing. In genuine
            emergencies, follow standard national protocols.
          </div>
        </div>

        {/* Notification Banners */}
        {error && (
          <div className="driver-banner error" role="alert">
            <AlertTriangle size={18} />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="driver-banner success" role="status">
            <CheckCircle2 size={18} />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Loading State */}
        {loading ? (
          <div className="driver-loading-card">
            <div className="driver-spinner" />
            <p>Connecting to ambulance fleet dispatch network...</p>
          </div>
        ) : !activeTrip ? (
          /* IDLE STANDBY STATE */
          <div className="driver-standby-card">
            <div className="driver-standby-icon">
              <Radio size={44} />
            </div>
            <h2>Ambulance on Standby</h2>
            <p>
              You do not have an active emergency dispatch assigned at this moment.
              Your unit is marked as <strong>AVAILABLE</strong> in the hospital command center.
            </p>
            <div className="driver-standby-badge">
              <span className="driver-pulse" />
              <span>Listening for incoming emergency dispatches...</span>
            </div>

            <div className="driver-standby-actions">
              <Link to="/ambulance/track" className="driver-track-link-btn">
                <Navigation size={16} /> Open Telemetry & Map Viewer
              </Link>
            </div>
          </div>
        ) : (
          /* ACTIVE TRIP DISPATCH CONSOLE */
          <div className="driver-active-layout">
            {/* Main Column */}
            <div className="driver-main-col">
              {/* Active Trip Header Card */}
              <section className="driver-card driver-status-stepper-card">
                <div className="driver-card-header">
                  <div>
                    <span className="driver-eyebrow">ACTIVE EMERGENCY ASSIGNMENT</span>
                    <h2>Trip Progress & Lifecycle State</h2>
                  </div>
                  <span className={`driver-status-badge ${currentStatus.toLowerCase()}`}>
                    {currentStatus.replaceAll("_", " ")}
                  </span>
                </div>

                {/* State Machine Stepper Progress */}
                <div className="driver-stepper">
                  {stepFlow.map((step, idx) => {
                    const currentIdx = stepFlow.findIndex((s) => s.key === currentStatus);
                    const isDone = idx < currentIdx;
                    const isCurrent = idx === currentIdx;

                    return (
                      <div
                        key={step.key}
                        className={`driver-step ${isDone ? "done" : ""} ${
                          isCurrent ? "current" : ""
                        }`}
                      >
                        <div className="driver-step-dot-wrap">
                          {isDone ? (
                            <CheckCircle2 size={18} />
                          ) : (
                            <div className="driver-step-dot" />
                          )}
                        </div>
                        <span className="driver-step-label">{step.label}</span>
                      </div>
                    );
                  })}
                </div>

                {/* Primary Action Button to Advance State */}
                <div className="driver-transition-actions">
                  {currentStatus === "CANCELLATION_REQUESTED" ? (
                    <div
                      style={{
                        padding: "12px",
                        borderRadius: "8px",
                        background: "#fef2f2",
                        border: "1px solid #fecaca",
                        color: "#991b1b",
                        width: "100%",
                      }}
                    >
                      <strong>Cancellation Requested by Patient</strong>
                      <p style={{ margin: "4px 0 10px" }}>
                        Emergency #{activeTrip.emergencyRequestId} has been cancelled.
                        Acknowledge to safely close this dispatch and mark your ambulance AVAILABLE.
                      </p>
                      <button
                        type="button"
                        className="driver-advance-btn"
                        disabled={updatingStatus}
                        onClick={handleAcknowledgeCancellation}
                      >
                        {updatingStatus ? "Acknowledging..." : "Acknowledge Cancellation"}
                      </button>
                    </div>
                  ) : nextTarget ? (
                    <button
                      type="button"
                      className="driver-advance-btn"
                      onClick={() => handleAdvanceStatus(nextTarget)}
                      disabled={updatingStatus}
                    >
                      <Activity size={18} />
                      {updatingStatus ? "Updating Status..." : nextActionLabel}
                    </button>
                  ) : (
                    <div className="driver-completed-notice">
                      <CheckCircle2 size={20} />
                      <span>This trip has arrived at the destination hospital.</span>
                    </div>
                  )}

                  <button
                    type="button"
                    className="driver-cancel-btn"
                    onClick={handleCancelTrip}
                    disabled={updatingStatus}
                  >
                    <XCircle size={16} /> Cancel Trip
                  </button>
                </div>
              </section>

              {/* Patient Emergency Details Card */}
              <section className="driver-card">
                <div className="driver-card-header">
                  <div>
                    <h2>Patient Emergency Details</h2>
                    <p>Reported condition and contact coordinates.</p>
                  </div>
                  <span
                    className={`driver-prio-tag ${
                      activeTrip.emergencyRequest?.priority?.toLowerCase() || "high"
                    }`}
                  >
                    {activeTrip.emergencyRequest?.priority || "HIGH"} PRIORITY
                  </span>
                </div>

                <div className="driver-patient-grid">
                  <div className="driver-detail-item">
                    <span className="driver-dtl-lbl">Patient Name</span>
                    <span className="driver-dtl-val">
                      {activeTrip.emergencyRequest?.patient?.user?.name || "Emergency Patient"}
                    </span>
                  </div>

                  <div className="driver-detail-item">
                    <span className="driver-dtl-lbl">Emergency Phone</span>
                    {activeTrip.emergencyRequest?.patient?.user?.phone ? (
                      <a
                        href={`tel:${activeTrip.emergencyRequest.patient.user.phone}`}
                        className="driver-call-link"
                      >
                        <PhoneCall size={14} />
                        {activeTrip.emergencyRequest.patient.user.phone}
                      </a>
                    ) : (
                      <span className="driver-dtl-val">Phone on file</span>
                    )}
                  </div>
                </div>

                <div className="driver-symptoms-box">
                  <strong>Reported Symptoms / Triage Notes:</strong>
                  <p>
                    {activeTrip.emergencyRequest?.symptoms ||
                      "Emergency medical transport requested."}
                  </p>
                </div>

                {activeTrip.emergencyRequest?.latitude && (
                  <div className="driver-coords-box">
                    <MapPin size={16} />
                    <span>
                      Patient Pickup Coordinates:{" "}
                      <b>
                        {Number(activeTrip.emergencyRequest.latitude).toFixed(4)},{" "}
                        {Number(activeTrip.emergencyRequest.longitude).toFixed(4)}
                      </b>
                    </span>
                  </div>
                )}
              </section>

              {/* GPS Telemetry Transmission Card */}
              <section className="driver-card">
                <div className="driver-card-header">
                  <div>
                    <h2>Live GPS Telemetry Broadcast</h2>
                    <p>
                      Continuously transmit responding unit coordinates to patient and hospital.
                    </p>
                  </div>
                  <Radio size={22} className="driver-accent-icon" />
                </div>

                <div className="driver-telemetry-panel">
                  <button
                    type="button"
                    className="driver-geo-btn"
                    onClick={handleBroadcastDeviceGps}
                    disabled={transmittingGps}
                  >
                    <LocateFixed size={18} />
                    {transmittingGps
                      ? "Acquiring & Broadcasting GPS..."
                      : "Transmit Device GPS Coordinates"}
                  </button>

                  <div className="driver-simulation-shortcuts">
                    <span className="driver-sim-lbl">Quick Simulation Waypoints:</span>
                    <div className="driver-sim-btns">
                      <button
                        type="button"
                        className="driver-sim-btn"
                        onClick={() => handleSimulateWaypoint(1)}
                        disabled={transmittingGps}
                      >
                        + Advance Waypoint A
                      </button>
                      <button
                        type="button"
                        className="driver-sim-btn"
                        onClick={() => handleSimulateWaypoint(2)}
                        disabled={transmittingGps}
                      >
                        + Advance Waypoint B
                      </button>
                    </div>
                  </div>

                  <form onSubmit={handleManualGpsSubmit} className="driver-coord-form">
                    <span className="driver-sim-lbl">Manual Coordinate Upload:</span>
                    <div className="driver-coord-inputs">
                      <input
                        type="number"
                        step="any"
                        placeholder="Latitude (e.g. 17.4320)"
                        value={manualLat}
                        onChange={(e) => setManualLat(e.target.value)}
                        required
                        className="driver-input"
                      />
                      <input
                        type="number"
                        step="any"
                        placeholder="Longitude (e.g. 78.4180)"
                        value={manualLng}
                        onChange={(e) => setManualLng(e.target.value)}
                        required
                        className="driver-input"
                      />
                      <button
                        type="submit"
                        className="driver-coord-submit"
                        disabled={transmittingGps}
                      >
                        <Send size={15} /> Send
                      </button>
                    </div>
                  </form>
                </div>
              </section>
            </div>

            {/* Sidebar Column */}
            <aside className="driver-side-col">
              {/* Destination Hospital */}
              <div className="driver-card driver-side-card">
                <div className="driver-side-head">
                  <Hospital size={20} className="driver-accent-icon" />
                  <h3>Destination Hospital</h3>
                </div>
                <strong>
                  {activeTrip.ambulance?.hospital?.name || "Receiving Emergency Facility"}
                </strong>
                <p className="driver-hosp-addr">
                  {activeTrip.ambulance?.hospital?.address ||
                    activeTrip.ambulance?.hospital?.city ||
                    "Emergency Department"}
                </p>
                {activeTrip.ambulance?.hospital?.phone && (
                  <a
                    href={`tel:${activeTrip.ambulance.hospital.phone}`}
                    className="driver-hosp-phone"
                  >
                    <PhoneCall size={14} />
                    {activeTrip.ambulance.hospital.phone}
                  </a>
                )}
              </div>

              {/* Responding Vehicle Info */}
              <div className="driver-card driver-side-card">
                <div className="driver-side-head">
                  <Ambulance size={20} className="driver-accent-icon" />
                  <h3>Assigned Vehicle</h3>
                </div>
                <div className="driver-veh-num">
                  {activeTrip.ambulance?.vehicleNo}
                </div>
                <div className="driver-veh-type">
                  Classification: <b>{activeTrip.ambulance?.ambulanceType}</b>
                </div>
              </div>

              {/* Telemetry Status */}
              <div className="driver-card driver-side-card">
                <div className="driver-side-head">
                  <Activity size={20} className="driver-accent-icon" />
                  <h3>Telemetry Status</h3>
                </div>
                <div className="driver-meta-rows">
                  <div>
                    <span className="driver-meta-lbl">Trip ID:</span>
                    <span className="driver-meta-val">{activeTrip.id.slice(0, 10)}...</span>
                  </div>
                  <div>
                    <span className="driver-meta-lbl">Started At:</span>
                    <span className="driver-meta-val">
                      {new Date(activeTrip.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                  {latestLoc?.recordedAt && (
                    <div>
                      <span className="driver-meta-lbl">Last Ping:</span>
                      <span className="driver-meta-val">
                        {new Date(latestLoc.recordedAt).toLocaleTimeString()}
                      </span>
                    </div>
                  )}
                  {latestLoc?.latitude != null && (
                    <div>
                      <span className="driver-meta-lbl">Last Coordinates:</span>
                      <span className="driver-meta-val">
                        {Number(latestLoc.latitude).toFixed(4)},{" "}
                        {Number(latestLoc.longitude).toFixed(4)}
                      </span>
                    </div>
                  )}
                </div>

                <Link
                  to={`/ambulance/track/${activeTrip.id}`}
                  className="driver-view-map-link"
                >
                  <Navigation size={16} /> Open Live Tracking Map
                </Link>
              </div>
            </aside>
          </div>
        )}
      </main>
    </>
  );
}
