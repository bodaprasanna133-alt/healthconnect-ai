import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  User,
  Mail,
  Phone,
  Calendar,
  Heart,
  MapPin,
  Shield,
  Save,
  AlertCircle,
  CheckCircle2,
  FileText,
  CalendarDays,
  Ambulance,
  Lock,
  Camera,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import Navbar from "../../Navbar";
import { useAuth } from "../../../context/AuthContext";
import api, { resolveAssetUrl } from "../../../lib/api";
import "./PatientProfile.css";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const GENDERS = ["Male", "Female", "Other", "Prefer not to say"];

export default function PatientProfile() {
  const { user, updateUserProfile } = useAuth();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const [formData, setFormData] = useState({
    name: user?.name || "",
    phone: user?.phone || "",
    dateOfBirth: "",
    gender: "",
    bloodGroup: "",
    address: "",
    city: "",
    state: "",
    emergencyContactName: "",
    emergencyContactPhone: "",
  });

  const [patientUser, setPatientUser] = useState(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpInfo, setOtpInfo] = useState(null);

  useEffect(() => {
    fetchProfile();
  }, []);

  async function fetchProfile() {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/patients/profile");
      if (res.data?.success && res.data.patient) {
        const p = res.data.patient;
        setPatientUser(p.user || null);

        let formattedDob = "";
        if (p.dateOfBirth) {
          const d = new Date(p.dateOfBirth);
          if (!isNaN(d.getTime())) {
            formattedDob = d.toISOString().split("T")[0];
          }
        }

        setFormData({
          name: p.user?.name || user?.name || "",
          phone: p.user?.phone || user?.phone || "",
          dateOfBirth: formattedDob,
          gender: p.gender || "",
          bloodGroup: p.bloodGroup || "",
          address: p.address || "",
          city: p.city || "",
          state: p.state || "",
          emergencyContactName: p.emergencyContactName || "",
          emergencyContactPhone: p.emergencyContactPhone || "",
        });
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load patient profile. If you have an administrative or doctor role, profile fields may differ."
      );
    } finally {
      setLoading(false);
    }
  }

  function handleChange(e) {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  }

  async function handlePhotoUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(file.type)) {
      setError("Please select a JPEG, PNG, or WebP image file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Profile photograph must be 5MB or smaller.");
      return;
    }
    setPhotoPreview(URL.createObjectURL(file));
    setUploadingPhoto(true);
    setError("");
    setSuccessMsg("");
    try {
      const fd = new FormData();
      fd.append("photo", file);
      const res = await api.post("/patients/profile/photo", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      if (res.data?.success) {
        setPatientUser((prev) => (prev ? { ...prev, profilePhotoUrl: res.data.profilePhotoUrl } : prev));
        updateUserProfile?.({ profilePhotoUrl: res.data.profilePhotoUrl });
        setPhotoPreview("");
        setSuccessMsg("Profile photograph uploaded successfully.");
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to upload profile photograph.");
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleSendPhoneOtp() {
    if (!formData.phone.trim()) {
      setError("Please enter your phone number first.");
      return;
    }
    setOtpSending(true);
    setError("");
    try {
      const res = await api.post("/patients/phone/send-otp", {
        phone: formData.phone.trim(),
        purpose: "PHONE_VERIFY",
      });
      setOtpInfo(res.data);
      setSuccessMsg(res.data?.message || "OTP sent to your phone.");
    } catch (err) {
      setError(err.response?.data?.message || "Unable to send OTP.");
    } finally {
      setOtpSending(false);
    }
  }

  async function handleVerifyPhoneOtp() {
    if (!otpCode.trim()) return;
    setOtpVerifying(true);
    setError("");
    try {
      const res = await api.post("/patients/phone/verify-otp", {
        phone: formData.phone.trim(),
        otp: otpCode.trim(),
        purpose: "PHONE_VERIFY",
      });
      if (res.data?.success) {
        setPatientUser((prev) =>
          prev ? { ...prev, phone: res.data.phone, phoneVerified: true } : prev
        );
        setFormData((prev) => ({ ...prev, phone: res.data.phone }));
        setOtpCode("");
        setOtpInfo(null);
        setSuccessMsg("Phone number verified successfully.");
      }
    } catch (err) {
      setError(err.response?.data?.message || "Invalid or expired OTP.");
    } finally {
      setOtpVerifying(false);
    }
  }

  async function handleRemovePhoto() {
    setUploadingPhoto(true);
    setError("");
    setSuccessMsg("");
    try {
      const res = await api.delete("/patients/profile/photo");
      if (res.data?.success) {
        setPhotoPreview("");
        setPatientUser((prev) => (prev ? { ...prev, profilePhotoUrl: null } : prev));
        updateUserProfile?.({ profilePhotoUrl: null });
        setSuccessMsg("Profile photograph removed.");
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to remove profile photograph.");
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSuccessMsg("");

    try {
      const payload = {
        name: formData.name?.trim() || undefined,
        phone: formData.phone?.trim() || undefined,
        dateOfBirth: formData.dateOfBirth ? formData.dateOfBirth : undefined,
        gender: formData.gender || undefined,
        bloodGroup: formData.bloodGroup || undefined,
        address: formData.address || undefined,
        city: formData.city || undefined,
        state: formData.state || undefined,
        emergencyContactName: formData.emergencyContactName || undefined,
        emergencyContactPhone: formData.emergencyContactPhone || undefined,
      };

      const res = await api.patch("/patients/profile", payload);
      if (res.data?.success) {
        if (res.data.patient?.user) {
          setPatientUser(res.data.patient.user);
          updateUserProfile?.({
            name: res.data.patient.user.name,
            phone: res.data.patient.user.phone,
            profilePhotoUrl: res.data.patient.user.profilePhotoUrl,
          });
        }
        setSuccessMsg("Patient profile updated successfully.");
        setTimeout(() => setSuccessMsg(""), 5000);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Failed to save profile changes.");
    } finally {
      setSaving(false);
    }
  }

  // Calculate age if DOB exists
  let calculatedAge = null;
  if (formData.dateOfBirth) {
    const birthDate = new Date(formData.dateOfBirth);
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    if (age >= 0 && age < 130) {
      calculatedAge = age;
    }
  }

  return (
    <>
      <Navbar />

      <main className="profile-page">
        {/* Profile Header Banner */}
        <section className="profile-hero">
          <div className="profile-hero-inner">
            <div className="profile-avatar-block">
              <div className="profile-avatar" style={{ overflow: "hidden" }}>
                {photoPreview || patientUser?.profilePhotoUrl ? (
                  <img
                    src={photoPreview || resolveAssetUrl(patientUser.profilePhotoUrl)}
                    alt={patientUser?.name || "Patient"}
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  />
                ) : (
                  <User size={40} />
                )}
              </div>
              <div className="profile-hero-info">
                <div className="profile-name-row">
                  <h1>{patientUser?.name || user?.name || "Patient Profile"}</h1>
                  <span className="profile-role-badge">
                    <Shield size={14} /> {user?.role || "PATIENT"}
                  </span>
                </div>
                <div className="profile-contact-meta">
                  <span>
                    <Mail size={14} /> {patientUser?.email || user?.email || "No email on record"}
                  </span>
                  {(patientUser?.phone || user?.phone) && (
                    <span>
                      <Phone size={14} /> {patientUser?.phone || user?.phone}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {formData.bloodGroup && (
              <div className="profile-quick-badge">
                <Heart size={20} className="blood-icon" />
                <div>
                  <span className="badge-label">Blood Group</span>
                  <span className="badge-value">{formData.bloodGroup}</span>
                </div>
              </div>
            )}
          </div>
        </section>

        <div className="profile-content-container">
          {/* Status Notifications */}
          {error && (
            <div className="profile-alert error">
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="profile-alert success">
              <CheckCircle2 size={18} />
              <span>{successMsg}</span>
            </div>
          )}

          {loading ? (
            <div className="profile-loading-box">
              <div className="spinner" />
              <p>Loading medical profile...</p>
            </div>
          ) : (
            <div className="profile-layout-grid">
              {/* Form Section */}
              <div className="profile-main-card">
                <form onSubmit={handleSubmit} className="profile-form">
                  {/* Account & Contact Information */}
                  <div className="form-section">
                    <div className="section-title-row">
                      <Lock size={18} className="section-icon" />
                      <h2>Account &amp; Phone Verification</h2>
                    </div>
                    <p className="section-desc">
                      Keep your name, photograph, and verified phone number up to date for appointments and SMS OTP alerts.
                    </p>

                    <div style={{ display: "flex", alignItems: "center", gap: "14px", flexWrap: "wrap", padding: "12px", borderRadius: "10px", background: "#f8fafc", border: "1px solid #e2e8f0", marginBottom: "16px" }}>
                      <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "7px 12px", borderRadius: "8px", background: "#ffffff", border: "1px solid #cbd5e1", fontSize: "13px", fontWeight: 600, cursor: "pointer" }}>
                        <Camera size={15} />
                        <span>{uploadingPhoto ? "Uploading..." : patientUser?.profilePhotoUrl ? "Replace Photo" : "Upload Profile Photo"}</span>
                        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhotoUpload} style={{ display: "none" }} disabled={uploadingPhoto} />
                      </label>
                      {(photoPreview || patientUser?.profilePhotoUrl) && (
                        <button
                          type="button"
                          onClick={handleRemovePhoto}
                          disabled={uploadingPhoto}
                          style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "7px 12px", borderRadius: "8px", background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: "13px", fontWeight: 600, cursor: "pointer" }}
                        >
                          <Trash2 size={14} />
                          <span>Remove Photo</span>
                        </button>
                      )}
                      <span style={{ fontSize: "12px", color: "#64748b" }}>JPEG, PNG, or WebP up to 5MB</span>
                    </div>

                    <div className="form-row two-col">
                      <div className="form-group">
                        <label htmlFor="patientFullName">Full Legal Name</label>
                        <input
                          id="patientFullName"
                          name="name"
                          type="text"
                          value={formData.name}
                          onChange={handleChange}
                          required
                        />
                      </div>
                      <div className="form-group">
                        <label>Registered Email (Read-only)</label>
                        <input
                          type="email"
                          value={patientUser?.email || user?.email || ""}
                          disabled
                          className="disabled-input"
                        />
                      </div>
                    </div>

                    <div className="form-row two-col">
                      <div className="form-group">
                        <label htmlFor="patientPhone" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                          <span>Mobile Phone Number</span>
                          {patientUser?.phoneVerified ? (
                            <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "11px", fontWeight: 700, color: "#059669", background: "#ecfdf5", padding: "2px 8px", borderRadius: "999px" }}>
                              <ShieldCheck size={12} /> Verified
                            </span>
                          ) : (
                            <span style={{ fontSize: "11px", fontWeight: 700, color: "#b45309", background: "#fef3c7", padding: "2px 8px", borderRadius: "999px" }}>
                              Unverified
                            </span>
                          )}
                        </label>
                        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                          <input
                            id="patientPhone"
                            name="phone"
                            type="tel"
                            placeholder="+91 9876543210"
                            value={formData.phone}
                            onChange={handleChange}
                            style={{ flex: "1 1 160px" }}
                          />
                          {!patientUser?.phoneVerified && (
                            <button
                              type="button"
                              onClick={handleSendPhoneOtp}
                              disabled={otpSending}
                              style={{ padding: "0 14px", height: "44px", borderRadius: "10px", border: "1px solid #087f8c", background: "#f0fdfa", color: "#087f8c", fontWeight: 700, fontSize: "12.5px", cursor: "pointer" }}
                            >
                              {otpSending ? "Sending..." : otpInfo ? "Resend OTP" : "Verify via OTP"}
                            </button>
                          )}
                        </div>
                      </div>

                      {!patientUser?.phoneVerified && otpInfo && (
                        <div className="form-group">
                          <label htmlFor="patientPhoneOtp">Enter 6-Digit OTP</label>
                          <div style={{ display: "flex", gap: "8px" }}>
                            <input
                              id="patientPhoneOtp"
                              type="text"
                              inputMode="numeric"
                              maxLength={6}
                              placeholder="6-digit code"
                              value={otpCode}
                              onChange={(e) => setOtpCode(e.target.value)}
                            />
                            <button
                              type="button"
                              onClick={handleVerifyPhoneOtp}
                              disabled={otpVerifying || otpCode.trim().length < 6}
                              style={{ padding: "0 14px", height: "44px", borderRadius: "10px", border: "none", background: "#087f8c", color: "#ffffff", fontWeight: 700, fontSize: "12.5px", cursor: "pointer" }}
                            >
                              {otpVerifying ? "Verifying..." : "Verify"}
                            </button>
                          </div>
                          {otpInfo.devMode && otpInfo.devOtp && (
                            <small style={{ color: "#92400e", fontWeight: 600 }}>
                              Dev Testing OTP (SMS unconfigured): <b>{otpInfo.devOtp}</b>
                            </small>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Clinical & Demographic Information */}
                  <div className="form-section">
                    <div className="section-title-row">
                      <Heart size={18} className="section-icon" />
                      <h2>Clinical & Demographics</h2>
                    </div>

                    <div className="form-row three-col">
                      <div className="form-group">
                        <label htmlFor="dateOfBirth">
                          Date of Birth {calculatedAge !== null && `(${calculatedAge} yrs)`}
                        </label>
                        <div className="input-with-icon">
                          <Calendar size={16} />
                          <input
                            type="date"
                            id="dateOfBirth"
                            name="dateOfBirth"
                            value={formData.dateOfBirth}
                            onChange={handleChange}
                            max={new Date().toISOString().split("T")[0]}
                          />
                        </div>
                      </div>

                      <div className="form-group">
                        <label htmlFor="gender">Gender</label>
                        <select
                          id="gender"
                          name="gender"
                          value={formData.gender}
                          onChange={handleChange}
                        >
                          <option value="">Select Gender</option>
                          {GENDERS.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="form-group">
                        <label htmlFor="bloodGroup">Blood Group</label>
                        <select
                          id="bloodGroup"
                          name="bloodGroup"
                          value={formData.bloodGroup}
                          onChange={handleChange}
                        >
                          <option value="">Select Blood Group</option>
                          {BLOOD_GROUPS.map((bg) => (
                            <option key={bg} value={bg}>
                              {bg}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Residential Address */}
                  <div className="form-section">
                    <div className="section-title-row">
                      <MapPin size={18} className="section-icon" />
                      <h2>Residential Address</h2>
                    </div>

                    <div className="form-group">
                      <label htmlFor="address">Street Address & House / Flat No.</label>
                      <input
                        type="text"
                        id="address"
                        name="address"
                        placeholder="e.g. Flat 402, Green Meadows, Banjara Hills"
                        value={formData.address}
                        onChange={handleChange}
                      />
                    </div>

                    <div className="form-row two-col">
                      <div className="form-group">
                        <label htmlFor="city">City / District</label>
                        <input
                          type="text"
                          id="city"
                          name="city"
                          placeholder="e.g. Hyderabad"
                          value={formData.city}
                          onChange={handleChange}
                        />
                      </div>
                      <div className="form-group">
                        <label htmlFor="state">State</label>
                        <input
                          type="text"
                          id="state"
                          name="state"
                          placeholder="e.g. Telangana"
                          value={formData.state}
                          onChange={handleChange}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Emergency Contact */}
                  <div className="form-section">
                    <div className="section-title-row">
                      <Ambulance size={18} className="section-icon red" />
                      <h2>Emergency Contact Person</h2>
                    </div>
                    <p className="section-desc">
                      This contact is alerted during urgent hospital admissions and emergency ambulance trips.
                    </p>

                    <div className="form-row two-col">
                      <div className="form-group">
                        <label htmlFor="emergencyContactName">Contact Full Name</label>
                        <input
                          type="text"
                          id="emergencyContactName"
                          name="emergencyContactName"
                          placeholder="e.g. Priya Sharma (Spouse / Guardian)"
                          value={formData.emergencyContactName}
                          onChange={handleChange}
                        />
                      </div>
                      <div className="form-group">
                        <label htmlFor="emergencyContactPhone">Emergency Phone Number</label>
                        <input
                          type="tel"
                          id="emergencyContactPhone"
                          name="emergencyContactPhone"
                          placeholder="e.g. +91 98765 43210"
                          value={formData.emergencyContactPhone}
                          onChange={handleChange}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Action Button */}
                  <div className="form-submit-row">
                    <button type="submit" className="save-profile-btn" disabled={saving}>
                      <Save size={18} />
                      {saving ? "Saving Changes..." : "Save Profile Details"}
                    </button>
                  </div>
                </form>
              </div>

              {/* Sidebar Shortcuts & Healthcare Summary */}
              <div className="profile-sidebar">
                <div className="sidebar-card">
                  <h3>Quick Healthcare Shortcuts</h3>
                  <div className="sidebar-links-list">
                    <Link to="/medical" className="profile-shortcut-link">
                      <FileText size={18} className="icon-blue" />
                      <div>
                        <strong>Medical Records</strong>
                        <span>View reports & prescriptions</span>
                      </div>
                    </Link>
                    <Link to="/appointments" className="profile-shortcut-link">
                      <CalendarDays size={18} className="icon-teal" />
                      <div>
                        <strong>Appointments</strong>
                        <span>Manage doctor bookings</span>
                      </div>
                    </Link>
                    <Link to="/emergency" className="profile-shortcut-link">
                      <Ambulance size={18} className="icon-red" />
                      <div>
                        <strong>Emergency SOS</strong>
                        <span>Immediate emergency dispatch</span>
                      </div>
                    </Link>
                  </div>
                </div>

                <div className="sidebar-card security-note">
                  <Shield size={24} className="shield-icon" />
                  <h4>Patient Privacy Notice</h4>
                  <p>
                    Your clinical records, emergency contacts, and demographic data are encrypted in compliance
                    with national digital health privacy standards. Only verified medical providers can view your
                    emergency info.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </>
  );
}
