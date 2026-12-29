require("dotenv").config({
  path: require("path").resolve(__dirname, "../.env"),
});

const express = require("express");
const http = require("http");
const cors = require("cors");
const { initSocket } = require("./config/socket");
const {
  startNotificationTimeoutWorker,
  stopNotificationTimeoutWorker,
} = require("./services/emergencyNotificationService");
const { PROFILE_UPLOAD_DIR } = require("./middleware/profileUploadMiddleware");

const authRoutes = require("./routes/authRoutes");

const app = express();
const server = http.createServer(app);
initSocket(server);

const PORT = process.env.PORT || 5000;

const patientRoutes = require("./routes/patientRoutes");
const doctorRoutes = require("./routes/doctorRoutes");
const appointmentRoutes = require("./routes/appointmentRoutes");
const homeVisitRoutes = require("./routes/homeVisitRoutes");
const emergencyRoutes = require("./routes/emergencyRoutes");
const ambulanceRoutes = require("./routes/ambulanceRoutes");
const hospitalRoutes = require("./routes/hospitalRoutes");
const healthAiRoutes = require("./routes/healthAiRoutes");
const costRoutes = require("./routes/costRoutes");
const medicalRoutes = require("./routes/medicalRoutes");
const adminRoutes = require("./routes/adminRoutes");
app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true,
  })
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use("/uploads/profiles", express.static(PROFILE_UPLOAD_DIR));

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "HealthConnect API is running",
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/patients", patientRoutes);
app.use("/api/doctors", doctorRoutes);
app.use("/api/appointments", appointmentRoutes);
app.use("/api/home-visits", homeVisitRoutes);
app.use("/api/emergencies", emergencyRoutes);
app.use("/api/ambulances", ambulanceRoutes);
app.use("/api/hospitals", hospitalRoutes);
app.use("/api/health-ai", healthAiRoutes);
app.use("/api/costs", costRoutes);
app.use("/api/medical", medicalRoutes);
app.use("/api/admin", adminRoutes);
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "API route not found",
  });
});

app.use((err, req, res, next) => {
  if (err && (err.code === "LIMIT_FILE_SIZE" || err.statusCode === 400)) {
    return res.status(400).json({
      success: false,
      message:
        err.code === "LIMIT_FILE_SIZE"
          ? "Profile image must be 5MB or smaller."
          : err.message || "Invalid file upload.",
    });
  }
  console.error("Unhandled server error:", err);

  res.status(500).json({
    success: false,
    message: "Internal server error",
  });
});

server.listen(PORT, () => {
  console.log(`HealthConnect API running on http://localhost:${PORT}`);
  startNotificationTimeoutWorker();
});

function gracefulShutdown(signal) {
  console.log(`Received ${signal}, shutting down gracefully...`);
  stopNotificationTimeoutWorker();
  server.close(() => {
    process.exit(0);
  });
}

process.on("SIGINT", () => gracefulShutdown("SIGINT"));
process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));