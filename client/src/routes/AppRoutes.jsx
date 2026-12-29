import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

// Public pages
import LandingPage from "../components/pages/LandingPage";
import Login from "../components/pages/Login";
import Register from "../components/pages/Register";

// Patient & Clinical pages
import PatientDashboard from "../components/pages/patient/PatientDashboard";
import DoctorDirectory from "../components/pages/patient/DoctorDirectory";
import DoctorProfile from "../components/pages/patient/DoctorProfile";
import AppointmentBooking from "../components/pages/patient/AppointmentBooking";
import AppointmentList from "../components/pages/patient/AppointmentList";
import HomeVisits from "../components/pages/patient/HomeVisits";
import MedicalRecords from "../components/pages/patient/MedicalRecords";
import HealthAiAssistant from "../components/pages/patient/HealthAiAssistant";
import CostComparison from "../components/pages/patient/CostComparison";
import PatientProfile from "../components/pages/patient/PatientProfile";

// Doctor workspace
import DoctorDashboard from "../components/pages/doctor/DoctorDashboard";
import DoctorCalendar from "../components/pages/doctor/DoctorCalendar";

// Emergency & Telemetry pages
import EmergencyRequest from "../components/pages/emergency/EmergencyRequest";
import AmbulanceBooking from "../components/pages/emergency/AmbulanceBooking";
import AmbulanceTracking from "../components/pages/emergency/AmbulanceTracking";
import DriverDashboard from "../components/pages/emergency/DriverDashboard";
import DriverProfile from "../components/pages/driver/DriverProfile";

// Hospital pages
import HospitalDirectory from "../components/pages/hospital/HospitalDirectory";
import HospitalDetails from "../components/pages/hospital/HospitalDetails";
import HospitalAdminDashboard from "../components/pages/hospital/HospitalAdminDashboard";

// System Admin pages
import SystemAdminDashboard from "../components/pages/admin/SystemAdminDashboard";

function ProtectedRoute({ children, allowedRoles }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "Inter, system-ui, sans-serif",
          color: "#087f8c",
          backgroundColor: "#f8fafc",
          fontSize: "16px",
          fontWeight: 600,
        }}
      >
        Initializing HealthConnect AI...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    if (user.role === "SYSTEM_ADMIN") {
      return <Navigate to="/admin/dashboard" replace />;
    }
    if (user.role === "DOCTOR") {
      return <Navigate to="/doctor/dashboard" replace />;
    }
    if (user.role === "HOSPITAL_ADMIN") {
      return <Navigate to="/hospital/admin" replace />;
    }
    if (user.role === "AMBULANCE_DRIVER") {
      return <Navigate to="/driver/dashboard" replace />;
    }
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

function RoleBasedDashboard() {
  const { user } = useAuth();
  if (user?.role === "SYSTEM_ADMIN") {
    return <Navigate to="/admin/dashboard" replace />;
  }
  if (user?.role === "DOCTOR") {
    return <Navigate to="/doctor/dashboard" replace />;
  }
  if (user?.role === "HOSPITAL_ADMIN") {
    return <Navigate to="/hospital/admin" replace />;
  }
  if (user?.role === "AMBULANCE_DRIVER") {
    return <Navigate to="/driver/dashboard" replace />;
  }
  return <PatientDashboard />;
}

