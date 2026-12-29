import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import {
  Home,
  Calendar,
  MapPin,
  Stethoscope,
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Send,
  PlusCircle,
  FileText,
} from "lucide-react";
import Navbar from "../../Navbar";
import api from "../../../lib/api";
import "./HomeVisits.css";

export default function HomeVisits() {
  const [visits, setVisits] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showBookingForm, setShowBookingForm] = useState(false);

  // Form state
  const [formData, setFormData] = useState({
    doctorId: "",
    scheduledAt: "",
    address: "",
    reason: "",
  });

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [visitsRes, doctorsRes] = await Promise.all([
        api.get("/home-visits/my"),
        api.get("/doctors"),
      ]);

      if (visitsRes.data?.success) {
        setVisits(visitsRes.data.homeVisits || []);
      }
      if (doctorsRes.data?.success) {
        setDoctors(doctorsRes.data.doctors || []);
      }
    } catch (err) {
      console.error("Error loading home visits:", err);
      setError(
        err.response?.data?.message ||
          "Unable to load home visit data. Please check your connection."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!formData.doctorId || !formData.scheduledAt || !formData.address) {
      setError("Please select a doctor, schedule date & time, and provide your home address.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post("/home-visits", formData);
      if (res.data?.success) {
        setSuccess("Home visit request submitted successfully! A doctor will review your request.");
        setFormData({ doctorId: "", scheduledAt: "", address: "", reason: "" });
        setShowBookingForm(false);
        fetchData();
      }
    } catch (err) {
      console.error("Submit home visit error:", err);
      setError(err.response?.data?.message || "Failed to request home visit. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  // Minimum date today
  const minDate = new Date().toISOString().slice(0, 16);

  return (
    <>
      <Navbar />

      <main className="home-visits-page">
        {/* Top Breadcrumb */}
        <div className="hv-top-bar">
          <Link to="/dashboard" className="hv-back-link">
            <ArrowLeft size={16} />
            Back to Dashboard
          </Link>

          <button
            type="button"
            className="hv-new-request-btn"
            onClick={() => {
              setShowBookingForm(!showBookingForm);
              setError("");
              setSuccess("");
            }}
          >
            <PlusCircle size={16} />
            {showBookingForm ? "Close Form" : "Request Home Visit"}
          </button>
        </div>

        {/* Hero Section */}
        <section className="hv-hero">
          <div className="hv-hero-icon">
            <Home size={30} />
          </div>
          <div className="hv-hero-content">
            <span className="hv-hero-tag">CLINICAL IN-HOME CARE</span>
            <h1>Doctor Home Visits</h1>
            <p>
              Request licensed, verified medical practitioners to visit your home
              for routine check-ups, post-operative assessments, and elderly care.
            </p>
          </div>
        </section>

        {/* Error / Success Feedback */}
        {error && (
          <div className="hv-alert hv-alert-error" role="alert">
            <AlertTriangle size={18} />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="hv-alert hv-alert-success" role="status">
            <CheckCircle2 size={18} />
            <span>{success}</span>
          </div>
        )}

        {/* Booking Form (Collapsible or Triggered) */}
        {showBookingForm && (
          <section className="hv-card hv-form-card">
            <div className="hv-card-header">
              <div>
                <h2>Request a Home Medical Visit</h2>
                <p>Provide schedule details and complete home location.</p>
              </div>
              <Stethoscope size={22} className="hv-accent-icon" />
            </div>

            <form onSubmit={handleSubmit} className="hv-form">
              <div className="hv-form-row">
                <div className="hv-form-group">
                  <label htmlFor="hv-doctor">Select Verified Doctor *</label>
                  <select
                    id="hv-doctor"
                    value={formData.doctorId}
                    onChange={(e) => setFormData({ ...formData, doctorId: e.target.value })}
                    required
                  >
                    <option value="">-- Choose a Doctor --</option>
                    {doctors.map((doc) => (
                      <option key={doc.id} value={doc.id}>
                        {doc.user?.name || "Dr. Specialist"} &bull; {doc.specialization} (Fee: ₹{doc.consultationFee || 500})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="hv-form-group">
                  <label htmlFor="hv-time">Preferred Date & Time *</label>
                  <input
                    id="hv-time"
                    type="datetime-local"
                    min={minDate}
                    value={formData.scheduledAt}
                    onChange={(e) => setFormData({ ...formData, scheduledAt: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="hv-form-group">
                <label htmlFor="hv-address">Complete Home Address & Landmark *</label>
                <textarea
                  id="hv-address"
                  rows={3}
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  placeholder="Apartment/House No, Street, Landmark, Area, City, Pincode"
                  required
                />
              </div>

              <div className="hv-form-group">
                <label htmlFor="hv-reason">Medical Reason / Symptoms for Home Visit</label>
                <textarea
                  id="hv-reason"
                  rows={3}
                  value={formData.reason}
                  onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                  placeholder="Describe patient condition, mobility constraints, or visit purpose..."
                />
              </div>

              <div className="hv-form-actions">
                <button
                  type="submit"
                  className="hv-submit-btn"
                  disabled={submitting}
                >
                  <Send size={16} />
                  {submitting ? "Submitting Request..." : "Confirm Home Visit Request"}
                </button>
                <button
                  type="button"
                  className="hv-cancel-btn"
                  onClick={() => setShowBookingForm(false)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Home Visits List */}
        <section className="hv-card hv-list-card">
          <div className="hv-card-header">
            <div>
              <h2>Your Home Visit Requests</h2>
              <p>Track doctor visit statuses and scheduled consultations.</p>
            </div>
            <button
              type="button"
              className="hv-refresh-btn"
              onClick={fetchData}
              disabled={loading}
              title="Refresh visits"
            >
              <RefreshCw size={15} className={loading ? "hv-spin" : ""} />
              Refresh
            </button>
          </div>

          {loading ? (
            <div className="hv-loading">
              <div className="hv-spinner" />
              <p>Loading your home visit requests...</p>
            </div>
          ) : visits.length === 0 ? (
            <div className="hv-empty-state">
              <Home size={38} className="hv-empty-icon" />
              <h3>No Home Visits Requested Yet</h3>
              <p>
                Need a certified doctor to examine you or a family member at home?
                Request a home consultation anytime.
              </p>
              <button
                type="button"
                className="hv-empty-cta"
                onClick={() => setShowBookingForm(true)}
              >
                <PlusCircle size={16} /> Request Home Visit Now
              </button>
            </div>
          ) : (
            <div className="hv-visits-grid">
              {visits.map((visit) => {
                const dateStr = new Date(visit.scheduledAt).toLocaleDateString("en-IN", {
                  weekday: "short",
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                });
                const timeStr = new Date(visit.scheduledAt).toLocaleTimeString("en-IN", {
                  hour: "2-digit",
                  minute: "2-digit",
                });

                return (
                  <div key={visit.id} className="hv-visit-item">
                    <div className="hv-item-header">
                      <div className="hv-doc-info">
                        <div className="hv-doc-avatar">
                          <Stethoscope size={18} />
                        </div>
                        <div>
                          <strong>{visit.doctor?.user?.name || "Medical Practitioner"}</strong>
                          <span>{visit.doctor?.specialization || "General Medicine"}</span>
                        </div>
                      </div>

                      <span className={`hv-status-tag ${visit.status?.toLowerCase() || "requested"}`}>
                        {visit.status?.replaceAll("_", " ") || "REQUESTED"}
                      </span>
                    </div>

                    <div className="hv-item-details">
                      <div className="hv-detail-row">
                        <Calendar size={15} className="hv-icon" />
                        <span>Scheduled: <b>{dateStr} at {timeStr}</b></span>
                      </div>

                      <div className="hv-detail-row">
                        <MapPin size={15} className="hv-icon" />
                        <span className="hv-addr-text">{visit.address}</span>
                      </div>

                      {visit.reason && (
                        <div className="hv-detail-row">
                          <FileText size={15} className="hv-icon" />
                          <span>Reason: {visit.reason}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </>
  );
}
