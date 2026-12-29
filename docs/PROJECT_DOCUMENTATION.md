# HealthConnect AI — Comprehensive Project Documentation

---

## 1. Project Abstract & Problem Statement

### Abstract
**HealthConnect AI** is an integrated, multi-role digital health platform designed to unify medical report intelligence, longitudinal health screening, hospital cost transparency, government scheme discovery, and emergency response logistics into a single cohesive operating system. Built with modern web technologies, relational persistence, real-time WebSocket communication, and optical character recognition (OCR), HealthConnect AI bridges the critical divide between patients, healthcare providers, emergency responders, and hospital administrators.

### Problem Statement
In developing and emerging healthcare ecosystems, healthcare delivery suffers from severe structural fragmentation:
1. **Unreadable Medical Reports & Asymmetric Information**: Diagnostic laboratory reports and discharge summaries are laden with clinical terminology and unstructured numeric tables. Patients struggle to understand abnormal findings, risk markers, or necessary clinical follow-ups.
2. **Opaque Hospital Charges & Out-of-Pocket Burdens**: Procedure and surgery tariffs vary wildly between private and public hospitals. Patients frequently encounter unexpected medical bills without clear itemization or comparative pricing.
3. **Underutilized Government Schemes**: Subsidized healthcare schemes such as Ayushman Bharat (PM-JAY), Aarogyasri, CGHS, and ESIC provide life-saving coverage limits (₹5,00,000+), yet patients lack transparent information regarding which nearby tertiary hospitals accept their specific scheme or what documentation is required.
4. **Disjointed Emergency Response & Dispatch Latency**: Emergency calls, triage assignment, ambulance routing, and hospital emergency room handovers frequently operate over disconnected telephone channels, leading to preventable delays during cardiac or trauma crises.

HealthConnect AI addresses these challenges through a centralized, transparent platform with role-based access control (RBAC) across five key healthcare stakeholders.

---

## 2. Objectives & Proposed Solution

### Objectives
- Provide automated OCR text extraction and clinical biomarker analysis from uploaded patient lab reports (PDF/images) with plain-language explanations.
- Enable automated multi-organ longitudinal screening tracking trends across hematologic, hepatic, renal, and cardiometabolic panels.
- Deliver an open hospital directory with procedure-level price comparison and empanelled government scheme eligibility requirements.
- Automate emergency SOS triage, hospital assignment, and real-time ambulance tracking with live GPS telemetry.
- Enforce strict role-based access control and patient consent verification across all API endpoints and clinical records.

### Proposed Solution Architecture

```mermaid
graph TD
    subgraph Client["Frontend Client (React 18 + Vite)"]
        UI_P[Patient Portal]
        UI_D[Doctor Console]
        UI_H[Hospital Command]
        UI_A[Ambulance Console]
        UI_S[System Admin Portal]
    end

    subgraph Server["Backend API Gateway (Express 5 + Node.js)"]
        Auth[JWT Auth & RBAC Middleware]
        DocRouter[Doctor & Appointment Engine]
        MedRouter[Medical OCR & Report Service]
        AiRouter[Screening & Trend Analytics]
        CostRouter[Cost & Scheme Engine]
        EmergRouter[Emergency Triage & State Machine]
        SocketServer[Socket.IO Real-Time Dispatch]
    end

    subgraph Data["Persistence & Services"]
        DB[(PostgreSQL via Prisma ORM)]
        OCR[Tesseract.js / PDFParse]
        FS[Secure Local Storage /uploads]
    end

    Client <-->|REST API / JSON| Server
    Client <-->|WebSockets /trip:* & /hospital:*| SocketServer
    Server --> DB
    MedRouter --> OCR
    MedRouter --> FS
```

---

## 3. Core Features & Five User Roles

HealthConnect AI implements five discrete role personas using the `UserRole` enum:

