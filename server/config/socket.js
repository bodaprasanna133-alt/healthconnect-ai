const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");

let io = null;

function initSocket(server) {
  io = new Server(server, {
    cors: {
      origin: process.env.CLIENT_URL || "http://localhost:5173",
      credentials: true,
      methods: ["GET", "POST"],
    },
  });

  // Optional socket authentication middleware
  io.use((socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, "");

      if (token && process.env.JWT_SECRET) {
        try {
          const decoded = jwt.verify(token, process.env.JWT_SECRET);
          socket.user = decoded;
        } catch {
          // Token invalid, still allow public room join for emergency tracking
        }
      }
      return next();
    } catch {
      return next();
    }
  });

  io.on("connection", (socket) => {
    if (socket.user?.userId) {
      socket.join(`user:${socket.user.userId}`);
    }

    // Client joins room for specific trip tracking
    socket.on("join-trip", (tripId) => {
      if (tripId && typeof tripId === "string") {
        const room = `trip:${tripId.trim()}`;
        socket.join(room);
      }
    });

    // Client leaves trip room
    socket.on("leave-trip", (tripId) => {
      if (tripId && typeof tripId === "string") {
        const room = `trip:${tripId.trim()}`;
        socket.leave(room);
      }
    });

    // Client joins hospital triage room
    socket.on("join-hospital", (hospitalId) => {
      if (hospitalId && typeof hospitalId === "string") {
        const room = `hospital:${hospitalId.trim()}`;
        socket.join(room);
      }
    });

    // Client leaves hospital triage room
    socket.on("leave-hospital", (hospitalId) => {
      if (hospitalId && typeof hospitalId === "string") {
        const room = `hospital:${hospitalId.trim()}`;
        socket.leave(room);
      }
    });

    socket.on("disconnect", () => {
      // Clean disconnect
    });
  });

  return io;
}

function getIO() {
  return io;
}

function emitTripLocationUpdate(tripId, locationData) {
  if (!io || !tripId) return;
  io.to(`trip:${tripId}`).emit("trip:location_update", locationData);
}

function emitTripStatusUpdate(tripId, statusData) {
  if (!io || !tripId) return;
  io.to(`trip:${tripId}`).emit("trip:status_update", statusData);
}

function emitHospitalEmergencyUpdate(hospitalId, data) {
  if (!io || !hospitalId) return;
  io.to(`hospital:${hospitalId}`).emit("emergency:update", data);
}

function emitUserEvent(userId, eventName, data) {
  if (!io || !userId || !eventName) return;
  io.to(`user:${userId}`).emit(eventName, data);
}

module.exports = {
  initSocket,
  getIO,
  emitTripLocationUpdate,
  emitTripStatusUpdate,
  emitHospitalEmergencyUpdate,
  emitUserEvent,
};

