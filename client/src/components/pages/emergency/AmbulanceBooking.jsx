import { useState, useEffect, useCallback } from "react";
import { useLocation, useNavigate, Link } from "react-router-dom";
import {
  Ambulance,
  PhoneCall,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldCheck,
  ArrowLeft,
  User,
  Hospital as HospitalIcon,
  RefreshCw,
  Navigation,
  Check,
  FileQuestion,
} from "lucide-react";
import Navbar from "../../Navbar";
import api from "../../../lib/api";
import "./AmbulanceBooking.css";

export default function AmbulanceBooking() {
  const location = useLocation();
  const navigate = useNavigate();

  // State from navigation or query params
  const [emergencyId, setEmergencyId] = useState(
    location.state?.emergencyId || ""
  );
  const [emergencyRequest, setEmergencyRequest] = useState(null);
  const [recentEmergencies, setRecentEmergencies] = useState([]);

  // Ambulances state
  const [ambulances, setAmbulances] = useState([]);
  const [selectedAmbulanceId, setSelectedAmbulanceId] = useState("");
  const [selectedType, setSelectedType] = useState("ALL");

  // UI status states
  const [loading, setLoading] = useState(true);
  const [booking, setBooking] = useState(false);
  const [error, setError] = useState("");
  const [bookedTrip, setBookedTrip] = useState(null);

  // Fetch available ambulances
  const fetchAmbulances = useCallback(async () => {
    try {
      setError("");
      const res = await api.get("/ambulances/available");
      if (res.data?.success) {
        setAmbulances(res.data.ambulances || []);
      }
    } catch (err) {
      console.error("Failed to load ambulances:", err);
      setError(
        err.response?.data?.message ||
          "Unable to load available ambulances. Please check your network or call 112."
      );
    }
  }, []);

  // Fetch emergency request details if ID is present, or recent ones if not
  const fetchEmergencyData = useCallback(async () => {
    try {
      if (emergencyId) {
        try {
          const res = await api.get(`/emergencies/${emergencyId}`);
          if (res.data?.success && res.data.emergency) {
            setEmergencyRequest(res.data.emergency);

            // If an ambulance is already booked for this request, inform user
            if (res.data.emergency.ambulanceTrip) {
              setBookedTrip(res.data.emergency.ambulanceTrip);
            }
          }
        } catch (e) {
          console.warn("Could not fetch specific emergency by ID:", e);
        }
      } else {
        // Fetch recent emergencies for this patient so they can pick one
        try {
          const res = await api.get("/emergencies/my");
          if (res.data?.success && Array.isArray(res.data.emergencies)) {
            // Find active emergencies (not resolved/cancelled)
            const active = res.data.emergencies.filter(
              (em) => em.status !== "RESOLVED" && em.status !== "CANCELLED"
            );
            setRecentEmergencies(active);
            if (active.length > 0 && !emergencyId) {
              setEmergencyId(active[0].id);
              setEmergencyRequest(active[0]);
            }
          }
        } catch (e) {
          console.warn("Could not fetch my emergencies:", e);
        }
      }
    } catch (err) {
      console.error("Error loading emergency context:", err);
    }
  }, [emergencyId]);

  // Initial load
  useEffect(() => {
    let mounted = true;
    async function init() {
      setLoading(true);
      await Promise.all([fetchAmbulances(), fetchEmergencyData()]);
      if (mounted) setLoading(false);
    }
    init();
    return () => {
      mounted = false;
    };
  }, [fetchAmbulances, fetchEmergencyData]);

  // Handle emergency selection change
  function handleEmergencySelect(id) {
    setEmergencyId(id);
    const found = recentEmergencies.find((e) => e.id === id);
    if (found) {
      setEmergencyRequest(found);
    }
  }

  // Handle booking submission
  async function handleBookAmbulance(e) {
    e.preventDefault();
    setError("");

    if (!emergencyId) {
      setError(
        "An active emergency request ID is required to book an ambulance. Please create or select an emergency request."
      );
      return;
    }

    setBooking(true);

    try {
      const payload = {
        emergencyRequestId: emergencyId,
        ambulanceId: selectedAmbulanceId || undefined,
      };

      const res = await api.post("/ambulances/book", payload);

      if (res.data?.success && res.data.trip) {
        setBookedTrip(res.data.trip);
        // Automatically navigate to tracking page with router state
        navigate(`/ambulance/track`, {
          state: {
            tripId: res.data.trip.id,
            trip: res.data.trip,
            emergencyId,
          },
        });
      } else {
        setError(
          res.data?.message || "Booking failed. Please call 112 immediately."
        );
      }
    } catch (err) {
      console.error("Booking error:", err);
      // If 409, ambulance already booked
      if (err.response?.status === 409 && err.response?.data?.trip) {
        setBookedTrip(err.response.data.trip);
        setError("An ambulance has already been booked for this request.");
      } else {
        setError(
          err.response?.data?.message ||
            "Unable to complete booking. If this is an urgent emergency, dial 112 immediately."
        );
      }
    } finally {
      setBooking(false);
    }
  }

  // Filter ambulances
  const filteredAmbulances = ambulances.filter((amb) => {
    if (selectedType === "ALL") return true;
    return amb.ambulanceType?.toLowerCase().includes(selectedType.toLowerCase());
  });

  const availableTypes = Array.from(
    new Set(ambulances.map((a) => a.ambulanceType).filter(Boolean))
  );

  return (
    <>
      <Navbar />

      <main className="amb-booking-page">
        {/* Navigation Breadcrumb */}
        <div className="amb-top-bar">
          <Link to="/emergency" className="amb-back-link">
            <ArrowLeft size={16} />
            Back to emergency request
          </Link>

          <div className="amb-top-actions">
            <Link to="/ambulance/track" className="amb-top-track-link">
              <Navigation size={14} />
              <span>Active Tracking</span>
            </Link>

            <a href="tel:112" className="amb-top-call-btn">
              <PhoneCall size={15} />
              <span>Emergency Toll-Free: <b>112</b></span>
            </a>
          </div>
        </div>

        {/* Hero Banner */}
        <section className="amb-hero">
          <div className="amb-hero-icon">
            <Ambulance size={32} />
          </div>
          <div className="amb-hero-content">
            <span className="amb-hero-tag">DISPATCH & RESCUE</span>
            <h1>Book Emergency Ambulance</h1>
            <p>
              Select an available verified ambulance unit or request immediate
              auto-dispatch for your emergency. Real-time medical transport across India.
            </p>
          </div>
        </section>

        {/* Global Error Banner */}
        {error && (
          <div className="amb-alert amb-alert-error" role="alert">
            <AlertTriangle size={20} />
            <div className="amb-alert-content">
              <strong>Action Notice</strong>
              <p>{error}</p>
            </div>
            <a href="tel:112" className="amb-alert-call-btn">
              <PhoneCall size={14} /> Call 112 Now
            </a>
          </div>
        )}

        {/* Booking Confirmed Banner */}
        {bookedTrip && (
          <div className="amb-alert amb-alert-success" role="status">
            <CheckCircle2 size={24} />
            <div className="amb-alert-content">
              <strong>Ambulance Successfully Dispatched!</strong>
              <p>
                Vehicle <b>{bookedTrip.ambulance?.vehicleNo || "Assigned"}</b> (
                {bookedTrip.ambulance?.ambulanceType || "Emergency Vehicle"}) is
                assigned to your emergency.
              </p>
              {bookedTrip.ambulance?.driver?.user && (
                <p>
                  Driver: {bookedTrip.ambulance.driver.user.name} &bull; Contact:{" "}
                  <a href={`tel:${bookedTrip.ambulance.driver.user.phone}`}>
                    {bookedTrip.ambulance.driver.user.phone}
                  </a>
                </p>
              )}
            </div>
            <button
              type="button"
              className="amb-track-now-btn"
              onClick={() =>
                navigate(`/ambulance/track`, {
                  state: {
                    tripId: bookedTrip.id,
                    trip: bookedTrip,
                    emergencyId,
                  },
                })
              }
            >
              <Navigation size={16} />
              Track Live Ambulance
            </button>
          </div>
        )}

        <div className="amb-main-layout">
          {/* Left Column: Form & Available Vehicles */}
          <div className="amb-left-col">
            {/* 1. Emergency Request Status Context */}
            <section className="amb-card amb-emergency-context-card">
              <div className="amb-card-header">
                <div>
                  <h2>Emergency Request Association</h2>
                  <p>Ambulances are dispatched against a registered emergency request.</p>
                </div>
                <ShieldCheck size={22} className="amb-header-icon" />
              </div>

              {emergencyId ? (
                <div className="amb-emergency-summary">
                  <div className="amb-summary-row">
                    <span className="amb-summary-label">Request ID:</span>
                    <span className="amb-summary-value amb-code-tag">
                      {emergencyId}
                    </span>
                  </div>

                  {emergencyRequest && (
                    <>
                      <div className="amb-summary-row">
                        <span className="amb-summary-label">Reported Symptoms:</span>
                        <span className="amb-summary-value">
                          {emergencyRequest.symptoms || "Emergency assistance requested"}
                        </span>
                      </div>
                      <div className="amb-summary-row">
                        <span className="amb-summary-label">Priority:</span>
                        <span
                          className={`amb-priority-badge ${emergencyRequest.priority?.toLowerCase() || "high"}`}
                        >
                          {emergencyRequest.priority || "HIGH"}
                        </span>
                      </div>
                      <div className="amb-summary-row">
                        <span className="amb-summary-label">Current Status:</span>
                        <span className="amb-status-badge">
                          {String(emergencyRequest.status || "REQUESTED").replaceAll("_", " ")}
                        </span>
                      </div>
                      {emergencyRequest.hospital && (
                        <div className="amb-summary-row">
                          <span className="amb-summary-label">Destination Hospital:</span>
                          <span className="amb-summary-value">
                            {emergencyRequest.hospital.name} ({emergencyRequest.hospital.city})
                          </span>
                        </div>
                      )}
                    </>
                  )}
                </div>
              ) : recentEmergencies.length > 0 ? (
                <div className="amb-emergency-selector-box">
                  <label htmlFor="amb-request-select">
                    Select an active emergency request:
                  </label>
                  <select
                    id="amb-request-select"
                    value={emergencyId}
                    onChange={(e) => handleEmergencySelect(e.target.value)}
                    className="amb-select-input"
                  >
                    <option value="">-- Choose an active request --</option>
                    {recentEmergencies.map((em) => (
                      <option key={em.id} value={em.id}>
                        Request #{em.id.slice(-6)} - {em.symptoms?.slice(0, 40) || "Emergency"} ({em.priority})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="amb-missing-request-warning">
                  <FileQuestion size={24} />
                  <div>
                    <strong>No Active Emergency Request Found</strong>
                    <p>
                      An emergency request is required to assign an ambulance. You can
                      create one now or call emergency services directly.
                    </p>
                    <div className="amb-missing-actions">
                      <Link to="/emergency" className="amb-create-em-btn">
                        Create Emergency Request
                      </Link>
                      <a href="tel:112" className="amb-call-112-link">
                        <PhoneCall size={14} /> Call 112
                      </a>
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* 2. Available Ambulances Section */}
            <section className="amb-card amb-vehicles-card">
              <div className="amb-card-header">
                <div>
                  <h2>Available Ambulances</h2>
                  <p>
                    Verified medical transport units in readiness for immediate deployment.
                  </p>
                </div>
                <button
                  type="button"
                  className="amb-refresh-btn"
                  onClick={fetchAmbulances}
                  title="Refresh available ambulances"
                  disabled={loading}
                >
                  <RefreshCw size={15} className={loading ? "amb-spin" : ""} />
                  Refresh
                </button>
              </div>

              {/* Type Filter Tabs */}
              {availableTypes.length > 0 && (
                <div className="amb-filter-bar">
                  <button
                    type="button"
                    className={`amb-filter-chip ${selectedType === "ALL" ? "active" : ""}`}
                    onClick={() => setSelectedType("ALL")}
                  >
                    All Units ({ambulances.length})
                  </button>
                  {availableTypes.map((type) => (
                    <button
                      key={type}
                      type="button"
                      className={`amb-filter-chip ${selectedType === type ? "active" : ""}`}
                      onClick={() => setSelectedType(type)}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              )}

              {/* Loading Skeleton */}
              {loading && (
                <div className="amb-loading-state">
                  <div className="amb-spinner" />
                  <p>Searching for nearby ready ambulances...</p>
                </div>
              )}

              {/* Empty State */}
              {!loading && filteredAmbulances.length === 0 && (
                <div className="amb-empty-state">
                  <AlertTriangle size={36} className="amb-empty-icon" />
                  <h3>No Ambulances Currently Available</h3>
                  <p>
                    All registered ambulance units are currently responding to active emergencies
                    or on maintenance. Please do not wait &mdash; dial India's emergency services immediately.
                  </p>
                  <a href="tel:112" className="amb-emergency-direct-btn">
                    <PhoneCall size={18} />
                    Call 112 (National Emergency)
                  </a>
                </div>
              )}

              {/* Ambulances List */}
              {!loading && filteredAmbulances.length > 0 && (
                <div className="amb-grid">
                  {/* Option for Auto-Assign */}
                  <div
                    className={`amb-vehicle-card amb-auto-assign-card ${
                      selectedAmbulanceId === "" ? "selected" : ""
                    }`}
                    onClick={() => setSelectedAmbulanceId("")}
                  >
                    <div className="amb-card-radio">
                      {selectedAmbulanceId === "" ? (
                        <Check size={16} className="amb-radio-checked" />
                      ) : (
                        <div className="amb-radio-circle" />
                      )}
                    </div>
                    <div className="amb-vehicle-body">
                      <div className="amb-vehicle-top">
                        <span className="amb-badge-auto">RECOMMENDED</span>
                        <span className="amb-status-pulse">
                          <span className="amb-pulse-dot" /> Auto-Select Nearest
                        </span>
                      </div>
                      <h3>Fastest Available Ambulance</h3>
                      <p className="amb-vehicle-desc">
                        Our dispatch algorithm will automatically assign the closest available
                        emergency ambulance to expedite arrival time.
                      </p>
                    </div>
                  </div>

                  {/* Individual Available Units */}
                  {filteredAmbulances.map((amb) => {
                    const isSelected = selectedAmbulanceId === amb.id;
                    return (
                      <div
                        key={amb.id}
                        className={`amb-vehicle-card ${isSelected ? "selected" : ""}`}
                        onClick={() => setSelectedAmbulanceId(amb.id)}
                      >
                        <div className="amb-card-radio">
                          {isSelected ? (
                            <Check size={16} className="amb-radio-checked" />
                          ) : (
                            <div className="amb-radio-circle" />
                          )}
                        </div>

                        <div className="amb-vehicle-body">
                          <div className="amb-vehicle-top">
                            <span className="amb-reg-tag">{amb.vehicleNo}</span>
                            <span className="amb-status-pulse">
                              <span className="amb-pulse-dot" /> Available
                            </span>
                          </div>

                          <h3 className="amb-type-title">
                            {amb.ambulanceType || "Standard Emergency Ambulance"}
                          </h3>

                          {/* Hospital Info */}
                          {amb.hospital && (
                            <div className="amb-meta-row">
                              <HospitalIcon size={14} className="amb-meta-icon" />
                              <span>
                                Base Hospital: <b>{amb.hospital.name}</b> &bull;{" "}
                                {amb.hospital.city || "Hyderabad"}
                              </span>
                            </div>
                          )}

                          {/* Driver Info */}
                          {amb.driver?.user ? (
                            <div className="amb-meta-row">
                              <User size={14} className="amb-meta-icon" />
                              <span>
                                Certified Driver: <b>{amb.driver.user.name}</b>{" "}
                                {amb.driver.licenseNo && `(${amb.driver.licenseNo})`}
                              </span>
                            </div>
                          ) : (
                            <div className="amb-meta-row text-muted">
                              <User size={14} className="amb-meta-icon" />
                              <span>Driver assigned upon dispatch</span>
                            </div>
                          )}

                          {amb.driver?.user?.phone && (
                            <div className="amb-meta-row">
                              <PhoneCall size={14} className="amb-meta-icon" />
                              <span>Phone: {amb.driver.user.phone}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Booking Action Footer */}
              <div className="amb-booking-action-box">
                <div className="amb-action-info">
                  <strong>Selected Dispatch:</strong>{" "}
                  {selectedAmbulanceId ? (
                    <span>
                      Specific Unit{" "}
                      <b>
                        {
                          ambulances.find((a) => a.id === selectedAmbulanceId)
                            ?.vehicleNo
                        }
                      </b>
                    </span>
                  ) : (
                    <span>Auto-Assign Fastest Available</span>
                  )}
                </div>

                <button
                  type="button"
                  className="amb-submit-booking-btn"
                  onClick={handleBookAmbulance}
                  disabled={booking || !emergencyId || filteredAmbulances.length === 0}
                >
                  <Ambulance size={18} />
                  {booking
                    ? "Confirming Dispatch with Hospital..."
                    : "Confirm & Book Ambulance"}
                </button>

                {!emergencyId && (
                  <p className="amb-missing-note">
                    Please select or create an emergency request above before booking.
                  </p>
                )}
              </div>
            </section>
          </div>

          {/* Right Column: Emergency Contacts & Information Sidebar */}
          <aside className="amb-right-col">
            {/* Primary 112 Call Card */}
            <div className="amb-side-card amb-side-call-card">
              <div className="amb-side-call-icon">
                <PhoneCall size={28} />
              </div>
              <h3>Need Immediate Critical Care?</h3>
              <p>
                If the patient is unconscious, experiencing acute chest pain, or in
                life-threatening condition, call India's emergency services immediately.
              </p>
              <a href="tel:112" className="amb-dial-btn">
                <PhoneCall size={18} /> Dial 112 Now
              </a>
              <span className="amb-toll-free-note">
                Toll-free 24/7 across all states and union territories in India
              </span>
            </div>

            {/* Protocol Card */}
            <div className="amb-side-card amb-side-info-card">
              <div className="amb-side-header">
                <Clock size={20} className="amb-accent-icon" />
                <h3>What Happens After Booking?</h3>
              </div>
              <ol className="amb-steps-list">
                <li>
                  <strong>Direct Driver Notification</strong>
                  <p>The on-duty certified driver receives GPS pickup coordinates.</p>
                </li>
                <li>
                  <strong>Live GPS Tracking</strong>
                  <p>You will be navigated to the live tracking page to monitor approach.</p>
                </li>
                <li>
                  <strong>Hospital Preparedness</strong>
                  <p>Emergency department prepares trauma/triage team for intake.</p>
                </li>
              </ol>
            </div>

            {/* Driver Contact & Safety Note */}
            <div className="amb-side-card amb-side-safety-card">
              <div className="amb-side-header">
                <ShieldCheck size={20} className="amb-shield-icon" />
                <h3>Safety & Privacy</h3>
              </div>
              <p>
                HealthConnect AI ensures your contact number is encrypted and only
                shared with verified ambulance personnel assigned to your emergency.
              </p>
            </div>
          </aside>
        </div>
      </main>
    </>
  );
}
