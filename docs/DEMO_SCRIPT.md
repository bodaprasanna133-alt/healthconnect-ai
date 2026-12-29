# HealthConnect AI — Live Hackathon Demonstration Script (5–7 Minutes)

---

## Pre-Demo Checklist (Execute 5 Minutes Before Pitch)

1. **Verify Backend is Running**:
   - Check `http://localhost:5000/api/health` ➔ should return `{ success: true, message: "HealthConnect API is running" }`.
2. **Verify Frontend is Running**:
   - Check `http://localhost:5173` ➔ should load the HealthConnect AI homepage.
3. **Open 3 Browser Windows/Tabs**:
   - **Tab 1 (Patient)**: `http://localhost:5173/login`
   - **Tab 2 (Hospital Admin - Incognito)**: `http://localhost:5173/login`
   - **Tab 3 (Ambulance Driver - Separate Profile or Window)**: `http://localhost:5173/login`
4. **Demo Personas Reference (Do not display passwords on screen)**:
   - Patient: `ramesh.patel@example.com`
   - Hospital Admin: `apollo.admin@healthconnect.ai`
   - Ambulance Driver: `ramesh.driver@healthconnect.ai`
   - Doctor: `prasanna11@gmail.com`
   - System Admin: `admin@healthconnect.ai`

---

## Demonstration Script & Step-by-Step Flow

```
+-----------------------------------------------------------------------------------------+
| TIMELINE | ROLE              | PAGE ROUTE          | KEY ACTION                         |
+----------+-------------------+---------------------+------------------------------------+
| 0:00     | Presenter         | / (Home)            | Platform Overview & Architecture   |
| 1:00     | Patient           | /costs & /hospitals | Surgery Costs & Scheme Empanelment |
| 2:15     | Patient           | /medical & /health-ai| OCR Lab Report & Health Trends    |
| 3:30     | Patient           | /emergency          | Initiate Emergency SOS Request     |
| 4:15     | Hospital Admin    | /hospital/admin     | Triage Accept & Ambulance Dispatch |
| 5:00     | Ambulance Driver  | /driver/dashboard   | State Machine Progression & GPS    |
| 6:00     | System Admin      | /admin/dashboard    | Platform Governance & Audit Logs   |
| 6:30     | Presenter         | Slide Deck          | Summary & Q&A                      |
+-----------------------------------------------------------------------------------------+
```

---

### Phase 1: Platform Overview & Problem Setup (0:00 – 1:00)

- **Route**: `http://localhost:5173/`
- **Action**: Show landing page with glassmorphic cards, active navigation, and Emergency SOS button.
- **Talking Points**:
  - *"Welcome to HealthConnect AI. We set out to solve healthcare's biggest transparency issues: opaque costs, confusing lab reports, and emergency dispatch latency."*
  - *"Notice the top navigation: we support five interconnected roles with strict role-based access control."*
- **Expected Result**: Clean landing page loads with modern layout and zero console errors.

---

### Phase 2: Treatment Costs & Government Schemes (1:00 – 2:15)

- **Route**: Log in as Patient (`ramesh.patel@example.com`), then navigate to `/costs`.
- **Action**:
  1. Type *"Knee"* or *"Angioplasty"* into the search box.
  2. Point out the side-by-side comparison between Apollo Hospitals, Care Hospital, and Yashoda Hospitals.
  3. Scroll down to the Government Schemes section; click on **Ayushman Bharat (PM-JAY)**.
  4. Highlight the ₹5,00,000 coverage limit and the required documents list (Golden card, Aadhaar, Ration Card).
- **Talking Points**:
  - *"Before HealthConnect AI, finding the cost of a knee surgery required hours on the phone. Here, patients see clear tariff estimates side-by-side."*
  - *"Crucially, we link procedures directly to empanelled government schemes like PM-JAY and Aarogyasri, showing families exactly which documents to bring."*
- **Expected Result**: Interactive cards filter dynamically; scheme modal displays official authorities and coverage bounds.

---

### Phase 3: AI Medical Report Intelligence & Screening (2:15 – 3:30)

- **Route**: Click *"Records"* (`/medical`) in the navigation bar.
- **Action**:
  1. Show the uploaded complete blood count (CBC) report card.
  2. Click *"View Analysis"*.
  3. Point out extracted quantitative biomarkers: Hemoglobin (11.2 g/dL - LOW), WBC (12,400 /cumm - ELEVATED).
  4. Show the plain-language explanation and the prominent medical disclaimer.
  5. Navigate to `/health-ai` to demonstrate longitudinal health screening trends over time.
