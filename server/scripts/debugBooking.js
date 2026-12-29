require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });
const { prisma } = require("../config/prisma");
const jwt = require("jsonwebtoken");
const http = require("http");

const JWT_SECRET = process.env.JWT_SECRET || "healthconnect_super_secret_jwt_key_2024_secure_change_in_production";

function makeRequest(options, postData = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });
    req.on("error", reject);
    if (postData) {
      req.write(typeof postData === "string" ? postData : JSON.stringify(postData));
    }
    req.end();
  });
}

async function debugBooking() {
  const patientUser = await prisma.user.findFirst({
    where: { role: "PATIENT" },
    include: { patientProfile: true },
  });
  const doctorUser = await prisma.user.findFirst({
    where: { role: "DOCTOR" },
    include: { doctorProfile: true },
  });

  const patientToken = jwt.sign(
    { userId: patientUser.id, email: patientUser.email, role: patientUser.role },
    JWT_SECRET,
    { expiresIn: "1h" }
  );

  const appointmentDate = new Date();
  appointmentDate.setDate(appointmentDate.getDate() + 2);
  appointmentDate.setHours(11, 30, 0, 0);

  const bookRes = await makeRequest(
    {
      hostname: "localhost",
      port: 5000,
      path: "/api/appointments",
      method: "POST",
      headers: {
        Authorization: `Bearer ${patientToken}`,
        "Content-Type": "application/json",
      },
    },
    {
      doctorId: doctorUser.doctorProfile.id,
      appointmentAt: appointmentDate.toISOString(),
      reason: "Clinical checkup",
    }
  );

  console.log("Status:", bookRes.status);
  console.log("Body:", bookRes.body);
  await prisma.$disconnect();
}

debugBooking();
