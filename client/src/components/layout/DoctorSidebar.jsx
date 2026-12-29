import { useState } from "react";
import { NavLink, useNavigate, Link } from "react-router-dom";
import {
  LayoutDashboard,
  CalendarDays,
  Calendar,
  Home,
  UserCheck,
  Hospital,
  Pill,
  LogOut,
  Menu,
  X,
  Stethoscope,
  Clock,
  ShieldCheck,
} from "lucide-react";
import BrandLogo from "../common/BrandLogo";
import { useAuth } from "../../context/AuthContext";
import { resolveAssetUrl } from "../../lib/api";
import "./DoctorSidebar.css";

export default function DoctorSidebar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  function handleLogout() {
    logout();
    setMobileOpen(false);
    navigate("/login", { replace: true });
  }

  return (
    <>
      {/* Mobile Top Bar */}
      <div className="hc-mobile-topbar">
        <Link to="/doctor/dashboard" className="mobile-brand">
          <BrandLogo size="small" />
        </Link>
        <button
          type="button"
          className="mobile-toggle-btn"
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label={mobileOpen ? "Close doctor navigation" : "Open doctor navigation"}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      {/* Sidebar Backdrop on Mobile */}
      {mobileOpen && (
        <div
          className="hc-sidebar-backdrop"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Vertical Doctor Sidebar */}
      <aside className={`hc-doctor-sidebar ${mobileOpen ? "open" : ""}`}>
        <div className="sidebar-brand-zone">
          <Link to="/doctor/dashboard" onClick={() => setMobileOpen(false)}>
            <BrandLogo size="default" showTagline={true} />
          </Link>
          <div className="doctor-portal-pill">
            <Stethoscope size={14} />
            <span>Doctor Portal</span>
          </div>
        </div>

        <nav className="sidebar-nav-list" aria-label="Doctor Portal Navigation">
          <div className="nav-section-label">CLINICAL PRACTICE</div>
          <NavLink
            to="/doctor/dashboard"
            end
            className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}
            onClick={() => setMobileOpen(false)}
          >
            <LayoutDashboard size={18} />
            <span>Overview</span>
          </NavLink>

          <NavLink
            to="/doctor/appointments"
            className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}
            onClick={() => setMobileOpen(false)}
          >
            <CalendarDays size={18} />
            <span>Patient Appointments</span>
          </NavLink>

          <NavLink
            to="/doctor/home-visits"
            className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}
            onClick={() => setMobileOpen(false)}
          >
            <Home size={18} />
            <span>Home Consultations</span>
          </NavLink>

          <NavLink
            to="/doctor/calendar"
            className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}
            onClick={() => setMobileOpen(false)}
          >
            <Calendar size={18} />
            <span>My Schedule</span>
          </NavLink>

          <div className="nav-section-label">PROFILE &amp; NETWORK</div>
          <NavLink
            to="/doctor/profile"
            className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}
            onClick={() => setMobileOpen(false)}
          >
            <UserCheck size={18} />
            <span>My Professional Profile</span>
          </NavLink>

          <NavLink
            to="/hospitals"
            className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}
            onClick={() => setMobileOpen(false)}
          >
            <Hospital size={18} />
            <span>My Hospitals</span>
          </NavLink>

          <NavLink
            to="/treatments"
            className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}
            onClick={() => setMobileOpen(false)}
          >
            <Pill size={18} />
            <span>Treatment Costs</span>
          </NavLink>

          <NavLink
            to="/schemes"
            className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}
            onClick={() => setMobileOpen(false)}
          >
            <ShieldCheck size={18} />
            <span>Government Health Schemes</span>
          </NavLink>
        </nav>

        {/* Doctor Identity & Logout */}
        <div className="sidebar-footer">
          <div className="sidebar-profile-card doctor-card-accent">
            <div className="sidebar-user-avatar doctor-avatar-accent" style={{ overflow: "hidden" }}>
              {user?.profilePhotoUrl ? (
                <img
                  src={resolveAssetUrl(user.profilePhotoUrl)}
                  alt={user?.name || "Doctor"}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              ) : (
                <Stethoscope size={18} />
              )}
            </div>
            <div className="sidebar-user-info">
              <span className="sidebar-user-name">{user?.name || "Doctor"}</span>
              <span className="sidebar-role-badge doctor-badge">
                <ShieldCheck size={11} /> Verified Doctor
              </span>
            </div>
          </div>

          <button
            type="button"
            className="sidebar-logout-btn"
            onClick={handleLogout}
            title="Sign out of Doctor Portal"
          >
            <LogOut size={16} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>
    </>
  );
}
