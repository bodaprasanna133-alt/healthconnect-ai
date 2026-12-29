
import { useEffect, useState } from "react";
import { Link, useSearchParams, useNavigate } from "react-router-dom";
import { ArrowLeft, CalendarDays, CheckCircle2, Clock, Phone, ShieldCheck, Stethoscope } from "lucide-react";
import Navbar from "../../Navbar";
import api from "../../../lib/api";
import "./AppointmentBooking.css";

export default function AppointmentBooking() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [doctors, setDoctors] = useState([]);
  const [hospitals, setHospitals] = useState([]);
  const [doctorId, setDoctorId] = useState(searchParams.get("doctorId") || "");
  const [hospitalId, setHospitalId] = useState(searchParams.get("hospitalId") || "");
  const [consultationType, setConsultationType] = useState("HOSPITAL");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const initialReason =
    searchParams.get("reason") ||
    (searchParams.get("treatment")
      ? `Consultation for ${searchParams.get("treatment")}`
      : "");
  const [reason, setReason] = useState(initialReason);
  const [loadingDoctors, setLoadingDoctors] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [confirmedAppt, setConfirmedAppt] = useState(null);

  // Patient phone verification state
  const [patientPhone, setPatientPhone] = useState("");
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpInfo, setOtpInfo] = useState(null);
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);

  const selectedDoctor = doctors.find((d) => d.id === doctorId) || null;
  const supportedTypes =
    Array.isArray(selectedDoctor?.consultationTypes) && selectedDoctor.consultationTypes.length > 0
      ? selectedDoctor.consultationTypes
      : ["HOSPITAL", "VIDEO"];

  const today = new Date();
  const minDate = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");

  useEffect(() => {
    let active = true;

    async function loadInitialData() {
      try {
        const [docRes, hospRes, patRes] = await Promise.allSettled([
          api.get("/doctors"),
          api.get("/hospitals"),
          api.get("/patients/profile"),
        ]);
        if (active && docRes.status === "fulfilled") {
          const result = docRes.value.data.doctors || docRes.value.data;
          setDoctors(Array.isArray(result) ? result : []);
        }
        if (active && hospRes.status === "fulfilled") {
          const hList = hospRes.value.data.hospitals || hospRes.value.data || [];
          setHospitals(Array.isArray(hList) ? hList : []);
        }
        if (active && patRes.status === "fulfilled" && patRes.value.data?.patient?.user) {
          const u = patRes.value.data.patient.user;
          setPatientPhone(u.phone || "");
          setPhoneVerified(Boolean(u.phoneVerified));
        }
      } catch {
        if (active) setError("Unable to load booking options. Please try again.");
      } finally {
        if (active) setLoadingDoctors(false);
      }
    }

    loadInitialData();

    return () => {
      active = false;
    };
  }, []);

  async function handleSendBookingOtp() {
    if (!patientPhone.trim()) {
      setError("Please enter your phone number to receive an OTP.");
      return;
    }
    setOtpSending(true);
    setError("");
    try {
      const res = await api.post("/patients/phone/send-otp", {
        phone: patientPhone.trim(),
        purpose: "APPOINTMENT_BOOKING",
      });
      setOtpInfo(res.data);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to send verification OTP.");
    } finally {
      setOtpSending(false);
    }
  }

  async function handleVerifyBookingOtp() {
    if (!otpCode.trim()) return;
    setOtpVerifying(true);
    setError("");
    try {
      const res = await api.post("/patients/phone/verify-otp", {
        phone: patientPhone.trim(),
        otp: otpCode.trim(),
        purpose: "APPOINTMENT_BOOKING",
      });
      if (res.data?.success) {
        setPhoneVerified(true);
        setPatientPhone(res.data.phone);
        setOtpCode("");
        setOtpInfo(null);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Invalid or expired OTP.");
    } finally {
      setOtpVerifying(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setConfirmedAppt(null);

    if (!doctorId || !date || !time) {
      setError("Please select a doctor, date, and time.");
      return;
    }

    if (!phoneVerified) {
      setError("Please verify your phone number via OTP before confirming your appointment.");
      return;
    }

    const appointmentAt = new Date(`${date}T${time}:00`);

    if (Number.isNaN(appointmentAt.getTime()) || appointmentAt <= new Date()) {
      setError("Please select a future appointment date and time.");
      return;
    }

    setSubmitting(true);

    try {
      const res = await api.post("/appointments", {
        doctorId,
        hospitalId: hospitalId || undefined,
        consultationType,
        appointmentAt: appointmentAt.toISOString(),
        reason: reason.trim() || undefined,
      });

      setConfirmedAppt(res.data?.appointment || { id: "CONFIRMED", consultationType, appointmentAt });
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to book the appointment. Please try another time."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <Navbar />

      <main className="booking-page">
        <Link to="/doctors" className="booking-back">
          <ArrowLeft size={16} /> Back to doctors
        </Link>

        <header className="booking-heading">
          <span><CalendarDays size={16} /> APPOINTMENT BOOKING</span>
          <h1>Schedule your consultation</h1>
          <p>Choose a verified doctor and a convenient time.</p>
        </header>

        <section className="booking-layout">
          <form className="booking-card" onSubmit={handleSubmit}>
            <label htmlFor="doctorId">Select doctor</label>
            <select
              id="doctorId"
              value={doctorId}
              onChange={(event) => setDoctorId(event.target.value)}
              required
              disabled={loadingDoctors}
            >
              <option value="">
                {loadingDoctors ? "Loading doctors..." : "Choose a doctor"}
              </option>
              {doctors.map((doctor) => (
                <option key={doctor.id} value={doctor.id}>
                  {(doctor.user?.name || doctor.name || "Doctor") +
                    " — " + doctor.specialization +
                    (doctor.consultationFee ? ` (₹${doctor.consultationFee})` : "")}
                </option>
              ))}
            </select>

            <div className="booking-two-columns">
              <div>
                <label htmlFor="hospitalId">Verified Hospital / Location</label>
                <select
                  id="hospitalId"
                  value={hospitalId}
                  onChange={(e) => setHospitalId(e.target.value)}
                >
                  <option value="">Any Verified Hospital / Clinic</option>
                  {hospitals.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} ({h.city})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="consultationType">Consultation Type</label>
                <select
                  id="consultationType"
                  value={consultationType}
                  onChange={(e) => setConsultationType(e.target.value)}
                >
                  {supportedTypes.includes("HOSPITAL") && (
                    <option value="HOSPITAL">Hospital Consultation</option>
                  )}
                  {supportedTypes.includes("VIDEO") && (
                    <option value="VIDEO">Video Consultation</option>
                  )}
                  {supportedTypes.includes("HOME") && (
                    <option value="HOME">Home Consultation</option>
                  )}
                </select>
              </div>
            </div>

            <div className="booking-two-columns">
              <div>
                <label htmlFor="appointmentDate">Appointment date</label>
                <div className="booking-input-with-icon">
                  <CalendarDays size={18} />
                  <input
                    id="appointmentDate"
                    type="date"
                    min={minDate}
                    value={date}
                    onChange={(event) => setDate(event.target.value)}
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="appointmentTime">Appointment time</label>
                <div className="booking-input-with-icon">
                  <Clock size={18} />
                  <input
                    id="appointmentTime"
                    type="time"
                    value={time}
                    onChange={(event) => setTime(event.target.value)}
                    required
                  />
                </div>
              </div>
            </div>

            <label htmlFor="reason">Reason for consultation</label>
            <textarea
              id="reason"
              rows={4}
              maxLength={1000}
              placeholder="Briefly describe why you need a consultation..."
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />

            <div style={{ padding: "12px", borderRadius: "10px", background: "#f8fafc", border: "1px solid #d9e5e9" }}>
              <label htmlFor="bookingPhone" style={{ marginTop: 0, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span>Patient Phone Number</span>
                {phoneVerified ? (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "11px", color: "#059669", fontWeight: 700 }}>
                    <ShieldCheck size={13} /> Verified
                  </span>
                ) : (
                  <span style={{ fontSize: "11px", color: "#b45309", fontWeight: 700 }}>OTP Verification Required</span>
                )}
              </label>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginTop: "6px" }}>
                <div className="booking-input-with-icon" style={{ flex: "1 1 180px" }}>
                  <Phone size={16} />
                  <input
                    id="bookingPhone"
                    type="tel"
                    placeholder="+91 9876543210"
                    value={patientPhone}
                    onChange={(e) => {
                      setPatientPhone(e.target.value);
                      setPhoneVerified(false);
                    }}
                    required
                  />
                </div>
                {!phoneVerified && (
                  <button
                    type="button"
                    onClick={handleSendBookingOtp}
                    disabled={otpSending}
                    style={{ padding: "0 14px", height: "42px", borderRadius: "10px", border: "1px solid #087f8c", background: "#f0fdfa", color: "#087f8c", fontWeight: 700, fontSize: "12.5px", cursor: "pointer" }}
                  >
                    {otpSending ? "Sending..." : otpInfo ? "Resend OTP" : "Send OTP"}
                  </button>
                )}
              </div>

              {!phoneVerified && otpInfo && (
                <div style={{ marginTop: "10px", display: "flex", flexDirection: "column", gap: "6px" }}>
                  {otpInfo.devMode && otpInfo.devOtp && (
                    <small style={{ color: "#92400e", fontWeight: 600 }}>
                      Dev Testing OTP (SMS unconfigured): <b>{otpInfo.devOtp}</b>
                    </small>
                  )}
                  <div style={{ display: "flex", gap: "8px" }}>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="Enter 6-digit OTP"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      style={{ flex: 1, padding: "9px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
                    />
                    <button
                      type="button"
                      onClick={handleVerifyBookingOtp}
                      disabled={otpVerifying || otpCode.trim().length < 6}
                      style={{ padding: "0 16px", borderRadius: "8px", border: "none", background: "#087f8c", color: "#fff", fontWeight: 700, cursor: "pointer" }}
                    >
                      {otpVerifying ? "Verifying..." : "Verify"}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {error && <p className="booking-error" role="alert">{error}</p>}
            {confirmedAppt && (
              <div className="booking-success" role="status" style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                <strong style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <CheckCircle2 size={16} /> Appointment Request Confirmed
                </strong>
                <span>Appointment ID: <code>{confirmedAppt.id}</code></span>
                <span>Doctor: {selectedDoctor?.user?.name || "Selected Doctor"}</span>
                <span>Type: {confirmedAppt.consultationType || consultationType}</span>
                <span>Date &amp; Time: {date} at {time}</span>
                <button
                  type="button"
                  onClick={() => navigate("/appointments")}
                  style={{ alignSelf: "flex-start", marginTop: "4px", padding: "6px 12px", borderRadius: "8px", border: "none", background: "#087f8c", color: "#fff", fontWeight: 700, cursor: "pointer" }}
                >
                  View My Appointments
                </button>
              </div>
            )}

            <button className="booking-submit" disabled={submitting || loadingDoctors || !phoneVerified}>
              {submitting ? "Submitting..." : "Confirm & Request Appointment"}
            </button>

            <p className="booking-note">
              Your request may remain pending until the doctor confirms it.
            </p>
          </form>

          <aside className="booking-info">
            <div className="booking-info-icon"><Stethoscope size={27} /></div>
            <h2>Before you book</h2>
            <ul>
              <li>Confirm the date and time before submitting.</li>
              <li>Provide a short reason to help the doctor prepare.</li>
              <li>Check your appointment status after submitting.</li>
            </ul>
            <p>For a medical emergency, contact local emergency services instead of waiting for an appointment.</p>
          </aside>
        </section>
      </main>
    </>
  );
}
