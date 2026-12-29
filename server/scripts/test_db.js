const { prisma } = require("../config/prisma");

(async () => {
  try {
    const userCount = await prisma.user.count();
    console.log("Database connection successful! Total users:", userCount);
    const users = await prisma.user.findMany({
      select: { id: true, name: true, email: true, role: true },
      take: 5,
    });
    console.log("Sample users:", users);
  } catch (err) {
    console.error("Database connection error:", err.message);
  } finally {
    await prisma.$disconnect();
  }
})();
