import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Menu,
  X,
  ChevronDown,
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
  AlertTriangle,
  ShieldCheck,
} from "lucide-react";
import BrandLogo from "./common/BrandLogo";
import { useAuth } from "../context/AuthContext";
import "./Navbar.css";

export default function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpenPath, setMenuOpenPath] = useState(null);
  const [moreOpenPath, setMoreOpenPath] = useState(null);
  const moreRef = useRef(null);

  const menuOpen = menuOpenPath === location.pathname;
  const moreOpen = moreOpenPath === location.pathname;

  function setMenuOpen(val) {
    setMenuOpenPath((prev) => {
      const next = typeof val === "function" ? val(prev === location.pathname) : val;
      return next ? location.pathname : null;
    });
  }

  function setMoreOpen(val) {
    setMoreOpenPath((prev) => {
      const next = typeof val === "function" ? val(prev === location.pathname) : val;
      return next ? location.pathname : null;
    });
  }

  const isSecondaryRouteActive =
    location.pathname.startsWith("/costs") ||
    location.pathname.startsWith("/home-visits") ||
    location.pathname.startsWith("/ambulance");

  useEffect(() => {
    function handleOutsideClick(e) {
      if (moreRef.current && !moreRef.current.contains(e.target)) {
        setMoreOpenPath(null);
      }
    }
    function handleEscape(e) {
      if (e.key === "Escape") {
        setMoreOpenPath(null);
        setMenuOpenPath(null);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  function handleLogout() {
    logout();
    setMenuOpen(false);
    setMoreOpen(false);
    navigate("/login", { replace: true });
  }

  return (
    <header className="hc-navbar">
      <div className="hc-navbar-left">
        <Link
          to={
            user?.role === "DOCTOR"
              ? "/doctor/dashboard"
              : user?.role === "HOSPITAL_ADMIN"
              ? "/hospital/admin"
              : user?.role === "AMBULANCE_DRIVER"
              ? "/driver/dashboard"
              : user?.role === "SYSTEM_ADMIN"
              ? "/admin/dashboard"
              : user
              ? "/dashboard"
              : "/"
          }
          className="hc-brand-link"
        >
          <BrandLogo size="default" showTagline={false} />
        </Link>
      </div>

      <div className="hc-mobile-actions">
        {(!user || user.role === "PATIENT") && (
          <NavLink
            to="/emergency"
            className={({ isActive }) =>
              `hc-nav-emergency hc-mobile-sos-btn ${isActive ? "active-emergency" : ""}`
            }
            onClick={() => setMenuOpen(false)}
          >
            <span className="hc-pulse-indicator emergency" />
            <AlertTriangle size={14} />
            <span>Emergency SOS</span>
          </NavLink>
        )}

        <button
          className="hc-menu-toggle"
          type="button"
          aria-label={menuOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={menuOpen}
          aria-controls="hc-main-navigation"
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      {menuOpen && (
        <div
          className="hc-nav-backdrop"
          aria-hidden="true"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <nav
        id="hc-main-navigation"
        aria-label="Primary navigation"
        className={`hc-nav-links ${menuOpen ? "hc-nav-open" : ""}`}
      >
        {user ? (
          <>
            {user.role === "SYSTEM_ADMIN" ? (
              <>
                <NavLink
                  to="/admin/dashboard"
                  end
                  className={({ isActive }) => (isActive ? "active" : "")}
                  onClick={() => setMenuOpen(false)}
                >
                  <ShieldCheck size={16} />
                  <span>System Governance</span>
                </NavLink>

                <NavLink
                  to="/hospitals"
                  className={({ isActive }) => (isActive ? "active" : "")}
                  onClick={() => setMenuOpen(false)}
                >
                  <Hospital size={16} />
                  <span>Hospitals Directory</span>
                </NavLink>

                <NavLink
                  to="/costs"
                  className={({ isActive }) => (isActive ? "active" : "")}
                  onClick={() => setMenuOpen(false)}
                >
                  <Pill size={16} />
                  <span>Cost Intelligence</span>
                </NavLink>

                <NavLink
                  to="/ambulance/track"
                  className={({ isActive }) => (isActive ? "active" : "")}
                  onClick={() => setMenuOpen(false)}
                >
                  <Ambulance size={16} />
                  <span>Ambulance Telemetry</span>
                </NavLink>
              </>
            ) : user.role === "DOCTOR" ? (
              <>
                <NavLink
                  to="/doctor/dashboard"
                  end
                  className={({ isActive }) => (isActive ? "active" : "")}
                  onClick={() => setMenuOpen(false)}
                >
                  <LayoutDashboard size={16} />
                  <span>Overview</span>
                </NavLink>

                <NavLink
                  to="/doctor/appointments"
                  className={({ isActive }) => (isActive ? "active" : "")}
                  onClick={() => setMenuOpen(false)}
                >
                  <CalendarDays size={16} />
                  <span>Patient Appointments</span>
                </NavLink>

                <NavLink
                  to="/doctor/home-visits"
                  className={({ isActive }) => (isActive ? "active" : "")}
                  onClick={() => setMenuOpen(false)}
                >
                  <Home size={16} />
                  <span>Home Consultations</span>
                </NavLink>

                <NavLink
                  to="/doctor/profile"
                  className={({ isActive }) => (isActive ? "active" : "")}
                  onClick={() => setMenuOpen(false)}
                >
                  <Stethoscope size={16} />
                  <span>My Professional Profile</span>
                </NavLink>

                <NavLink
                  to="/hospitals"
                  className={({ isActive }) => (isActive ? "active" : "")}
                  onClick={() => setMenuOpen(false)}
                >
                  <Hospital size={16} />
                  <span>My Hospitals</span>
                </NavLink>

                <NavLink
                  to="/treatments"
                  className={({ isActive }) => (isActive ? "active" : "")}
                  onClick={() => setMenuOpen(false)}
                >
                  <Pill size={16} />
                  <span>Treatment Costs</span>
                </NavLink>

                <NavLink
                  to="/schemes"
                  className={({ isActive }) => (isActive ? "active" : "")}
                  onClick={() => setMenuOpen(false)}
                >
                  <ShieldCheck size={16} />
                  <span>Government Health Schemes</span>
                </NavLink>
              </>
            ) : user.role === "HOSPITAL_ADMIN" ? (
              <>
                <NavLink
                  to="/hospital/admin"
                  className={({ isActive }) => (isActive ? "active" : "")}
                  onClick={() => setMenuOpen(false)}
                >
                  <LayoutDashboard size={16} />
                  <span>Hospital Command</span>
                </NavLink>

                <NavLink
                  to="/hospitals"
                  className={({ isActive }) => (isActive ? "active" : "")}
                  onClick={() => setMenuOpen(false)}
                >
                  <Hospital size={16} />
                  <span>Hospitals Directory</span>
                </NavLink>

                <NavLink
                  to="/ambulance/track"
                  className={({ isActive }) => (isActive ? "active" : "")}
                  onClick={() => setMenuOpen(false)}
                >
                  <Ambulance size={16} />
                  <span>Live Fleet Tracker</span>
                </NavLink>
              </>
            ) : user.role === "AMBULANCE_DRIVER" ? (
              <>
                <NavLink
                  to="/driver/dashboard"
                  className={({ isActive }) => (isActive ? "active" : "")}
                  onClick={() => setMenuOpen(false)}
                >
                  <LayoutDashboard size={16} />
                  <span>Driver Console</span>
                </NavLink>

                <NavLink
                  to="/ambulance/track"
                  className={({ isActive }) => (isActive ? "active" : "")}
                  onClick={() => setMenuOpen(false)}
                >
                  <Ambulance size={16} />
                  <span>Map & Telemetry</span>
                </NavLink>

                <NavLink
                  to="/hospitals"
                  className={({ isActive }) => (isActive ? "active" : "")}
                  onClick={() => setMenuOpen(false)}
                >
                  <Hospital size={16} />
                  <span>Hospitals</span>
                </NavLink>
              </>
            ) : (
              <>
                <NavLink
                  to="/dashboard"
                  className={({ isActive }) => (isActive ? "active" : "")}
                  onClick={() => setMenuOpen(false)}
                >
                  <LayoutDashboard size={16} />
                  <span>Dashboard</span>
                </NavLink>

                <NavLink
                  to="/doctors"
                  className={({ isActive }) => (isActive ? "active" : "")}
                  onClick={() => setMenuOpen(false)}
                >
                  <Stethoscope size={16} />
                  <span>Doctors</span>
                </NavLink>

                <NavLink
                  to="/hospitals"
                  className={({ isActive }) => (isActive ? "active" : "")}
                  onClick={() => setMenuOpen(false)}
                >
                  <Hospital size={16} />
                  <span>Hospitals</span>
                </NavLink>

                <NavLink
                  to="/appointments"
                  className={({ isActive }) => (isActive ? "active" : "")}
                  onClick={() => setMenuOpen(false)}
                >
                  <CalendarDays size={16} />
                  <span>Appointments</span>
                </NavLink>

                <NavLink
                  to="/emergency"
                  className={({ isActive }) =>
                    `hc-nav-emergency ${isActive ? "active-emergency" : ""}`
                  }
                  onClick={() => setMenuOpen(false)}
                >
                  <span className="hc-pulse-indicator emergency" />
                  <AlertTriangle size={15} />
                  <span>Emergency SOS</span>
                </NavLink>

                <NavLink
                  to="/medical"
                  className={({ isActive }) => (isActive ? "active" : "")}
                  onClick={() => setMenuOpen(false)}
                >
                  <FileText size={16} />
                  <span>Records</span>
                </NavLink>

                <NavLink
                  to="/health-ai"
                  className={({ isActive }) => (isActive ? "active" : "")}
                  onClick={() => setMenuOpen(false)}
                >
                  <Activity size={16} />
                  <span>Health AI</span>
                </NavLink>

                <NavLink
                  to="/costs"
                  className={({ isActive }) =>
                    `hc-nav-secondary-inline ${isActive ? "active" : ""}`
                  }
                  onClick={() => setMenuOpen(false)}
                >
                  <Pill size={16} />
                  <span>Costs &amp; Schemes</span>
                </NavLink>

                <NavLink
                  to="/home-visits"
                  className={({ isActive }) =>
                    `hc-nav-secondary-inline ${isActive ? "active" : ""}`
                  }
                  onClick={() => setMenuOpen(false)}
                >
                  <Home size={16} />
                  <span>Home Visits</span>
                </NavLink>

                <div className="hc-nav-more-wrapper" ref={moreRef}>
                  <button
                    type="button"
                    className={`hc-nav-more-btn ${isSecondaryRouteActive ? "active" : ""}`}
                    aria-expanded={moreOpen}
                    aria-haspopup="menu"
                    onClick={() => setMoreOpen((prev) => !prev)}
                  >
                    <span>More</span>
                    <ChevronDown
                      size={14}
                      className={`hc-more-chevron ${moreOpen ? "open" : ""}`}
                    />
                  </button>

                  {moreOpen && (
                    <div className="hc-nav-more-menu" role="menu">
                      <NavLink
                        to="/costs"
                        role="menuitem"
                        className={({ isActive }) => (isActive ? "active" : "")}
                        onClick={() => {
                          setMoreOpen(false);
                          setMenuOpen(false);
                        }}
                      >
                        <Pill size={16} />
                        <span>Costs &amp; Schemes</span>
                      </NavLink>

                      <NavLink
                        to="/home-visits"
                        role="menuitem"
                        className={({ isActive }) => (isActive ? "active" : "")}
                        onClick={() => {
                          setMoreOpen(false);
                          setMenuOpen(false);
                        }}
                      >
                        <Home size={16} />
                        <span>Home Visits</span>
                      </NavLink>
                    </div>
                  )}
                </div>
              </>
            )}

            <div className="hc-nav-divider" />

            <NavLink
              to={
                user.role === "DOCTOR"
                  ? "/doctor/profile"
                  : user.role === "AMBULANCE_DRIVER"
                  ? "/driver/profile"
                  : user.role === "SYSTEM_ADMIN"
                  ? "/admin/dashboard"
                  : "/profile"
              }
              className={({ isActive }) =>
                `hc-user-profile-link ${isActive ? "active" : ""}`
              }
              onClick={() => setMenuOpen(false)}
              title={
                user.role === "DOCTOR"
                  ? "View Doctor Profile"
                  : user.role === "AMBULANCE_DRIVER"
                  ? "View Driver Profile"
                  : user.role === "SYSTEM_ADMIN"
                  ? "System Admin Console"
                  : "View & Edit Patient Profile"
              }
            >
              <User size={16} />
              <div className="hc-user-meta-stack">
                <span className="hc-user-name">{user?.name || "Profile"}</span>
                {user?.role && (
                  <span className="hc-user-role-badge">
                    {user.role === "DOCTOR" ? "DOCTOR" : user.role.replaceAll("_", " ")}
                  </span>
                )}
              </div>
            </NavLink>

            <button className="hc-logout" type="button" onClick={handleLogout}>
              <LogOut size={16} />
              <span>Logout</span>
            </button>
          </>
        ) : (
          <>
            <Link to="/" onClick={() => setMenuOpen(false)}>
              Home
            </Link>
            <Link to="/emergency" className="hc-nav-emergency" onClick={() => setMenuOpen(false)}>
              <Ambulance size={15} />
              <span>Emergency SOS</span>
            </Link>
            <Link to="/login" className="hc-login-link" onClick={() => setMenuOpen(false)}>
              Sign In
            </Link>
            <Link to="/register" className="hc-register-btn" onClick={() => setMenuOpen(false)}>
              Get Started
            </Link>
          </>
        )}
      </nav>
    </header>
  );
}
