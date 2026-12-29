import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export default function AmbulanceMap({
  ambulanceLocation,
  patientLocation,
  ambulanceVehicleNo,
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersLayerRef = useRef(null);

  const hasAmbulanceCoords =
    ambulanceLocation &&
    ambulanceLocation.latitude != null &&
    ambulanceLocation.longitude != null &&
    !isNaN(ambulanceLocation.latitude) &&
    !isNaN(ambulanceLocation.longitude);

  const hasPatientCoords =
    patientLocation &&
    patientLocation.latitude != null &&
    patientLocation.longitude != null &&
    !isNaN(patientLocation.latitude) &&
    !isNaN(patientLocation.longitude);

  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (!hasAmbulanceCoords && !hasPatientCoords) return;

    // Initialize map if not yet created
    if (!mapInstanceRef.current) {
      const initialLat = hasAmbulanceCoords
        ? Number(ambulanceLocation.latitude)
        : Number(patientLocation.latitude);
      const initialLng = hasAmbulanceCoords
        ? Number(ambulanceLocation.longitude)
        : Number(patientLocation.longitude);

      const map = L.map(mapContainerRef.current, {
        center: [initialLat, initialLng],
        zoom: 14,
        zoomControl: true,
        scrollWheelZoom: false,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19,
      }).addTo(map);

      markersLayerRef.current = L.layerGroup().addTo(map);
      mapInstanceRef.current = map;
    }

    const map = mapInstanceRef.current;
    const markersLayer = markersLayerRef.current;
    if (!map || !markersLayer) return;

    markersLayer.clearLayers();

    const bounds = [];

    // Custom Icon for Ambulance
    if (hasAmbulanceCoords) {
      const ambLat = Number(ambulanceLocation.latitude);
      const ambLng = Number(ambulanceLocation.longitude);
      bounds.push([ambLat, ambLng]);

      const ambulanceIcon = L.divIcon({
        className: "custom-amb-map-marker",
        html: `
          <div class="amb-marker-pin">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M10 17h4V5H2v12h3"/>
              <path d="M20 17h2v-3.34a4 4 0 0 0-1.17-2.83L19 9h-5v8h2"/>
              <path d="M14 17h1"/>
              <circle cx="7.5" cy="17.5" r="2.5"/>
              <circle cx="17.5" cy="17.5" r="2.5"/>
            </svg>
          </div>
          <div class="amb-marker-pulse"></div>
        `,
        iconSize: [36, 36],
        iconAnchor: [18, 18],
      });

      const ambMarker = L.marker([ambLat, ambLng], { icon: ambulanceIcon });
      ambMarker.bindPopup(`
        <div style="font-family: inherit; font-size: 13px; line-height: 1.5;">
          <b style="color: #087f8c;">Ambulance: ${ambulanceVehicleNo || "Unit"}</b><br/>
          <span>Lat: ${ambLat.toFixed(5)}, Lng: ${ambLng.toFixed(5)}</span><br/>
          <small style="color: #64748b;">Live Telemetry Position</small>
        </div>
      `);
      markersLayer.addLayer(ambMarker);
    }

    // Custom Icon for Patient Emergency
    if (hasPatientCoords) {
      const patLat = Number(patientLocation.latitude);
      const patLng = Number(patientLocation.longitude);
      bounds.push([patLat, patLng]);

      const patientIcon = L.divIcon({
        className: "custom-pat-map-marker",
        html: `
          <div class="pat-marker-pin">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 2v20M2 12h20"/>
            </svg>
          </div>
        `,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });

      const patMarker = L.marker([patLat, patLng], { icon: patientIcon });
      patMarker.bindPopup(`
        <div style="font-family: inherit; font-size: 13px; line-height: 1.5;">
          <b style="color: #b42318;">Patient Emergency Location</b><br/>
          <span>Lat: ${patLat.toFixed(5)}, Lng: ${patLng.toFixed(5)}</span>
        </div>
      `);
      markersLayer.addLayer(patMarker);
    }

    // Connect with route line if both exist
    if (hasAmbulanceCoords && hasPatientCoords) {
      const polyline = L.polyline(
        [
          [Number(ambulanceLocation.latitude), Number(ambulanceLocation.longitude)],
          [Number(patientLocation.latitude), Number(patientLocation.longitude)],
        ],
        {
          color: "#087f8c",
          weight: 3,
          opacity: 0.7,
          dashArray: "6, 8",
        }
      );
      markersLayer.addLayer(polyline);
    }

    if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
    } else if (bounds.length === 1) {
      map.setView(bounds[0], 14);
    }

    // Invalidate size after layout stabilization & container resize
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 200);

    const handleResize = () => map.invalidateSize();
    window.addEventListener("resize", handleResize);

    let resizeObserver;
    if (typeof ResizeObserver !== "undefined" && mapContainerRef.current) {
      resizeObserver = new ResizeObserver(() => map.invalidateSize());
      resizeObserver.observe(mapContainerRef.current);
    }

    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", handleResize);
      if (resizeObserver) resizeObserver.disconnect();
    };
  }, [
    hasAmbulanceCoords,
    hasPatientCoords,
    ambulanceLocation?.latitude,
    ambulanceLocation?.longitude,
    patientLocation?.latitude,
    patientLocation?.longitude,
    ambulanceVehicleNo,
  ]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  if (!hasAmbulanceCoords && !hasPatientCoords) {
    return (
      <div className="amb-map-no-coords">
        <div className="amb-no-coords-icon">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="2" y1="12" x2="22" y2="12" />
            <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
          </svg>
        </div>
        <strong>Awaiting Real-Time GPS Telemetry</strong>
        <p>
          Coordinates will appear automatically on the map once verified location
          is broadcast from the responding ambulance driver.
        </p>
      </div>
    );
  }

  return (
    <div className="amb-map-wrapper">
      <div ref={mapContainerRef} className="amb-leaflet-container" />
      <div className="amb-map-legend">
        {hasAmbulanceCoords && (
          <div className="amb-legend-item">
            <span className="amb-legend-dot amb-dot-teal" />
            <span>Ambulance ({ambulanceVehicleNo || "Assigned"})</span>
          </div>
        )}
        {hasPatientCoords && (
          <div className="amb-legend-item">
            <span className="amb-legend-dot amb-dot-red" />
            <span>Patient Location</span>
          </div>
        )}
      </div>
    </div>
  );
}
