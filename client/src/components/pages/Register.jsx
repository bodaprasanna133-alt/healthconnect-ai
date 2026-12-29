import { useState, useEffect } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import BrandLogo from "../common/BrandLogo";
import { useAuth } from "../../context/AuthContext";
import api from "../../lib/api";
import "./Auth.css";

export default function Register() {
  const { register, user } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    role: "PATIENT",
    registrationNumber: "",
    qualification: "MBBS",
    specialization: "General Physician",
    department: "",
    experienceYears: "5",
    hospitalId: "",
    licenseNo: "",
    licenseExpiry: "",
  });
  const [hospitals, setHospitals] = useState([]);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if ((form.role === "DOCTOR" || form.role === "AMBULANCE_DRIVER") && hospitals.length === 0) {
      api
        .get("/hospitals")
        .then((res) => {
          if (res.data?.success && Array.isArray(res.data.hospitals)) {
            setHospitals(res.data.hospitals);
          }
        })
        .catch(() => {});
    }
  }, [form.role, hospitals.length]);

  if (user) {
    const dest =
      user.role === "DOCTOR"
        ? "/doctor/dashboard"
        : user.role === "AMBULANCE_DRIVER"
        ? "/ambulance/track"
        : "/dashboard";
    return <Navigate to={dest} replace />;
  }

  function updateField(event) {
    setForm((previous) => ({
      ...previous,
      [event.target.name]: event.target.value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (form.password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    if (form.role === "DOCTOR" && !form.hospitalId) {
      setError("Please select a registered hospital to request affiliation.");
      return;
    }

    setSubmitting(true);

    try {
      let result;
      if (form.role === "DOCTOR") {
        const res = await api.post("/auth/register", {
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim() || undefined,
          password: form.password,
          role: "DOCTOR",
          registrationNumber: form.registrationNumber.trim() || undefined,
          qualification: form.qualification.trim() || "MBBS",
          specialization: form.specialization.trim() || "General Physician",
          department: form.department.trim() || undefined,
          experienceYears: form.experienceYears,
          hospitalId: form.hospitalId,
        });
        result = res.data;
        if (result?.token) {
          localStorage.setItem("healthconnect_token", result.token);
          window.location.href = "/doctor/dashboard";
          return;
        }
      } else if (form.role === "AMBULANCE_DRIVER") {
        const res = await api.post("/auth/register", {
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim() || undefined,
          password: form.password,
          role: "AMBULANCE_DRIVER",
          licenseNo: form.licenseNo.trim() || undefined,
          licenseExpiry: form.licenseExpiry || undefined,
          experienceYears: form.experienceYears,
          hospitalId: form.hospitalId || undefined,
        });
        result = res.data;
        if (result?.token) {
          localStorage.setItem("healthconnect_token", result.token);
          window.location.href = "/driver/dashboard";
          return;
        }
      } else {
        result = await register(
          form.name.trim(),
          form.email.trim(),
          form.password,
          form.role
        );
      }

      if (localStorage.getItem("healthconnect_token")) {
        const dest =
          (result?.user?.role || form.role) === "DOCTOR"
            ? "/doctor/dashboard"
            : (result?.user?.role || form.role) === "AMBULANCE_DRIVER"
            ? "/ambulance/track"
            : "/dashboard";
        navigate(dest, { replace: true });
      } else {
        setError(
          result?.message ||
            "Account created successfully. Please sign in to continue."
        );
        navigate("/login");
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to create account. Please verify your details."
      );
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

        <h1>Create Your Health Account</h1>
        <p className="auth-subtitle">
          Join the Connected Care network for seamless appointments and emergency dispatch.
        </p>

        <form onSubmit={handleSubmit}>
          <label htmlFor="name">Full Legal Name</label>
          <input
            className="auth-plain-input"
            id="name"
            name="name"
            autoComplete="name"
            value={form.name}
            onChange={updateField}
            placeholder="e.g. Ramesh Kumar"
            required
            maxLength={100}
          />

          <label htmlFor="register-email">Email Address</label>
          <input
            className="auth-plain-input"
            id="register-email"
            name="email"
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={updateField}
            placeholder="you@example.com"
            required
          />

          <label htmlFor="register-password">Password</label>
          <input
            className="auth-plain-input"
            id="register-password"
            name="password"
            type="password"
            autoComplete="new-password"
            value={form.password}
            onChange={updateField}
            placeholder="At least 8 characters"
            minLength={8}
            required
          />

          <label htmlFor="role">Account Role</label>
          <select
            className="auth-plain-input"
            id="role"
            name="role"
            value={form.role}
            onChange={updateField}
          >
            <option value="PATIENT">Patient (Standard Healthcare)</option>
            <option value="DOCTOR">Doctor / Medical Specialist</option>
            <option value="HOSPITAL_ADMIN">Hospital Administrator</option>
            <option value="AMBULANCE_DRIVER">Ambulance Fleet Driver</option>
          </select>

          {form.role === "DOCTOR" && (
            <>
              <label htmlFor="phone">Phone Number</label>
              <input
                className="auth-plain-input"
                id="phone"
                name="phone"
                type="tel"
                placeholder="+91 98765 43210"
                value={form.phone}
                onChange={updateField}
                required
              />

              <label htmlFor="registrationNumber">Medical Registration Number</label>
              <input
                className="auth-plain-input"
                id="registrationNumber"
                name="registrationNumber"
                type="text"
                placeholder="e.g. MCI-123456"
                value={form.registrationNumber}
                onChange={updateField}
                required
              />

              <label htmlFor="qualification">Medical Qualification</label>
              <input
                className="auth-plain-input"
                id="qualification"
                name="qualification"
                type="text"
                placeholder="e.g. MBBS, MD"
                value={form.qualification}
                onChange={updateField}
                required
              />

              <label htmlFor="specialization">Specialization</label>
              <input
                className="auth-plain-input"
                id="specialization"
                name="specialization"
                type="text"
                placeholder="e.g. Cardiology"
                value={form.specialization}
                onChange={updateField}
                required
              />

              <label htmlFor="department">Department (Optional)</label>
              <input
                className="auth-plain-input"
                id="department"
                name="department"
                type="text"
                placeholder="e.g. Emergency Medicine"
                value={form.department}
                onChange={updateField}
              />

              <label htmlFor="experienceYears">Years of Experience</label>
              <input
                className="auth-plain-input"
                id="experienceYears"
                name="experienceYears"
                type="number"
                min="0"
                max="70"
                value={form.experienceYears}
                onChange={updateField}
                required
              />

              <label htmlFor="hospitalId">Select Registered Hospital</label>
              <select
                className="auth-plain-input"
                id="hospitalId"
                name="hospitalId"
                value={form.hospitalId}
                onChange={updateField}
                required
              >
                <option value="">Select a Hospital (Required)</option>
                {hospitals.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name} — {h.city || h.address || "Verified Hospital"}
                  </option>
                ))}
              </select>
            </>
          )}

          {form.role === "AMBULANCE_DRIVER" && (
            <>
              <label htmlFor="phone">Phone Number</label>
              <input
                className="auth-plain-input"
                id="phone"
                name="phone"
                type="tel"
                placeholder="+91 98765 43210"
                value={form.phone}
                onChange={updateField}
                required
              />

              <label htmlFor="licenseNo">Driving Licence Number</label>
              <input
                className="auth-plain-input"
                id="licenseNo"
                name="licenseNo"
                type="text"
                placeholder="e.g. TS0920200012345"
                value={form.licenseNo}
                onChange={updateField}
                required
              />

              <label htmlFor="licenseExpiry">Licence Expiry Date</label>
              <input
                className="auth-plain-input"
                id="licenseExpiry"
                name="licenseExpiry"
                type="date"
                value={form.licenseExpiry}
                onChange={updateField}
              />

              <label htmlFor="experienceYears">Ambulance Driving Experience (Years)</label>
              <input
                className="auth-plain-input"
                id="experienceYears"
                name="experienceYears"
                type="number"
                min="0"
                max="50"
                value={form.experienceYears}
                onChange={updateField}
              />

              <label htmlFor="hospitalId">Preferred / Affiliated Hospital</label>
              <select
                className="auth-plain-input"
                id="hospitalId"
                name="hospitalId"
                value={form.hospitalId}
                onChange={updateField}
              >
                <option value="">Select a Hospital (Optional)</option>
                {hospitals.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name} — {h.city || h.address || "Verified Hospital"}
                  </option>
                ))}
              </select>
            </>
          )}

          {error && <p className="auth-error" role="alert">{error}</p>}

          <button className="auth-submit" disabled={submitting}>
            {submitting ? "Creating account..." : "Join HealthConnect AI"}
          </button>
        </form>

        <p className="auth-footer">
          Already registered? <Link to="/login">Sign in</Link>
        </p>

        <p className="auth-note">
          Doctor, hospital, and ambulance driver accounts undergo verification before full clinical tools are unlocked.
        </p>
      </section>
    </main>
  );
}
