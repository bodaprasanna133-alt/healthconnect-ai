
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Search,
  Stethoscope,
  CalendarDays,
  ArrowLeft,
  RefreshCw,
  ChevronRight,
} from "lucide-react";
import api, { resolveAssetUrl } from "../../../lib/api";
import Navbar from "../../Navbar";
import "./DoctorDirectory.css";

export default function DoctorDirectory() {
  const navigate = useNavigate();
  const [doctors, setDoctors] = useState([]);
  const [search, setSearch] = useState("");
  const [specialization, setSpecialization] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadDoctors() {
    setLoading(true);
    setError("");

    try {
      const response = await api.get("/doctors");
      const data = response.data.doctors || response.data;
      setDoctors(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load doctors. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDoctors();
  }, []);

  const specializations = [
    ...new Set(
      doctors
        .map((doctor) => doctor.specialization)
        .filter(Boolean)
    ),
  ].sort();

  const filteredDoctors = doctors.filter((doctor) => {
    const name = doctor.user?.name || doctor.name || "";
    const text = `${name} ${doctor.specialization || ""} ${
      doctor.qualification || ""
    }`.toLowerCase();

    return (
      text.includes(search.toLowerCase().trim()) &&
      (!specialization || doctor.specialization === specialization)
    );
  });

  return (
    <>
      <Navbar />

      <main className="doctor-directory">
        <Link to="/dashboard" className="doctor-back">
          <ArrowLeft size={16} /> Back to dashboard
        </Link>

        <header className="doctor-page-heading">
          <span className="doctor-eyebrow">
            <Stethoscope size={16} /> VERIFIED HEALTHCARE PROFESSIONALS
          </span>
          <h1>Find your doctor</h1>
          <p>Search by doctor name, qualification, or specialization.</p>
        </header>

        <section className="doctor-search-panel">
          <div className="doctor-search-input">
            <Search size={19} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search doctors or specializations..."
              aria-label="Search doctors"
            />
          </div>

          <select
            value={specialization}
            onChange={(event) => setSpecialization(event.target.value)}
            aria-label="Filter by specialization"
          >
            <option value="">All specializations</option>
            {specializations.map((item) => (
              <option value={item} key={item}>{item}</option>
            ))}
          </select>

          <button
            type="button"
            className="doctor-refresh"
            onClick={loadDoctors}
            title="Refresh doctors"
          >
            <RefreshCw size={17} />
          </button>
        </section>

        <div className="doctor-results-heading">
          <h2>Available doctors</h2>
          {!loading && <span>{filteredDoctors.length} found</span>}
        </div>

        {loading && <p className="doctor-state">Loading verified doctors...</p>}

        {!loading && error && (
          <div className="doctor-error" role="alert">
            <p>{error}</p>
            <button type="button" onClick={loadDoctors}>Try again</button>
          </div>
        )}

        {!loading && !error && filteredDoctors.length === 0 && (
          <div className="doctor-empty">
            <Stethoscope size={32} />
            <h3>No doctors found</h3>
            <p>Try another name or specialization, or check back later.</p>
          </div>
        )}

        {!loading && !error && filteredDoctors.length > 0 && (
          <section className="doctor-grid">
            {filteredDoctors.map((doctor) => {
              const profilePath = `/doctors/${encodeURIComponent(doctor.id)}`;
              return (
                <article
                  className="doctor-card doctor-card-clickable"
                  key={doctor.id}
                  onClick={(event) => {
                    if (event.target.closest("a, button")) return;
                    navigate(profilePath);
                  }}
                >
                  <div className="doctor-card-top">
                    <div className="doctor-avatar" style={{ overflow: "hidden" }}>
                      {doctor.profilePhotoUrl || doctor.user?.profilePhotoUrl ? (
                        <img
                          src={resolveAssetUrl(doctor.profilePhotoUrl || doctor.user?.profilePhotoUrl)}
                          alt={doctor.user?.name || doctor.name || "Doctor"}
                          style={{ width: "100%", height: "100%", objectFit: "cover" }}
                        />
                      ) : (
                        <Stethoscope size={25} />
                      )}
                    </div>
                    <span className="doctor-verified">
                      {doctor.verificationStatus === "VERIFIED"
                        ? "Verified"
                        : doctor.verificationStatus || "Pending"}
                    </span>
                  </div>

                  <h3>
                    <Link to={profilePath} className="doctor-name-link">
                      {doctor.user?.name || doctor.name || "Doctor"}
                    </Link>
                  </h3>
                  <p className="doctor-specialty">
                    {doctor.specialization}
                  </p>
                  <p className="doctor-qualification">
                    {doctor.qualification || "Qualification not listed"}
                  </p>

                  <div className="doctor-details">
                    <span>
                      Experience: {doctor.experienceYears ?? "Not available"}
                      {doctor.experienceYears != null ? " years" : ""}
                    </span>
                    <span>
                      Consultation fee:{" "}
                      {doctor.consultationFee != null
                        ? `₹${Number(doctor.consultationFee).toLocaleString("en-IN")}`
                        : "Not available"}
                    </span>
                  </div>

                  {doctor.bio && <p className="doctor-bio">{doctor.bio}</p>}

                  <div className="doctor-card-actions">
                    <Link className="doctor-profile-button" to={profilePath}>
                      <span>View profile</span>
                      <ChevronRight size={16} />
                    </Link>
                    <Link
                      className="doctor-book-button"
                      to={`/appointments/new?doctorId=${encodeURIComponent(doctor.id)}`}
                    >
                      <CalendarDays size={17} /> Book appointment
                    </Link>
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </main>
    </>
  );
}
