const { prisma } = require("../config/prisma");
const bcrypt = require("bcryptjs");

async function seedData() {
  console.log("Starting comprehensive healthcare data seed...");

  // 1. Ensure Password Hash
  const passwordHash = await bcrypt.hash("Password123!", 10);

  // 2. Fetch or create doctors
  let drPrasanna = await prisma.doctorProfile.findFirst({
    where: {
      user: { email: "prasanna11@gmail.com" },
    },
    include: { user: true },
  });

  if (!drPrasanna) {
    const user = await prisma.user.create({
      data: {
        name: "Dr. Boda Prasanna",
        email: "prasanna11@gmail.com",
        phone: "9848012345",
        passwordHash,
        role: "DOCTOR",
      },
    });
    drPrasanna = await prisma.doctorProfile.create({
      data: {
        userId: user.id,
        specialization: "Internal Medicine & General Physician",
        qualification: "MBBS, MD (General Medicine)",
        registrationNumber: "TSMC-48291",
        experienceYears: 8,
        consultationFee: 600,
        verificationStatus: "VERIFIED",
        bio: "Senior physician dedicated to evidence-based outpatient consultations, chronic care, preventive cardiology, and doorstep visits.",
      },
      include: { user: true },
    });
  } else {
    await prisma.doctorProfile.update({
      where: { id: drPrasanna.id },
      data: {
        specialization: drPrasanna.specialization || "Internal Medicine & General Physician",
        qualification: drPrasanna.qualification || "MBBS, MD (General Medicine)",
        registrationNumber: drPrasanna.registrationNumber || "TSMC-48291",
        verificationStatus: "VERIFIED",
      },
    });
  }

  console.log(`Doctor verified: ${drPrasanna.user.name} (${drPrasanna.id})`);

  // 3. Create or Fetch Diverse Patients
  const patientData = [
    {
      name: "Ramesh Patel",
      email: "ramesh.patel@example.com",
      phone: "9876500001",
      bloodGroup: "O+",
      gender: "MALE",
      city: "Hyderabad",
      address: "Flat 402, Green Meadows, Madhapur, Hyderabad",
      dateOfBirth: new Date("1978-05-12"),
      emergencyContact: "9876500002",
    },
    {
      name: "Ananya Sharma",
      email: "ananya.sharma@example.com",
      phone: "9876500003",
      bloodGroup: "B+",
      gender: "FEMALE",
      city: "Hyderabad",
      address: "House 12-4, Jubilee Hills Road No. 36, Hyderabad",
      dateOfBirth: new Date("1992-09-24"),
      emergencyContact: "9876500004",
    },
    {
      name: "Vikram Malhotra",
      email: "vikram.malhotra@example.com",
      phone: "9876500005",
      bloodGroup: "A+",
      gender: "MALE",
      city: "Hyderabad",
      address: "Plot 88, Kavuri Hills Phase 2, Gachibowli, Hyderabad",
      dateOfBirth: new Date("1965-02-18"),
      emergencyContact: "9876500006",
    },
    {
      name: "Sunita Devi",
      email: "sunita.devi@example.com",
      phone: "9876500007",
      bloodGroup: "AB+",
      gender: "FEMALE",
      city: "Secunderabad",
      address: "14/B, Marredpally Main Road, Secunderabad",
      dateOfBirth: new Date("1954-11-05"),
      emergencyContact: "9876500008",
    },
    {
      name: "Priya Nair",
      email: "priya.nair@example.com",
      phone: "9876500009",
      bloodGroup: "O-",
      gender: "FEMALE",
      city: "Hyderabad",
      address: "Tower 3, Apt 1102, Aparna Sarovar, Nallagandla, Hyderabad",
      dateOfBirth: new Date("1996-07-30"),
      emergencyContact: "9876500010",
    },
    {
      name: "Rajesh Verma",
      email: "rajesh.verma@example.com",
      phone: "9876500011",
      bloodGroup: "B-",
      gender: "MALE",
      city: "Hyderabad",
      address: "B-203, My Home Bhooja, HITEC City, Hyderabad",
      dateOfBirth: new Date("1983-04-14"),
      emergencyContact: "9876500012",
    },
  ];

  const createdPatients = [];
  for (const p of patientData) {
    let user = await prisma.user.findUnique({ where: { email: p.email } });
    if (!user) {
      user = await prisma.user.create({
        data: {
          name: p.name,
          email: p.email,
          phone: p.phone,
          passwordHash,
          role: "PATIENT",
        },
      });
    }

    let profile = await prisma.patientProfile.findUnique({ where: { userId: user.id } });
    if (!profile) {
      profile = await prisma.patientProfile.create({
        data: {
          userId: user.id,
          dateOfBirth: p.dateOfBirth,
          gender: p.gender,
          bloodGroup: p.bloodGroup,
          address: p.address,
          city: p.city,
          state: "Telangana",
          emergencyContact: p.emergencyContact,
        },
      });
    }
    createdPatients.push({ user, profile });
  }

  console.log(`Created/Verified ${createdPatients.length} patients.`);

  // 4. Seed Essential Medicines & Comparison Prices
  const medicinesData = [
    {
      name: "Paracetamol 650mg (Dolo 650)",
      genericName: "Paracetamol",
      strength: "650 mg",
      dosageForm: "Tablet",
      prices: [
        { pharmacy: "Jan Aushadhi Kendra", price: 12.5 },
        { pharmacy: "Apollo Pharmacy", price: 34.0 },
        { pharmacy: "MedPlus", price: 32.5 },
        { pharmacy: "Tata 1mg", price: 30.0 },
        { pharmacy: "Netmeds", price: 31.0 },
      ],
    },
    {
      name: "Amoxicillin & Potassium Clavulanate (Augmentin 625 Duo)",
      genericName: "Amoxicillin + Clavulanic Acid",
      strength: "500 mg + 125 mg",
      dosageForm: "Tablet",
      prices: [
        { pharmacy: "Jan Aushadhi Kendra", price: 58.0 },
        { pharmacy: "Apollo Pharmacy", price: 204.5 },
        { pharmacy: "MedPlus", price: 195.0 },
        { pharmacy: "Tata 1mg", price: 188.0 },
        { pharmacy: "Netmeds", price: 192.0 },
      ],
    },
    {
      name: "Metformin 500mg (Glycomet)",
      genericName: "Metformin Hydrochloride",
      strength: "500 mg",
      dosageForm: "Tablet",
      prices: [
        { pharmacy: "Jan Aushadhi Kendra", price: 8.0 },
        { pharmacy: "Apollo Pharmacy", price: 28.5 },
        { pharmacy: "MedPlus", price: 26.0 },
        { pharmacy: "Tata 1mg", price: 24.5 },
      ],
    },
    {
      name: "Atorvastatin 10mg (Atorva)",
      genericName: "Atorvastatin Calcium",
      strength: "10 mg",
      dosageForm: "Tablet",
      prices: [
        { pharmacy: "Jan Aushadhi Kendra", price: 14.0 },
        { pharmacy: "Apollo Pharmacy", price: 92.0 },
        { pharmacy: "MedPlus", price: 88.0 },
        { pharmacy: "Tata 1mg", price: 84.0 },
      ],
    },
    {
      name: "Azithromycin 500mg (Azee 500)",
      genericName: "Azithromycin",
      strength: "500 mg",
      dosageForm: "Tablet",
      prices: [
        { pharmacy: "Jan Aushadhi Kendra", price: 32.0 },
        { pharmacy: "Apollo Pharmacy", price: 122.0 },
        { pharmacy: "MedPlus", price: 118.0 },
        { pharmacy: "Tata 1mg", price: 112.0 },
      ],
    },
    {
      name: "Pantoprazole 40mg (Pan 40)",
      genericName: "Pantoprazole Sodium",
      strength: "40 mg",
      dosageForm: "Tablet",
      prices: [
        { pharmacy: "Jan Aushadhi Kendra", price: 11.0 },
        { pharmacy: "Apollo Pharmacy", price: 145.0 },
        { pharmacy: "MedPlus", price: 138.0 },
        { pharmacy: "Tata 1mg", price: 130.0 },
      ],
    },
    {
      name: "Telmisartan 40mg (Telma 40)",
      genericName: "Telmisartan",
      strength: "40 mg",
      dosageForm: "Tablet",
      prices: [
        { pharmacy: "Jan Aushadhi Kendra", price: 16.0 },
        { pharmacy: "Apollo Pharmacy", price: 118.0 },
        { pharmacy: "MedPlus", price: 112.0 },
        { pharmacy: "Tata 1mg", price: 105.0 },
      ],
    },
    {
      name: "Cetirizine 10mg (Cetzine)",
      genericName: "Cetirizine Hydrochloride",
      strength: "10 mg",
      dosageForm: "Tablet",
      prices: [
        { pharmacy: "Jan Aushadhi Kendra", price: 6.5 },
        { pharmacy: "Apollo Pharmacy", price: 22.0 },
        { pharmacy: "MedPlus", price: 20.0 },
        { pharmacy: "Tata 1mg", price: 18.0 },
      ],
    },
  ];

  const createdMedicines = [];
  for (const m of medicinesData) {
    let med = await prisma.medicine.findFirst({ where: { name: m.name } });
    if (!med) {
      med = await prisma.medicine.create({
        data: {
          name: m.name,
          genericName: m.genericName,
          strength: m.strength,
          dosageForm: m.dosageForm,
        },
      });
      for (const p of m.prices) {
        await prisma.medicinePrice.create({
          data: {
            medicineId: med.id,
            pharmacy: p.pharmacy,
            price: p.price,
          },
        });
      }
    }
    createdMedicines.push(med);
  }
  console.log(`Seeded ${createdMedicines.length} medicines with comparative pharmacy prices.`);

  // 5. Seed Government Healthcare Schemes
  const schemesData = [
    {
      name: "Ayushman Bharat PM-JAY",
      code: "PMJAY",
      description: "National health protection scheme providing ₹5 lakh annual coverage per family for secondary and tertiary care hospitalization.",
      authority: "National Health Authority (NHA), Govt of India",
    },
    {
      name: "Aarogyasri Health Scheme",
      code: "AAROGYASRI",
      description: "State government cashless treatment scheme for low-income families covering catastrophic illness and surgical interventions.",
      authority: "Aarogyasri Health Care Trust, Telangana",
    },
    {
      name: "Central Government Health Scheme (CGHS)",
      code: "CGHS",
      description: "Comprehensive medical care facility for Central Government employees and pensioners.",
      authority: "Ministry of Health and Family Welfare, Govt of India",
    },
    {
      name: "Employees' State Insurance (ESIC)",
      code: "ESIC",
      description: "Social security and health insurance scheme for Indian workers providing full medical care and sickness benefits.",
      authority: "Ministry of Labour and Employment, Govt of India",
    },
  ];

  for (const s of schemesData) {
    const existing = await prisma.scheme.findFirst({ where: { code: s.code } });
    if (!existing) {
      await prisma.scheme.create({ data: s });
    }
  }
  console.log("Seeded government healthcare schemes.");

  // 6. Seed Treatments linked to hospitals
  const hospitals = await prisma.hospital.findMany({ take: 3 });
  if (hospitals.length > 0) {
    const primaryHospital = hospitals[0];
    const treatmentsData = [
      {
        name: "Cardiac Angioplasty (Single Stent)",
        category: "Cardiology",
        description: "Minimally invasive procedure to open blocked coronary arteries including drug-eluting stent.",
        minCost: 110000,
        maxCost: 175000,
      },
      {
        name: "Total Knee Replacement (Unilateral)",
        category: "Orthopedics",
        description: "Surgical replacement of knee joint with imported prosthetic implant, 4-day inpatient stay.",
        minCost: 160000,
        maxCost: 240000,
      },
      {
        name: "Laparoscopic Cholecystectomy (Gallbladder)",
        category: "General Surgery",
        description: "Keyhole surgery to remove the gallbladder, minimal scarring and 24-48hr recovery.",
        minCost: 55000,
        maxCost: 85000,
      },
      {
        name: "Normal Childbirth / Delivery Package",
        category: "Obstetrics & Gynecology",
        description: "Comprehensive 3-day maternity package with labor care, pediatrician consultation, and nursery stay.",
        minCost: 35000,
        maxCost: 55000,
      },
      {
        name: "MRI Brain with Contrast (3 Tesla)",
        category: "Radiology & Imaging",
        description: "High-resolution neuroimaging scan with contrast agent and radiologist report.",
        minCost: 7500,
        maxCost: 12000,
      },
      {
        name: "Hemodialysis (Single Session)",
        category: "Nephrology",
        description: "Single outpatient hemodialysis session with dialyzer reuse and nephrology nursing care.",
        minCost: 1800,
        maxCost: 2800,
      },
    ];

    for (const t of treatmentsData) {
      const existing = await prisma.treatment.findFirst({
        where: { hospitalId: primaryHospital.id, name: t.name },
      });
      if (!existing) {
        await prisma.treatment.create({
          data: {
            hospitalId: primaryHospital.id,
            name: t.name,
            category: t.category,
            description: t.description,
            minCost: t.minCost,
            maxCost: t.maxCost,
          },
        });
      }
    }
    console.log("Seeded hospital treatment packages.");
  }

  // 7. Seed Diverse Appointments for Dr. Boda Prasanna
  // Clean up any stale test appointment conflicts first if needed, or append unique dates
  const now = new Date();
  const makeDate = (hoursFromNow) => new Date(now.getTime() + hoursFromNow * 3600 * 1000);

  const sampleAppointments = [
    {
      patientIndex: 0, // Ramesh Patel
      appointmentAt: makeDate(2), // 2 hours from now
      reason: "Persistent high blood pressure (155/95) with recurring morning headaches",
      status: "PENDING",
    },
    {
      patientIndex: 1, // Ananya Sharma
      appointmentAt: makeDate(4), // 4 hours from now
      reason: "Post-viral respiratory cough lasting 2 weeks, chest congestion and fatigue",
      status: "PENDING",
    },
    {
      patientIndex: 2, // Vikram Malhotra
      appointmentAt: makeDate(24), // Tomorrow morning
      reason: "Type 2 Diabetes quarterly follow-up and HbA1c review (recent reading 8.4%)",
      status: "CONFIRMED",
    },
    {
      patientIndex: 3, // Sunita Devi
      appointmentAt: makeDate(28), // Tomorrow afternoon
      reason: "Joint pain in bilateral knees and lower back stiffness with reduced mobility",
      status: "CONFIRMED",
    },
    {
      patientIndex: 4, // Priya Nair
      appointmentAt: makeDate(-48), // 2 days ago
      reason: "Acute migraine with aura and nausea - prescribed prophylaxis and lifestyle counseling",
      status: "COMPLETED",
    },
    {
      patientIndex: 5, // Rajesh Verma
      appointmentAt: makeDate(-24), // Yesterday
      reason: "Gastroenteritis symptoms: acid reflux, dyspepsia, and bloating post antibiotics",
      status: "COMPLETED",
    },
  ];

  for (const appt of sampleAppointments) {
    const patientObj = createdPatients[appt.patientIndex];
    if (!patientObj) continue;

    // Check if appointment already exists for this patient and doctor
    const existing = await prisma.appointment.findFirst({
      where: {
        patientId: patientObj.profile.id,
        doctorId: drPrasanna.id,
        reason: appt.reason,
      },
    });

    if (!existing) {
      await prisma.appointment.create({
        data: {
          patientId: patientObj.profile.id,
          doctorId: drPrasanna.id,
          appointmentAt: appt.appointmentAt,
          reason: appt.reason,
          status: appt.status,
        },
      });
    }
  }
  console.log("Seeded 6 diverse clinical appointments for Dr. Boda Prasanna.");

  // 8. Seed Doorstep Home Visits for Dr. Boda Prasanna
  const sampleHomeVisits = [
    {
      patientIndex: 3, // Sunita Devi (Elderly)
      scheduledAt: makeDate(5),
      address: "14/B, Marredpally Main Road, Near St. John's Church, Secunderabad",
      reason: "Senior citizen with limited mobility requiring bedside blood pressure and vitals evaluation",
      status: "REQUESTED",
    },
    {
      patientIndex: 2, // Vikram Malhotra
      scheduledAt: makeDate(26),
      address: "Plot 88, Kavuri Hills Phase 2, Near D-Mart, Gachibowli, Hyderabad",
      reason: "Diabetic foot sensation examination and post-operative surgical wound inspection",
      status: "ACCEPTED",
    },
    {
      patientIndex: 0, // Ramesh Patel
      scheduledAt: makeDate(1),
      address: "Flat 402, Green Meadows, Behind Inorbit Mall, Madhapur, Hyderabad",
      reason: "Acute vertigo and unsteady gait, patient unable to travel to clinic",
      status: "IN_PROGRESS",
    },
    {
      patientIndex: 5, // Rajesh Verma
      scheduledAt: makeDate(-36),
      address: "B-203, My Home Bhooja, Silpa Gram Craft Village Road, HITEC City, Hyderabad",
      reason: "Follow-up recovery check after acute dehydrating gastroenteritis",
      status: "COMPLETED",
    },
  ];

  for (const visit of sampleHomeVisits) {
    const patientObj = createdPatients[visit.patientIndex];
    if (!patientObj) continue;

    const existing = await prisma.homeVisit.findFirst({
      where: {
        patientId: patientObj.profile.id,
        doctorId: drPrasanna.id,
        address: visit.address,
      },
    });

    if (!existing) {
      await prisma.homeVisit.create({
        data: {
          patientId: patientObj.profile.id,
          doctorId: drPrasanna.id,
          scheduledAt: visit.scheduledAt,
          address: visit.address,
          reason: visit.reason,
          status: visit.status,
        },
      });
    }
  }
  console.log("Seeded 4 doorstep home visits across status lifecycle.");

  // 9. Seed Medical Records & Sample Prescriptions for completed appointments
  const completedPatient = createdPatients[4]; // Priya Nair
  if (completedPatient && createdMedicines.length > 0) {
    const existingRec = await prisma.medicalRecord.findFirst({
      where: { patientId: completedPatient.profile.id },
    });
    if (!existingRec) {
      await prisma.medicalRecord.create({
        data: {
          patientId: completedPatient.profile.id,
          title: "Outpatient Clinical Consultation - Acute Migraine",
          description: "Patient presented with unilateral throbbing headache, photophobia, and nausea.",
          diagnosis: "Episodic Migraine without Aura (ICD-10 G43.0)",
        },
      });
    }

    const existingRx = await prisma.prescription.findFirst({
      where: { patientId: completedPatient.profile.id },
    });
    if (!existingRx) {
      await prisma.prescription.create({
        data: {
          patientId: completedPatient.profile.id,
          medicineId: createdMedicines[0].id, // Paracetamol
          dosage: "650 mg",
          frequency: "SOS (As needed, max 3 times daily)",
          duration: "5 days",
        },
      });
    }
  }

  console.log("Comprehensive healthcare data seeding completed successfully!");
}

seedData()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
