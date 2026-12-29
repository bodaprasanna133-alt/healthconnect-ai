const bcrypt = require("bcryptjs");
const { prisma } = require("../config/prisma");

async function seedSystemAdmin() {
  try {
    console.log("Seeding system admin account (idempotent)...");
    const existing = await prisma.user.findUnique({
      where: { email: "admin@healthconnect.ai" },
    });

    if (!existing) {
      const passwordHash = await bcrypt.hash("Password@123", 12);
      await prisma.user.create({
        data: {
          name: "System Administrator",
          email: "admin@healthconnect.ai",
          phone: "9999900000",
          passwordHash,
          role: "SYSTEM_ADMIN",
          isActive: true,
        },
      });
      console.log("Created SYSTEM_ADMIN user: admin@healthconnect.ai");
    } else if (existing.role !== "SYSTEM_ADMIN") {
      await prisma.user.update({
        where: { id: existing.id },
        data: { role: "SYSTEM_ADMIN" },
      });
      console.log("Updated admin@healthconnect.ai to role SYSTEM_ADMIN");
    } else {
      console.log("SYSTEM_ADMIN user already exists: admin@healthconnect.ai");
    }
  } catch (error) {
    console.error("Error seeding system admin:", error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

seedSystemAdmin();
