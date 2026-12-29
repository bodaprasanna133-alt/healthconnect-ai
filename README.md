# HealthConnect AI

An integrated digital healthcare platform unifying medical report intelligence, longitudinal health screening, hospital cost transparency, government scheme discovery, and emergency response logistics with real-time ambulance tracking.

---

## 🚀 Key Features by Role

- **Patient**:
  - Upload diagnostic lab reports (PDF/images) with automated OCR parameter extraction and plain-language summaries.
  - Multi-organ AI health screening and longitudinal biomarker trend analytics.
  - Search hospitals by specialty, compare procedure costs, and review empanelled government schemes (PM-JAY, Aarogyasri, CGHS, ESIC).
  - One-tap Emergency SOS with live ambulance GPS tracking.
- **Doctor**:
  - Manage daily OPD practice queues and appointment schedules.
  - Review authorized patient clinical histories, lab reports, and vitals (protected by consent/appointment guards).
  - Prescribe medications and record diagnosis notes.
- **Hospital Admin**:
  - Triage incoming emergency requests in real time.
  - Manage and dispatch hospital ambulance fleet.
  - Maintain hospital profile, specialties, and empanelled healthcare schemes.
- **Ambulance Driver**:
  - Mobile active dispatch console with patient pickup coordinates.
  - Step-by-step state machine (`DISPATCHED` ➔ `EN_ROUTE` ➔ `ARRIVED` ➔ `PATIENT_PICKED_UP` ➔ `COMPLETED`).
  - Live GPS telemetry broadcasting.
- **System Admin**:
  - Platform-wide governance, doctor credential verification, hospital empanelment, and security audit logs.

---

## 🛠️ Prerequisites

- **Node.js**: v18.0.0 or higher (v20+ / v24 recommended)
- **PostgreSQL**: v14.0 or higher
- **npm**: v9.0.0 or higher

---

## ⚙️ Environment Configuration

1. Copy the example environment template into `.env` at the project root:
   ```bash
   cp .env.example .env
   ```
2. Configure your PostgreSQL connection string and secure JWT secret in `.env`:
   ```ini
   # Database Connection
   DATABASE_URL="postgresql://<username>:<password>@localhost:5432/healthconnect?schema=public"

   # Authentication Secret
   JWT_SECRET="your_secure_random_jwt_secret_key_minimum_32_chars"
   JWT_EXPIRES_IN="7d"

   # Server & Client Ports
   PORT=5000
   CLIENT_URL="http://localhost:5173"

   # Frontend Client Variables (Vite)
   VITE_API_BASE_URL="http://localhost:5000/api"
   VITE_API_URL="http://localhost:5000/api"
   VITE_SOCKET_URL="http://localhost:5000"
   ```

*Note: Never commit real database credentials or API secrets to version control. Keep `.env` strictly in `.gitignore`.*

---

## 🗄️ Database Setup & Seeding

```bash
# 1. Install root dependencies
npm install

# 2. Install backend dependencies
cd server
npm install

# 3. Generate Prisma client
npx prisma generate --schema=../prisma/schema.prisma

# 4. Push schema to PostgreSQL database
npx prisma db push --schema=../prisma/schema.prisma

# 5. Seed baseline healthcare data (Hospitals, Doctors, Ambulances, Schemes)
node scripts/seedFullHealthcareData.js

# 6. Seed System Admin governance persona
node scripts/seedSystemAdmin.js
```

---

## 🖥️ Running the Application Locally

Run the backend and frontend in two separate terminal windows:

### Terminal 1: Backend API Server
```bash
cd server
npm run dev
```
*Backend API will start at `http://localhost:5000` with health check at `http://localhost:5000/api/health`.*

### Terminal 2: Frontend Client
```bash
cd client
npm install
npm run dev
```
*Frontend will start at `http://localhost:5173`.*

---

## 📦 Production Build

To build the client application for production:
```bash
cd client
npm run build
```
*Compiles TypeScript and bundles production-optimized assets in `client/dist`.*

---

## 🧪 Automated Test Suites

HealthConnect AI includes comprehensive automated regression suites:

```bash
cd server

# Phase 1: Medical Report OCR & Intelligence (27 assertions)
node scripts/test_medical_report_suite.js

# Phase 2: AI Health Screening & Longitudinal Trends (12 assertions)
node scripts/test_screening_suite.js

# Phase 3: Hospital Discovery, Cost Comparison & Schemes (79 assertions)
node scripts/verifyPhase3FullSuite.js

# Phase 4: Emergency Response & Paramedic Workflow (43 assertions)
node scripts/verifyPhase4FullSuite.js

# Phase 5: Multi-Role Integration & Release Readiness Audit (87 assertions)
node scripts/verifyPhase5AuditSuite.js

# End-to-End Emergency Demonstration Pipeline (7 stages)
node scripts/demoEmergencyWorkflow.js
```

---

## ⚠️ Disclosures & Disclaimers

1. **Simulated GPS Telemetry**: Real-time vehicle coordinates and breadcrumbs utilize simulated telemetry along metropolitan transit corridors for demonstration purposes.
2. **Demonstration Tariff Data**: Hospital procedure prices and scheme coverage bounds represent reference baseline estimates from stored tariff disclosures. They do not constitute legally binding medical quotations.
3. **Non-Clinical Certification**: While the platform enforces strict IDOR and RBAC protections, HealthConnect AI is an educational hackathon demonstration platform and has not undergone formal statutory certification (HIPAA, GDPR, DISHA) for production clinical deployment.
