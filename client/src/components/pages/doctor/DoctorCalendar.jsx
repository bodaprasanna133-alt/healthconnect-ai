import { useState, useEffect, useCallback, useMemo } from "react";
import { Link } from "react-router-dom";
import {
  Calendar as CalendarIcon,
  CalendarDays,
  Clock,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  User,
  Phone,
  Mail,
  Check,
  X,
  Stethoscope,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  FileText,
  MapPin,
  CheckCheck,
  Activity,
  Filter,
} from "lucide-react";
import DoctorSidebar from "../../layout/DoctorSidebar";
import { useAuth } from "../../../context/AuthContext";
import api from "../../../lib/api";
import "./DoctorCalendar.css";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const WEEKDAY_NAMES_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAY_NAMES_FULL = [
  "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday",
];

export default function DoctorCalendar() {
  const { user } = useAuth();

  // Current view: 'month' | 'week' | 'day'
  const [viewMode, setViewMode] = useState("month");

  // Selected date cursor (Date object)
  const [currentDate, setCurrentDate] = useState(new Date());

  // Data states
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [actionLoading, setActionLoading] = useState("");

  // Status filter: 'ALL' | 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED'
  const [statusFilter, setStatusFilter] = useState("ALL");

  // Selected appointment for detail modal/drawer
  const [selectedAppt, setSelectedAppt] = useState(null);

  // Format today's date
  const todayFormatted = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  // Load appointments from backend
  const loadAppointments = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/appointments/doctor");
      if (res.data?.success) {
        setAppointments(res.data.appointments || []);
      } else {
        setAppointments([]);
      }
    } catch (err) {
      console.error("Error loading doctor appointments for calendar:", err);
      setError(
        err.response?.data?.message ||
          "Unable to load calendar appointments. Please check connection."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAppointments();
  }, [loadAppointments]);

  // Handle appointment status update (Accept, Reject, Complete)
  async function handleUpdateStatus(id, newStatus) {
    setActionLoading(id);
    setError("");
    setNotice("");
    try {
      const res = await api.patch(`/appointments/${id}/status`, {
        status: newStatus,
      });
      if (res.data?.success) {
        setNotice(`Appointment status updated to ${newStatus}.`);
        // Update local appointment state immediately
        setAppointments((prev) =>
          prev.map((a) => (a.id === id ? { ...a, status: newStatus } : a))
        );
        if (selectedAppt && selectedAppt.id === id) {
          setSelectedAppt((prev) => (prev ? { ...prev, status: newStatus } : null));
        }
        await loadAppointments();
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Failed to update appointment status. Please try again."
      );
    } finally {
      setActionLoading("");
    }
  }

  // Navigation handlers
  function handlePrev() {
    setCurrentDate((prev) => {
      const next = new Date(prev);
      if (viewMode === "month") {
        next.setMonth(next.getMonth() - 1);
      } else if (viewMode === "week") {
        next.setDate(next.getDate() - 7);
      } else {
        next.setDate(next.getDate() - 1);
      }
      return next;
    });
  }

  function handleNext() {
    setCurrentDate((prev) => {
      const next = new Date(prev);
      if (viewMode === "month") {
        next.setMonth(next.getMonth() + 1);
      } else if (viewMode === "week") {
        next.setDate(next.getDate() + 7);
      } else {
        next.setDate(next.getDate() + 1);
      }
      return next;
    });
  }

  function handleToday() {
    setCurrentDate(new Date());
  }

  // Filtered appointments
  const filteredAppointments = useMemo(() => {
    if (statusFilter === "ALL") return appointments;
    if (statusFilter === "CANCELLED") {
      return appointments.filter(
        (a) => a.status === "CANCELLED" || a.status === "REJECTED"
      );
    }
    return appointments.filter(
      (a) => String(a.status || "").toUpperCase() === statusFilter
    );
  }, [appointments, statusFilter]);

  // Helper: check if two dates are same calendar day
  function isSameDay(d1, d2) {
    return (
      d1.getFullYear() === d2.getFullYear() &&
      d1.getMonth() === d2.getMonth() &&
      d1.getDate() === d2.getDate()
    );
  }

  // Get appointments for a specific Date
  function getAppointmentsForDate(date) {
    return filteredAppointments.filter((a) => {
      if (!a.appointmentAt) return false;
      const apptDate = new Date(a.appointmentAt);
      return isSameDay(apptDate, date);
    });
  }

  // Calendar Header title based on viewMode
  const headerTitle = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = MONTH_NAMES[currentDate.getMonth()];

    if (viewMode === "month") {
      return `${month} ${year}`;
    }

    if (viewMode === "week") {
      // Find start of week (Sunday)
      const start = new Date(currentDate);
      start.setDate(start.getDate() - start.getDay());
      const end = new Date(start);
      end.setDate(end.getDate() + 6);

      const startMonth = MONTH_NAMES[start.getMonth()].slice(0, 3);
      const endMonth = MONTH_NAMES[end.getMonth()].slice(0, 3);

      if (start.getMonth() === end.getMonth()) {
        return `${startMonth} ${start.getDate()} – ${end.getDate()}, ${year}`;
      }
      return `${startMonth} ${start.getDate()} – ${endMonth} ${end.getDate()}, ${end.getFullYear()}`;
    }

    // Day view
    const dayOfWeek = WEEKDAY_NAMES_FULL[currentDate.getDay()];
    return `${dayOfWeek}, ${month} ${currentDate.getDate()}, ${year}`;
  }, [currentDate, viewMode]);

  // -------------------------------------------------------------
  // MONTH VIEW DATA BUILDER
  // -------------------------------------------------------------
  const monthGridDays = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();

    const firstDayOfMonth = new Date(year, month, 1);
    const lastDayOfMonth = new Date(year, month + 1, 0);

    const startingDayOfWeek = firstDayOfMonth.getDay(); // 0 (Sun) to 6 (Sat)
    const totalDaysInMonth = lastDayOfMonth.getDate();

    const days = [];

    // Previous month trailing days
    const prevMonthLastDay = new Date(year, month, 0).getDate();
    for (let i = startingDayOfWeek - 1; i >= 0; i--) {
      const d = new Date(year, month - 1, prevMonthLastDay - i);
      days.push({
        date: d,
        isCurrentMonth: false,
        isToday: isSameDay(d, new Date()),
      });
    }

    // Current month days
    for (let day = 1; day <= totalDaysInMonth; day++) {
      const d = new Date(year, month, day);
      days.push({
        date: d,
        isCurrentMonth: true,
        isToday: isSameDay(d, new Date()),
      });
    }

    // Next month leading days to complete grid (multiples of 7)
    const remaining = (7 - (days.length % 7)) % 7;
    for (let i = 1; i <= remaining; i++) {
      const d = new Date(year, month + 1, i);
      days.push({
        date: d,
        isCurrentMonth: false,
        isToday: isSameDay(d, new Date()),
      });
    }

    return days;
  }, [currentDate]);

  // -------------------------------------------------------------
  // WEEK VIEW DATA BUILDER (7 Days: Sun to Sat)
  // -------------------------------------------------------------
  const weekDays = useMemo(() => {
    const start = new Date(currentDate);
    start.setDate(start.getDate() - start.getDay()); // Sunday

    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      days.push({
        date: d,
        isToday: isSameDay(d, new Date()),
      });
    }
    return days;
  }, [currentDate]);

  // Status badge styling helper
  function getStatusClass(status) {
    const s = String(status || "").toUpperCase();
    if (s === "CONFIRMED") return "status-confirmed";
    if (s === "PENDING") return "status-pending";
    if (s === "COMPLETED") return "status-completed";
    if (s === "CANCELLED" || s === "REJECTED") return "status-cancelled";
    return "status-default";
  }

  // Format time (e.g. 10:30 AM)
  function formatApptTime(isoString) {
    if (!isoString) return "";
    return new Date(isoString).toLocaleTimeString("en-IN", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  }

  return (
    <div className="hc-dashboard-layout hc-doctor-layout">
      <DoctorSidebar />

      <main className="hc-doctor-main doctor-calendar-page">
        {/* Top Clinical Header */}
        <div className="doctor-top-bar">
          <div className="top-bar-left">
            <span className="clinical-breadcrumb">
              <Stethoscope size={13} /> DOCTOR WORKSPACE &bull; APPOINTMENTS CALENDAR
            </span>
            <h1 className="clinical-page-title">Interactive Schedule & Calendar</h1>
          </div>

          <div className="top-bar-right">
            <span className="live-date-pill">
              <Clock size={13} /> {todayFormatted}
            </span>

            <Link
              to="/doctor/appointments"
              className="clinical-action-pill-btn walkin"
              title="Manage Appointments"
            >
              <CalendarDays size={14} />
              <span>Appointments</span>
            </Link>

            <button
              type="button"
              className="clinical-refresh-btn"
              onClick={loadAppointments}
              disabled={loading}
              title="Refresh calendar appointments"
            >
              <RefreshCw size={15} className={loading ? "spin" : ""} />
              <span>{loading ? "Syncing..." : "Sync"}</span>
            </button>

            <div className="doctor-header-avatar-badge">
              <div className="doc-avatar-initials">
                {user?.name ? user.name.slice(0, 2).toUpperCase() : "DR"}
              </div>
              <div className="doc-name-stack">
                <span className="doc-name">
                  {user?.name?.startsWith("Dr.") ? user.name : `Dr. ${user?.name || "Doctor"}`}
                </span>
                <span className="doc-spec">Verified Physician</span>
              </div>
            </div>
          </div>
        </div>

        {/* Global Notifications */}
        {error && (
          <div className="doctor-alert-banner error" role="alert">
            <AlertCircle size={18} />
            <span>{error}</span>
            <button type="button" onClick={() => setError("")} className="banner-dismiss">
              <X size={15} />
            </button>
          </div>
        )}

        {notice && (
          <div className="doctor-alert-banner success" role="status">
            <CheckCircle2 size={18} />
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice("")} className="banner-dismiss">
              <X size={15} />
            </button>
          </div>
        )}

        {/* Calendar Control Toolbar */}
        <div className="calendar-control-toolbar">
          <div className="toolbar-left">
            {/* View Switcher: Month / Week / Day */}
            <div className="view-mode-tabs">
              <button
                type="button"
                className={`view-tab-btn ${viewMode === "month" ? "active" : ""}`}
                onClick={() => setViewMode("month")}
              >
                Month
              </button>
              <button
                type="button"
                className={`view-tab-btn ${viewMode === "week" ? "active" : ""}`}
                onClick={() => setViewMode("week")}
              >
                Week
              </button>
              <button
                type="button"
                className={`view-tab-btn ${viewMode === "day" ? "active" : ""}`}
                onClick={() => setViewMode("day")}
              >
                Day
              </button>
            </div>

            {/* Date Navigators */}
            <div className="date-nav-group">
              <button
                type="button"
                className="nav-arrow-btn"
                onClick={handlePrev}
                title="Previous"
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                className="nav-today-btn"
                onClick={handleToday}
                title="Jump to today"
              >
                Today
              </button>
              <button
                type="button"
                className="nav-arrow-btn"
                onClick={handleNext}
                title="Next"
              >
                <ChevronRight size={18} />
              </button>

              <h2 className="current-range-heading">{headerTitle}</h2>
            </div>
          </div>

          <div className="toolbar-right">
            {/* Status Legend & Filter */}
            <div className="status-filter-pills">
              <span className="filter-label">Filter:</span>
              {["ALL", "PENDING", "CONFIRMED", "COMPLETED"].map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`cal-filter-pill ${statusFilter === st ? "active" : ""} ${st.toLowerCase()}`}
                  onClick={() => setStatusFilter(st)}
                >
                  <span className={`pill-dot ${st.toLowerCase()}`} />
                  {st === "ALL" ? `All (${appointments.length})` : st}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* CALENDAR VIEW 1: MONTH GRID                               */}
        {/* ========================================================= */}
        {viewMode === "month" && (
          <div className="calendar-panel month-view-panel">
            {/* Weekday Header Row */}
            <div className="calendar-weekday-header">
              {WEEKDAY_NAMES_SHORT.map((wd) => (
                <div key={wd} className="weekday-col-title">
                  {wd}
                </div>
              ))}
            </div>

            {/* Month Day Cells */}
            <div className="calendar-month-grid">
              {monthGridDays.map((cell, idx) => {
                const dayAppts = getAppointmentsForDate(cell.date);
                const isSelectedDay = isSameDay(cell.date, currentDate);

                return (
                  <div
                    key={idx}
                    className={`calendar-day-cell ${
                      !cell.isCurrentMonth ? "other-month" : ""
                    } ${cell.isToday ? "today-cell" : ""} ${
                      isSelectedDay ? "selected-day" : ""
                    }`}
                    onClick={() => {
                      setCurrentDate(cell.date);
                    }}
                  >
                    <div className="day-cell-top">
                      <span className={`day-number ${cell.isToday ? "today-badge" : ""}`}>
                        {cell.date.getDate()}
                      </span>
                      {dayAppts.length > 0 && (
                        <span className="day-count-badge">
                          {dayAppts.length} {dayAppts.length === 1 ? "appt" : "appts"}
                        </span>
                      )}
                    </div>

                    <div className="day-appointments-list">
                      {dayAppts.slice(0, 3).map((appt) => (
                        <div
                          key={appt.id}
                          className={`month-appt-chip ${getStatusClass(appt.status)}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedAppt(appt);
                          }}
                          title={`${formatApptTime(appt.appointmentAt)}: ${
                            appt.patient?.user?.name || "Patient"
                          } - ${appt.reason || "Consultation"}`}
                        >
                          <span className="chip-time">{formatApptTime(appt.appointmentAt)}</span>
                          <span className="chip-name">
                            {appt.patient?.user?.name || "Patient"}
                          </span>
                        </div>
                      ))}

                      {dayAppts.length > 3 && (
                        <button
                          type="button"
                          className="month-more-chip"
                          onClick={(e) => {
                            e.stopPropagation();
                            setCurrentDate(cell.date);
                            setViewMode("day");
                          }}
                        >
                          +{dayAppts.length - 3} more
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* CALENDAR VIEW 2: WEEK TIMELINE                            */}
        {/* ========================================================= */}
        {viewMode === "week" && (
          <div className="calendar-panel week-view-panel">
            <div className="week-grid-container">
              {weekDays.map((wd, idx) => {
                const dayAppts = getAppointmentsForDate(wd.date);

                return (
                  <div
                    key={idx}
                    className={`week-day-column ${wd.isToday ? "today-column" : ""}`}
                  >
                    <div
                      className={`week-column-header ${wd.isToday ? "today-header" : ""}`}
                      onClick={() => {
                        setCurrentDate(wd.date);
                        setViewMode("day");
                      }}
                      title="Click to zoom into Day view"
                    >
                      <span className="week-col-weekday">
                        {WEEKDAY_NAMES_SHORT[wd.date.getDay()]}
                      </span>
                      <span className={`week-col-date ${wd.isToday ? "today-circle" : ""}`}>
                        {wd.date.getDate()}
                      </span>
                    </div>

                    <div className="week-column-body">
                      {dayAppts.length === 0 ? (
                        <div className="week-empty-slot">
                          <span>No bookings</span>
                        </div>
                      ) : (
                        dayAppts.map((appt) => (
                          <div
                            key={appt.id}
                            className={`week-appt-card ${getStatusClass(appt.status)}`}
                            onClick={() => setSelectedAppt(appt)}
                          >
                            <div className="week-card-top">
                              <span className="w-time">
                                <Clock size={11} /> {formatApptTime(appt.appointmentAt)}
                              </span>
                              <span className={`w-status-pill ${getStatusClass(appt.status)}`}>
                                {appt.status}
                              </span>
                            </div>
                            <h4 className="w-patient-name">
                              {appt.patient?.user?.name || "Patient"}
                            </h4>
                            <p className="w-reason">{appt.reason || "General Consultation"}</p>
                            {appt.patient?.user?.phone && (
                              <span className="w-phone">
                                <Phone size={10} /> {appt.patient.user.phone}
                              </span>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* CALENDAR VIEW 3: DAY AGENDA VIEW                          */}
        {/* ========================================================= */}
        {viewMode === "day" && (
          <div className="calendar-panel day-view-panel">
            {/* Day Header Banner */}
            <div className="day-agenda-hero">
              <div className="day-hero-info">
                <h3>{headerTitle}</h3>
                <p>
                  Showing all scheduled clinical consultations for this day &bull; Total:{" "}
                  {getAppointmentsForDate(currentDate).length} bookings
                </p>
              </div>

              <div className="day-hero-actions">
                <button
                  type="button"
                  className="btn-switch-month"
                  onClick={() => setViewMode("month")}
                >
                  <CalendarDays size={14} /> Back to Month View
                </button>
              </div>
            </div>

            {getAppointmentsForDate(currentDate).length === 0 ? (
              <div className="day-empty-agenda">
                <CalendarIcon size={48} className="empty-cal-icon" />
                <h4>No Consultations Scheduled for this Date</h4>
                <p>There are no patient appointments scheduled for {headerTitle}.</p>
                <div className="day-empty-actions">
                  <button
                    type="button"
                    className="btn-nav-day"
                    onClick={handleToday}
                  >
                    Go to Today
                  </button>
                  <button
                    type="button"
                    className="btn-switch-month"
                    onClick={() => setViewMode("month")}
                  >
                    View Full Month
                  </button>
                </div>
              </div>
            ) : (
              <div className="day-agenda-list">
                {getAppointmentsForDate(currentDate).map((appt) => (
                  <div
                    key={appt.id}
                    className={`day-agenda-card ${getStatusClass(appt.status)}`}
                  >
                    <div className="agenda-time-column">
                      <Clock size={16} />
                      <span className="ag-time">{formatApptTime(appt.appointmentAt)}</span>
                      <span className={`ag-status-badge ${getStatusClass(appt.status)}`}>
                        {appt.status}
                      </span>
                    </div>

                    <div className="agenda-details-column">
                      <div className="ag-patient-row">
                        <div className="ag-avatar">
                          {appt.patient?.user?.name
                            ? appt.patient.user.name.slice(0, 2).toUpperCase()
                            : "PT"}
                        </div>
                        <div>
                          <h4>{appt.patient?.user?.name || "Patient"}</h4>
                          <span className="ag-contact">
                            <Phone size={12} /> {appt.patient?.user?.phone || "No phone listed"}{" "}
                            {appt.patient?.user?.email && (
                              <>&bull; <Mail size={12} /> {appt.patient.user.email}</>
                            )}
                          </span>
                        </div>
                      </div>

                      <div className="ag-reason-box">
                        <strong>Consultation Reason:</strong>{" "}
                        {appt.reason || "General Outpatient Examination"}
                      </div>
                    </div>

                    <div className="agenda-actions-column">
                      <button
                        type="button"
                        className="btn-view-details"
                        onClick={() => setSelectedAppt(appt)}
                      >
                        View Full Details
                      </button>

                      {appt.status === "PENDING" && (
                        <div className="ag-action-btns">
                          <button
                            type="button"
                            className="btn-ag-accept"
                            disabled={actionLoading === appt.id}
                            onClick={() => handleUpdateStatus(appt.id, "CONFIRMED")}
                          >
                            <Check size={13} /> Accept
                          </button>
                          <button
                            type="button"
                            className="btn-ag-reject"
                            disabled={actionLoading === appt.id}
                            onClick={() => handleUpdateStatus(appt.id, "REJECTED")}
                          >
                            <X size={13} /> Decline
                          </button>
                        </div>
                      )}

                      {appt.status === "CONFIRMED" && (
                        <button
                          type="button"
                          className="btn-ag-complete"
                          disabled={actionLoading === appt.id}
                          onClick={() => handleUpdateStatus(appt.id, "COMPLETED")}
                        >
                          <CheckCheck size={13} /> Complete
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ========================================================= */}
        {/* APPOINTMENT DETAIL MODAL / DRAWER                         */}
        {/* ========================================================= */}
        {selectedAppt && (
          <div className="modal-backdrop-overlay" onClick={() => setSelectedAppt(null)}>
            <div
              className="calendar-detail-modal"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="detail-modal-header">
                <div className="dm-title-stack">
                  <span className="dm-label">APPOINTMENT DETAILS</span>
                  <h3>Consultation with {selectedAppt.patient?.user?.name || "Patient"}</h3>
                </div>
                <button
                  type="button"
                  className="modal-close-btn"
                  onClick={() => setSelectedAppt(null)}
                >
                  <X size={18} />
                </button>
              </div>

              <div className="detail-modal-body">
                {/* Status Bar */}
                <div className="detail-status-strip">
                  <span>Current Status:</span>
                  <span className={`status-pill-clinical ${getStatusClass(selectedAppt.status)}`}>
                    {selectedAppt.status}
                  </span>
                </div>

                {/* Patient Summary Card */}
                <div className="detail-patient-card">
                  <div className="dp-avatar">
                    {selectedAppt.patient?.user?.name
                      ? selectedAppt.patient.user.name.slice(0, 2).toUpperCase()
                      : "PT"}
                  </div>
                  <div className="dp-info">
                    <h4>{selectedAppt.patient?.user?.name || "Patient"}</h4>
                    <p className="dp-meta">
                      ID: {selectedAppt.patient?.id ? selectedAppt.patient.id.slice(-8) : "N/A"}
                    </p>
                    {selectedAppt.patient?.user?.phone && (
                      <a
                        href={`tel:${selectedAppt.patient.user.phone}`}
                        className="dp-contact-link"
                      >
                        <Phone size={13} /> {selectedAppt.patient.user.phone}
                      </a>
                    )}
                    {selectedAppt.patient?.user?.email && (
                      <span className="dp-contact-link">
                        <Mail size={13} /> {selectedAppt.patient.user.email}
                      </span>
                    )}
                  </div>
                </div>

                {/* Appointment Timing & Clinical Data */}
                <div className="detail-data-grid">
                  <div className="data-field-box">
                    <span className="df-label">
                      <Clock size={13} /> Scheduled Date & Time
                    </span>
                    <span className="df-val">
                      {new Date(selectedAppt.appointmentAt).toLocaleString("en-IN", {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                        hour12: true,
                      })}
                    </span>
                  </div>

                  {selectedAppt.patient?.bloodGroup && (
                    <div className="data-field-box">
                      <span className="df-label">
                        <Activity size={13} /> Blood Group
                      </span>
                      <span className="df-val">{selectedAppt.patient.bloodGroup}</span>
                    </div>
                  )}

                  {selectedAppt.patient?.city && (
                    <div className="data-field-box">
                      <span className="df-label">
                        <MapPin size={13} /> Patient City
                      </span>
                      <span className="df-val">{selectedAppt.patient.city}</span>
                    </div>
                  )}
                </div>

                <div className="detail-reason-box">
                  <span className="dr-label">Consultation Reason / Chief Symptoms:</span>
                  <p className="dr-text">
                    {selectedAppt.reason || "General routine outpatient checkup."}
                  </p>
                </div>

                {/* Clinical Actions */}
                <div className="detail-modal-actions">
                  {selectedAppt.status === "PENDING" && (
                    <div className="dm-btn-group">
                      <button
                        type="button"
                        className="btn-dm-accept"
                        disabled={actionLoading === selectedAppt.id}
                        onClick={() => handleUpdateStatus(selectedAppt.id, "CONFIRMED")}
                      >
                        <Check size={16} />
                        <span>Accept Appointment</span>
                      </button>
                      <button
                        type="button"
                        className="btn-dm-reject"
                        disabled={actionLoading === selectedAppt.id}
                        onClick={() => handleUpdateStatus(selectedAppt.id, "REJECTED")}
                      >
                        <X size={16} />
                        <span>Decline</span>
                      </button>
                    </div>
                  )}

                  {selectedAppt.status === "CONFIRMED" && (
                    <button
                      type="button"
                      className="btn-dm-complete"
                      disabled={actionLoading === selectedAppt.id}
                      onClick={() => handleUpdateStatus(selectedAppt.id, "COMPLETED")}
                    >
                      <CheckCheck size={16} />
                      <span>Mark Consultation as Completed</span>
                    </button>
                  )}

                  <button
                    type="button"
                    className="btn-dm-close"
                    onClick={() => setSelectedAppt(null)}
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
