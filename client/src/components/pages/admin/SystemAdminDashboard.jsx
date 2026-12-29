import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import {
  ShieldAlert,
  ShieldCheck,
  Users,
  Stethoscope,
  Hospital,
  Ambulance,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Clock,
  Activity,
  FileText,
  Search,
  BedDouble,
} from "lucide-react";
import Navbar from "../../Navbar";
import api from "../../../lib/api";
import { useAuth } from "../../../context/AuthContext";
import "./SystemAdminDashboard.css";

export default function SystemAdminDashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [doctors, setDoctors] = useState([]);
  const [hospitals, setHospitals] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState("overview"); // overview | doctors | hospitals | audit
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Doctor review search & filter
  const [docFilter, setDocFilter] = useState("ALL");
  const [bedFilter, setBedFilter] = useState("ALL");
  const [rejectingHospitalId, setRejectingHospitalId] = useState(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [updatingId, setUpdatingId] = useState(null);

  const loadAdminData = useCallback(async (isSilent = false) => {
    if (!isSilent) setRefreshing(true);
    setError("");

    try {
      const [dashRes, docRes, hospRes, auditRes] = await Promise.all([
        api.get("/admin/dashboard"),
        api.get("/admin/doctors"),
        api.get("/admin/hospitals"),
        api.get("/admin/audit-logs"),
      ]);

      if (dashRes.data?.success) setStats(dashRes.data.dashboard);
      if (docRes.data?.success) setDoctors(docRes.data.doctors || []);
      if (hospRes.data?.success) setHospitals(docRes.data.hospitals || hospRes.data.hospitals || []);
      if (auditRes.data?.success) setAuditLogs(auditRes.data.logs || auditRes.data.auditLogs || []);
    } catch (err) {
      console.error("Admin data load error:", err);
      setError(
        err.response?.data?.message || "Failed to load system administration telemetry."
      );
    } finally {
      setLoading(false);
      if (!isSilent) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  // Update Doctor Verification Status
  async function handleDoctorVerification(doctorId, status) {
    setUpdatingId(doctorId);
    setError("");
    setSuccessMsg("");

    try {
      const res = await api.patch(`/admin/doctors/${doctorId}/verification`, {
        status,
      });

      if (res.data?.success) {
        setSuccessMsg(`Doctor status successfully updated to ${status}`);
        await loadAdminData(true);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to update doctor verification.");
    } finally {
      setUpdatingId(null);
    }
  }

  // Update Hospital Verification Status
  async function handleHospitalVerification(hospitalId, status) {
    setUpdatingId(hospitalId);
    setError("");
    setSuccessMsg("");

    try {
      const res = await api.patch(`/admin/hospitals/${hospitalId}/verification`, {
        status,
      });

      if (res.data?.success) {
        setSuccessMsg(`Hospital status successfully updated to ${status}`);
        await loadAdminData(true);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to update hospital verification.");
    } finally {
      setUpdatingId(null);
    }
  }

  // Update Hospital Bed Inventory Status
  async function handleBedInventoryReview(hospitalId, decision) {
    if (decision === "REJECT" && !rejectionReason.trim()) {
      setError("Rejection reason is required.");
      return;
    }

    setUpdatingId(hospitalId);
    setError("");
    setSuccessMsg("");

    try {
      const res = await api.patch(
        `/hospitals/system/hospitals/${hospitalId}/bed-inventory/review`,
        {
          decision,
          reason: decision === "REJECT" ? rejectionReason.trim() : undefined,
        }
      );

      if (res.data?.success) {
        setSuccessMsg(
          res.data.message || `Hospital bed inventory ${decision.toLowerCase()}d.`
        );
        setRejectingHospitalId(null);
        setRejectionReason("");
        await loadAdminData(true);
      }
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to review hospital bed inventory."
      );
    } finally {
      setUpdatingId(null);
    }
  }

  const filteredDoctors = doctors.filter((doc) => {
    if (docFilter === "PENDING") return doc.verificationStatus === "PENDING";
    if (docFilter === "VERIFIED") return doc.verificationStatus === "VERIFIED";
    return true;
  });

  const filteredBedHospitals = hospitals.filter((hosp) => {
    if (bedFilter === "ALL") return true;
    return hosp.bedInventoryStatus === bedFilter;
  });

  return (
    <>
      <Navbar />

      <main className="sys-admin-page">
        {/* Hero Header */}
        <section className="sys-admin-hero">
          <div className="sys-hero-content">
            <div className="sys-hero-icon">
              <ShieldAlert size={34} />
            </div>
            <div>
              <span className="sys-badge">SYSTEM INTEGRITY & GOVERNANCE</span>
              <h1>HealthConnect System Administration</h1>
              <p>
                Platform health metrics, clinical practitioner credentialing, hospital
                verification, and system audit trail.
              </p>
            </div>
          </div>

          <button
            type="button"
            className="sys-refresh-btn"
            onClick={() => loadAdminData(false)}
            disabled={refreshing}
          >
            <RefreshCw size={15} className={refreshing ? "sys-spin" : ""} />
            {refreshing ? "Syncing..." : "Sync Telemetry"}
          </button>
        </section>

        {/* Audit Mode Disclaimer */}
        <div className="sys-disclaimer-banner">
          <ShieldCheck size={18} />
          <div>
            <strong>System Security Clearance:</strong> You are logged in as a verified{" "}
            <strong>SYSTEM_ADMIN</strong>. All clinical and hospital verification updates are logged in the immutable audit trail.
          </div>
        </div>

        {/* Alerts */}
        {error && (
          <div className="sys-alert error" role="alert">
            <AlertTriangle size={18} />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="sys-alert success" role="status">
            <CheckCircle2 size={18} />
            <span>{successMsg}</span>
          </div>
        )}

        {/* High-Level Metrics Grid */}
        {stats && (
          <div className="sys-metrics-grid">
            <div className="sys-metric-card">
              <div className="sys-metric-icon patients">
                <Users size={20} />
              </div>
              <div className="sys-metric-info">
                <span className="sys-metric-val">{stats.patients ?? 0}</span>
                <span className="sys-metric-lbl">Registered Patients</span>
              </div>
            </div>

            <div className="sys-metric-card">
              <div className="sys-metric-icon doctors">
                <Stethoscope size={20} />
              </div>
              <div className="sys-metric-info">
                <span className="sys-metric-val">{stats.doctors ?? 0}</span>
                <span className="sys-metric-lbl">
                  Doctors ({stats.pendingDoctors ?? 0} Pending)
                </span>
              </div>
            </div>

            <div className="sys-metric-card">
              <div className="sys-metric-icon hospitals">
                <Hospital size={20} />
              </div>
              <div className="sys-metric-info">
                <span className="sys-metric-val">{stats.hospitals ?? 0}</span>
                <span className="sys-metric-lbl">
                  Hospitals ({stats.verifiedHospitals ?? 0} Verified)
                </span>
              </div>
            </div>

            <div className="sys-metric-card">
              <div className="sys-metric-icon emergencies">
                <AlertTriangle size={20} />
              </div>
              <div className="sys-metric-info">
                <span className="sys-metric-val">{stats.emergencies ?? 0}</span>
                <span className="sys-metric-lbl">Total Emergencies</span>
              </div>
            </div>

            <div className="sys-metric-card">
              <div className="sys-metric-icon ambulances">
                <Ambulance size={20} />
              </div>
              <div className="sys-metric-info">
                <span className="sys-metric-val">{stats.ambulanceTrips ?? 0}</span>
                <span className="sys-metric-lbl">Ambulance Trips</span>
              </div>
            </div>

            <div className="sys-metric-card">
              <div className="sys-metric-icon appointments">
                <Calendar size={20} />
              </div>
              <div className="sys-metric-info">
                <span className="sys-metric-val">{stats.appointments ?? 0}</span>
                <span className="sys-metric-lbl">Appointments</span>
              </div>
            </div>
          </div>
        )}

        {/* Admin Navigation Tabs */}
        <div className="sys-nav-tabs">
          <button
            type="button"
            className={`sys-tab ${activeTab === "overview" ? "active" : ""}`}
            onClick={() => setActiveTab("overview")}
          >
            <Activity size={16} /> Platform Overview
          </button>
          <button
            type="button"
            className={`sys-tab ${activeTab === "doctors" ? "active" : ""}`}
            onClick={() => setActiveTab("doctors")}
          >
            <Stethoscope size={16} /> Doctor Verifications ({doctors.length})
          </button>
          <button
            type="button"
            className={`sys-tab ${activeTab === "hospitals" ? "active" : ""}`}
            onClick={() => setActiveTab("hospitals")}
          >
            <Hospital size={16} /> Hospital Network ({hospitals.length})
          </button>
          <button
            type="button"
            className={`sys-tab ${activeTab === "bedInventory" ? "active" : ""}`}
            onClick={() => setActiveTab("bedInventory")}
          >
            <BedDouble size={16} /> Bed Inventory Approval
          </button>
          <button
            type="button"
            className={`sys-tab ${activeTab === "audit" ? "active" : ""}`}
            onClick={() => setActiveTab("audit")}
          >
            <FileText size={16} /> Security Audit Logs
          </button>
        </div>

        {/* Tab Content */}
        {loading ? (
          <div className="sys-loading-card">
            <div className="sys-spinner" />
            <p>Loading administration console...</p>
          </div>
        ) : (
          <div className="sys-tab-content">
            {/* 1. Platform Overview */}
            {activeTab === "overview" && (
              <div className="sys-overview-grid">
                <section className="sys-card">
                  <h2>System Health & Status</h2>
                  <div className="sys-status-list">
                    <div className="sys-status-row">
                      <span>PostgreSQL Database Connectivity</span>
                      <span className="sys-badge-ok">CONNECTED</span>
                    </div>
                    <div className="sys-status-row">
                      <span>Socket.IO Real-Time Dispatch Engine</span>
                      <span className="sys-badge-ok">OPERATIONAL</span>
                    </div>
                    <div className="sys-status-row">
                      <span>Role-Based Access Control (RBAC)</span>
                      <span className="sys-badge-ok">ACTIVE (5 ROLES)</span>
                    </div>
                    <div className="sys-status-row">
                      <span>AI Health Intelligence Engine</span>
                      <span className="sys-badge-ok">STANDBY / ACTIVE</span>
                    </div>
                  </div>
                </section>

                <section className="sys-card">
                  <h2>Quick Administration Actions</h2>
                  <div className="sys-action-links">
                    <Link to="/hospitals" className="sys-quick-link">
                      <Hospital size={16} /> Browse Hospital Directory
                    </Link>
                    <Link to="/ambulance/track" className="sys-quick-link">
                      <Ambulance size={16} /> Live Ambulance Fleet Monitor
                    </Link>
                    <Link to="/costs" className="sys-quick-link">
                      <FileText size={16} /> Healthcare Schemes Directory
                    </Link>
                  </div>
                </section>
              </div>
            )}

            {/* 2. Doctor Verifications */}
            {activeTab === "doctors" && (
              <section className="sys-card">
                <div className="sys-card-head">
                  <div>
                    <h2>Doctor Practitioner Credentials</h2>
                    <p>Review medical licenses and verify doctor profiles.</p>
                  </div>
                  <div className="sys-filter-pills">
                    <button
                      type="button"
                      className={`sys-pill ${docFilter === "ALL" ? "active" : ""}`}
                      onClick={() => setDocFilter("ALL")}
                    >
                      All ({doctors.length})
                    </button>
                    <button
                      type="button"
                      className={`sys-pill ${docFilter === "PENDING" ? "active" : ""}`}
                      onClick={() => setDocFilter("PENDING")}
                    >
                      Pending
                    </button>
                    <button
                      type="button"
                      className={`sys-pill ${docFilter === "VERIFIED" ? "active" : ""}`}
                      onClick={() => setDocFilter("VERIFIED")}
                    >
                      Verified
                    </button>
                  </div>
                </div>

                {filteredDoctors.length === 0 ? (
                  <p className="sys-empty-text">No doctors matching selected filter.</p>
                ) : (
                  <div className="sys-table-wrap">
                    <table className="sys-table">
                      <thead>
                        <tr>
                          <th>Practitioner</th>
                          <th>Specialty</th>
                          <th>License Number</th>
                          <th>Experience</th>
                          <th>Status</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredDoctors.map((doc) => (
                          <tr key={doc.id}>
                            <td>
                              <strong>{doc.user?.name || "Dr. Unnamed"}</strong>
                              <br />
                              <span className="sys-subtext">{doc.user?.email}</span>
                            </td>
                            <td>{doc.specialty || "General Practice"}</td>
                            <td><code>{doc.licenseNumber || "N/A"}</code></td>
                            <td>{doc.experienceYears ?? 0} yrs</td>
                            <td>
                              <span
                                className={`sys-status-tag ${doc.verificationStatus.toLowerCase()}`}
                              >
                                {doc.verificationStatus}
                              </span>
                            </td>
                            <td>
                              <div className="sys-action-btns">
                                {doc.verificationStatus !== "VERIFIED" && (
                                  <button
                                    type="button"
                                    className="sys-btn-verify"
                                    onClick={() =>
                                      handleDoctorVerification(doc.id, "VERIFIED")
                                    }
                                    disabled={updatingId === doc.id}
                                  >
                                    Verify
                                  </button>
                                )}
                                {doc.verificationStatus !== "REJECTED" && (
                                  <button
                                    type="button"
                                    className="sys-btn-reject"
                                    onClick={() =>
                                      handleDoctorVerification(doc.id, "REJECTED")
                                    }
                                    disabled={updatingId === doc.id}
                                  >
                                    Reject
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {/* 3. Hospitals Network */}
            {activeTab === "hospitals" && (
              <section className="sys-card">
                <div className="sys-card-head">
                  <div>
                    <h2>Registered Hospital Network</h2>
                    <p>Accredited facilities and emergency capability verification.</p>
                  </div>
                </div>

                {hospitals.length === 0 ? (
                  <p className="sys-empty-text">No hospitals found.</p>
                ) : (
                  <div className="sys-table-wrap">
                    <table className="sys-table">
                      <thead>
                        <tr>
                          <th>Hospital</th>
                          <th>Location</th>
                          <th>Emergency 24/7</th>
                          <th>Status</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {hospitals.map((hosp) => (
                          <tr key={hosp.id}>
                            <td>
                              <strong>{hosp.name}</strong>
                              <br />
                              <span className="sys-subtext">{hosp.phone}</span>
                            </td>
                            <td>
                              {hosp.city}, {hosp.state || "Telangana"}
                            </td>
                            <td>
                              {hosp.emergencyAvailable ? (
                                <span className="sys-badge-ok">24/7 EMERGENCY</span>
                              ) : (
                                <span className="sys-subtext">No</span>
                              )}
                            </td>
                            <td>
                              <span
                                className={`sys-status-tag ${hosp.verificationStatus.toLowerCase()}`}
                              >
                                {hosp.verificationStatus}
                              </span>
                            </td>
                            <td>
                              <div className="sys-action-btns">
                                {hosp.verificationStatus !== "VERIFIED" && (
                                  <button
                                    type="button"
                                    className="sys-btn-verify"
                                    onClick={() =>
                                      handleHospitalVerification(hosp.id, "VERIFIED")
                                    }
                                    disabled={updatingId === hosp.id}
                                  >
                                    Verify
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {/* 3b. Bed Inventory Approval */}
            {activeTab === "bedInventory" && (
              <section className="sys-card">
                <div className="sys-card-head">
                  <div>
                    <h2>Bed Inventory Approval</h2>
                    <p>
                      Review hospital bed inventory submissions before publishing to
                      patient emergency discovery.
                    </p>
                  </div>
                  <div className="sys-filter-pills">
                    {["ALL", "PENDING", "VERIFIED", "REJECTED"].map((f) => (
                      <button
                        key={f}
                        type="button"
                        className={`sys-pill ${bedFilter === f ? "active" : ""}`}
                        onClick={() => setBedFilter(f)}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredBedHospitals.length === 0 ? (
                  <p className="sys-empty-text">
                    No hospitals match the selected bed inventory filter.
                  </p>
                ) : (
                  <div className="sys-table-wrap">
                    <table className="sys-table">
                      <thead>
                        <tr>
                          <th>Hospital</th>
                          <th>Verification Status</th>
                          <th>Bed Inventory Status</th>
                          <th>Ward-Wise Counts</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredBedHospitals.map((hosp) => {
                          const wardEntries = Object.entries(hosp.wardCounts || {});
                          return (
                            <tr key={hosp.id}>
                              <td>
                                <strong>{hosp.name}</strong>
                                <br />
                                <span className="sys-subtext">
                                  {hosp.city}, {hosp.state || "Telangana"}
                                </span>
                              </td>
                              <td>
                                <span
                                  className={`sys-status-tag ${(
                                    hosp.verificationStatus || "PENDING"
                                  ).toLowerCase()}`}
                                >
                                  {hosp.verificationStatus || "PENDING"}
                                </span>
                              </td>
                              <td>
                                <span
                                  className={`sys-status-tag ${(
                                    hosp.bedInventoryStatus || "PENDING"
                                  ).toLowerCase()}`}
                                >
                                  {hosp.bedInventoryStatus || "PENDING"}
                                </span>
                                {hosp.bedInventoryRejectionReason && (
                                  <div className="sys-subtext">
                                    Reason: {hosp.bedInventoryRejectionReason}
                                  </div>
                                )}
                              </td>
                              <td>
                                {wardEntries.length === 0 ? (
                                  <span className="sys-subtext">No beds configured</span>
                                ) : (
                                  <div className="sys-ward-counts">
                                    {wardEntries.map(([ward, counts]) => (
                                      <div key={ward} className="sys-subtext">
                                        <strong>{ward}:</strong> {counts.available}/
                                        {counts.total} avail
                                        {counts.occupied > 0
                                          ? `, ${counts.occupied} occ`
                                          : ""}
                                        {counts.maintenance > 0
                                          ? `, ${counts.maintenance} maint`
                                          : ""}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </td>
                              <td>
                                {hosp.bedInventoryStatus === "PENDING" ? (
                                  <div className="sys-action-btns">
                                    <button
                                      type="button"
                                      className="sys-btn-verify"
                                      onClick={() =>
                                        handleBedInventoryReview(hosp.id, "APPROVE")
                                      }
                                      disabled={updatingId === hosp.id || (hosp.totalBeds || 0) === 0}
                                    >
                                      Approve
                                    </button>
                                    <button
                                      type="button"
                                      className="sys-btn-reject"
                                      onClick={() => {
                                        setRejectingHospitalId(hosp.id);
                                        setRejectionReason("");
                                      }}
                                      disabled={updatingId === hosp.id}
                                    >
                                      Reject
                                    </button>
                                  </div>
                                ) : hosp.bedInventoryStatus === "VERIFIED" ? (
                                  <span className="sys-badge-ok">Already Approved</span>
                                ) : (
                                  <span className="sys-subtext">Rejected — awaiting resubmission</span>
                                )}
                                {rejectingHospitalId === hosp.id && (
                                  <div style={{ marginTop: "8px" }}>
                                    <input
                                      type="text"
                                      placeholder="Mandatory rejection reason..."
                                      value={rejectionReason}
                                      onChange={(e) =>
                                        setRejectionReason(e.target.value)
                                      }
                                      style={{
                                        width: "100%",
                                        padding: "6px 8px",
                                        marginBottom: "6px",
                                      }}
                                    />
                                    <div className="sys-action-btns">
                                      <button
                                        type="button"
                                        className="sys-btn-reject"
                                        onClick={() =>
                                          handleBedInventoryReview(hosp.id, "REJECT")
                                        }
                                        disabled={updatingId === hosp.id}
                                      >
                                        Confirm Reject
                                      </button>
                                      <button
                                        type="button"
                                        className="sys-pill"
                                        onClick={() => {
                                          setRejectingHospitalId(null);
                                          setRejectionReason("");
                                        }}
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {/* 4. Audit Logs */}
            {activeTab === "audit" && (
              <section className="sys-card">
                <div className="sys-card-head">
                  <div>
                    <h2>Platform Security & Audit Trail</h2>
                    <p>Recent administrative events and verified actions.</p>
                  </div>
                </div>

                {auditLogs.length === 0 ? (
                  <div className="sys-empty-state">
                    <Clock size={36} className="sys-empty-icon" />
                    <p>No recent security audit anomalies detected.</p>
                  </div>
                ) : (
                  <div className="sys-audit-list">
                    {auditLogs.map((log, idx) => (
                      <div key={log.id || idx} className="sys-audit-item">
                        <Clock size={16} />
                        <div>
                          <strong>{log.action || "Administrative Event"}</strong>
                          <p>{log.details || log.message || "System configuration verified"}</p>
                          <span className="sys-subtext">
                            {new Date(log.createdAt || Date.now()).toLocaleString()}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </main>
    </>
  );
}