- **Talking Points**:
  - *"When a patient uploads their diagnostic report, our OCR engine parses the values and flags abnormal readings without inventing a diagnosis."*
  - *"Notice our ethical safety guardrail: clear medical disclaimers on every report advising consultation with a certified doctor."*
- **Expected Result**: Modal displays parsed lab biomarkers with colored status badges (`LOW`, `ELEVATED`, `NORMAL`).

---

### Phase 4: Emergency SOS & Hospital Dispatch (3:30 – 4:30)

- **Route**: In Patient Tab, click the red *"Emergency SOS"* button (`/emergency`).
- **Action**:
  1. Select emergency type *"Cardiac"*, priority *"Critical"*.
  2. Coordinates auto-fill with current location (or simulated Hyderabad coordinates).
  3. Click *"Request Immediate Emergency Dispatch"*.
  4. Switch to **Tab 2 (Hospital Admin)** (`/hospital/admin`).
  5. Refresh or observe the real-time notification in the incoming triage queue.
  6. Click *"Accept Request"* (status transitions to `HOSPITAL_ASSIGNED`).
  7. Select available ambulance `TS09EA1024` and click *"Assign Ambulance"*.
- **Talking Points**:
  - *"In a cardiac emergency, speed is life. The patient triggers an SOS with one tap."*
  - *"Over in the Hospital Command Center, the admin immediately sees the emergency, accepts triage responsibility, and dispatches an Advanced Life Support ambulance."*
- **Expected Result**: Patient card moves to "Ambulance Dispatched"; Hospital queue updates fleet status to `ON_TRIP`.

---

### Phase 5: Driver Progression & Live Tracking (4:30 – 5:45)

- **Route**: Switch to **Tab 3 (Driver Console)** (`/driver/dashboard`).
- **Action**:
  1. Point out the active dispatch card displaying patient pickup coordinates and reason.
  2. Click *"Dispatched"* ➔ Click *"En Route"*.
  3. Notice the status advances cleanly through the strict state machine.
  4. Switch back to **Patient Tab** (`/ambulance/track`): observe the status is now `EN_ROUTE`.
  5. In Driver Tab, complete the handover: Click *"Arrived"* ➔ *"Patient Picked Up"* ➔ *"Trip Completed"*.
  6. Verify the emergency is marked `RESOLVED` and the ambulance returns to `AVAILABLE`.
- **Talking Points**:
  - *"The ambulance driver has a focused mobile console. As they progress from En Route to Arrived to Completed, both the patient and the hospital see live status updates."*
  - *"The moment the patient is handed over at the emergency bay, the ambulance is automatically freed back to AVAILABLE for the next crisis."*
- **Expected Result**: Real-time state machine enforces correct sequence; emergency resolves cleanly.

---

### Phase 6: System Admin Governance & Wrap-Up (5:45 – 6:30)

- **Route**: Log in as System Admin (`/admin/dashboard`).
- **Action**:
  1. Show the platform counters: active patients, empanelled hospitals, resolved emergencies.
  2. Show the doctor verification queue and platform-wide audit log.
- **Talking Points**:
  - *"Finally, our System Admin console ensures regulatory governance, auditing every emergency dispatch and verifying clinician licenses."*
  - *"HealthConnect AI connects every link in the healthcare chain—from lab results to hospital beds."*
- **Expected Result**: Metric cards render live platform statistics.

---

## Live Demo Fallback Procedures (If Any Error Occurs)

### Fallback A: Network/Socket Latency on Live Dispatch
If the browser socket update takes longer than 3 seconds to reflect:
1. Open terminal in `c:\Users\Prasanna\healthconnect-ai\server`.
2. Run the automated live demonstration script:
   ```powershell
   node scripts/demoEmergencyWorkflow.js
   ```
3. Show the judges the terminal output:
   - *"Our backend pipeline executes a verified 7-phase state machine with simulated GPS and automatic fleet freeing."*
   - Point to the live assertions passing with green checkmarks.

### Fallback B: Forgotten Password / Login Error
- Use the pre-tested hackathon accounts. All passwords are set to the standard development credentials seeded in `seedSystemAdmin.js` and `seedFullHealthcareData.js`.
- If an account gets locked or has cached session issues, simply open a private/incognito window.

### Fallback C: Leaflet Map Tiles Slow to Render
- Explain to the judges:
  - *"The mapping engine connects to OpenStreetMap. Even if tile loading is throttled by the venue Wi-Fi, the underlying GPS coordinates and vehicle status transitions are tracked live in the database."*
