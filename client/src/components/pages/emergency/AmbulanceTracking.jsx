import { useState, useEffect, useCallback, useRef } from "react";
import { useLocation, useParams, useNavigate, Link } from "react-router-dom";
import {
  Ambulance,
  PhoneCall,
  MapPin,
  ShieldCheck,
  ArrowLeft,
  Navigation,
  CheckCircle2,
  RefreshCw,
  AlertTriangle,
  User,
  Hospital as HospitalIcon,
  Wifi,
  WifiOff,
  LocateFixed,
  Send,
  Radio,
  FileQuestion,
  ListOrdered,
} from "lucide-react";
import Navbar from "../../Navbar";
import AmbulanceMap from "./AmbulanceMap";
import api from "../../../lib/api";
import { connectSocket } from "../../../lib/socket";
import { useAuth } from "../../../context/AuthContext";
import "./AmbulanceTracking.css";

export default function AmbulanceTracking() {
  const { user } = useAuth();
  const location = useLocation();
  const params = useParams();
  const navigate = useNavigate();

  // Trip ID from route params (:id) or route state
  const routeTripId = params.id || location.state?.tripId || location.state?.trip?.id;
  const [activeTripId, setActiveTripId] = useState(routeTripId || "");

  const [trip, setTrip] = useState(location.state?.trip || null);
  const [allTrips, setAllTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [socketConnected, setSocketConnected] = useState(false);

  // Driver action states (for authorized personnel)
  const isDriverOrAdmin =
    user?.role === "AMBULANCE_DRIVER" ||
    user?.role === "SYSTEM_ADMIN" ||
    user?.role === "HOSPITAL_ADMIN";

  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [sendingLocation, setSendingLocation] = useState(false);
  const [locInputLat, setLocInputLat] = useState("");
  const [locInputLng, setLocInputLng] = useState("");

  const socketRef = useRef(null);

  // Fetch specific trip by ID
  const fetchTrip = useCallback(
    async (id, isSilent = false) => {
      if (!id) return;
      if (!isSilent) setRefreshing(true);
      setError("");

      try {
        const res = await api.get(`/ambulances/trips/${id}`);
        if (res.data?.success && res.data.trip) {
          setTrip(res.data.trip);
          setError("");
        } else {
          setError("Trip not found or unavailable.");
        }
      } catch (err) {
        console.error("Fetch trip error:", err);
        setError(
          err.response?.data?.message ||
            "Unable to retrieve ambulance trip details. Please check your connection."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  // Fetch patient trips list
  const fetchMyTrips = useCallback(async () => {
    try {
      const endpoint =
        user?.role === "AMBULANCE_DRIVER"
          ? "/ambulances/driver/active-trip"
          : "/ambulances/my";

      const res = await api.get(endpoint);

      if (user?.role === "AMBULANCE_DRIVER") {
        if (res.data?.success && res.data.trip) {
          setTrip(res.data.trip);
          setActiveTripId(res.data.trip.id);
          setAllTrips([res.data.trip]);
        }
      } else {
        if (res.data?.success && Array.isArray(res.data.trips)) {
          setAllTrips(res.data.trips);
          if (!activeTripId && res.data.trips.length > 0) {
            setActiveTripId(res.data.trips[0].id);
            setTrip(res.data.trips[0]);
          }
        }
      }
    } catch (err) {
      console.warn("Could not load trips list:", err);
    } finally {
      setLoading(false);
    }
  }, [user?.role, activeTripId]);

  // Initial load
  useEffect(() => {
    let mounted = true;
    async function load() {
      if (activeTripId) {
        await fetchTrip(activeTripId);
      } else {
        await fetchMyTrips();
      }
      if (mounted) setLoading(false);
    }
    load();
    return () => {
      mounted = false;
    };
  }, [activeTripId, fetchTrip, fetchMyTrips]);

  // Socket.IO real-time setup
  useEffect(() => {
    if (!activeTripId) return;

    const socket = connectSocket();
    socketRef.current = socket;

    function handleConnect() {
      setSocketConnected(true);
      socket.emit("join-trip", activeTripId);
    }

    function handleDisconnect() {
      setSocketConnected(false);
    }

    function handleLocationUpdate(data) {
      if (data?.tripId === activeTripId && data.location) {
        setTrip((prev) => {
          if (!prev) return prev;
          const currentLocs = Array.isArray(prev.locations) ? prev.locations : [];
          return {
            ...prev,
            locations: [...currentLocs, data.location],
            ambulance: {
              ...prev.ambulance,
              latitude: data.location.latitude,
              longitude: data.location.longitude,
            },
          };
        });
      }
    }

    function handleStatusUpdate(data) {
      if (data?.tripId === activeTripId && data.status) {
        setTrip((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            status: data.status,
            completedAt:
              data.status === "COMPLETED" || data.status === "CANCELLED"
                ? new Date()
                : prev.completedAt,
          };
        });
      }
    }

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("trip:location_update", handleLocationUpdate);
    socket.on("trip:status_update", handleStatusUpdate);

    if (socket.connected) {
      handleConnect();
    }

    // Fallback polling every 7.5s
    const pollInterval = setInterval(() => {
      fetchTrip(activeTripId, true);
    }, 7500);

    return () => {
      clearInterval(pollInterval);
      if (socket) {
        socket.emit("leave-trip", activeTripId);
        socket.off("connect", handleConnect);
        socket.off("disconnect", handleDisconnect);
        socket.off("trip:location_update", handleLocationUpdate);
        socket.off("trip:status_update", handleStatusUpdate);
      }
    };
  }, [activeTripId, fetchTrip]);

  // Handle switching trips
  function handleSelectTrip(id) {
    setActiveTripId(id);
    navigate(`/ambulance/track/${id}`, { replace: true });
    fetchTrip(id);
  }

  // Driver action: update trip status
  async function handleUpdateStatus(newStatus) {
    if (!activeTripId) return;
    setUpdatingStatus(true);
    setStatusMessage("");
    setError("");

    try {
      const res = await api.patch(`/ambulances/trips/${activeTripId}/status`, {
        status: newStatus,
      });

      if (res.data?.success && res.data.trip) {
        setTrip(res.data.trip);
        setStatusMessage(`Trip status updated to ${newStatus}`);
      }
    } catch (err) {
      console.error("Status update error:", err);
      setError(
        err.response?.data?.message || "Failed to update trip status"
      );
    } finally {
      setUpdatingStatus(false);
    }
  }

  // Driver action: capture current device GPS and send
  function handleCaptureAndSendLocation() {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported by your browser");
      return;
    }

    setSendingLocation(true);
    setError("");
    setStatusMessage("");

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;

          const res = await api.post(
            `/ambulances/trips/${activeTripId}/location`,
            {
              latitude: lat,
              longitude: lng,
            }
          );

          if (res.data?.success && res.data.location) {
            setStatusMessage("Location telemetry broadcasted successfully");
            setTrip((prev) => {
              if (!prev) return prev;
              const currentLocs = Array.isArray(prev.locations) ? prev.locations : [];
              return {
                ...prev,
                locations: [...currentLocs, res.data.location],
                ambulance: {
                  ...prev.ambulance,
                  latitude: res.data.location.latitude,
                  longitude: res.data.location.longitude,
                },
              };
            });
          }
        } catch (err) {
          setError(
            err.response?.data?.message || "Failed to upload GPS coordinates"
          );
        } finally {
          setSendingLocation(false);
        }
      },
      (err) => {
        setError(`Unable to retrieve GPS coordinates: ${err.message}`);
        setSendingLocation(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  // Driver action: manual coordinates upload
  async function handleManualLocationSubmit(e) {
    e.preventDefault();
    if (!locInputLat || !locInputLng) return;
    setSendingLocation(true);
    setError("");
    setStatusMessage("");

    try {
      const res = await api.post(`/ambulances/trips/${activeTripId}/location`, {
        latitude: Number(locInputLat),
        longitude: Number(locInputLng),
      });

      if (res.data?.success && res.data.location) {
        setStatusMessage("Manual coordinates uploaded successfully");
        setLocInputLat("");
        setLocInputLng("");
        setTrip((prev) => {
          if (!prev) return prev;
          const currentLocs = Array.isArray(prev.locations) ? prev.locations : [];
          return {
            ...prev,
            locations: [...currentLocs, res.data.location],
            ambulance: {
              ...prev.ambulance,
              latitude: res.data.location.latitude,
              longitude: res.data.location.longitude,
            },
          };
        });
      }
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to update location coordinates"
      );
    } finally {
      setSendingLocation(false);
    }
  }

  // Timeline calculation
  const statusSteps = [
    { key: "ASSIGNED", label: "Assigned & Dispatched" },
    { key: "EN_ROUTE", label: "En Route to Patient" },
    { key: "ARRIVED", label: "Arrived at Scene" },
    { key: "PATIENT_PICKED_UP", label: "Patient Onboard" },
    { key: "COMPLETED", label: "Arrival at Hospital" },
  ];

  const currentStatus = trip?.status || "ASSIGNED";
  const getStepIndex = (status) => {
    const map = {
      ASSIGNED: 0,
      DISPATCHED: 0,
      EN_ROUTE: 1,
      ARRIVED: 2,
      PATIENT_PICKED_UP: 3,
      COMPLETED: 4,
    };
    return map[status] ?? 0;
  };
  const activeStepIdx = getStepIndex(currentStatus);

  // Latest verified location
  const latestLocation =
    trip?.locations && trip.locations.length > 0
      ? trip.locations[trip.locations.length - 1]
      : trip?.ambulance?.latitude != null && trip?.ambulance?.longitude != null
      ? {
          latitude: trip.ambulance.latitude,
          longitude: trip.ambulance.longitude,
          recordedAt: trip.ambulance.updatedAt || trip.createdAt,
        }
      : null;

  const isStale = latestLocation?.recordedAt
    ? Date.now() - new Date(latestLocation.recordedAt).getTime() > 60000
    : false;

  return (
    <>
      <Navbar />

      <main className="amb-track-page">
        {/* Top Bar with Navigation & 112 Toll Free */}
        <div className="amb-track-top-bar">
          <Link to="/ambulance" className="amb-track-back-link">
            <ArrowLeft size={16} />
            Back to ambulance booking
          </Link>

          <div className="amb-top-badges">
            <span
              className={`amb-socket-pill ${
                socketConnected ? "live" : "fallback"
              }`}
            >
              {socketConnected ? (
                <>
                  <Wifi size={14} /> Live Telemetry
                </>
              ) : (
                <>
                  <WifiOff size={14} /> Polling Sync
                </>
              )}
            </span>

            <a href="tel:112" className="amb-track-call-btn">
              <PhoneCall size={14} />
              <span>Emergency 24/7: <b>112</b></span>
            </a>
          </div>
        </div>

        {/* Hero Header */}
        <section className="amb-track-hero">
          <div className="amb-track-hero-icon">
            <Navigation size={30} />
          </div>

          <div className="amb-track-hero-content">
            <span className="amb-track-hero-tag">DISPATCH & GPS TRACKING</span>
            <h1>Emergency Ambulance Tracker</h1>
            <p>
              Real-time monitoring of assigned emergency transport, hospital
              linkage, and telemetry for your request.
            </p>
          </div>

          <button
            type="button"
            className="amb-track-refresh-btn"
            onClick={() => fetchTrip(activeTripId, false)}
            disabled={refreshing || !activeTripId}
          >
            <RefreshCw
              size={15}
              className={refreshing ? "amb-track-spin" : ""}
            />
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
        </section>

        {/* Prototype Simulation Notice */}
        <div className="amb-prototype-disclaimer">
          <ShieldCheck size={18} />
          <div>
            <strong>Prototype Simulation Notice:</strong> This emergency tracking interface operates
            in prototype simulation mode. GPS telemetry, vehicle positions, and trip stages are simulated
            for demonstration. For genuine emergency medical services in India, call <strong>112</strong> or <strong>108</strong> immediately.
          </div>
        </div>

        {/* Trip Switcher (if patient has multiple trips) */}
        {allTrips.length > 1 && (
          <div className="amb-trips-switcher-bar">
            <div className="amb-switcher-label">
              <ListOrdered size={16} />
              <span>Your Ambulance Trips:</span>
            </div>
            <div className="amb-switcher-pills">
              {allTrips.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`amb-switcher-pill ${
                    t.id === activeTripId ? "active" : ""
                  }`}
                  onClick={() => handleSelectTrip(t.id)}
                >
                  Unit {t.ambulance?.vehicleNo || "Ambulance"} &bull;{" "}
                  {t.status.replaceAll("_", " ")}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Error Notice */}
        {error && (
          <div className="amb-track-error-banner" role="alert">
            <AlertTriangle size={20} />
            <div className="amb-track-error-content">
              <strong>Tracking Notice</strong>
              <p>{error}</p>
            </div>
            <a href="tel:112" className="amb-track-error-call">
              <PhoneCall size={14} /> Dial 112 Now
            </a>
          </div>
        )}

        {/* Stale Signal Notice */}
        {isStale && trip && currentStatus !== "COMPLETED" && currentStatus !== "CANCELLED" && (
          <div className="amb-track-stale-banner" role="alert">
            <AlertTriangle size={18} />
            <div className="amb-track-stale-content">
              <strong>GPS Telemetry Signal Stale</strong>
              <p>
                Last satellite coordinate ping was recorded over 60 seconds ago.
                The emergency unit may be traversing a tunnel, flyover, or cellular blind zone.
              </p>
            </div>
          </div>
        )}

        {/* Success / Status Banner */}
        {statusMessage && (
          <div className="amb-track-success-banner" role="status">
            <CheckCircle2 size={18} />
            <span>{statusMessage}</span>
          </div>
        )}

        {/* Loading State */}
        {loading ? (
          <div className="amb-track-loading">
            <div className="amb-track-spinner" />
            <p>Connecting to emergency dispatch network...</p>
          </div>
        ) : !trip ? (
          /* Empty State: No active trip */
          <div className="amb-track-empty-state">
            <FileQuestion size={40} className="amb-empty-icon" />
            <h2>No Active Ambulance Trips Found</h2>
            <p>
              You do not have any active or pending ambulance trips right now.
              If you require urgent medical care, please book an ambulance or dial 112.
            </p>
            <div className="amb-empty-actions">
              <Link to="/ambulance" className="amb-book-now-btn">
                <Ambulance size={17} />
                Book an Ambulance
              </Link>
              <a href="tel:112" className="amb-dial-112-btn">
                <PhoneCall size={17} />
                Call 112 Toll-Free
              </a>
            </div>
          </div>
        ) : (
          /* Main Tracking Content */
          <div className="amb-track-layout">
            {/* Left Column */}
            <div className="amb-track-main-col">
              {/* 1. Status Stepper */}
              <section className="amb-track-card">
                <div className="amb-track-card-header">
                  <div>
                    <h2>Dispatch Status Timeline</h2>
                    <p>Live progress from dispatch confirmation to emergency intake.</p>
                  </div>
                  <span
                    className={`amb-track-status-pill ${currentStatus.toLowerCase()}`}
                  >
                    {currentStatus.replaceAll("_", " ")}
                  </span>
                </div>

                <div className="amb-track-stepper">
                  {statusSteps.map((step, idx) => {
                    const isDone = idx <= activeStepIdx;
                    const isCurrent = idx === activeStepIdx;
                    return (
                      <div
                        key={step.key}
                        className={`amb-track-step ${
                          isDone ? "completed" : ""
                        } ${isCurrent ? "active" : ""}`}
                      >
                        <div className="amb-step-indicator">
                          {isDone ? (
                            <CheckCircle2 size={18} />
                          ) : (
                            <div className="amb-step-dot" />
                          )}
                        </div>
                        <div className="amb-step-text">
                          <strong>{step.label}</strong>
                          {isCurrent && (
                            <span className="amb-step-live-label">
                              Active Stage
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* 2. Interactive Leaflet Map */}
              <section className="amb-track-card amb-map-card">
                <div className="amb-track-card-header">
                  <div>
                    <h2>Live Route & Telemetry Map</h2>
                    <p>
                      Visualizing patient emergency coordinates and responding
                      ambulance location via real-time satellite telemetry.
                    </p>
                  </div>
                  <MapPin size={22} className="amb-accent-icon" />
                </div>

                <AmbulanceMap
                  ambulanceLocation={latestLocation}
                  patientLocation={
                    trip.emergencyRequest
                      ? {
                          latitude: trip.emergencyRequest.latitude,
                          longitude: trip.emergencyRequest.longitude,
                        }
                      : null
                  }
                  ambulanceVehicleNo={trip.ambulance?.vehicleNo}
                />
              </section>

              {/* 3. Driver & Vehicle Details */}
              <section className="amb-track-card">
                <div className="amb-track-card-header">
                  <div>
                    <h2>Responding Ambulance & Personnel</h2>
                    <p>Vehicle identification and licensed paramedic driver.</p>
                  </div>
                  <Ambulance size={22} className="amb-accent-icon" />
                </div>

                <div className="amb-track-details-grid">
                  <div className="amb-detail-box">
                    <span className="amb-detail-label">Vehicle Registration</span>
                    <span className="amb-detail-val amb-reg-highlight">
                      {trip.ambulance?.vehicleNo || "Registered Emergency Unit"}
                    </span>
                  </div>

                  <div className="amb-detail-box">
                    <span className="amb-detail-label">Vehicle Classification</span>
                    <span className="amb-detail-val">
                      {trip.ambulance?.ambulanceType || "Emergency Ambulance"}
                    </span>
                  </div>

                  <div className="amb-detail-box">
                    <span className="amb-detail-label">Designated Driver</span>
                    <span className="amb-detail-val">
                      {trip.ambulance?.driver?.user?.name || "Paramedic on duty"}
                    </span>
                  </div>

                  <div className="amb-detail-box">
                    <span className="amb-detail-label">Driver License</span>
                    <span className="amb-detail-val">
                      {trip.ambulance?.driver?.licenseNo || "Verified Transport License"}
                    </span>
                  </div>
                </div>

                {trip.ambulance?.driver?.user?.phone && (
                  <div className="amb-driver-call-panel">
                    <div className="amb-driver-call-info">
                      <User size={18} />
                      <div>
                        <strong>{trip.ambulance.driver.user.name}</strong>
                        <p>
                          Emergency Driver Contact: {trip.ambulance.driver.user.phone}
                        </p>
                      </div>
                    </div>
                    <a
                      href={`tel:${trip.ambulance.driver.user.phone}`}
                      className="amb-driver-call-btn"
                    >
                      <PhoneCall size={16} />
                      Call Driver Directly
                    </a>
                  </div>
                )}
              </section>

              {/* 4. Driver Operational Controls (Role-Restricted) */}
              {isDriverOrAdmin && (
                <section className="amb-track-card amb-driver-controls-card">
                  <div className="amb-track-card-header">
                    <div>
                      <h2>Driver Operational Controls</h2>
                      <p>
                        Role-restricted actions to update trip status and transmit
                        real-time GPS telemetry from device.
                      </p>
                    </div>
                    <Radio size={22} className="amb-accent-icon" />
                  </div>

                  <div className="amb-driver-actions">
                    <span className="amb-actions-subtitle">Update Trip Lifecycle:</span>
                    <div className="amb-status-btn-group">
                      {(() => {
                        const validTransitions = {
                          ASSIGNED: ["DISPATCHED", "CANCELLED"],
                          DISPATCHED: ["EN_ROUTE", "CANCELLED"],
                          EN_ROUTE: ["ARRIVED", "CANCELLED"],
                          ARRIVED: ["PATIENT_PICKED_UP", "CANCELLED"],
                          PATIENT_PICKED_UP: ["COMPLETED", "CANCELLED"],
                        };
                        const nextStatuses = validTransitions[currentStatus] || [];
                        if (nextStatuses.length === 0) {
                          return (
                            <span className="amb-trip-ended-lbl">
                              Trip has ended ({currentStatus})
                            </span>
                          );
                        }
                        return nextStatuses.map((st) => (
                          <button
                            key={st}
                            type="button"
                            className={`amb-ctrl-status-btn ${
                              st === "CANCELLED" ? "cancel" : "active-advance"
                            }`}
                            onClick={() => handleUpdateStatus(st)}
                            disabled={updatingStatus}
                          >
                            {st === "CANCELLED" ? "Cancel Trip" : `Advance: ${st.replaceAll("_", " ")}`}
                          </button>
                        ));
                      })()}
                    </div>

                    <div className="amb-telemetry-controls">
                      <span className="amb-actions-subtitle">GPS Telemetry Broadcast:</span>
                      <div className="amb-geo-broadcast-row">
                        <button
                          type="button"
                          className="amb-geo-btn"
                          onClick={handleCaptureAndSendLocation}
                          disabled={sendingLocation}
                        >
                          <LocateFixed size={16} />
                          {sendingLocation
                            ? "Transmitting GPS..."
                            : "Transmit My Current GPS Coordinates"}
                        </button>
                      </div>

                      <form
                        onSubmit={handleManualLocationSubmit}
                        className="amb-manual-coord-form"
                      >
                        <input
                          type="number"
                          step="any"
                          placeholder="Latitude (e.g. 17.4265)"
                          value={locInputLat}
                          onChange={(e) => setLocInputLat(e.target.value)}
                          className="amb-coord-input"
                          required
                        />
                        <input
                          type="number"
                          step="any"
                          placeholder="Longitude (e.g. 78.4116)"
                          value={locInputLng}
                          onChange={(e) => setLocInputLng(e.target.value)}
                          className="amb-coord-input"
                          required
                        />
                        <button
                          type="submit"
                          className="amb-coord-submit-btn"
                          disabled={sendingLocation}
                        >
                          <Send size={15} /> Send
                        </button>
                      </form>
                    </div>
                  </div>
                </section>
              )}
            </div>

            {/* Right Column: Sidebar */}
            <aside className="amb-track-side-col">
              {/* National 112 Hotline */}
              <div className="amb-track-side-card amb-track-call-card">
                <PhoneCall size={26} />
                <h3>India Emergency Hotline</h3>
                <p>
                  HealthConnect AI coordinates directly with hospital units. In
                  case of immediate critical danger, dial India's emergency service.
                </p>
                <a href="tel:112" className="amb-track-dial-btn">
                  <PhoneCall size={16} />
                  Call 112 Toll-Free
                </a>
              </div>

              {/* Destination Hospital Info */}
              {trip.ambulance?.hospital && (
                <div className="amb-track-side-card amb-track-hospital-card">
                  <div className="amb-side-header">
                    <HospitalIcon size={20} className="amb-accent-icon" />
                    <h3>Receiving Emergency Hospital</h3>
                  </div>
                  <strong>{trip.ambulance.hospital.name}</strong>
                  <p className="amb-hospital-addr">
                    {trip.ambulance.hospital.address || trip.ambulance.hospital.city}
                  </p>
                  {trip.ambulance.hospital.phone && (
                    <a
                      href={`tel:${trip.ambulance.hospital.phone}`}
                      className="amb-hospital-phone-link"
                    >
                      <PhoneCall size={14} />
                      {trip.ambulance.hospital.phone}
                    </a>
                  )}
                </div>
              )}

              {/* Associated Emergency Request */}
              {trip.emergencyRequest && (
                <div className="amb-track-side-card amb-track-emergency-card">
                  <div className="amb-side-header">
                    <AlertTriangle size={20} className="amb-warning-icon" />
                    <h3>Emergency Request Details</h3>
                  </div>
                  <div className="amb-meta-list">
                    <div>
                      <span className="amb-meta-lbl">Reported Condition:</span>
                      <span className="amb-meta-val">
                        {trip.emergencyRequest.symptoms || "Emergency assistance requested"}
                      </span>
                    </div>
                    <div>
                      <span className="amb-meta-lbl">Triage Priority:</span>
                      <span
                        className={`amb-priority-tag ${trip.emergencyRequest.priority?.toLowerCase() || "high"}`}
                      >
                        {trip.emergencyRequest.priority || "HIGH"}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Telemetry Checkpoint Metadata */}
              <div className="amb-track-side-card amb-track-meta-card">
                <div className="amb-side-header">
                  <ShieldCheck size={20} className="amb-accent-icon" />
                  <h3>Trip Verification</h3>
                </div>

                <div className="amb-meta-list">
                  <div>
                    <span className="amb-meta-lbl">Trip ID:</span>
                    <span className="amb-meta-val amb-code-val">{trip.id}</span>
                  </div>
                  <div>
                    <span className="amb-meta-lbl">Emergency Ref:</span>
                    <span className="amb-meta-val amb-code-val">
                      {trip.emergencyRequestId}
                    </span>
                  </div>
                  <div>
                    <span className="amb-meta-lbl">Dispatched:</span>
                    <span className="amb-meta-val">
                      {new Date(trip.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                  {latestLocation?.recordedAt && (
                    <div>
                      <span className="amb-meta-lbl">Last GPS Ping:</span>
                      <span className="amb-meta-val">
                        {new Date(latestLocation.recordedAt).toLocaleTimeString()}
                      </span>
                    </div>
                  )}
                  {latestLocation?.latitude != null && (
                    <div>
                      <span className="amb-meta-lbl">Last Coordinates:</span>
                      <span className="amb-meta-val amb-code-val">
                        {Number(latestLocation.latitude).toFixed(4)},{" "}
                        {Number(latestLocation.longitude).toFixed(4)}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </aside>
          </div>
        )}
      </main>
    </>
  );
}
