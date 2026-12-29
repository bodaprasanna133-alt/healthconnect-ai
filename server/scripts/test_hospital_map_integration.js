/**
 * HealthConnect AI — Hospital Directory Interactive Map Integration Tests
 * Verifies:
 *   - All 3 hospitals return verified database coordinates (latitude, longitude)
 *   - Existing hospital search, city/specialty/emergency filters & details stay intact
 *   - HospitalMap, HospitalDirectory, HospitalDetails implement Leaflet+OSM,
 *     Map/List toggle, marker click details, View on Map, Get Directions (Google Maps),
 *     error/missing-coordinate fallbacks, and zero patient geolocation/API key exposure
 */

const fs = require("fs");
const path = require("path");

const BASE_URL = "http://localhost:5000/api";

let passed = 0;
let failed = 0;

function assert(condition, label, details = "") {
  if (condition) {
    passed++;
    console.log(`  [PASS] ${label}`);
  } else {
    failed++;
    console.error(`  [FAIL] ${label}${details ? ` -> ${details}` : ""}`);
  }
}

async function runTests() {
  console.log("=================================================================");
  console.log("HEALTHCONNECT AI — HOSPITAL MAP INTEGRATION TEST SUITE");
  console.log("=================================================================");

  try {
    // 1. Fetch all hospitals
    const res = await fetch(`${BASE_URL}/hospitals`);
    const json = await res.json();
    const hospitals = json.hospitals || [];
    assert(
      res.status === 200 && json.success === true && hospitals.length === 3,
      `GET /api/hospitals returns 3 verified hospitals (got ${hospitals.length})`
    );

    // 2. Verify each hospital has exact database coordinates & required info
    const expectedCoords = {
      "Apollo Hospitals - Jubilee Hills": { lat: 17.4265, lng: 78.4116 },
      "Care Hospital - Banjara Hills": { lat: 17.4156, lng: 78.4487 },
      "Yashoda Hospitals - Secunderabad": { lat: 17.4448, lng: 78.4983 },
    };

    for (const h of hospitals) {
      const exp = expectedCoords[h.name];
      const latOk = exp ? Math.abs(Number(h.latitude) - exp.lat) < 0.001 : typeof h.latitude === "number";
      const lngOk = exp ? Math.abs(Number(h.longitude) - exp.lng) < 0.001 : typeof h.longitude === "number";
      assert(
        latOk &&
          lngOk &&
          h.coordinateSource === "database" &&
          Boolean(h.address) &&
          Boolean(h.phone) &&
          typeof h.emergencyAvailable === "boolean",
        `${h.name} returns verified DB coordinates (${h.latitude}, ${h.longitude}), address, phone, emergencyAvailable`
      );
    }

    // 3. Verify GET /api/hospitals/:id includes coordinates, treatments, schemes
    for (const h of hospitals) {
      const dRes = await fetch(`${BASE_URL}/hospitals/${h.id}`);
      const dJson = await dRes.json();
      assert(
        dRes.status === 200 &&
          dJson.hospital?.id === h.id &&
          typeof dJson.hospital?.latitude === "number" &&
          typeof dJson.hospital?.longitude === "number" &&
          Array.isArray(dJson.hospital?.treatments) &&
          Array.isArray(dJson.hospital?.hospitalSchemes),
        `GET /api/hospitals/${h.id} returns coordinates, treatments, and schemes`
      );
    }

    // 4. Verify search & filter compatibility
    const searchRes = await fetch(`${BASE_URL}/hospitals?search=Apollo&emergencyOnly=true`);
    const searchJson = await searchRes.json();
    assert(
      searchRes.status === 200 &&
        searchJson.hospitals?.length === 1 &&
        searchJson.hospitals[0].name.includes("Apollo") &&
        typeof searchJson.hospitals[0].latitude === "number",
      "Search and emergencyOnly filter preserve coordinates"
    );

    // 5. Frontend component & privacy checks
    const mapJsx = fs.readFileSync(
      path.join(__dirname, "../../client/src/components/pages/hospital/HospitalMap.jsx"),
      "utf8"
    );
    const dirJsx = fs.readFileSync(
      path.join(__dirname, "../../client/src/components/pages/hospital/HospitalDirectory.jsx"),
      "utf8"
    );
    const dirCss = fs.readFileSync(
      path.join(__dirname, "../../client/src/components/pages/hospital/HospitalDirectory.css"),
      "utf8"
    );
    const detailsJsx = fs.readFileSync(
      path.join(__dirname, "../../client/src/components/pages/hospital/HospitalDetails.jsx"),
      "utf8"
    );

    assert(
      mapJsx.includes('import L from "leaflet"') &&
        mapJsx.includes("openstreetmap.org/{z}/{x}/{y}.png") &&
        mapJsx.includes("https://www.google.com/maps/dir/?api=1&destination="),
      "HospitalMap uses Leaflet + OpenStreetMap and Google Maps destination-only directions"
    );
    assert(
      mapJsx.includes("View Details") &&
        mapJsx.includes("Get Directions") &&
        mapJsx.includes("24/7 Emergency Available") &&
        mapJsx.includes("tileerror") &&
        mapJsx.includes("hm-empty-coords-box"),
      "HospitalMap marker click & error/missing-coords states cover all required fields"
    );
    assert(
      dirJsx.includes("List View") &&
        dirJsx.includes("Map View") &&
        dirJsx.includes("View on Map") &&
        dirJsx.includes("Get Directions") &&
        dirJsx.includes("<HospitalMap"),
      "HospitalDirectory includes Map/List toggle, View on Map, Get Directions, and HospitalMap"
    );
    assert(
      detailsJsx.includes("Get Directions"),
      "HospitalDetails also includes Get Directions when coordinates exist"
    );
    assert(
      !mapJsx.includes("geolocation") &&
        !dirJsx.includes("geolocation") &&
        !/AIzaSy|sk-[A-Za-z0-9]{20,}/.test(mapJsx + dirJsx + detailsJsx),
      "No patient geolocation tracking or API keys exposed in hospital map components"
    );
    assert(
      dirCss.includes(".hm-leaflet-canvas") &&
        dirCss.includes(".hm-marker-pin") &&
        dirCss.includes("@media (max-width: 640px)"),
      "HospitalDirectory.css defines marker sizing and mobile responsive map layout"
    );

    console.log("\n=================================================================");
    console.log(`HOSPITAL MAP INTEGRATION TESTS COMPLETE: ${passed} Passed, ${failed} Failed`);
    console.log("=================================================================");
    if (failed > 0) process.exitCode = 1;
  } catch (err) {
    console.error("Hospital map test suite error:", err);
    process.exitCode = 1;
  }
}

runTests();