| Role Persona | Permitted Navigation & Interfaces | Key Capabilities | Security & Access Constraints |
| :--- | :--- | :--- | :--- |
| **PATIENT** | `/dashboard`<br>`/doctors`<br>`/appointments`<br>`/medical`<br>`/health-ai`<br>`/hospitals`<br>`/costs`<br>`/emergency` | • Search doctors and book consultations<br>• Upload medical reports and view AI extraction<br>• Run AI health screening and view longitudinal trends<br>• Compare surgery costs and government schemes<br>• Trigger emergency SOS and track assigned ambulance | Forbidden from hospital fleet management, driver consoles, and system admin APIs. |
| **DOCTOR** | `/doctor/dashboard`<br>`/doctor/appointments`<br>`/doctor/home-visits`<br>`/doctor/profile`<br>`/hospitals`<br>`/costs` | • Manage daily practice queue and appointments<br>• Review authorized patient clinical summaries<br>• Prescribe medications and record diagnosis notes<br>• Configure consultation fees and clinical specialty | Can only view patient clinical records if an active appointment or verified consent exists. Forbidden from hospital admin triage. |
| **HOSPITAL_ADMIN** | `/hospital/admin`<br>`/hospitals`<br>`/ambulance/track` | • Monitor hospital emergency triage queue<br>• Accept incoming requests and assign ambulances<br>• Manage hospital ambulance fleet availability<br>• Oversee hospital profile and empanelled schemes | Isolated to their own hospital's ambulances and requests. Cannot modify or assign other hospitals' fleet. |
| **AMBULANCE_DRIVER** | `/driver/dashboard`<br>`/ambulance/track`<br>`/hospitals` | • Receive live emergency dispatch alerts<br>• Progress state machine: Dispatched ➔ En Route ➔ Arrived ➔ Picked Up ➔ Completed<br>• Stream live GPS telemetry (lat, lng, speed, heading)<br>• Review hospital destination details | Can only update location and status for their currently assigned vehicle and active trip. |
| **SYSTEM_ADMIN** | `/admin/dashboard`<br>`/hospitals`<br>`/costs`<br>`/ambulance/track` | • Platform-wide governance dashboard<br>• Verify or reject doctor license registrations<br>• Empanel or review hospitals and empanelled schemes<br>• Inspect platform-wide audit logs and security trails | Administrative read-only and platform governance. Cannot impersonate patients or falsify clinical reports. |

---

## 4. Technology Stack & System Architecture

### Frontend
- **Framework**: React 18 with Vite build tool
- **Routing**: React Router v6 (`BrowserRouter`, protected route wrappers)
- **State & Context**: React Context API (`AuthContext` with persistent JWT storage)
- **Icons & UI**: Lucide React icons, Vanilla CSS custom design system with glassmorphism tokens
- **Maps & Geolocation**: Leaflet & React-Leaflet with OpenStreetMap tiles
- **Network**: Axios with request/response interceptors; Socket.IO client

### Backend
- **Runtime & Framework**: Node.js (v20+ / v24) with Express 5
- **Real-Time Communication**: Socket.IO with isolated room topology (`trip:${tripId}` and `hospital:${hospitalId}`)
- **Security & Middleware**: `helmet`, `cors`, `jsonwebtoken` (HMAC SHA-256), `bcryptjs`
- **File Uploads & OCR**: Multer disk storage, `pdf-parse`, `tesseract.js` (English OCR engine)
- **Validation**: Schema-level parameter validation and bounds checking

### Persistence
- **Database**: PostgreSQL (relational)
- **ORM**: Prisma ORM v7 with `@prisma/client` and connection pooling

---

## 5. Database Design & Entity Architecture

