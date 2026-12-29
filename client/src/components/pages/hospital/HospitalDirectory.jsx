import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  List,
  Map as MapIcon,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  Siren,
  Stethoscope,
  Tag,
  AlertCircle,
  CalendarDays,
  ExternalLink,
} from "lucide-react";
import Navbar from "../../Navbar";
import api from "../../../lib/api";
import HospitalMap, {
  buildGoogleMapsDirectionsUrl,
  hasValidCoordinates,
} from "./HospitalMap";
import "./HospitalDirectory.css";

function hospitalAddress(hospital) {
  return (
    [hospital.address, hospital.city, hospital.state, hospital.pincode]
      .filter(Boolean)
      .join(", ") || "Address not available"
  );
}

function isVerified(hospital) {
  return String(hospital.verificationStatus || "").toUpperCase() === "VERIFIED";
}

export default function HospitalDirectory() {
  const location = useLocation();
  const navigate = useNavigate();
  const emergencyId = location.state?.emergencyId;

  const [hospitals, setHospitals] = useState([]);
  const [search, setSearch] = useState("");
  const [selectedCity, setSelectedCity] = useState("");
  const [selectedSpecialty, setSelectedSpecialty] = useState("");
  const [emergencyOnly, setEmergencyOnly] = useState(false);
  const [availableCities, setAvailableCities] = useState([]);
  const [availableSpecialties, setAvailableSpecialties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [disclaimerNote, setDisclaimerNote] = useState("");
  const [selectingId, setSelectingId] = useState("");
  const [viewMode, setViewMode] = useState("list"); // "list" | "map"
  const [selectedHospitalId, setSelectedHospitalId] = useState("");
  const mapSectionRef = useRef(null);

  const loadHospitals = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams();
      if (search.trim()) params.append("search", search.trim());
      if (selectedCity) params.append("city", selectedCity);
      if (selectedSpecialty) params.append("specialty", selectedSpecialty);
      if (emergencyOnly) params.append("emergencyOnly", "true");

      const response = await api.get(`/hospitals?${params.toString()}`);
      const data = response.data;
      const list = Array.isArray(data)
        ? data
        : data.hospitals || data.data || [];

      setHospitals(Array.isArray(list) ? list : []);

      if (data.filters) {
        if (Array.isArray(data.filters.availableCities)) {
          setAvailableCities(data.filters.availableCities);
        }
        if (Array.isArray(data.filters.availableSpecialties)) {
          setAvailableSpecialties(data.filters.availableSpecialties);
        }
      }

      if (data.note) {
        setDisclaimerNote(data.note);
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load hospitals. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, [search, selectedCity, selectedSpecialty, emergencyOnly]);

  useEffect(() => {
    loadHospitals();
  }, [loadHospitals]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadHospitals();
  };

  const handleClearFilters = () => {
    setSearch("");
    setSelectedCity("");
    setSelectedSpecialty("");
    setEmergencyOnly(false);
  };

  const handleViewOnMap = (hospitalId) => {
    setSelectedHospitalId(hospitalId);
    setViewMode("map");
    setTimeout(() => {
      mapSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };

  async function selectHospital(hospital) {
    if (!emergencyId) {
      navigate(`/hospitals/${hospital.id}`);
      return;
    }

    const confirmed = window.confirm(
      `Select ${hospital.name} for your emergency request?`
    );

    if (!confirmed) return;

    setSelectingId(hospital.id);
    setError("");
    setNotice("");

    try {
      await api.patch(`/emergencies/${emergencyId}/hospital`, {
        hospitalId: hospital.id,
      });

      setNotice(
        `${hospital.name} was selected for your request. Note: In life-threatening emergencies, call 112 immediately.`
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to select this hospital for the request."
      );
    } finally {
      setSelectingId("");
    }
  }

  return (
    <>
      <Navbar />

      <main className="hospital-directory-page">
        <Link
          to={emergencyId ? "/emergency" : "/dashboard"}
          className="hospital-back-link"
        >
          <ArrowLeft size={17} />
          {emergencyId ? "Back to emergency request" : "Back to dashboard"}
        </Link>

        <section className="hospital-directory-hero">
          <div className="hospital-hero-icon">
            <Building2 size={28} />
          </div>
          <div>
            <span className="hospital-eyebrow">HEALTHCARE NETWORK DISCOVERY</span>
            <h1>{emergencyId ? "Choose a Hospital" : "Find a Hospital"}</h1>
            <p>
              Search verified network hospitals by city, clinical specialty, or surgical treatment.
              Inspect available procedures, indicative tariff ranges, and empanelled government healthcare schemes.
            </p>
          </div>
        </section>

        {emergencyId && (
          <div className="hospital-emergency-banner">
            <Siren size={20} />
            <p>
              You are choosing a destination hospital for an active emergency dispatch request.
              If the condition is life-threatening or rapidly deteriorating, dial <b>112</b> immediately.
            </p>
          </div>
        )}

        {/* Search and Multi-Filter Toolbar */}
        <section className="hospital-search-panel-enhanced">
          <form onSubmit={handleSearchSubmit} className="hospital-filter-grid">
            <div className="hospital-search-box">
              <Search size={18} />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by hospital name or address..."
                aria-label="Search hospitals"
              />
            </div>

            <div className="hospital-select-box">
              <MapPin size={16} />
              <select
                value={selectedCity}
                onChange={(e) => setSelectedCity(e.target.value)}
                aria-label="Filter by city"
              >
                <option value="">All Cities</option>
                {availableCities.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>
            </div>

            <div className="hospital-select-box">
              <Stethoscope size={16} />
              <select
                value={selectedSpecialty}
                onChange={(e) => setSelectedSpecialty(e.target.value)}
                aria-label="Filter by clinical specialty"
              >
                <option value="">All Specialties</option>
                {availableSpecialties.map((spec) => (
                  <option key={spec} value={spec}>
                    {spec}
                  </option>
                ))}
              </select>
            </div>

            <label className="hospital-emergency-toggle">
              <input
                type="checkbox"
                checked={emergencyOnly}
                onChange={(event) => setEmergencyOnly(event.target.checked)}
              />
              <Siren size={16} />
              <span>24/7 Emergency Only</span>
            </label>
          </form>

          {(search || selectedCity || selectedSpecialty || emergencyOnly) && (
            <div className="active-filters-bar">
              <span className="active-filters-label">Active filters:</span>
              {search && <span className="filter-chip">Query: &quot;{search}&quot;</span>}
              {selectedCity && <span className="filter-chip">City: {selectedCity}</span>}
              {selectedSpecialty && (
                <span className="filter-chip">Specialty: {selectedSpecialty}</span>
              )}
              {emergencyOnly && <span className="filter-chip emergency">Emergency 24/7</span>}
              <button
                type="button"
                className="btn-clear-inline"
                onClick={handleClearFilters}
              >
                Reset all
              </button>
            </div>
          )}
        </section>

        {notice && (
          <div className="hospital-notice" role="status">
            <CheckCircle2 size={19} />
            <span>{notice}</span>
          </div>
        )}

        {error && (
          <div className="hospital-error" role="alert">
            <div className="error-copy">
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
            <button type="button" onClick={loadHospitals}>
              Try again
            </button>
          </div>
        )}

        <div className="hospital-results-heading">
          <div>
            <h2>Hospital Facilities</h2>
            <p>
              {loading
                ? "Searching hospital records..."
                : `${hospitals.length} verified hospital${
                    hospitals.length === 1 ? "" : "s"
                  } found`}
            </p>
          </div>

          <div className="hospital-results-controls">
            <div className="hospital-view-toggle" role="group" aria-label="Hospital view mode">
              <button
                type="button"
                className={`view-toggle-btn ${viewMode === "list" ? "active" : ""}`}
                onClick={() => setViewMode("list")}
                aria-pressed={viewMode === "list"}
              >
                <List size={15} />
                <span>List View</span>
              </button>
              <button
                type="button"
                className={`view-toggle-btn ${viewMode === "map" ? "active" : ""}`}
                onClick={() => setViewMode("map")}
                aria-pressed={viewMode === "map"}
              >
                <MapIcon size={15} />
                <span>Map View</span>
              </button>
            </div>

            <button
              type="button"
              className="hospital-refresh-button"
              onClick={loadHospitals}
              disabled={loading}
            >
              <RefreshCw size={15} className={loading ? "hospital-spin" : ""} />
              Refresh
            </button>
          </div>
        </div>

        {loading ? (
          <div className="hospital-empty-state">
            <RefreshCw className="hospital-spin" size={32} />
            <h3>Loading hospitals</h3>
            <p>Retrieving healthcare network records and procedure tariff schedules...</p>
          </div>
        ) : hospitals.length === 0 && !error ? (
          <div className="hospital-empty-state">
            <Building2 size={44} />
            <h3>No matching hospital facilities</h3>
            <p>
              No hospitals matched your current search filters. Try removing city or specialty restrictions.
            </p>
            <button
              type="button"
              className="hospital-clear-button"
              onClick={handleClearFilters}
            >
              Clear all filters
            </button>
          </div>
        ) : viewMode === "map" ? (
          <section className="hospital-map-section" ref={mapSectionRef}>
            <HospitalMap
              hospitals={hospitals}
              selectedHospitalId={selectedHospitalId}
              onSelectHospital={setSelectedHospitalId}
              emergencyId={emergencyId}
            />

            {/* Quick Hospital Selector Chips below Map */}
            <div className="hm-quick-list" aria-label="Hospitals on map">
              {hospitals.map((hospital) => {
                const coordsAvailable = hasValidCoordinates(hospital);
                const directionsUrl = buildGoogleMapsDirectionsUrl(hospital);
                const isSelected = hospital.id === selectedHospitalId;

                return (
                  <div
                    key={hospital.id}
                    className={`hm-quick-item ${isSelected ? "selected" : ""}`}
                  >
                    <button
                      type="button"
                      className="hm-quick-select-btn"
                      disabled={!coordsAvailable}
                      onClick={() => setSelectedHospitalId(hospital.id)}
                    >
                      <MapPin size={15} />
                      <span>
                        <strong>{hospital.name}</strong>
                        <small>
                          {coordsAvailable
                            ? hospital.city || "Click to focus on map"
                            : "Coordinates not available"}
                        </small>
                      </span>
                    </button>

                    <div className="hm-quick-item-actions">
                      <Link
                        to={`/hospitals/${hospital.id}`}
                        state={emergencyId ? { emergencyId } : undefined}
                        className="hm-quick-link"
                      >
                        Details
                      </Link>
                      {directionsUrl && (
                        <a
                          href={directionsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="hm-quick-dir"
                        >
                          <Navigation size={13} /> Directions
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ) : (
          <section className="hospital-directory-grid">
            {hospitals.map((hospital) => {
              const coordsAvailable = hasValidCoordinates(hospital);
              const directionsUrl = buildGoogleMapsDirectionsUrl(hospital);

              return (
                <article className="hospital-directory-card" key={hospital.id}>
                  <div className="hospital-card-heading">
                    <div className="hospital-card-icon">
                      <Building2 size={24} />
                    </div>
                    <div className="hospital-card-title">
                      <div className="badges-row">
                        <span className="hospital-verification">
                          <ShieldCheck size={14} />
                          {isVerified(hospital) ? "Verified Facility" : "Pending"}
                        </span>
                        <span className="hospital-demo-tag">Demonstration Record</span>
                      </div>
                      <h3>{hospital.name || "Hospital"}</h3>
                    </div>
                  </div>

                  <div className="hospital-card-details">
                    <div className="detail-item">
                      <MapPin size={16} />
                      <span>{hospitalAddress(hospital)}</span>
                    </div>

                    <div className="detail-item">
                      <Siren size={16} className={hospital.emergencyAvailable ? "icon-red" : ""} />
                      <span className={hospital.emergencyAvailable ? "text-emergency-live" : ""}>
                        {hospital.emergencyAvailable
                          ? "24/7 Emergency Casualty & Trauma Ward Listed"
                          : "Emergency service not listed"}
                      </span>
                    </div>

                    {hospital.phone && (
                      <div className="detail-item">
                        <Phone size={16} />
                        <a href={`tel:${hospital.phone}`} className="phone-link">
                          {hospital.phone}
                        </a>
                      </div>
                    )}

                    {/* Specialties Pills */}
                    {hospital.specialties && hospital.specialties.length > 0 && (
                      <div className="specialties-block">
                        <span className="block-label">Specialties Available:</span>
                        <div className="specialties-tags">
                          {hospital.specialties.slice(0, 4).map((spec) => (
                            <span key={spec} className="spec-pill">
                              {spec}
                            </span>
                          ))}
                          {hospital.specialties.length > 4 && (
                            <span className="spec-pill more">
                              +{hospital.specialties.length - 4} more
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Quick stats: Treatments & Schemes */}
                    <div className="hospital-metrics-row">
                      <div className="metric-chip">
                        <Stethoscope size={14} />
                        <span>{hospital.treatmentsCount || 0} Procedures Listed</span>
                      </div>
                      <div className="metric-chip green">
                        <Tag size={14} />
                        <span>{hospital.schemesCount || 0} Schemes Empanelled</span>
                      </div>
                    </div>
                  </div>

                  <div className="hospital-card-actions">
                    <Link
                      to={`/hospitals/${hospital.id}`}
                      className="hospital-details-button"
                      state={emergencyId ? { emergencyId } : undefined}
                    >
                      View Details &amp; Tariffs
                    </Link>

                    <button
                      type="button"
                      className="hospital-map-btn"
                      onClick={() => handleViewOnMap(hospital.id)}
                      disabled={!coordsAvailable}
                      title={
                        coordsAvailable
                          ? `View ${hospital.name} on interactive map`
                          : "Verified coordinates unavailable for this hospital"
                      }
                    >
                      <MapPin size={15} />
                      <span>{coordsAvailable ? "View on Map" : "Map Unavailable"}</span>
                    </button>

                    {directionsUrl ? (
                      <a
                        href={directionsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hospital-directions-btn"
                      >
                        <Navigation size={15} />
                        <span>Get Directions</span>
                        <ExternalLink size={13} />
                      </a>
                    ) : (
                      <span className="hospital-directions-disabled">
                        Directions Unavailable
                      </span>
                    )}

                    {!emergencyId && (
                      <Link
                        to={`/appointments/new?hospitalId=${hospital.id}&reason=Consultation+at+${encodeURIComponent(
                          hospital.name
                        )}`}
                        className="hospital-book-btn"
                      >
                        <CalendarDays size={15} />
                        Book Consult
                      </Link>
                    )}

                    {emergencyId && (
                      <button
                        type="button"
                        className="hospital-select-button"
                        disabled={selectingId === hospital.id}
                        onClick={() => selectHospital(hospital)}
                      >
                        {selectingId === hospital.id ? "Selecting..." : "Select Hospital"}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </section>
        )}

        <div className="hospital-disclaimer-box">
          <strong>Demonstration Notice:</strong>
          <p>
            Hospital profiles, department lists, and contact data are demonstration records.
            HealthConnect AI does not guarantee real-time bed capacity, physician presence, or emergency ambulance triage.
            For medical emergencies in India, contact emergency services at <b>112</b> or <b>108</b> immediately.
          </p>
        </div>
      </main>
    </>
  );
}