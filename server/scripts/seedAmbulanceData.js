const bcrypt = require("bcryptjs");
const { prisma } = require("../config/prisma");

async function seedAmbulanceData() {
  try {
    console.log("Seeding verified hospitals, drivers, ambulances, and hospital admins (idempotent)...");

    // 1. Create or find verified hospitals
    let hospitalApollo = await prisma.hospital.findFirst({
      where: { name: { contains: "Apollo" } },
    });

    if (!hospitalApollo) {
      hospitalApollo = await prisma.hospital.create({
        data: {
          name: "Apollo Hospitals - Jubilee Hills",
          registrationNumber: "HOSP-APL-001",
          address: "Road No 72, Opposite Bharatiya Vidya Bhavan, Jubilee Hills",
          city: "Hyderabad",
          state: "Telangana",
          pincode: "500033",
          phone: "+91 40 2360 7777",
          emergencyAvailable: true,
          latitude: 17.4265,
          longitude: 78.4116,
          verificationStatus: "VERIFIED",
        },
      });
    }

    let hospitalCare = await prisma.hospital.findFirst({
      where: { name: { contains: "Care" } },
    });

    if (!hospitalCare) {
      hospitalCare = await prisma.hospital.create({
        data: {
          name: "Care Hospital - Banjara Hills",
          registrationNumber: "HOSP-CARE-002",
          address: "Road No 1, Banjara Hills",
          city: "Hyderabad",
          state: "Telangana",
          pincode: "500034",
          phone: "+91 40 6165 6565",
          emergencyAvailable: true,
          latitude: 17.4156,
          longitude: 78.4487,
          verificationStatus: "VERIFIED",
        },
      });
    }

    let hospitalYashoda = await prisma.hospital.findFirst({
      where: { name: { contains: "Yashoda" } },
    });

    if (!hospitalYashoda) {
      hospitalYashoda = await prisma.hospital.create({
        data: {
          name: "Yashoda Hospitals - Secunderabad",
          registrationNumber: "HOSP-YSH-003",
          address: "Alexander Road, Secunderabad",
          city: "Hyderabad",
          state: "Telangana",
          pincode: "500003",
          phone: "+91 40 4567 4567",
          emergencyAvailable: true,
          latitude: 17.4448,
          longitude: 78.4983,
          verificationStatus: "VERIFIED",
        },
      });
    }

    const defaultPasswordHash = await bcrypt.hash("Password@123", 10);

    // 2. Create Hospital Admins and their profiles
    async function createHospitalAdminIfNotExists(name, email, phone, hospitalId) {
      let user = await prisma.user.findUnique({ where: { email } });
      if (!user) {
        user = await prisma.user.create({
          data: {
            name,
            email,
            phone,
            passwordHash: defaultPasswordHash,
            role: "HOSPITAL_ADMIN",
            isActive: true,
          },
        });
        console.log(`Created Hospital Admin user: ${email}`);
      } else if (user.role !== "HOSPITAL_ADMIN") {
        await prisma.user.update({
          where: { id: user.id },
          data: { role: "HOSPITAL_ADMIN" },
        });
      }

      let profile = await prisma.hospitalAdminProfile.findUnique({
        where: { userId: user.id },
      });

      if (!profile) {
        profile = await prisma.hospitalAdminProfile.create({
          data: {
            userId: user.id,
            hospitalId,
          },
        });
        console.log(`Created HospitalAdminProfile for ${email} linked to hospital ${hospitalId}`);
      } else if (profile.hospitalId !== hospitalId) {
        await prisma.hospitalAdminProfile.update({
          where: { id: profile.id },
          data: { hospitalId },
        });
      }

      return { user, profile };
    }

    await createHospitalAdminIfNotExists(
      "Apollo Hospital Administrator",
      "apollo.admin@healthconnect.ai",
      "+91 40 2360 8888",
      hospitalApollo.id
    );

    await createHospitalAdminIfNotExists(
      "Care Hospital Administrator",
      "care.admin@healthconnect.ai",
      "+91 40 6165 8888",
      hospitalCare.id
    );

    await createHospitalAdminIfNotExists(
      "Yashoda Hospital Administrator",
      "yashoda.admin@healthconnect.ai",
      "+91 40 4567 8888",
      hospitalYashoda.id
    );

    // Also link existing user if present
    const existingAdminUser = await prisma.user.findUnique({
      where: { email: "24xz1a05c5@gmail.com" },
    });
    if (existingAdminUser) {
      const existingProfile = await prisma.hospitalAdminProfile.findUnique({
        where: { userId: existingAdminUser.id },
      });
      if (!existingProfile) {
        await prisma.hospitalAdminProfile.create({
          data: {
            userId: existingAdminUser.id,
            hospitalId: hospitalApollo.id,
          },
        });
        console.log("Linked 24xz1a05c5@gmail.com to Apollo Hospitals");
      }
    }

    // 3. Create Drivers & their user accounts
    async function createDriverIfNotExists(name, email, phone, licenseNo) {
      let user = await prisma.user.findUnique({ where: { email } });
      if (!user) {
        user = await prisma.user.create({
          data: {
            name,
            email,
            phone,
            passwordHash: defaultPasswordHash,
            role: "AMBULANCE_DRIVER",
            isActive: true,
          },
        });
        console.log(`Created Driver user: ${email}`);
      }

      let driver = await prisma.ambulanceDriver.findUnique({
        where: { userId: user.id },
      });

      if (!driver) {
        driver = await prisma.ambulanceDriver.create({
          data: {
            userId: user.id,
            licenseNo,
          },
        });
        console.log(`Created AmbulanceDriver profile for ${email}`);
      }

      return driver;
    }

    const driver1 = await createDriverIfNotExists(
      "Ramesh Kumar",
      "ramesh.driver@healthconnect.ai",
      "+91 98765 43210",
      "DL-TS-2020-001234"
    );

    const driver2 = await createDriverIfNotExists(
      "Suresh Reddy",
      "suresh.driver@healthconnect.ai",
      "+91 98765 43211",
      "DL-TS-2019-005678"
    );

    const driver3 = await createDriverIfNotExists(
      "Mohammad Khan",
      "mohammad.driver@healthconnect.ai",
      "+91 98765 43212",
      "DL-TS-2021-009012"
    );

    const driver4 = await createDriverIfNotExists(
      "Vikram Singh",
      "vikram.driver@healthconnect.ai",
      "+91 98765 43213",
      "DL-TS-2022-003456"
    );

    // 4. Create or update ambulances with proper hospital and driver links
    const ambulancesData = [
      {
        vehicleNo: "TS09EA1024",
        ambulanceType: "Advanced Life Support (ALS)",
        status: "AVAILABLE",
        hospitalId: hospitalApollo.id,
        driverId: driver1.id,
        latitude: 17.4265,
        longitude: 78.4116,
      },
      {
        vehicleNo: "TS07UB4589",
        ambulanceType: "Basic Life Support (BLS)",
        status: "AVAILABLE",
        hospitalId: hospitalCare.id,
        driverId: driver2.id,
        latitude: 17.4156,
        longitude: 78.4487,
      },
      {
        vehicleNo: "TS08HC9911",
        ambulanceType: "Neonatal / ICU Ambulance",
        status: "AVAILABLE",
        hospitalId: hospitalYashoda.id,
        driverId: driver3.id,
        latitude: 17.4448,
        longitude: 78.4983,
      },
      {
        vehicleNo: "TS10AX2310",
        ambulanceType: "Patient Transport Vehicle (PTV)",
        status: "AVAILABLE",
        hospitalId: hospitalApollo.id,
        driverId: driver4.id,
        latitude: 17.428,
        longitude: 78.415,
      },
    ];

    for (const amb of ambulancesData) {
      await prisma.ambulance.upsert({
        where: { vehicleNo: amb.vehicleNo },
        update: {
          hospitalId: amb.hospitalId,
          driverId: amb.driverId,
          ambulanceType: amb.ambulanceType,
        },
        create: amb,
      });
    }

    console.log("Successfully seeded/verified 4 ambulances, 4 drivers, 3 hospital admins, and 3 hospitals.");
  } catch (error) {
    console.error("Error seeding ambulance data:", error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

seedAmbulanceData();
