require("dotenv").config();
const http = require("http");
const assert = require("assert");
const express = require("express");
const jwt = require("jsonwebtoken");
const { io: ioClient } = require("../../client/node_modules/socket.io-client");
const { prisma } = require("../config/prisma");
const { initSocket } = require("../config/socket");
const emergencyRoutes = require("../routes/emergencyRoutes");
const ambulanceRoutes = require("../routes/ambulanceRoutes");

async function main() {
  console.log("=== Phase 9.7: Live HTTP + Socket.IO E2E Validation ===");
  const suffix = Date.now();
  const createdIds = { users: [], hospitals: [], emergencies: [], ambulances: [] };

  const app = express();
  app.use(express.json());
  app.use("/api/emergencies", emergencyRoutes);
  app.use("/api/ambulances", ambulanceRoutes);

  const server = http.createServer(app);
  initSocket(server);

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const sockets = [];
  try {
    const secret = process.env.JWT_SECRET || "test-secret";
    const signToken = (user) =>
      jwt.sign({ userId: user.id, role: user.role, email: user.email }, secret, { expiresIn: "1h" });

    // Create isolated test users & hospital
    const patientUser = await prisma.user.create({
      data: {
        name: `P97 Patient ${suffix}`,
        email: `p97_pat_${suffix}@test.local`,
        passwordHash: "hash",
        role: "PATIENT",
        patientProfile: { create: {} },
      },
      include: { patientProfile: true },
    });
    const otherPatientUser = await prisma.user.create({
      data: {
        name: `P97 Other Patient ${suffix}`,
        email: `p97_opat_${suffix}@test.local`,
        passwordHash: "hash",
        role: "PATIENT",
        patientProfile: { create: {} },
      },
    });
    createdIds.users.push(patientUser.id, otherPatientUser.id);

    const hosp = await prisma.hospital.create({
      data: {
        name: `P97 Hosp ${suffix}`,
        phone: "9000000971",
        address: "100 E2E St",
        city: "Hyderabad",
        latitude: 17.385,
        longitude: 78.4867,
        verificationStatus: "VERIFIED",
        bedInventoryStatus: "VERIFIED",
        emergencyAvailable: true,
      },
    });
    createdIds.hospitals.push(hosp.id);

    const bed = await prisma.hospitalBed.create({
      data: { hospitalId: hosp.id, bedNumber: `P97-EMG-${suffix}`, ward: "EMERGENCY", status: "AVAILABLE" },
    });

    const adminUser = await prisma.user.create({
      data: {
        name: `P97 Admin ${suffix}`,
        email: `p97_adm_${suffix}@test.local`,
        passwordHash: "hash",
        role: "HOSPITAL_ADMIN",
        hospitalAdminProfile: { create: { hospitalId: hosp.id } },
      },
    });
    createdIds.users.push(adminUser.id);

    const driverUser = await prisma.user.create({
      data: {
        name: `P97 Driver ${suffix}`,
        email: `p97_drv_${suffix}@test.local`,
        passwordHash: "hash",
        role: "AMBULANCE_DRIVER",
        ambulanceDriver: { create: { licenseNo: `LIC97-${suffix}` } },
      },
      include: { ambulanceDriver: true },
    });
    createdIds.users.push(driverUser.id);

    const amb = await prisma.ambulance.create({
      data: { hospitalId: hosp.id, driverId: driverUser.ambulanceDriver.id, vehicleNo: `TS09P97-${suffix}`, status: "ON_TRIP" },
    });
    createdIds.ambulances.push(amb.id);

    // Connect live Socket.IO clients
    const patSocket = ioClient(baseUrl, { auth: { token: signToken(patientUser) }, transports: ["websocket"] });
    const admSocket = ioClient(baseUrl, { auth: { token: signToken(adminUser) }, transports: ["websocket"] });
    const drvSocket = ioClient(baseUrl, { auth: { token: signToken(driverUser) }, transports: ["websocket"] });
    sockets.push(patSocket, admSocket, drvSocket);

    await Promise.all([
      new Promise((r) => patSocket.on("connect", r)),
      new Promise((r) => admSocket.on("connect", r)),
      new Promise((r) => drvSocket.on("connect", r)),
    ]);
    admSocket.emit("join-hospital", hosp.id);

    const hospNotifiedPromise = new Promise((resolve) =>
      admSocket.once("emergency:hospital-notified", resolve)
    );

    // 1. Patient creates emergency over HTTP
    const createRes = await fetch(`${baseUrl}/api/emergencies`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${signToken(patientUser)}` },
      body: JSON.stringify({ emergencyType: "TRAUMA", symptoms: "Live E2E", priority: "HIGH", requestType: "BED_REQUEST", hospitalId: hosp.id, latitude: 17.385, longitude: 78.4867 }),
    });
    assert.strictEqual(createRes.status, 201, "POST /api/emergencies must return 201");
    const createBody = await createRes.json();
    const emergencyId = createBody.emergency.id;
    createdIds.emergencies.push(emergencyId);

    const notifiedPayload = await Promise.race([
      hospNotifiedPromise,
      new Promise((_, rej) => setTimeout(() => rej(new Error("Timeout waiting for emergency:hospital-notified")), 4000)),
    ]);
    assert.strictEqual(notifiedPayload.emergencyId, emergencyId);
    console.log("PASS: Live Socket.IO emergency:hospital-notified delivered.");

    // 2. Security: Expired token -> 401; Cross-patient cancel -> 404
    const expiredToken = jwt.sign({ userId: patientUser.id, role: "PATIENT" }, secret, { expiresIn: "-10s" });
    const expRes = await fetch(`${baseUrl}/api/emergencies/my`, { headers: { Authorization: `Bearer ${expiredToken}` } });
    assert.strictEqual(expRes.status, 401, "Expired token must return 401");

    const crossPatRes = await fetch(`${baseUrl}/api/emergencies/${emergencyId}/cancel`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${signToken(otherPatientUser)}` },
      body: JSON.stringify({ reason: "Unauthorized" }),
    });
    assert.strictEqual(crossPatRes.status, 404, "Cross-patient cancel must be rejected");
    console.log("PASS: Security checks (expired JWT 401, cross-patient 404) verified.");

    // 3. Hospital accepts over HTTP -> bed RESERVED
    const acceptRes = await fetch(`${baseUrl}/api/emergencies/${emergencyId}/accept`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${signToken(adminUser)}` },
      body: JSON.stringify({ bedId: bed.id }),
    });
    assert.strictEqual(acceptRes.status, 200, "Hospital accept must return 200");

    // 4. Create EN_ROUTE trip, join trip room, cancel emergency, driver acknowledges over HTTP
    const trip = await prisma.ambulanceTrip.create({
      data: { ambulanceId: amb.id, emergencyRequestId: emergencyId, status: "EN_ROUTE" },
    });
    drvSocket.emit("join-trip", trip.id);
    await new Promise((r) => setTimeout(r, 150));

    const tripCancelPromise = new Promise((resolve) => drvSocket.once("trip:status_update", resolve));
    const cancelRes = await fetch(`${baseUrl}/api/emergencies/${emergencyId}/cancel`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${signToken(patientUser)}` },
      body: JSON.stringify({ reason: "E2E cancel" }),
    });
    assert.strictEqual(cancelRes.status, 200);

    const tripCancelEvent = await Promise.race([
      tripCancelPromise,
      new Promise((_, rej) => setTimeout(() => rej(new Error("Timeout waiting for trip:status_update")), 4000)),
    ]);
    assert.strictEqual(tripCancelEvent.tripId, trip.id);
    console.log("PASS: Live Socket.IO trip:status_update delivered to driver.");

    const ackRes = await fetch(`${baseUrl}/api/ambulances/trips/${trip.id}/acknowledge-cancellation`, {
      method: "POST",
      headers: { Authorization: `Bearer ${signToken(driverUser)}` },
    });
    assert.strictEqual(ackRes.status, 200, "Driver acknowledgement over HTTP must return 200");
    console.log("PASS: Driver acknowledgement over HTTP & Socket.IO verified.");

    // 5. Socket.IO disconnect & reconnect
    patSocket.disconnect();
    patSocket.connect();
    await new Promise((r) => patSocket.once("connect", r));
    console.log("PASS: Socket.IO reconnection verified.");

    console.log("\nALL PHASE 9.7 LIVE HTTP + SOCKET.IO E2E TESTS PASSED!");
  } finally {
    sockets.forEach((s) => s.disconnect());
    server.close();
    await prisma.auditLog.deleteMany({ where: { entityId: { in: createdIds.emergencies } } });
    await prisma.ambulanceTrip.deleteMany({ where: { emergencyRequestId: { in: createdIds.emergencies } } });
    await prisma.ambulance.deleteMany({ where: { id: { in: createdIds.ambulances } } });
    await prisma.hospitalBed.deleteMany({ where: { hospitalId: { in: createdIds.hospitals } } });
    await prisma.emergencyRequest.deleteMany({ where: { id: { in: createdIds.emergencies } } });
    await prisma.hospital.deleteMany({ where: { id: { in: createdIds.hospitals } } });
    await prisma.user.deleteMany({ where: { id: { in: createdIds.users } } });
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Phase 9.7 E2E failed:", err);
  process.exit(1);
});
