-- CreateTable
CREATE TABLE "DoctorHospitalAffiliation" (
    "id" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "verificationStatus" "HospitalVerificationStatus" NOT NULL DEFAULT 'PENDING',
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "department" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DoctorHospitalAffiliation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DoctorHospitalAffiliation_doctorId_idx" ON "DoctorHospitalAffiliation"("doctorId");

-- CreateIndex
CREATE INDEX "DoctorHospitalAffiliation_hospitalId_idx" ON "DoctorHospitalAffiliation"("hospitalId");

-- CreateIndex
CREATE INDEX "DoctorHospitalAffiliation_verificationStatus_idx" ON "DoctorHospitalAffiliation"("verificationStatus");

-- CreateIndex
CREATE UNIQUE INDEX "DoctorHospitalAffiliation_doctorId_hospitalId_key" ON "DoctorHospitalAffiliation"("doctorId", "hospitalId");

-- AddForeignKey
ALTER TABLE "DoctorHospitalAffiliation" ADD CONSTRAINT "DoctorHospitalAffiliation_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "DoctorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DoctorHospitalAffiliation" ADD CONSTRAINT "DoctorHospitalAffiliation_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE CASCADE ON UPDATE CASCADE;
