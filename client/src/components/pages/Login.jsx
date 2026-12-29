import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Building2, CheckCircle2, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import BrandLogo from "../common/BrandLogo";
import { useAuth } from "../../context/AuthContext";
import "./Auth.css";

export default function Login() {
  const { login, user, selectActiveHospital } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [pendingDoctorAffiliations, setPendingDoctorAffiliations] = useState([]);
  const [selectedHospitalId, setSelectedHospitalId] = useState("");

  if (user && pendingDoctorAffiliations.length === 0) {
    const dest =
      user.role === "DOCTOR"
        ? "/doctor/dashboard"
        : user.role === "AMBULANCE_DRIVER"
        ? "/ambulance/track"
        : "/dashboard";
    return <Navigate to={dest} replace />;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const loggedUser = await login(email.trim(), password);
      if (loggedUser?.role === "DOCTOR") {
        if (loggedUser.requiresHospitalSelection && Array.isArray(loggedUser.affiliations) && loggedUser.affiliations.length > 1) {
          setPendingDoctorAffiliations(loggedUser.affiliations);
          setSelectedHospitalId(
            loggedUser.activeHospital?.id || loggedUser.affiliations[0]?.hospitalId || ""
          );
          return;
        }
        navigate("/doctor/dashboard", { replace: true });
      } else if (loggedUser?.role === "AMBULANCE_DRIVER") {
        navigate("/ambulance/track", { replace: true });
      } else {
        navigate("/dashboard", { replace: true });
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to sign in. Please verify your credentials."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmHospital(event) {
    event.preventDefault();
    if (!selectedHospitalId) {
      setError("Please select your active hospital affiliation.");
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      await selectActiveHospital(selectedHospitalId);
      setPendingDoctorAffiliations([]);
      navigate("/doctor/dashboard", { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || "Unable to verify hospital affiliation.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="auth-brand-center">
          <Link to="/" className="auth-brand-link">
            <BrandLogo size="default" showTagline={true} />
          </Link>
        </div>

        <h1>Sign In to Connected Care</h1>
        <p className="auth-subtitle">
          Access your unified patient dashboard, medical records, and doctor appointments.
        </p>

        {pendingDoctorAffiliations.length > 1 ? (
          <form onSubmit={handleConfirmHospital}>
            <div style={{ marginBottom: "8px", padding: "12px", borderRadius: "10px", background: "#f0fdfa", border: "1px solid #bae6fd", fontSize: "13px", color: "#0f172a" }}>
              <strong style={{ display: "flex", alignItems: "center", gap: "6px", color: "#087f8c", marginBottom: "4px" }}>
                <ShieldCheck size={16} /> Multiple Verified Hospital Affiliations
              </strong>
              <span>Select the hospital facility for this clinical session:</span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {pendingDoctorAffiliations.map((aff) => {
                const hosp = aff.hospital;
                const isSelected = selectedHospitalId === aff.hospitalId;
                return (
                  <label
                    key={aff.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      padding: "11px 12px",
                      borderRadius: "10px",
                      border: isSelected ? "2px solid #087f8c" : "1px solid #cbd5e1",
                      background: isSelected ? "#f0fdfa" : "#ffffff",
                      cursor: "pointer",
                      marginBottom: 0,
                    }}
                  >
                    <input
                      type="radio"
                      name="hospitalId"
                      value={aff.hospitalId}
                      checked={isSelected}
                      onChange={() => setSelectedHospitalId(aff.hospitalId)}
                    />
                    <Building2 size={17} style={{ color: "#087f8c", flexShrink: 0 }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: "13.5px", color: "#0f172a" }}>
                        {hosp?.name}
                      </div>
                      <div style={{ fontSize: "12px", color: "#64748b" }}>
                        {hosp?.city || "Verified Facility"} &bull; {aff.department || "Clinical Practice"}
                      </div>
                    </div>
                    {isSelected && <CheckCircle2 size={16} style={{ color: "#087f8c", flexShrink: 0 }} />}
                  </label>
                );
              })}
            </div>

            {error && <p className="auth-error" role="alert">{error}</p>}

            <button className="auth-submit" disabled={submitting}>
              {submitting ? "Verifying Affiliation..." : "Continue to Doctor Portal"}
            </button>
          </form>
        ) : (
        <form onSubmit={handleSubmit}>
          <label htmlFor="email">Email address</label>
          <div className="auth-input">
            <Mail size={18} className="auth-field-icon" />
            <input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <label htmlFor="password">Password</label>
          <div className="auth-input">
            <LockKeyhole size={18} className="auth-field-icon" />
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          {error && <p className="auth-error" role="alert">{error}</p>}

          <button className="auth-submit" disabled={submitting}>
            {submitting ? "Authenticating..." : "Sign in to Dashboard"}
          </button>
        </form>
        )}

        <p className="auth-footer">
          New to HealthConnect AI? <Link to="/register">Create an account</Link>
        </p>
      </section>
    </main>
  );
}
