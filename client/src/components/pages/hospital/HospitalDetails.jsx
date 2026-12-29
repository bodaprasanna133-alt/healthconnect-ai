import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import {
  ArrowLeft,
  MapPin,
  Phone,
  ShieldCheck,
  Clock,
  Building2,
  AlertTriangle,
  Activity,
  Stethoscope,
  Tag,
  CheckCircle2,
  HelpCircle,
  FileText,
  CalendarDays,
  ArrowRight,
  ExternalLink,
  Info,
} from "lucide-react";
import api from "../../../lib/api";
import Navbar from "../../Navbar";
import { buildGoogleMapsDirectionsUrl } from "./HospitalMap";
import "./HospitalDetails.css";

export default function HospitalDetails() {
  const { id } = useParams();
  const location = useLocation();
  const emergencyId = location.state?.emergencyId;

  const [hospital, setHospital] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selecting, setSelecting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [activeTab, setActiveTab] = useState("treatments");

  useEffect(() => {
    let active = true;

    async function loadHospital() {
      try {
        setLoading(true);
        setError("");
        const response = await api.get(`/hospitals/${id}`);
        const data =
          response.data?.hospital ?? response.data?.data ?? response.data;

        if (active) setHospital(data);
      } catch (err) {
        if (active) {
          setError(
            err.response?.data?.message || "Unable to load hospital details."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadHospital();
    return () => {
      active = false;
    };
  }, [id]);

  async function selectHospital() {
    if (!emergencyId || !hospital) return;

    try {
      setSelecting(true);
      setError("");
      setMessage("");

      await api.patch(`/emergencies/${emergencyId}/hospital`, {
        hospitalId: hospital.id,
      });

      setMessage("Hospital selected for your emergency dispatch request.");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to select this hospital. Please try again."
      );
    } finally {
      setSelecting(false);
    }
  }

  function formatCurrency(num) {
    if (num == null) return null;
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(num);
  }

  if (loading) {
    return (
      <>
        <Navbar />
        <main className="hospital-details-page">
          <div className="hospital-details-loading">
            <div className="details-spinner" />
            <p>Loading hospital facilities, clinical tariffs, and scheme details...</p>
          </div>
        </main>
      </>
    );
  }

  if (error && !hospital) {
    return (
      <>
        <Navbar />
        <main className="hospital-details-page">
          <Link to="/hospitals" className="hospital-back-link">
            <ArrowLeft size={17} /> Back to hospitals
          </Link>
          <div className="hospital-details-error-card">
            <AlertTriangle size={32} />
            <h2>Unable to load hospital details</h2>
            <p>{error}</p>
            <Link to="/hospitals" className="btn-return-hospitals">
              Return to Hospital Directory
            </Link>
          </div>
        </main>
      </>
    );
  }

  if (!hospital) return null;

  const address = [
    hospital.address,
    hospital.city,
    hospital.state,
    hospital.pincode,
  ]
    .filter(Boolean)
    .join(", ");

  const isVerified =
    hospital.verificationStatus === "VERIFIED" || hospital.isVerified === true;

  return (
    <>
      <Navbar />

      <main className="hospital-details-page">
        <Link
          to={emergencyId ? "/emergency" : "/hospitals"}
          className="hospital-back-link"
        >
          <ArrowLeft size={17} />
          {emergencyId ? "Back to emergency dispatch" : "Back to hospitals directory"}
        </Link>

        {/* Hero Section */}
        <section className="hospital-details-hero">
          <div className="hospital-details-hero-icon">
            <Building2 size={44} />
          </div>

          <div className="hospital-details-hero-content">
            <div className="hospital-details-badges">
              <span className="hospital-detail-badge verified">
                <ShieldCheck size={14} />
                {isVerified ? "Verified Healthcare Provider" : "Pending Verification"}
              </span>

              <span className="hospital-detail-badge demo">
                Demonstration Record
              </span>

              {hospital.emergencyAvailable && (
                <span className="hospital-detail-badge emergency">
                  <Clock size={13} /> 24/7 Casualty &amp; Trauma
                </span>
              )}
            </div>

            <h1>{hospital.name || "Hospital details"}</h1>

            <p className="hero-location-text">
              <MapPin size={16} /> {address || "Address not provided"}
            </p>

            <div className="hero-action-buttons">
              {!emergencyId ? (
                <Link
                  to={`/appointments/new?hospitalId=${hospital.id}&reason=Consultation+at+${encodeURIComponent(
                    hospital.name
                  )}`}
                  className="hero-btn-primary"
                >
                  <CalendarDays size={16} />
                  Book Doctor Consultation
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={selectHospital}
                  disabled={selecting || Boolean(message)}
                  className="hero-btn-emergency"
                >
                  {selecting
                    ? "Selecting hospital..."
                    : message
                    ? "Hospital Selected"
                    : "Select for Emergency Request"}
                </button>
              )}

              {hospital.phone && (
                <a href={`tel:${hospital.phone}`} className="hero-btn-secondary">
                  <Phone size={15} />
                  Call: {hospital.phone}
                </a>
              )}

              {buildGoogleMapsDirectionsUrl(hospital) && (
                <a
                  href={buildGoogleMapsDirectionsUrl(hospital)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hero-btn-secondary"
                >
                  <ExternalLink size={15} />
                  Get Directions
                </a>
              )}
            </div>
          </div>
        </section>

        {/* Quick Info Grid */}
        <section className="hospital-details-grid">
          <article className="hospital-info-card">
            <span className="hospital-info-icon">
              <MapPin size={21} />
            </span>
            <h3>Location &amp; Address</h3>
            <p>{address || "Full address not registered"}</p>
            {hospital.city && <p className="info-city-state">{hospital.city}, {hospital.state || "India"}</p>}
          </article>

          <article className="hospital-info-card">
            <span className="hospital-info-icon">
              <Phone size={21} />
            </span>
            <h3>Contact &amp; Admissions</h3>
            {hospital.phone ? (
              <a href={`tel:${hospital.phone}`} className="contact-tel-link">
                {hospital.phone}
              </a>
            ) : (
              <p>Helpline not disclosed</p>
            )}
            <p className="info-sub">Reception &amp; OPD Information Desk</p>
          </article>

          <article className="hospital-info-card">
            <span className="hospital-info-icon">
              <Clock size={21} />
            </span>
            <h3>Emergency Services</h3>
            <p>
              {hospital.emergencyAvailable
                ? "24/7 Emergency trauma ward listed as operational."
                : "Emergency casualty services not listed."}
            </p>
            {hospital.registrationNumber && (
              <p className="info-reg">Reg No: {hospital.registrationNumber}</p>
            )}
          </article>
        </section>

        {/* Clinical Specialties */}
        {hospital.specialties && hospital.specialties.length > 0 && (
          <section className="hospital-detail-section">
            <div className="section-title-row">
              <Stethoscope size={20} className="icon-teal" />
              <h2>Clinical Specialties &amp; Departments</h2>
            </div>
            <div className="hospital-specialty-list">
              {hospital.specialties.map((item, index) => (
                <span key={`${item}-${index}`} className="specialty-chip">
                  {item}
                </span>
              ))}
            </div>
          </section>
        )}

        {/* Tab Navigation for Procedures vs Schemes */}
        <div className="hospital-content-tabs">
          <button
            type="button"
            className={`h-tab-btn ${activeTab === "treatments" ? "active" : ""}`}
            onClick={() => setActiveTab("treatments")}
          >
            <Activity size={17} />
            Available Procedures &amp; Tariffs
            {hospital.treatments?.length > 0 && (
              <span className="tab-pill">{hospital.treatments.length}</span>
            )}
          </button>
          <button
            type="button"
            className={`h-tab-btn ${activeTab === "schemes" ? "active" : ""}`}
            onClick={() => setActiveTab("schemes")}
          >
            <Tag size={17} />
            Empanelled Healthcare Schemes
            {hospital.hospitalSchemes?.length > 0 && (
              <span className="tab-pill">{hospital.hospitalSchemes.length}</span>
            )}
          </button>
        </div>

        {/* TAB 1: Treatments & Tariffs */}
        {activeTab === "treatments" && (
          <section className="hospital-tab-content">
            <div className="tab-intro-banner">
              <Info size={16} />
              <span>
                <b>Tariff Estimate Notice:</b> Listed tariffs represent indicative baseline packages from stored hospital rate schedules. Final invoices vary according to room category, surgeon credentials, pre-existing comorbidities, and inpatient length of stay.
              </span>
            </div>

            {Array.isArray(hospital.treatments) && hospital.treatments.length > 0 ? (
              <div className="hospital-treatment-grid">
                {hospital.treatments.map((treatment) => {
                  const hasPricing =
                    treatment.minCost != null || treatment.maxCost != null;

                  return (
                    <article key={treatment.id} className="hospital-treatment-card-v2">
                      <div className="t-card-top">
                        <span className="t-category-badge">
                          {treatment.category || "General Procedure"}
                        </span>
                        <h3 className="t-title">{treatment.name}</h3>
                        {treatment.description && (
                          <p className="t-desc">{treatment.description}</p>
                        )}
                      </div>

                      <div className="t-card-pricing">
                        <span className="pricing-label">Estimated Tariff:</span>
                        {hasPricing ? (
                          <div className="pricing-range-display">
                            <strong className="cost-main">
                              {treatment.minCost != null
                                ? formatCurrency(treatment.minCost)
                                : "Price on request"}
                              {treatment.maxCost != null &&
                              treatment.maxCost !== treatment.minCost
                                ? ` – ${formatCurrency(treatment.maxCost)}`
                                : ""}
                            </strong>
                            <span className="pricing-currency">({treatment.currency || "INR"})</span>
                          </div>
                        ) : (
                          <div className="pricing-unspecified">
                            <strong>Price upon clinical consultation</strong>
                            <span className="pricing-sub">
                              Package requires direct hospital medical evaluation
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Schemes covering this specific treatment */}
                      {treatment.acceptedSchemes && treatment.acceptedSchemes.length > 0 && (
                        <div className="t-schemes-row">
                          <span className="t-schemes-title">Covered Under:</span>
                          <div className="t-schemes-tags">
                            {treatment.acceptedSchemes.map((s) => (
                              <span key={s.id} className="t-scheme-tag">
                                {s.name} ({s.code})
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="t-card-bottom">
                        <Link
                          to={`/appointments/new?hospitalId=${hospital.id}&treatment=${encodeURIComponent(
                            treatment.name
                          )}&reason=Consultation+for+${encodeURIComponent(
                            treatment.name
                          )}+at+${encodeURIComponent(hospital.name)}`}
                          className="btn-book-treatment"
                        >
                          Book Consultation <ArrowRight size={14} />
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="hospital-empty-tab">
                <Activity size={36} />
                <h3>No procedure tariffs published</h3>
                <p>
                  This hospital has not published standardized procedure packages.
                  Contact the hospital reception desk for clinical quotations.
                </p>
              </div>
            )}
          </section>
        )}

        {/* TAB 2: Government Healthcare Schemes */}
        {activeTab === "schemes" && (
          <section className="hospital-tab-content">
            <div className="tab-intro-banner">
              <HelpCircle size={16} />
              <span>
                <b>Empanelment &amp; Eligibility Notice:</b> Listed schemes represent demonstration tie-up partnerships. Final authorization, pre-approval, and cashless coverage depend on patient eligibility, active ration/insurance credentials, and hospital helpdesk verification.
              </span>
            </div>

            {Array.isArray(hospital.hospitalSchemes) &&
            hospital.hospitalSchemes.length > 0 ? (
              <div className="hospital-schemes-grid">
                {hospital.hospitalSchemes.map((hs) => (
                  <article key={hs.id} className="hospital-scheme-card-v2">
                    <div className="scheme-card-top">
                      <div className="scheme-header-pill">
                        <Tag size={16} />
                        <span>{hs.code || "SCHEME"}</span>
                      </div>
                      <h3>{hs.name || "Government Healthcare Scheme"}</h3>
                      {hs.authority && (
                        <span className="scheme-auth-text">
                          Authority: <b>{hs.authority}</b>
                        </span>
                      )}
                    </div>

                    {hs.description && (
                      <p className="scheme-card-desc">{hs.description}</p>
                    )}

                    <div className="scheme-card-scope">
                      <strong>Empanelled Scope:</strong>
                      <span>{hs.coverageScope || "Hospital-wide Inpatient Care"}</span>
                    </div>

                    {hs.notes && (
                      <div className="scheme-card-notes">
                        <Info size={14} />
                        <span>{hs.notes}</span>
                      </div>
                    )}

                    <div className="scheme-card-footer">
                      <span className="demo-partnership-badge">
                        Demonstration Partnership
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="hospital-empty-tab">
                <Tag size={36} />
                <h3>No government scheme partnerships registered</h3>
                <p>
                  No scheme records are associated with this hospital. Contact the
                  hospital insurance helpdesk for private TPA and empanelment details.
                </p>
              </div>
            )}
          </section>
        )}

        {/* Emergency Selection Panel (if in emergency dispatch workflow) */}
        {emergencyId && (
          <section className="hospital-emergency-panel">
            <div className="hospital-emergency-copy">
              <AlertTriangle size={24} />
              <div>
                <h2>Emergency Hospital Destination Selection</h2>
                <p>
                  You are selecting <b>{hospital.name}</b> for your active emergency request.
                  Dispatch team and ambulance telemetry will route to this destination.
                </p>
              </div>
            </div>

            {error && <p className="hospital-error">{error}</p>}
            {message && (
              <div className="hospital-success">
                <CheckCircle2 size={16} />
                <span>{message}</span>
              </div>
            )}

            <button
              type="button"
              onClick={selectHospital}
              disabled={selecting || Boolean(message)}
              className="hospital-select-button"
            >
              {selecting
                ? "Selecting Hospital..."
                : message
                ? "Hospital Assigned"
                : `Confirm ${hospital.name}`}
            </button>
          </section>
        )}

        <div className="hospital-details-disclaimer-box">
          <strong>Demonstration Record &amp; Medical Disclaimer:</strong>
          <p>
            HealthConnect AI displays hospital infrastructure, procedure estimates, and scheme ties for demonstration and patient reference only.
            This information does not constitute a legally binding quotation, medical advice, insurance guarantee, or confirmed hospital admission.
            For medical emergencies in India, dial <b>112</b> or <b>108</b> immediately.
          </p>
        </div>
      </main>
    </>
  );
}
