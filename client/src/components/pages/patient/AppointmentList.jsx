import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, Clock, MapPin, Plus, RefreshCw, XCircle } from "lucide-react";
import Navbar from "../../Navbar";
import api from "../../../lib/api";
import "./AppointmentList.css";

function formatDate(value) {
  if (!value) return "Date not available";

  return new Date(value).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function getStatusClass(status) {
  const value = String(status || "PENDING").toLowerCase();
  return `appointment-status status-${value.replace(/[^a-z0-9-]/g, "")}`;
}

export default function AppointmentList() {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [cancellingId, setCancellingId] = useState("");

  const loadAppointments = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await api.get("/appointments/my");
      const data = response.data;
      const items = Array.isArray(data)
        ? data
        : data.appointments || data.data || [];

      setAppointments(items);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load appointments. Please try again later."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAppointments();
  }, [loadAppointments]);

  async function cancelAppointment(appointment) {
    const status = String(appointment.status || "").toUpperCase();

    if (["CANCELLED", "COMPLETED", "REJECTED"].includes(status)) {
      setNotice("This appointment can no longer be cancelled.");
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to cancel this appointment?"
    );

    if (!confirmed) return;

    setCancellingId(appointment.id);
    setError("");
    setNotice("");

    try {
      await api.patch(`/appointments/${appointment.id}/cancel`);
      setNotice("Appointment cancelled successfully.");
      await loadAppointments();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to cancel this appointment. Please try again."
      );
    } finally {
      setCancellingId("");
    }
  }

  return (
    <>
      <Navbar />

      <main className="appointment-list-page">
        <section className="appointment-list-heading">
          <div>
            <span className="section-eyebrow">YOUR HEALTHCARE</span>
            <h1>My Appointments</h1>
            <p>Manage your consultations and keep track of upcoming visits.</p>
          </div>

          <Link className="appointment-primary-button" to="/appointments/new">
            <Plus size={18} />
            Book appointment
          </Link>
        </section>

        <section className="appointment-list-toolbar">
          <div>
            <CalendarDays size={19} />
            <span>Appointment history</span>
          </div>

          <button
            className="appointment-refresh-button"
            type="button"
            onClick={loadAppointments}
            disabled={loading}
          >
            <RefreshCw size={16} />
            Refresh
          </button>
        </section>

        {notice && (
          <div className="appointment-notice" role="status">
            {notice}
          </div>
        )}

        {error && (
          <div className="appointment-error" role="alert">
            {error}
            <button type="button" onClick={loadAppointments}>
              Try again
            </button>
          </div>
        )}

        {loading ? (
          <div className="appointment-empty-state">
            <RefreshCw className="appointment-loading-icon" size={28} />
            <h2>Loading appointments</h2>
            <p>Please wait while we retrieve your appointments.</p>
          </div>
        ) : appointments.length === 0 && !error ? (
          <div className="appointment-empty-state">
            <CalendarDays size={42} />
            <h2>No appointments yet</h2>
            <p>Your booked consultations will appear here.</p>
            <Link to="/doctors" className="appointment-primary-button">
              Find a doctor
            </Link>
          </div>
        ) : (
          <section className="appointment-cards">
            {appointments.map((appointment) => {
              const doctor = appointment.doctor;
              const doctorName =
                doctor?.user?.name ||
                doctor?.name ||
                "Doctor details unavailable";
              const status = String(
                appointment.status || "PENDING"
              ).toUpperCase();
              const canCancel = ![
                "CANCELLED",
                "COMPLETED",
                "REJECTED",
              ].includes(status);

              return (
                <article className="appointment-card" key={appointment.id}>
                  <div className="appointment-card-top">
                    <div className="appointment-doctor-avatar">
                      {doctorName.charAt(0).toUpperCase()}
                    </div>

                    <div className="appointment-doctor-info">
                      <h2>{doctorName}</h2>
                      <p>
                        {doctor?.specialization ||
                          "Medical consultation"}
                      </p>
                    </div>

                    <span className={getStatusClass(status)}>
                      {status.replaceAll("_", " ")}
                    </span>
                  </div>

                  <div className="appointment-details-grid">
                    <div className="appointment-detail">
                      <CalendarDays size={18} />
                      <div>
                        <span>Date and time</span>
                        <strong>{formatDate(appointment.appointmentAt)}</strong>
                      </div>
                    </div>

                    <div className="appointment-detail">
                      <MapPin size={18} />
                      <div>
                        <span>Hospital</span>
                        <strong>
                          {appointment.hospital?.name ||
                            doctor?.hospital?.name ||
                            "Not specified"}
                        </strong>
                      </div>
                    </div>

                    <div className="appointment-detail appointment-reason">
                      <Clock size={18} />
                      <div>
                        <span>Reason for visit</span>
                        <strong>
                          {appointment.reason || "General consultation"}
                        </strong>
                      </div>
                    </div>
                  </div>

                  {canCancel && (
                    <div className="appointment-card-actions">
                      <button
                        className="appointment-cancel-button"
                        type="button"
                        disabled={cancellingId === appointment.id}
                        onClick={() => cancelAppointment(appointment)}
                      >
                        <XCircle size={17} />
                        {cancellingId === appointment.id
                          ? "Cancelling..."
                          : "Cancel appointment"}
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </section>
        )}
      </main>
    </>
  );
}