import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  LocateFixed,
  MapPin,
  PhoneCall,
  Send,
  ShieldCheck,
  Ambulance,
  Hospital as HospitalIcon,
  User,
  XCircle,
  Navigation,
  RefreshCw,
} from "lucide-react";
import Navbar from "../../Navbar";
import api from "../../../lib/api";
import { useAuth } from "../../../context/AuthContext";
import "./EmergencyRequest.css";

export default function EmergencyRequest() {
  const { user } = useAuth();

  // Form states
  const [emergencyType, setEmergencyType] = useState("Cardiac / Severe Chest Pain");
  const [symptoms, setSymptoms] = useState("");
  const [priority, setPriority] = useState("HIGH");
  const [contactPhone, setContactPhone] = useState(user?.phone || "");
  const [selectedHospitalId, setSelectedHospitalId] = useState("");

  // Location states
  const [location, setLocation] = useState(null);
  const [locationMessage, setLocationMessage] = useState("");
  const [loadingLocation, setLoadingLocation] = useState(false);

  // Submission & Data states
  const [submitting, setSubmitting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  // Hospitals list for selection
  const [hospitals, setHospitals] = useState([]);
  const [activeRequest, setActiveRequest] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  // Fetch active requests & emergency hospitals
  const loadInitialData = useCallback(async (isSilent = false) => {
    if (!isSilent) setRefreshing(true);
    setError("");

    try {
      const [hospRes, myEmergenciesRes] = await Promise.all([
        api.get("/hospitals?emergencyOnly=true"),
        api.get("/emergencies/my"),
      ]);

      if (hospRes.data?.success) {
        setHospitals(hospRes.data.hospitals || []);
      }

      if (myEmergenciesRes.data?.success) {
        const list = myEmergenciesRes.data.emergencies || [];
        // Find latest active request
        const active = list.find(
          (e) => e.status !== "COMPLETED" && e.status !== "RESOLVED" && e.status !== "CANCELLED"
        );
        setActiveRequest(active || (list.length > 0 ? list[0] : null));
      }
    } catch (err) {
      console.error("Load emergency data error:", err);
    } finally {
      if (!isSilent) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadInitialData();

    // Polling active request every 6s
    const interval = setInterval(() => {
      loadInitialData(true);
    }, 6000);

    return () => clearInterval(interval);
  }, [loadInitialData]);

  // Geolocation capture
  function captureLocation() {
    setError("");
    setLocationMessage("");

    if (!navigator.geolocation) {
      setLocationMessage("Location sharing is not supported by this browser.");
      return;
    }

    setLoadingLocation(true);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        setLocationMessage("Device coordinates captured successfully.");
        setLoadingLocation(false);
      },
      (geoErr) => {
        setLocation(null);
        setLocationMessage(
          `Location unavailable (${geoErr.message}). You can still submit without coordinates.`
        );
        setLoadingLocation(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  // Handle Form Submit
  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccessMessage("");

    if (symptoms.trim().length < 5) {
      setError("Please describe the emergency condition in at least 5 characters.");
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        emergencyType,
        symptoms: symptoms.trim(),
        priority,
        contactPhone: contactPhone.trim(),
        hospitalId: selectedHospitalId || null,
        ...(location || {}),
      };

      const response = await api.post("/emergencies", payload);
      const data = response.data;
      const created = data.emergency || data.request || data.data || data;

      if (!created?.id) {
        setError("The server response did not include a valid emergency request ID.");
        return;
      }

      setSuccessMessage("Emergency request dispatched and recorded successfully.");
      setActiveRequest(created);
      setSymptoms("");
      await loadInitialData(true);
    } catch (err) {
      console.error("Emergency submit error:", err);
      setError(
        err.response?.data?.message ||
          "Unable to submit emergency request. Please call 112 immediately."
      );
    } finally {
      setSubmitting(false);
    }
  }

  // Handle Request Cancellation
  async function handleCancelRequest(requestId) {
    if (!requestId) return;

    if (activeRequest?.status === "AMBULANCE_ASSIGNED") {
      const confirmDispatchedCancel = window.confirm(
        "An ambulance has already been assigned/dispatched. Are you sure you want to cancel this emergency call?"
      );
      if (!confirmDispatchedCancel) return;
    } else {
      const confirmCancel = window.confirm(
        "Are you sure you want to cancel this emergency request?"
      );
      if (!confirmCancel) return;
    }

    setCancelling(true);
    setError("");
    setSuccessMessage("");

    try {
      const res = await api.patch(`/emergencies/${requestId}/cancel`);
      if (res.data?.success) {
        setSuccessMessage("Emergency request has been cancelled.");
        setActiveRequest(res.data.emergency || null);
        await loadInitialData(true);
      }
    } catch (err) {
      console.error("Cancel emergency error:", err);
      setError(
        err.response?.data?.message || "Failed to cancel emergency request."
      );
    } finally {
      setCancelling(false);
    }
  }

  const isRequestActive =
    activeRequest &&
    activeRequest.status !== "COMPLETED" &&
    activeRequest.status !== "RESOLVED" &&
    activeRequest.status !== "CANCELLED";

  return (
    <>
      <Navbar />

      <main className="emergency-page">
        <Link to="/dashboard" className="emergency-back-link">
          <ArrowLeft size={17} />
          Back to dashboard
        </Link>

        {/* Hero Banner */}
        <section className="emergency-hero">
          <div className="emergency-hero-icon">
            <AlertTriangle size={32} />
          </div>

          <div className="emergency-hero-text">
            <span className="emergency-eyebrow">RAPID EMERGENCY DISPATCH & TRIAGE</span>
            <h1>Emergency Assistance & Ambulance SOS</h1>
            <p>
              Instantly broadcast emergency medical distress to verified hospital emergency
              units with live GPS tracking and rapid paramedic dispatch.
            </p>
          </div>

          <button
            type="button"
            className="emergency-sync-btn"
            onClick={() => loadInitialData(false)}
            disabled={refreshing}
          >
            <RefreshCw size={15} className={refreshing ? "emergency-spin" : ""} />
            {refreshing ? "Syncing..." : "Sync Status"}
          </button>
        </section>

        {/* Prototype Disclaimer Banner */}
        <div className="emergency-prototype-banner">
          <ShieldCheck size={20} />
          <div>
            <strong>Prototype Emergency Response Simulation:</strong> This digital system is a
            simulation prototype for testing hospital triage and ambulance telemetry. For real-life
            medical emergencies in India, immediately dial toll-free <strong>112</strong> or <strong>108</strong>.
          </div>
        </div>

        {error && (
          <div className="emergency-error" role="alert">
            <AlertTriangle size={18} />
            <span>{error}</span>
          </div>
        )}

        {successMessage && (
          <div className="emergency-success" role="status">
            <CheckCircle2 size={18} />
            <span>{successMessage}</span>
          </div>
        )}

        {/* LIVE ACTIVE EMERGENCY STATUS CARD (When patient has an active request) */}
        {activeRequest && isRequestActive && (
          <section className="emergency-active-status-card">
            <div className="emergency-active-header">
              <div className="emergency-active-badge-group">
                <span className="emergency-active-pulse" />
                <span className="emergency-active-lbl">ACTIVE EMERGENCY IN PROGRESS</span>
                <span
                  className={`emergency-status-pill ${activeRequest.status.toLowerCase()}`}
                >
                  {activeRequest.status.replaceAll("_", " ")}
                </span>
              </div>

              <span className="emergency-active-time">
                <Clock size={14} />
                Requested: {new Date(activeRequest.createdAt).toLocaleTimeString()}
              </span>
            </div>

            <div className="emergency-active-grid">
              {/* Emergency Condition Summary */}
              <div className="emergency-active-box">
                <span className="emergency-box-title">Reported Emergency Condition</span>
                <p className="emergency-condition-desc">{activeRequest.symptoms}</p>
                <div className="emergency-prio-indicator">
                  Priority Level: <b>{activeRequest.priority || "HIGH"}</b>
                </div>
              </div>

              {/* Receiving Hospital Info */}
              <div className="emergency-active-box">
                <span className="emergency-box-title">Receiving Hospital</span>
                {activeRequest.hospital ? (
                  <>
                    <strong className="emergency-hosp-name">
                      {activeRequest.hospital.name}
                    </strong>
                    <p className="emergency-hosp-addr">
                      {activeRequest.hospital.address || activeRequest.hospital.city}
                    </p>
                    {activeRequest.hospital.phone && (
                      <a
                        href={`tel:${activeRequest.hospital.phone}`}
                        className="emergency-hosp-call"
                      >
                        <PhoneCall size={13} /> Call {activeRequest.hospital.phone}
                      </a>
                    )}
                  </>
                ) : (
                  <p className="emergency-unassigned-note">
                    Auto-routing: Waiting for nearest hospital triage to accept.
                  </p>
                )}
              </div>

              {/* Responding Ambulance Unit */}
              <div className="emergency-active-box">
                <span className="emergency-box-title">Responding Ambulance Unit</span>
                {activeRequest.ambulanceTrip ? (
                  <>
                    <div className="emergency-amb-num">
                      <Ambulance size={18} />
                      <strong>
                        {activeRequest.ambulanceTrip.ambulance?.vehicleNo || "Emergency Unit"}
                      </strong>
                    </div>
                    <p className="emergency-amb-type">
                      Classification:{" "}
                      {activeRequest.ambulanceTrip.ambulance?.ambulanceType || "Advanced Life Support (ALS)"}
                    </p>
                    {activeRequest.ambulanceTrip.ambulance?.driver && (
                      <div className="emergency-driver-row">
                        <User size={14} />
                        <span>
                          Driver:{" "}
                          {activeRequest.ambulanceTrip.ambulance.driver.user?.name || "Paramedic"}
                        </span>
                        {activeRequest.ambulanceTrip.ambulance.driver.user?.phone && (
                          <a
                            href={`tel:${activeRequest.ambulanceTrip.ambulance.driver.user.phone}`}
                            className="emergency-driver-call"
                          >
                            <PhoneCall size={12} /> Dial
                          </a>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="emergency-unassigned-note">
                    Awaiting hospital ambulance unit assignment.
                  </p>
                )}
              </div>
            </div>

            {/* Active Request Action Buttons */}
            <div className="emergency-active-actions">
              {activeRequest.ambulanceTrip ? (
                <Link
                  to={`/ambulance/track/${activeRequest.ambulanceTrip.id}`}
                  className="emergency-live-track-btn"
                >
                  <Navigation size={18} />
                  Live Track Responding Ambulance on Map
                </Link>
              ) : (
                <span className="emergency-awaiting-dispatch-text">
                  <Clock size={16} /> Awaiting hospital unit dispatch confirmation...
                </span>
              )}

              <button
                type="button"
                className="emergency-cancel-btn"
                onClick={() => handleCancelRequest(activeRequest.id)}
                disabled={cancelling}
              >
                <XCircle size={16} />
                {cancelling ? "Cancelling..." : "Cancel Emergency Request"}
              </button>
            </div>
          </section>
        )}

        {/* Main 2-Column Layout */}
        <div className="emergency-layout">
          {/* Left Column: Form */}
          <section className="emergency-form-card">
            <div className="emergency-card-heading">
              <div>
                <h2>Dispatch Request Form</h2>
                <p>Provide emergency symptoms, contact details, and location.</p>
              </div>
              <ShieldCheck size={28} className="emergency-accent-shield" />
            </div>

            <form onSubmit={handleSubmit}>
              {/* Emergency Classification / Type */}
              <label htmlFor="emergency-type" className="emergency-form-label">
                Emergency Type / Nature of Incident
              </label>
              <select
                id="emergency-type"
                value={emergencyType}
                onChange={(e) => setEmergencyType(e.target.value)}
                className="emergency-select"
                required
              >
                <option value="Cardiac / Severe Chest Pain">Cardiac / Severe Chest Pain</option>
                <option value="Severe Trauma / Road Accident">Severe Trauma / Road Accident</option>
                <option value="Stroke / Neurological Collapse">Stroke / Neurological Collapse</option>
                <option value="Respiratory Distress / Severe Asthma">Respiratory Distress / Severe Asthma</option>
                <option value="Obstetric / Pregnancy Emergency">Obstetric / Pregnancy Emergency</option>
                <option value="Unconscious / Unresponsive Patient">Unconscious / Unresponsive Patient</option>
                <option value="Severe Bleeding / Burn Trauma">Severe Bleeding / Burn Trauma</option>
                <option value="Other Critical Medical Emergency">Other Critical Medical Emergency</option>
              </select>

              {/* Triage Priority */}
              <label htmlFor="emergency-priority" className="emergency-form-label">
                Triage Priority
              </label>
              <select
                id="emergency-priority"
                value={priority}
                onChange={(event) => setPriority(event.target.value)}
                className="emergency-select"
                required
              >
                <option value="HIGH">High — Immediate life-threatening emergency</option>
                <option value="MEDIUM">Medium — Urgent medical condition needing rapid attention</option>
                <option value="LOW">Low — Non-life-threatening medical transport</option>
              </select>

              {/* Contact Phone */}
              <label htmlFor="emergency-contact" className="emergency-form-label">
                Contact Phone for Dispatcher
              </label>
              <input
                id="emergency-contact"
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="e.g. +91 98765 43210"
                className="emergency-input"
              />

              {/* Hospital Selection (Optional) */}
              <label htmlFor="emergency-hospital" className="emergency-form-label">
                Receiving Hospital (Optional)
              </label>
              <select
                id="emergency-hospital"
                value={selectedHospitalId}
                onChange={(e) => setSelectedHospitalId(e.target.value)}
                className="emergency-select"
              >
                <option value="">Auto-Route to Nearest Available Emergency Hospital</option>
                {hospitals.map((hosp) => (
                  <option key={hosp.id} value={hosp.id}>
                    {hosp.name} &bull; {hosp.city} (Verified 24/7)
                  </option>
                ))}
              </select>

              {/* Detailed Symptoms */}
              <label htmlFor="emergency-symptoms" className="emergency-form-label">
                Describe the Emergency Situation & Condition
              </label>
              <textarea
                id="emergency-symptoms"
                value={symptoms}
                onChange={(event) => setSymptoms(event.target.value)}
                placeholder="Detail what happened, symptoms observed (e.g. shortness of breath, loss of consciousness, visible bleeding, chest pain duration), and exact landmarks."
                rows={5}
                minLength={5}
                maxLength={1500}
                className="emergency-textarea"
                required
              />
              <div className="emergency-character-count">
                {symptoms.length}/1500 characters
              </div>

              {/* Location Panel */}
              <div className="emergency-location-panel">
                <div className="emergency-location-icon">
                  <MapPin size={22} />
                </div>

                <div className="emergency-location-copy">
                  <strong>Device Coordinates</strong>
                  <p>
                    Share your current GPS location to assist ambulance navigation.
                    Location permission is optional.
                  </p>

                  {location && (
                    <p className="emergency-coordinates">
                      Latitude: {location.latitude.toFixed(5)} &bull; Longitude:{" "}
                      {location.longitude.toFixed(5)}
                    </p>
                  )}

                  {locationMessage && (
                    <p className="emergency-location-message">{locationMessage}</p>
                  )}
                </div>

                <button
                  className="emergency-location-button"
                  type="button"
                  onClick={captureLocation}
                  disabled={loadingLocation}
                >
                  <LocateFixed size={17} />
                  {loadingLocation
                    ? "Locating..."
                    : location
                    ? "Update Location"
                    : "Share Location"}
                </button>
              </div>

              <button
                className="emergency-submit-button"
                type="submit"
                disabled={submitting || loadingLocation}
              >
                <Send size={18} />
                {submitting ? "Broadcasting Distress Signal..." : "Submit Emergency Request"}
              </button>
            </form>
          </section>

          {/* Right Column: Information & Hotlines */}
          <aside className="emergency-side-column">
            {/* Immediate Help Hotlines */}
            <section className="emergency-call-card">
              <PhoneCall size={26} />
              <h3>National Emergency Hotline</h3>
              <p>
                In life-critical emergencies, do not wait for internet response. Dial India's
                centralized emergency response hotline.
              </p>
              <div className="emergency-hotline-buttons">
                <a href="tel:112" className="emergency-call-button">
                  <PhoneCall size={17} />
                  Call 112 (National Emergency)
                </a>
                <a href="tel:108" className="emergency-call-button secondary">
                  <Ambulance size={17} />
                  Call 108 (Ambulance Toll-Free)
                </a>
              </div>
            </section>

            {/* Protocol Steps */}
            <section className="emergency-info-card">
              <div className="emergency-side-icon">
                <Clock size={22} />
              </div>
              <h3>Emergency Response Protocol</h3>
              <ol>
                <li>Distress signal logged and routed to verified hospital emergency command.</li>
                <li>Hospital triage accepts intake and assigns an available ambulance.</li>
                <li>Paramedic driver receives pickup coordinates and initiates telemetry tracking.</li>
                <li>Real-time GPS route visualized on your personal live tracker.</li>
              </ol>
            </section>

            {/* Privacy & Safety Guarantee */}
            <section className="emergency-privacy-note">
              <ShieldCheck size={22} />
              <p>
                Emergency telemetry is encrypted and shared strictly with the responding hospital
                and verified ambulance driver.
              </p>
            </section>
          </aside>
        </div>
      </main>
    </>
  );
}