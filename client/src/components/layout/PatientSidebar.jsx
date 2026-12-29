import { useState } from "react";
import { NavLink, useNavigate, Link } from "react-router-dom";
import {
  LayoutDashboard,
  Stethoscope,
  Hospital,
  CalendarDays,
  Ambulance,
  FileText,
  Activity,
  Pill,
  Home,
  User,
  LogOut,
  PhoneCall,
  ChevronRight,
  Menu,
  X,
  AlertTriangle,
  Shield,
  Navigation,
} from "lucide-react";
import BrandLogo from "../common/BrandLogo";
import { useAuth } from "../../context/AuthContext";
import { resolveAssetUrl } from "../../lib/api";
import "./PatientSidebar.css";

export default function PatientSidebar() {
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
        <Link to="/dashboard" className="mobile-brand">
          <BrandLogo size="small" />
        </Link>
        <div className="mobile-topbar-actions">
          <Link to="/emergency" className="mobile-sos-pill">
            <AlertTriangle size={14} />
            <span>Emergency SOS</span>
          </Link>
          <button
            type="button"
            className="mobile-toggle-btn"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {/* Sidebar Overlay on Mobile */}
      {mobileOpen && (
        <div
          className="hc-sidebar-backdrop"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Vertical Sidebar */}
      <aside className={`hc-patient-sidebar ${mobileOpen ? "open" : ""}`}>
        <div className="sidebar-brand-zone">
          <Link to="/dashboard" onClick={() => setMobileOpen(false)}>
            <BrandLogo size="default" showTagline={true} />
          </Link>
        </div>

        <nav className="sidebar-nav-list">
          <div className="nav-section-label">MAIN CARE</div>
          <NavLink
            to="/dashboard"
            className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}
            onClick={() => setMobileOpen(false)}
          >
            <LayoutDashboard size={18} />
            <span>Dashboard</span>
          </NavLink>

          <NavLink
            to="/doctors"
            className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}
            onClick={() => setMobileOpen(false)}
          >
            <Stethoscope size={18} />
            <span>Doctors</span>
          </NavLink>

          <NavLink
            to="/hospitals"
            className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}
            onClick={() => setMobileOpen(false)}
          >
            <Hospital size={18} />
            <span>Hospitals</span>
          </NavLink>

          <NavLink
            to="/appointments"
            className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}
            onClick={() => setMobileOpen(false)}
          >
            <CalendarDays size={18} />
            <span>Appointments</span>
          </NavLink>

          <div className="nav-section-label">CLINICAL & TOOLS</div>
          <NavLink
            to="/health-ai"
            className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}
            onClick={() => setMobileOpen(false)}
          >
            <Activity size={18} />
            <span>AI Health Assistant</span>
          </NavLink>

          <NavLink
            to="/medical"
            className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}
            onClick={() => setMobileOpen(false)}
          >
            <FileText size={18} />
            <span>Medical Records</span>
          </NavLink>

          <NavLink
            to="/costs"
            className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}
            onClick={() => setMobileOpen(false)}
          >
            <Pill size={18} />
            <span>Medicine Costs</span>
          </NavLink>

          <NavLink
            to="/home-visits"
            className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}
            onClick={() => setMobileOpen(false)}
          >
            <Home size={18} />
            <span>Doctor Home Visits</span>
          </NavLink>

          <div className="nav-section-label">EMERGENCY</div>
          <NavLink
            to="/emergency"
            className={({ isActive }) => `sidebar-link emergency ${isActive ? "active" : ""}`}
            onClick={() => setMobileOpen(false)}
          >
            <span className="hc-pulse-indicator emergency" />
            <Ambulance size={18} />
            <span>Emergency SOS</span>
          </NavLink>

          <NavLink
            to="/ambulance"
            className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}
            onClick={() => setMobileOpen(false)}
          >
            <Ambulance size={18} />
            <span>Book Ambulance</span>
          </NavLink>

          <NavLink
            to="/ambulance/track"
            className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}
            onClick={() => setMobileOpen(false)}
          >
            <Navigation size={18} />
            <span>Track Ambulance</span>
          </NavLink>
        </nav>

        {/* Emergency Quick Dial Widget in Sidebar */}
        <div className="sidebar-emergency-card">
          <div className="sec-header">
            <PhoneCall size={14} className="icon-red" />
            <span>National Helpline</span>
          </div>
          <a href="tel:112" className="sec-call-btn">
            Dial 112 Directly
          </a>
        </div>

        {/* User Profile Area */}
        <div className="sidebar-user-footer">
          <Link
            to="/profile"
            className="sidebar-user-card"
            onClick={() => setMobileOpen(false)}
          >
            <div className="user-avatar-circle" style={{ overflow: "hidden" }}>
              {user?.profilePhotoUrl ? (
                <img
                  src={resolveAssetUrl(user.profilePhotoUrl)}
                  alt={user?.name || "Patient"}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              ) : (
                <User size={18} />
              )}
            </div>
            <div className="user-details">
              <span className="user-name">{user?.name || "Patient"}</span>
              <span className="user-role">
                <Shield size={11} /> {user?.role || "PATIENT"}
              </span>
            </div>
            <ChevronRight size={16} className="user-arrow" />
          </Link>

          <button type="button" className="sidebar-logout-btn" onClick={handleLogout}>
            <LogOut size={16} />
            <span>Logout</span>
          </button>
        </div>
      </aside>
    </>
  );
}
