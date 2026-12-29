import { test, expect } from "@playwright/test";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const bcrypt = require("../../../server/node_modules/bcryptjs");
const { prisma } = require("../../../server/config/prisma");

const suffix = Date.now();
const password = "TestPassword123!";
const createdUserIds = [];
const createdHospitalIds = [];

const roles = [
  { role: "PATIENT", email: `e2e_pat_${suffix}@test.local`, expectedUrl: /\/dashboard/ },
  { role: "HOSPITAL_ADMIN", email: `e2e_hosp_${suffix}@test.local`, expectedUrl: /\/hospital\/admin/ },
  { role: "DOCTOR", email: `e2e_doc_${suffix}@test.local`, expectedUrl: /\/doctor\/dashboard/ },
  { role: "SYSTEM_ADMIN", email: `e2e_sys_${suffix}@test.local`, expectedUrl: /\/admin\/dashboard/ },
  { role: "AMBULANCE_DRIVER", email: `e2e_drv_${suffix}@test.local`, expectedUrl: /\/ambulance\/track/ },
];

test.describe("Authenticated Multi-Role Browser E2E", () => {
  test.beforeAll(async () => {
    const passwordHash = await bcrypt.hash(password, 10);
    const hosp = await prisma.hospital.create({
      data: {
        name: `E2E Hosp ${suffix}`,
        phone: "9000000972",
        address: "100 E2E Rd",
        city: "Hyderabad",
        verificationStatus: "VERIFIED",
        bedInventoryStatus: "VERIFIED",
        emergencyAvailable: true,
      },
    });
    createdHospitalIds.push(hosp.id);

    for (const r of roles) {
      const data = {
        name: `E2E ${r.role} ${suffix}`,
        email: r.email,
        passwordHash,
        role: r.role,
      };
      if (r.role === "PATIENT") data.patientProfile = { create: {} };
      if (r.role === "HOSPITAL_ADMIN") data.hospitalAdminProfile = { create: { hospitalId: hosp.id } };
      if (r.role === "DOCTOR") {
        data.doctorProfile = {
          create: {
            specialization: "Emergency Medicine",
            qualification: "MBBS",
            experienceYears: 5,
            consultationFee: 500,
            verificationStatus: "VERIFIED",
          },
        };
      }
      if (r.role === "AMBULANCE_DRIVER") {
        data.ambulanceDriver = { create: { licenseNo: `E2E-LIC-${suffix}` } };
      }
      const u = await prisma.user.create({ data });
      createdUserIds.push(u.id);
    }
  });

  test.afterAll(async () => {
    await prisma.hospital.deleteMany({ where: { id: { in: createdHospitalIds } } });
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    await prisma.$disconnect();
  });

  for (const r of roles) {
    test(`UI Login & Role Redirect for ${r.role}`, async ({ page }) => {
      await page.goto("/login");
      await page.locator("input[type='email'], input[name='email']").fill(r.email);
      await page.locator("input[type='password'], input[name='password']").fill(password);
      await page.getByRole("button", { name: /sign in|login/i }).click();
      await expect(page).toHaveURL(r.expectedUrl, { timeout: 15000 });
    });
  }
});