export default function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public Routes */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        {/* Dashboard root: automatically routes to Doctor or Patient workspace */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <RoleBasedDashboard />
            </ProtectedRoute>
          }
        />

        {/* Doctor Workspace Routes (DOCTOR Only) */}
        <Route
          path="/doctor/dashboard"
          element={
            <ProtectedRoute allowedRoles={["DOCTOR"]}>
              <DoctorDashboard initialTab="overview" />
            </ProtectedRoute>
          }
        />
        <Route
          path="/doctor/appointments"
          element={
            <ProtectedRoute allowedRoles={["DOCTOR"]}>
              <DoctorDashboard initialTab="appointments" />
            </ProtectedRoute>
          }
        />
        <Route
          path="/doctor/home-visits"
          element={
            <ProtectedRoute allowedRoles={["DOCTOR"]}>
              <DoctorDashboard initialTab="home-visits" />
            </ProtectedRoute>
          }
        />
        <Route
          path="/doctor/profile"
          element={
            <ProtectedRoute allowedRoles={["DOCTOR"]}>
              <DoctorDashboard initialTab="profile" />
            </ProtectedRoute>
          }
        />
        <Route
          path="/doctor/calendar"
          element={
            <ProtectedRoute allowedRoles={["DOCTOR"]}>
              <DoctorCalendar />
            </ProtectedRoute>
          }
        />
        <Route
          path="/doctor/schedule"
          element={
            <ProtectedRoute allowedRoles={["DOCTOR"]}>
              <DoctorCalendar />
            </ProtectedRoute>
          }
        />

        {/* Patient Clinical & Consultation Services (PATIENT Only) */}
        <Route
          path="/doctors"
          element={
            <ProtectedRoute allowedRoles={["PATIENT"]}>
              <DoctorDirectory />
            </ProtectedRoute>
          }
        />
        <Route
          path="/doctors/:doctorId"
          element={
            <ProtectedRoute allowedRoles={["PATIENT"]}>
              <DoctorProfile />
            </ProtectedRoute>
          }
        />
        <Route
          path="/appointments/new"
          element={
            <ProtectedRoute allowedRoles={["PATIENT"]}>
              <AppointmentBooking />
            </ProtectedRoute>
          }
        />
        <Route
          path="/appointments"
          element={
            <ProtectedRoute allowedRoles={["PATIENT"]}>
              <AppointmentList />
            </ProtectedRoute>
          }
        />
        <Route
          path="/home-visits"
          element={
            <ProtectedRoute allowedRoles={["PATIENT"]}>
              <HomeVisits />
            </ProtectedRoute>
          }
        />
        <Route
          path="/medical"
          element={
            <ProtectedRoute allowedRoles={["PATIENT"]}>
              <MedicalRecords />
            </ProtectedRoute>
          }
        />
        <Route
          path="/health-ai"
          element={
            <ProtectedRoute allowedRoles={["PATIENT"]}>
              <HealthAiAssistant />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute allowedRoles={["PATIENT"]}>
              <PatientProfile />
            </ProtectedRoute>
          }
        />

        {/* Emergency & Ambulance Services (PATIENT Only) */}
        <Route
          path="/emergency"
          element={
            <ProtectedRoute allowedRoles={["PATIENT"]}>
              <EmergencyRequest />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ambulance"
          element={
            <ProtectedRoute allowedRoles={["PATIENT"]}>
              <AmbulanceBooking />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ambulance/track"
          element={
            <ProtectedRoute allowedRoles={["PATIENT", "AMBULANCE_DRIVER", "SYSTEM_ADMIN", "HOSPITAL_ADMIN"]}>
              <AmbulanceTracking />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ambulance/track/:id"
          element={
            <ProtectedRoute allowedRoles={["PATIENT", "AMBULANCE_DRIVER", "SYSTEM_ADMIN", "HOSPITAL_ADMIN"]}>
              <AmbulanceTracking />
            </ProtectedRoute>
          }
        />
        <Route
          path="/emergency/track/:id"
          element={
            <ProtectedRoute allowedRoles={["PATIENT", "AMBULANCE_DRIVER", "SYSTEM_ADMIN", "HOSPITAL_ADMIN"]}>
              <AmbulanceTracking />
            </ProtectedRoute>
          }
        />

        {/* Hospital Admin Portal (HOSPITAL_ADMIN & SYSTEM_ADMIN) */}
        <Route
          path="/hospital/admin"
          element={
            <ProtectedRoute allowedRoles={["HOSPITAL_ADMIN", "SYSTEM_ADMIN"]}>
              <HospitalAdminDashboard />
            </ProtectedRoute>
          }
        />

        {/* Ambulance Driver Portal (AMBULANCE_DRIVER & SYSTEM_ADMIN) */}
        <Route
          path="/driver/dashboard"
          element={
            <ProtectedRoute allowedRoles={["AMBULANCE_DRIVER", "SYSTEM_ADMIN"]}>
              <DriverDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/driver/profile"
          element={
            <ProtectedRoute allowedRoles={["AMBULANCE_DRIVER", "SYSTEM_ADMIN"]}>
              <DriverProfile />
            </ProtectedRoute>
          }
        />

        {/* System Admin Portal (SYSTEM_ADMIN Only) */}
        <Route
          path="/admin/dashboard"
          element={
            <ProtectedRoute allowedRoles={["SYSTEM_ADMIN"]}>
              <SystemAdminDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/system-admin"
          element={
            <ProtectedRoute allowedRoles={["SYSTEM_ADMIN"]}>
              <SystemAdminDashboard />
            </ProtectedRoute>
          }
        />

        {/* Shared Healthcare Directories (Accessible to all authenticated users) */}
        <Route
          path="/hospitals"
          element={
            <ProtectedRoute>
              <HospitalDirectory />
            </ProtectedRoute>
          }
        />
        <Route
          path="/hospitals/:id"
          element={
            <ProtectedRoute>
              <HospitalDetails />
            </ProtectedRoute>
          }
        />
        <Route
          path="/costs"
          element={
            <ProtectedRoute>
              <CostComparison />
            </ProtectedRoute>
          }
        />
        <Route
          path="/medicines"
          element={
            <ProtectedRoute>
              <CostComparison initialTab="medicines" />
            </ProtectedRoute>
          }
        />
        <Route
          path="/treatments"
          element={
            <ProtectedRoute>
              <CostComparison initialTab="treatments" />
            </ProtectedRoute>
          }
        />
        <Route
          path="/schemes"
          element={
            <ProtectedRoute>
              <CostComparison initialTab="schemes" />
            </ProtectedRoute>
          }
        />

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
