import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Award,
  BadgeCheck,
  Building2,
  CalendarDays,
  Clock,
  IndianRupee,
  Phone,
  ShieldAlert,
  Stethoscope,
  UserCheck,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";
import Navbar from "../../Navbar";
import api, { resolveAssetUrl } from "../../../lib/api";
import "./DoctorProfile.css";

function getDoctorInitials(name) {
  if (!name || typeof name !== "string") return "DR";
  const cleaned = name.replace(/^dr\.?\s+/i, "").trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "DR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function DoctorProfile() {
  const { doctorId } = useParams();
  const [doctor, setDoctor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notFound, setNotFound] = useState(false);

  const loadDoctor = useCallback(async () => {
    if (!doctorId) {
      setNotFound(true);
      setError("No doctor ID was provided.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");
    setNotFound(false);

    try {
      const response = await api.get(`/doctors/${encodeURIComponent(doctorId)}`);
      if (response.data?.success && response.data.doctor) {
        setDoctor(response.data.doctor);
      } else {
        setDoctor(null);
        setNotFound(true);
        setError("Doctor profile is not available.");
      }
    } catch (err) {
      setDoctor(null);
      if (err.response?.status === 404 || err.response?.status === 400) {
        setNotFound(true);
        setError(err.response?.data?.message || "Doctor profile not found.");
      } else {
        setError(
          err.response?.data?.message ||
            "Unable to load doctor profile. Please try again."
        );
      }
    } finally {
      setLoading(false);
    }
  }, [doctorId]);

  useEffect(() => {
    loadDoctor();
  }, [loadDoctor]);

  const doctorName = doctor?.user?.name || doctor?.name || "Not available";
  const profileImageUrl =
    doctor?.profilePhotoUrl ||
    doctor?.user?.profilePhotoUrl ||
    doctor?.profileImage ||
    doctor?.user?.profileImage ||
    null;
  const hospitals = Array.isArray(doctor?.affiliatedHospitals)
    ? doctor.affiliatedHospitals
    : [];
  const availableSlots = Array.isArray(doctor?.availableSlots)
    ? doctor.availableSlots
    : [];
  const verificationStatus = doctor?.verificationStatus || "Not available";
  const isVerified = verificationStatus === "VERIFIED";

  return (
    <>
      <Navbar />

      <main className="dp-page">
        <div className="dp-top-nav">
          <Link to="/doctors" className="dp-back-link">
            <ArrowLeft size={16} />
            <span>Back to Doctors</span>
          </Link>
        </div>

        {loading && (
          <section className="dp-state-card" aria-live="polite">
            <RefreshCw size={26} className="dp-spin" />
            <p>Loading doctor profile...</p>
          </section>
        )}

        {!loading && error && (
          <section className="dp-state-card dp-error-card" role="alert">
            <AlertTriangle size={34} className="dp-error-icon" />
            <h1>{notFound ? "Doctor Profile Not Found" : "Unable to Load Doctor Profile"}</h1>
            <p>{error}</p>
            <div className="dp-error-actions">
              <Link to="/doctors" className="dp-primary-btn">
                <ArrowLeft size={16} />
                <span>Back to Doctors</span>
              </Link>
              {!notFound && (
                <button type="button" className="dp-secondary-btn" onClick={loadDoctor}>
                  <RefreshCw size={15} />
                  <span>Try Again</span>
                </button>
              )}
            </div>
          </section>
        )}

        {!loading && !error && doctor && (
          <div className="dp-content">
            {/* Hero Profile Card */}
            <section className="dp-hero-card">
              <div className="dp-hero-identity">
                <div className="dp-avatar-wrap">
                  {profileImageUrl ? (
                    <img
                      src={resolveAssetUrl(profileImageUrl)}
                      alt={doctorName}
                      className="dp-avatar-img"
                    />
                  ) : (
                    <div
                      className="dp-avatar-fallback"
                      aria-label={`${doctorName} avatar (no profile photo uploaded)`}
                    >
                      <span>{getDoctorInitials(doctorName)}</span>
                    </div>
                  )}
                </div>

                <div className="dp-identity-meta">
                  <div className="dp-badges-row">
                    <span
                      className={`dp-verify-badge ${
                        isVerified ? "verified" : "unverified"
                      }`}
                    >
                      {isVerified ? <BadgeCheck size={14} /> : <ShieldAlert size={14} />}
                      <span>
                        Verification: {verificationStatus}
                      </span>
                    </span>
                    {!profileImageUrl && (
                      <span className="dp-photo-note">Profile photo: Not available</span>
                    )}
                  </div>

                  <h1>{doctorName}</h1>
                  <p className="dp-specialization">
                    {doctor.specialization || "Specialization not available"}
                  </p>
                  <p className="dp-qualification">
                    {doctor.qualification || "Qualifications: Not available"}
                  </p>
                </div>
              </div>

              <div className="dp-hero-cta">
                <div className="dp-fee-callout">
                  <span>Consultation Fee</span>
                  <strong>
                    {doctor.consultationFee != null
                      ? `₹${Number(doctor.consultationFee).toLocaleString("en-IN")}`
                      : "Not available"}
                  </strong>
                </div>

                <Link
                  to={`/appointments/new?doctorId=${encodeURIComponent(doctor.id)}`}
                  className="dp-book-btn"
                >
                  <CalendarDays size={18} />
                  <span>Book Appointment</span>
                </Link>
              </div>
            </section>

            {/* Details Grid */}
            <section className="dp-details-grid" aria-label="Doctor Credentials and Details">
              <article className="dp-info-card">
                <div className="dp-info-icon">
                  <Stethoscope size={20} />
                </div>
                <div>
                  <span className="dp-info-label">Specialization</span>
                  <strong className="dp-info-value">
                    {doctor.specialization || "Not available"}
                  </strong>
                </div>
              </article>

              <article className="dp-info-card">
                <div className="dp-info-icon">
                  <Award size={20} />
                </div>
                <div>
                  <span className="dp-info-label">Qualifications</span>
                  <strong className="dp-info-value">
                    {doctor.qualification || "Not available"}
                  </strong>
                </div>
              </article>

              <article className="dp-info-card">
                <div className="dp-info-icon">
                  <Clock size={20} />
                </div>
                <div>
                  <span className="dp-info-label">Experience</span>
                  <strong className="dp-info-value">
                    {doctor.experienceYears != null
                      ? `${doctor.experienceYears} years`
                      : "Not available"}
                  </strong>
                </div>
              </article>

              <article className="dp-info-card">
                <div className="dp-info-icon">
                  <IndianRupee size={20} />
                </div>
                <div>
                  <span className="dp-info-label">Consultation Fee</span>
                  <strong className="dp-info-value">
                    {doctor.consultationFee != null
                      ? `₹${Number(doctor.consultationFee).toLocaleString("en-IN")}`
                      : "Not available"}
                  </strong>
                </div>
              </article>

              <article className="dp-info-card">
                <div className="dp-info-icon">
                  <Building2 size={20} />
                </div>
                <div>
                  <span className="dp-info-label">Hospital Affiliation</span>
                  <strong className="dp-info-value">
                    {hospitals.length > 0
                      ? hospitals
                          .map((h) => (h.city ? `${h.name} (${h.city})` : h.name))
                          .join(", ")
                      : "Not available"}
                  </strong>
                </div>
              </article>

              <article className="dp-info-card">
                <div className="dp-info-icon">
                  <UserCheck size={20} />
                </div>
                <div>
                  <span className="dp-info-label">Verification &amp; Registration</span>
                  <strong className="dp-info-value">
                    {verificationStatus}
                    {doctor.registrationNumber ? ` • Reg: ${doctor.registrationNumber}` : ""}
                  </strong>
                </div>
              </article>
            </section>

            {/* Bio & Available Slots */}
            <div className="dp-two-col">
              <section className="dp-section-card">
                <h2>About the Doctor</h2>
                <p className="dp-bio-text">
                  {doctor.bio || "Professional biography is not available."}
                </p>

                <div className="dp-contact-row">
                  <Phone size={15} />
                  <span>
                    Clinic Contact: {doctor.user?.phone || "Not available"}
                  </span>
                </div>
              </section>

              <section className="dp-section-card">
                <h2>Available Appointment Slots</h2>
                {availableSlots.length > 0 ? (
                  <div className="dp-slots-list">
                    {availableSlots.map((slot, idx) => (
                      <span key={idx} className="dp-slot-chip">
                        {slot}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="dp-slots-unavailable">
                    Not available — fixed time slots are not published for this doctor. Click{" "}
                    <strong>Book Appointment</strong> to choose your preferred future date and time.
                  </p>
                )}

                <div className="dp-section-actions">
                  <Link
                    to={`/appointments/new?doctorId=${encodeURIComponent(doctor.id)}`}
                    className="dp-book-btn secondary-width"
                  >
                    <CalendarDays size={17} />
                    <span>Book Appointment with {doctorName}</span>
                  </Link>
                </div>
              </section>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
