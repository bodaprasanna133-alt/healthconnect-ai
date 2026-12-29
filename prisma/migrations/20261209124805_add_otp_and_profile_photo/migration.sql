-- AlterTable
ALTER TABLE "Appointment" ADD COLUMN     "completionOtpAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "completionOtpExpiresAt" TIMESTAMP(3),
ADD COLUMN     "completionOtpHash" TEXT,
ADD COLUMN     "completionOtpLastSentAt" TIMESTAMP(3),
ADD COLUMN     "completionStatus" TEXT,
ADD COLUMN     "completionVerifiedAt" TIMESTAMP(3),
ADD COLUMN     "consultationType" TEXT NOT NULL DEFAULT 'HOSPITAL';

-- AlterTable
ALTER TABLE "DoctorProfile" ADD COLUMN     "consultationTypes" TEXT[] DEFAULT ARRAY['HOSPITAL', 'VIDEO']::TEXT[],
ADD COLUMN     "department" TEXT,
ADD COLUMN     "profilePhotoUrl" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "phoneVerified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "phoneVerifiedAt" TIMESTAMP(3),
ADD COLUMN     "profilePhotoUrl" TEXT;

-- CreateTable
CREATE TABLE "OtpVerification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastSentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OtpVerification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OtpVerification_userId_purpose_idx" ON "OtpVerification"("userId", "purpose");

-- CreateIndex
CREATE INDEX "OtpVerification_phone_purpose_idx" ON "OtpVerification"("phone", "purpose");

-- AddForeignKey
ALTER TABLE "OtpVerification" ADD CONSTRAINT "OtpVerification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