The relational schema is defined in [prisma/schema.prisma](file:///c:/Users/Prasanna/healthconnect-ai/prisma/schema.prisma):

```mermaid
erDiagram
    User ||--o| PatientProfile : "has"
    User ||--o| DoctorProfile : "has"
    User ||--o| HospitalAdminProfile : "has"
    User ||--o| DriverProfile : "has"

    PatientProfile ||--o{ Appointment : "books"
    DoctorProfile ||--o{ Appointment : "attends"
    Hospital ||--o{ Appointment : "hosts"

    PatientProfile ||--o{ MedicalRecord : "owns"
    PatientProfile ||--o{ MedicalReport : "owns"
    PatientProfile ||--o{ RiskAssessment : "evaluated"
    PatientProfile ||--o{ EmergencyRequest : "initiates"

    Hospital ||--o{ Ambulance : "maintains"
    Hospital ||--o{ Treatment : "offers"
    Hospital ||--o{ HospitalScheme : "empanelled"
    Scheme ||--o{ HospitalScheme : "covers"

    Ambulance ||--o| DriverProfile : "assigned"
    EmergencyRequest ||--o| AmbulanceTrip : "dispatches"
    Ambulance ||--o{ AmbulanceTrip : "operates"
    AmbulanceTrip ||--o{ AmbulanceLocation : "tracks"
```

### Core Data Models
- **`User`**: Base identity (email, password hash, role enum, phone, active status).
- **`PatientProfile`**: Demographic metadata, blood group, emergency contacts, medical history.
- **`DoctorProfile`**: Specialization, registration number, consultation fees, verification status (`PENDING`, `VERIFIED`, `REJECTED`).
- **`Hospital`**: Name, address, city, state, emergency availability flag, bed count, contact phone.
- **`Treatment`**: Medical/surgical procedure names, categories, minimum cost, maximum cost.
- **`Scheme` & `HospitalScheme`**: Government schemes (PM-JAY, Aarogyasri, CGHS, ESIC), coverage limits, requirements.
- **`EmergencyRequest`**: Priority (`CRITICAL`, `HIGH`, `MEDIUM`), symptoms, pickup coordinates, status lifecycle (`REQUESTED`, `HOSPITAL_ASSIGNED`, `AMBULANCE_ASSIGNED`, `RESOLVED`, `CANCELLED`).
- **`AmbulanceTrip`**: Trip state (`ASSIGNED`, `DISPATCHED`, `EN_ROUTE`, `ARRIVED`, `PATIENT_PICKED_UP`, `COMPLETED`, `CANCELLED`).
- **`AmbulanceLocation`**: GPS breadcrumb stream (latitude, longitude, speed, heading, timestamp).

---

## 6. Major API Endpoints Catalog

### Authentication & Profiles (`/api/auth`, `/api/patients`, `/api/doctors`)
- `POST /api/auth/register` — Register new user account with role selection.
- `POST /api/auth/login` — Authenticate credentials and receive signed JWT.
- `GET /api/auth/me` — Retrieve active authenticated user profile.
- `GET /api/doctors` — Public/patient doctor discovery with specialty filtering.
- `GET /api/doctors/:id` — Doctor detailed credentials and fees.

### Appointments (`/api/appointments`)
- `POST /api/appointments` — Book doctor consultation (Patient role).
- `GET /api/appointments/my` — Patient appointment history and status.
- `GET /api/appointments/doctor` — Doctor OPD practice queue.
- `PATCH /api/appointments/:id/cancel` — Cancel pending appointment.

### Medical Reports & Intelligence (`/api/medical`)
- `POST /api/medical/reports/upload` — Multipart document upload with OCR extraction.
- `GET /api/medical/reports` — Patient report catalog with abnormality badges.
- `GET /api/medical/reports/:id/analysis` — Extracted clinical measurements and plain-language summary.
- `GET /api/medical/reports/:id/file` — Secure document streaming (Patient owner or authorized Doctor).
- `GET /api/medical/patient/:patientId/summary` — Doctor clinical history review (requires appointment/consent).

### AI Health Screening & Risk Analytics (`/api/health-ai`)
- `GET /api/health-ai/screening/dashboard` — Organ risk assessment dashboard.
- `POST /api/health-ai/screening/run` — Trigger multi-panel clinical biomarker evaluation.
- `GET /api/health-ai/screening/trends` — Longitudinal trends for Hemoglobin, Fasting Glucose, etc.
- `GET /api/health-ai/risk-history` — Prior screening assessment logs.

### Hospital Discovery & Cost Intelligence (`/api/hospitals`, `/api/costs`)
- `GET /api/hospitals` — Search hospitals by city, specialty, or treatment.
- `GET /api/hospitals/:id` — Hospital profile, available treatments, and accepted schemes.
- `GET /api/costs/treatments` — Comparative surgery cost table across facilities.
- `GET /api/costs/schemes` — Empanelled government schemes with document checklists.

### Emergency Dispatch & Fleet Management (`/api/emergencies`, `/api/ambulances`)
- `POST /api/emergencies` — Patient emergency SOS initiation.
- `GET /api/emergencies/hospital` — Hospital command queue for incoming emergencies.
- `PATCH /api/emergencies/:id/accept` — Hospital accepts triage responsibility (`HOSPITAL_ASSIGNED`).
- `POST /api/emergencies/:id/assign-ambulance` — Dispatch hospital ambulance to request.
- `GET /api/ambulances/hospital` — Hospital fleet overview and status.
- `GET /api/ambulances/driver/active-trip` — Driver mobile active trip view.
- `PATCH /api/ambulances/trips/:id/status` — State machine transition (`DISPATCHED` ➔ `COMPLETED`).
- `POST /api/ambulances/trips/:id/location` — Driver GPS telemetry broadcast.
- `GET /api/ambulances/trips/:id` — Real-time tracking view with GPS breadcrumbs.

### System Administration (`/api/admin`)
- `GET /api/admin/dashboard` — Platform counters (Users, Hospitals, Emergencies, Trips).
- `GET /api/admin/doctors?status=VERIFIED` — Doctor credential verification queue.
- `GET /api/admin/hospitals?status=VERIFIED` — Hospital directory and verification status.
- `GET /api/admin/audit-logs` — Platform-wide security audit trails.

---

## 7. AI Medical Report Intelligence & Health Screening

```mermaid
flowchart LR
    A[Patient Uploads PDF/Image] --> B[Multer Secure Storage]
    B --> C{File Type}
    C -->|PDF| D[pdf-parse Text Extraction]
    C -->|Image| E[Tesseract.js OCR Engine]
    D --> F[Clinical Regex Parser]
    E --> F
    F --> G[Extract Biomarkers<br>Hb, WBC, Glucose, etc.]
    G --> H[Reference Range Evaluator<br>LOW / NORMAL / ELEVATED]
    H --> I[Plain-Language Summary Engine]
    I --> J[Append Mandatory Clinical Disclaimer]
    J --> K[Persist in DB & Cache]
    K --> L[Update Longitudinal Health Timeline]
```

### Safety and Transparency Principles
1. **No Hallucinated Diagnoses**: If an indicator is not detected or has missing bounds, the engine flags it honestly as `INSUFFICIENT_DATA` rather than guessing.
2. **Prominent Disclaimers**: Every report explanation and screening assessment includes an explicit clinical disclaimer: *"HealthConnect AI provides automated educational summaries and does not provide formal medical diagnosis or treatment orders."*

---

## 8. Hospital Discovery, Surgery Costs & Government Schemes

### Treatment Cost Transparency
Tariff schedules are indexed across hospitals with minimum and maximum estimated costs in INR (₹). For treatments where hospital disclosures are incomplete, the system displays honest missing-price indicators (*"Estimate upon clinical evaluation"*) without fabricating numerical figures.

### Empanelled Healthcare Schemes
- **AB PM-JAY**: ₹5,00,000 per family/year; secondary and tertiary care packages across empanelled hospitals. Required documents: Ayushman Golden Card, Aadhaar, Ration Card.
- **Dr. YSR Aarogyasri**: ₹5,00,000 to ₹10,00,000 for critical surgeries for BPL Food Security Card holders.
- **CGHS**: Central Government pensioners and employees with cashless hospitalizations.
- **ESIC**: Full coverage for insured formal industrial workers within statutory wage ceilings.

---

## 9. Emergency Dispatch & Ambulance Tracking Workflow

### State Machine Lifecycle

```
[Patient SOS] ──> REQUESTED
                     │
                     ▼ (Hospital Admin Accepts)
              HOSPITAL_ASSIGNED
                     │
                     ▼ (Hospital Admin Assigns Ambulance)
               [AmbulanceTrip Created: ASSIGNED]
                     │
                     ▼ (Driver acknowledges dispatch)
                 DISPATCHED
                     │
                     ▼ (Driver en route to pickup)
                  EN_ROUTE ─── (Streams live GPS telemetry)
                     │
                     ▼ (Paramedics arrive at scene)
                  ARRIVED
                     │
                     ▼ (Patient stabilized aboard vehicle)
              PATIENT_PICKED_UP
                     │
                     ▼ (Handover to Hospital Emergency Dept)
                  COMPLETED ───> [EmergencyRequest: RESOLVED]
                                 [Ambulance: AVAILABLE]
```

---

## 10. Automated Testing Results & Hackathon Limitations

### Test Suite Execution Summary
- **Phase 1 (Report Intelligence)**: 27 / 27 Passed (100%)
- **Phase 2 (AI Health Screening)**: 12 / 12 Passed (100%)
- **Phase 3 (Discovery & Costs)**: 79 / 79 Passed (100%)
- **Phase 4 (Emergency & Fleet)**: 43 / 43 Passed (100%)
- **Phase 5 (Release Readiness)**: 87 / 87 Passed (100%)
- **Demo Pipeline Script**: 7 / 7 Passed (100%)
- **Total Automated Assertions**: **255 Passed | 0 Failed (100% Pass Rate)**

### Explicit Disclosures & Project Limitations
1. **Simulated Telemetry**: Driver GPS tracking utilizes simulated coordinate breadcrumbs along Hyderabad metropolitan corridors rather than hardware-integrated OBD-II vehicle transponders.
2. **Demonstration Hospital Tariffs**: Surgery costs and scheme empanelments represent baseline reference demonstration schedules.
3. **No Statutory Clinical Certification**: HealthConnect AI incorporates IDOR prevention and role guards, but has not undergone formal regulatory auditing for HIPAA, GDPR, or Indian DISHA compliance.

---

## 11. Setup, Environment & Execution Instructions

### Prerequisites
- Node.js v18.0.0 or higher (Node v20+ / v24 recommended)
- PostgreSQL 14+ database instance
- npm v9+

### Environment Configuration
Create a `.env` file in the project root based on [.env.example](file:///c:/Users/Prasanna/healthconnect-ai/.env.example):

```ini
PORT=5000
CLIENT_URL=http://localhost:5173
DATABASE_URL="postgresql://<user>:<password>@<host>:5432/healthconnect?schema=public"
JWT_SECRET="<your_jwt_secret_key_minimum_32_characters>"
JWT_EXPIRES_IN="7d"

VITE_API_BASE_URL="http://localhost:5000/api"
VITE_API_URL="http://localhost:5000/api"
VITE_SOCKET_URL="http://localhost:5000"
```

### Setup Steps
```bash
# 1. Install root dependencies
npm install

# 2. Install server dependencies
cd server
npm install

# 3. Generate Prisma client & sync schema
npx prisma generate --schema=../prisma/schema.prisma

# 4. Install client dependencies
cd ../client
npm install

# 5. Start development servers
# Terminal 1: Backend API
cd ../server
npm run dev

# Terminal 2: Frontend Client
cd ../client
npm run dev
```
Open your browser at `http://localhost:5173`.
