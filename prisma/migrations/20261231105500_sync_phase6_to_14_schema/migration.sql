-- AlterTable
ALTER TABLE "AmbulanceDriver" ADD COLUMN     "experienceYears" INTEGER,
ADD COLUMN     "hospitalId" TEXT,
ADD COLUMN     "isOnline" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "licenseExpiry" TIMESTAMP(3),
ADD COLUMN     "rejectionReason" TEXT,
ADD COLUMN     "verificationStatus" "HospitalVerificationStatus" NOT NULL DEFAULT 'PENDING';

-- AlterTable
ALTER TABLE "EmergencyRequest" ADD COLUMN     "requestType" TEXT NOT NULL DEFAULT 'SOS';

-- AlterTable
ALTER TABLE "Hospital" ADD COLUMN     "bedInventoryRejectionReason" TEXT,
ADD COLUMN     "bedInventoryStatus" "HospitalVerificationStatus" NOT NULL DEFAULT 'PENDING';

-- CreateTable
CREATE TABLE "EmergencyHospitalNotification" (
    "id" TEXT NOT NULL,
    "emergencyRequestId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "requiredWard" TEXT NOT NULL DEFAULT 'EMERGENCY',
    "emergencyType" TEXT,
    "triagePriority" TEXT NOT NULL DEFAULT 'HIGH',
    "distanceKm" DECIMAL(8,2),
    "clinicalInfo" JSONB,
    "rejectionReason" TEXT,
    "respondedByUserId" TEXT,
    "respondedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "notifiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmergencyHospitalNotification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClinicalTriageAssessment" (
    "id" TEXT NOT NULL,
    "emergencyId" TEXT NOT NULL,
    "hospitalId" TEXT,
    "assessorId" TEXT,
    "assessorName" TEXT,
    "bpSystolic" INTEGER,
    "bpDiastolic" INTEGER,
    "heartRate" INTEGER,
    "spo2" INTEGER,
    "respiratoryRate" INTEGER,
    "temperature" DOUBLE PRECISION,
    "consciousnessLevel" TEXT,
    "painScore" INTEGER,
    "symptoms" TEXT,
    "symptomDuration" TEXT,
    "medicalHistory" TEXT,
    "allergies" TEXT,
    "currentMedications" TEXT,
    "pregnancyStatus" TEXT,
    "observations" TEXT,
    "redFlags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "recommendedLevel" INTEGER NOT NULL DEFAULT 3,
    "assignedLevel" INTEGER NOT NULL DEFAULT 3,
    "overrideReason" TEXT,
    "confirmedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClinicalTriageAssessment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HospitalBed" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "ward" TEXT NOT NULL,
    "bedNumber" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'AVAILABLE',
    "oxygenSupported" BOOLEAN NOT NULL DEFAULT false,
    "patientId" TEXT,
    "patientName" TEXT,
    "admittingDoctorId" TEXT,
    "admittingDoctor" TEXT,
    "department" TEXT,
    "admissionReason" TEXT,
    "emergencyId" TEXT,
    "admittedAt" TIMESTAMP(3),
    "reservedUntil" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HospitalBed_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EmergencyHospitalNotification_hospitalId_status_idx" ON "EmergencyHospitalNotification"("hospitalId", "status");

-- CreateIndex
CREATE INDEX "EmergencyHospitalNotification_emergencyRequestId_status_idx" ON "EmergencyHospitalNotification"("emergencyRequestId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "EmergencyHospitalNotification_emergencyRequestId_hospitalId_key" ON "EmergencyHospitalNotification"("emergencyRequestId", "hospitalId");

-- CreateIndex
CREATE INDEX "ClinicalTriageAssessment_emergencyId_idx" ON "ClinicalTriageAssessment"("emergencyId");

-- CreateIndex
CREATE INDEX "ClinicalTriageAssessment_hospitalId_idx" ON "ClinicalTriageAssessment"("hospitalId");

-- CreateIndex
CREATE INDEX "HospitalBed_hospitalId_ward_idx" ON "HospitalBed"("hospitalId", "ward");

-- CreateIndex
CREATE INDEX "HospitalBed_hospitalId_status_idx" ON "HospitalBed"("hospitalId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "HospitalBed_hospitalId_bedNumber_key" ON "HospitalBed"("hospitalId", "bedNumber");

-- AddForeignKey
ALTER TABLE "EmergencyHospitalNotification" ADD CONSTRAINT "EmergencyHospitalNotification_emergencyRequestId_fkey" FOREIGN KEY ("emergencyRequestId") REFERENCES "EmergencyRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmergencyHospitalNotification" ADD CONSTRAINT "EmergencyHospitalNotification_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE CASCADE ON UPDATE CASCADE;

