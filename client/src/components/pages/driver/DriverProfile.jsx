import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { User, Mail, Phone, Ambulance, Shield, Save, ArrowLeft, CheckCircle2, AlertCircle } from "lucide-react";
import Navbar from "../../Navbar";
import { useAuth } from "../../../context/AuthContext";
import api from "../../../lib/api";

export default function DriverProfile() {
  const { user, updateUserProfile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [driver, setDriver] = useState(null);
  const [assignedAmbulance, setAssignedAmbulance] = useState(null);
  const [form, setForm] = useState({
    name: user?.name || "",
    phone: user?.phone || "",
  });

  useEffect(() => {
    loadProfile();
  }, []);

  async function loadProfile() {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/ambulances/driver/profile");
      if (res.data?.success && res.data.driver) {
        setDriver(res.data.driver);
        setAssignedAmbulance(res.data.assignedAmbulance || null);
        setForm({
          name: res.data.driver.name || "",
          phone: res.data.driver.phone || "",
        });
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load driver profile.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const res = await api.patch("/ambulances/driver/profile", {
        name: form.name.trim(),
        phone: form.phone.trim(),
      });
      if (res.data?.success && res.data.driver) {
        setDriver(res.data.driver);
        updateUserProfile?.({
          name: res.data.driver.name,
          phone: res.data.driver.phone,
        });
        setSuccess("Driver profile updated successfully.");
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to update driver profile.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Navbar />
      <main style={{ maxWidth: "820px", margin: "24px auto", padding: "0 16px 48px" }}>
        <div style={{ marginBottom: "16px" }}>
          <Link
            to="/driver/dashboard"
            style={{ display: "inline-flex", alignItems: "center", gap: "6px", color: "#07858D", fontWeight: 600, textDecoration: "none", fontSize: "14px" }}
          >
            <ArrowLeft size={16} /> Back to Driver Console
          </Link>
        </div>

        <section style={{ background: "#0f172a", color: "#ffffff", borderRadius: "16px", padding: "24px", marginBottom: "20px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "16px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <div style={{ width: "56px", height: "56px", borderRadius: "14px", background: "#07858D", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <User size={28} color="#ffffff" />
            </div>
            <div>
              <h1 style={{ margin: 0, fontSize: "22px", fontWeight: 700 }}>{driver?.name || user?.name || "Ambulance Driver"}</h1>
              <div style={{ display: "flex", alignItems: "center", gap: "12px", marginTop: "4px", fontSize: "13px", color: "#cbd5e1", flexWrap: "wrap" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                  <Shield size={13} /> AMBULANCE DRIVER
                </span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                  <Mail size={13} /> {driver?.email || user?.email}
                </span>
              </div>
            </div>
          </div>
          {assignedAmbulance && (
            <div style={{ background: "rgba(255,255,255,0.08)", padding: "10px 14px", borderRadius: "10px", fontSize: "13px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "6px", fontWeight: 700 }}>
                <Ambulance size={15} /> {assignedAmbulance.vehicleNo}
              </div>
              <div style={{ color: "#cbd5e1", fontSize: "12px", marginTop: "2px" }}>
                {assignedAmbulance.vehicleType} {assignedAmbulance.hospital?.name ? `• ${assignedAmbulance.hospital.name}` : ""}
              </div>
            </div>
          )}
        </section>

        {error && (
          <div style={{ display: "flex", alignItems: "center", gap: "8px", padding: "12px 14px", borderRadius: "10px", background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", marginBottom: "16px", fontSize: "14px" }}>
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div style={{ display: "flex", alignItems: "center", gap: "8px", padding: "12px 14px", borderRadius: "10px", background: "#ecfdf5", border: "1px solid #a7f3d0", color: "#047857", marginBottom: "16px", fontSize: "14px" }}>
            <CheckCircle2 size={18} />
            <span>{success}</span>
          </div>
        )}

        <section style={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "16px", padding: "24px" }}>
          <h2 style={{ margin: "0 0 16px", fontSize: "18px", color: "#0f172a" }}>Driver Account Details</h2>
          {loading ? (
            <p style={{ color: "#64748b", fontSize: "14px" }}>Loading driver profile...</p>
          ) : (
            <form onSubmit={handleSubmit} style={{ display: "grid", gap: "16px" }}>
              <div>
                <label htmlFor="driverName" style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                  Full Name
                </label>
                <input
                  id="driverName"
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  required
                  style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "14px", boxSizing: "border-box" }}
                />
              </div>

              <div>
                <label htmlFor="driverEmail" style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                  Registered Email (Read-only)
                </label>
                <input
                  id="driverEmail"
                  type="email"
                  value={driver?.email || user?.email || ""}
                  disabled
                  style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: "1px solid #e2e8f0", background: "#f8fafc", color: "#64748b", fontSize: "14px", boxSizing: "border-box" }}
                />
              </div>

              <div>
                <label htmlFor="driverPhone" style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                  <Phone size={13} style={{ verticalAlign: "middle", marginRight: "4px" }} />
                  Contact Phone Number
                </label>
                <input
                  id="driverPhone"
                  type="tel"
                  placeholder="e.g. +919876543210"
                  value={form.phone}
                  onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                  style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "14px", boxSizing: "border-box" }}
                />
              </div>

              <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "8px" }}>
                <button
                  type="submit"
                  disabled={saving}
                  style={{ display: "inline-flex", alignItems: "center", gap: "8px", padding: "10px 18px", borderRadius: "8px", border: "none", background: "#07858D", color: "#ffffff", fontWeight: 600, fontSize: "14px", cursor: "pointer" }}
                >
                  <Save size={16} />
                  <span>{saving ? "Saving..." : "Save Profile"}</span>
                </button>
              </div>
            </form>
          )}
        </section>
      </main>
    </>
  );
}
