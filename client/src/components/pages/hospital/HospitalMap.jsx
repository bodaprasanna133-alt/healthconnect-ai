import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  AlertTriangle,
  ExternalLink,
  MapPin,
  Navigation,
  Phone,
  Siren,
} from "lucide-react";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function hasValidCoordinates(hospital) {
  if (!hospital) return false;
  const lat = Number(hospital.latitude);
  const lng = Number(hospital.longitude);
  return (
    hospital.latitude != null &&
    hospital.longitude != null &&
    !Number.isNaN(lat) &&
    !Number.isNaN(lng) &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function buildGoogleMapsDirectionsUrl(hospital) {
  if (!hasValidCoordinates(hospital)) return null;
  const lat = Number(hospital.latitude);
  const lng = Number(hospital.longitude);
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    `${lat},${lng}`
  )}`;
}

function formatHospitalAddress(hospital) {
  return (
    [hospital?.address, hospital?.city, hospital?.state, hospital?.pincode]
      .filter(Boolean)
      .join(", ") || "Address not available"
  );
}

export default function HospitalMap({
  hospitals,
  selectedHospitalId,
  onSelectHospital,
  emergencyId,
}) {
  const navigate = useNavigate();
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersLayerRef = useRef(null);
  const markerByIdRef = useRef(new Map());

  const [mapError, setMapError] = useState("");
  const [tileWarning, setTileWarning] = useState(false);

  const mappableHospitals = useMemo(
    () => (Array.isArray(hospitals) ? hospitals.filter(hasValidCoordinates) : []),
    [hospitals]
  );

  const missingCoordsHospitals = useMemo(
    () => (Array.isArray(hospitals) ? hospitals.filter((h) => !hasValidCoordinates(h)) : []),
    [hospitals]
  );

  const selectedHospital = useMemo(() => {
    if (!selectedHospitalId) return null;
    return mappableHospitals.find((h) => h.id === selectedHospitalId) || null;
  }, [mappableHospitals, selectedHospitalId]);

  useEffect(() => {
    if (!mapContainerRef.current || mappableHospitals.length === 0) return;

    try {
      if (!mapInstanceRef.current) {
        const first = mappableHospitals[0];
        const map = L.map(mapContainerRef.current, {
          center: [Number(first.latitude), Number(first.longitude)],
          zoom: 12,
          zoomControl: true,
          scrollWheelZoom: false,
        });

        const tiles = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
          maxZoom: 19,
        });

        tiles.on("tileerror", () => {
          setTileWarning(true);
        });

        tiles.addTo(map);
        markersLayerRef.current = L.layerGroup().addTo(map);
        mapInstanceRef.current = map;
      }

      const map = mapInstanceRef.current;
      const markersLayer = markersLayerRef.current;
      if (!map || !markersLayer) return;

      markersLayer.clearLayers();
      markerByIdRef.current.clear();

      const bounds = [];

      mappableHospitals.forEach((hospital) => {
        const lat = Number(hospital.latitude);
        const lng = Number(hospital.longitude);
        const isSelected = hospital.id === selectedHospitalId;
        bounds.push([lat, lng]);

        const icon = L.divIcon({
          className: "hm-custom-marker-wrapper",
          html: `
            <div class="hm-marker-pin ${isSelected ? "selected" : ""} ${
              hospital.emergencyAvailable ? "emergency" : ""
            }" title="${escapeHtml(hospital.name)}">
              <span class="hm-marker-cross" aria-hidden="true">+</span>
            </div>
          `,
          iconSize: isSelected ? [40, 40] : [34, 34],
          iconAnchor: isSelected ? [20, 20] : [17, 17],
          popupAnchor: [0, -18],
        });

        const marker = L.marker([lat, lng], {
          icon,
          alt: hospital.name || "Hospital",
          zIndexOffset: isSelected ? 500 : 0,
        });

        const addressText = formatHospitalAddress(hospital);
        const directionsUrl = buildGoogleMapsDirectionsUrl(hospital);
        const emergencyLabel = hospital.emergencyAvailable
          ? "24/7 Emergency Available"
          : "Emergency service not listed";

        const popupHtml = `
          <div class="hm-popup-card">
            <strong class="hm-popup-title">${escapeHtml(hospital.name || "Hospital")}</strong>
            <p class="hm-popup-row"><b>Address:</b> ${escapeHtml(addressText)}</p>
            <p class="hm-popup-row"><b>Contact:</b> ${escapeHtml(
              hospital.phone || "Not available"
            )}</p>
            <p class="hm-popup-badge ${hospital.emergencyAvailable ? "em" : "std"}">
              ${escapeHtml(emergencyLabel)}
            </p>
            <div class="hm-popup-actions">
              <button type="button" class="hm-popup-details-btn" data-hospital-id="${escapeHtml(
                hospital.id
              )}">View Details</button>
              ${
                directionsUrl
                  ? `<a href="${escapeHtml(
                      directionsUrl
                    )}" target="_blank" rel="noopener noreferrer" class="hm-popup-dir-link">Get Directions</a>`
                  : ""
              }
            </div>
          </div>
        `;

        marker.bindPopup(popupHtml, { maxWidth: 280, minWidth: 220 });

        marker.on("click", () => {
          if (typeof onSelectHospital === "function") {
            onSelectHospital(hospital.id);
          }
        });

        marker.on("popupopen", (e) => {
          const popupEl = e.popup.getElement();
          const btn = popupEl?.querySelector(".hm-popup-details-btn");
          if (btn) {
            btn.addEventListener("click", () => {
              const targetId = btn.getAttribute("data-hospital-id");
              if (targetId) {
                navigate(`/hospitals/${encodeURIComponent(targetId)}`, {
                  state: emergencyId ? { emergencyId } : undefined,
                });
              }
            });
          }
        });

        markersLayer.addLayer(marker);
        markerByIdRef.current.set(hospital.id, marker);
      });

      if (selectedHospitalId && markerByIdRef.current.has(selectedHospitalId)) {
        const selected = mappableHospitals.find((h) => h.id === selectedHospitalId);
        if (selected) {
          map.setView([Number(selected.latitude), Number(selected.longitude)], 15, {
            animate: true,
          });
          setTimeout(() => {
            const m = markerByIdRef.current.get(selectedHospitalId);
            if (m && mapInstanceRef.current) {
              m.openPopup();
            }
          }, 120);
        }
      } else if (bounds.length > 1) {
        map.fitBounds(bounds, { padding: [44, 44], maxZoom: 14 });
      } else if (bounds.length === 1) {
        map.setView(bounds[0], 14);
      }

      const timer = setTimeout(() => {
        mapInstanceRef.current?.invalidateSize();
      }, 180);

      const handleResize = () => mapInstanceRef.current?.invalidateSize();
      window.addEventListener("resize", handleResize);

      let resizeObserver;
      if (typeof ResizeObserver !== "undefined" && mapContainerRef.current) {
        resizeObserver = new ResizeObserver(() => {
          mapInstanceRef.current?.invalidateSize();
        });
        resizeObserver.observe(mapContainerRef.current);
      }

      return () => {
        clearTimeout(timer);
        window.removeEventListener("resize", handleResize);
        if (resizeObserver) resizeObserver.disconnect();
      };
    } catch (err) {
      console.error("Leaflet hospital map error:", err);
      setMapError("Unable to initialize the interactive map. You can still browse hospitals in List View.");
    }
  }, [mappableHospitals, selectedHospitalId, onSelectHospital, navigate, emergencyId]);

  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
      markerByIdRef.current.clear();
    };
  }, []);

  if (mapError) {
    return (
      <div className="hm-error-box" role="alert">
        <AlertTriangle size={24} />
        <div>
          <strong>Map Unavailable</strong>
          <p>{mapError}</p>
        </div>
      </div>
    );
  }

  if (mappableHospitals.length === 0) {
    return (
      <div className="hm-empty-coords-box">
        <MapPin size={30} />
        <h3>Hospital Map Coordinates Not Available</h3>
        <p>
          None of the matching hospitals have verified latitude and longitude coordinates on file. Switch to List View to inspect hospital addresses and details.
        </p>
      </div>
    );
  }

  const directionsUrl = selectedHospital
    ? buildGoogleMapsDirectionsUrl(selectedHospital)
    : null;

  return (
    <div className="hm-container">
      {tileWarning && (
        <div className="hm-tile-warning" role="status">
          <AlertTriangle size={16} />
          <span>
            Map background tiles could not be loaded (check network connection). Hospital markers and details remain active.
          </span>
        </div>
      )}

      {missingCoordsHospitals.length > 0 && (
        <div className="hm-missing-notice" role="status">
          <AlertTriangle size={16} />
          <span>
            {missingCoordsHospitals.length} hospital(s) do not have verified map coordinates and are listed only in List View.
          </span>
        </div>
      )}

      <div className="hm-map-frame">
        <div
          ref={mapContainerRef}
          className="hm-leaflet-canvas"
          aria-label="Interactive hospital locations map"
        />

        <div className="hm-map-legend">
          <span className="hm-legend-item">
            <span className="hm-legend-pin emergency" /> 24/7 Emergency Facility
          </span>
          <span className="hm-legend-item">
            <span className="hm-legend-pin standard" /> Verified Hospital
          </span>
          <span className="hm-legend-hint">
            Click any marker to view details &amp; get directions
          </span>
        </div>
      </div>

      {/* Synchronized Selected Hospital Info Card */}
      {selectedHospital ? (
        <article className="hm-selected-card" aria-live="polite">
          <div className="hm-selected-main">
            <div className="hm-selected-badges">
              <span
                className={`hm-em-pill ${
                  selectedHospital.emergencyAvailable ? "em" : "std"
                }`}
              >
                <Siren size={13} />
                {selectedHospital.emergencyAvailable
                  ? "24/7 Emergency Available"
                  : "Emergency service not listed"}
              </span>
              {selectedHospital.city && (
                <span className="hm-city-pill">{selectedHospital.city}</span>
              )}
            </div>

            <h3>{selectedHospital.name}</h3>

            <p className="hm-selected-row">
              <MapPin size={15} />
              <span>{formatHospitalAddress(selectedHospital)}</span>
            </p>

            <p className="hm-selected-row">
              <Phone size={15} />
              {selectedHospital.phone ? (
                <a href={`tel:${selectedHospital.phone}`} className="phone-link">
                  {selectedHospital.phone}
                </a>
              ) : (
                <span>Contact number not available</span>
              )}
            </p>
          </div>

          <div className="hm-selected-actions">
            <Link
              to={`/hospitals/${selectedHospital.id}`}
              state={emergencyId ? { emergencyId } : undefined}
              className="hospital-details-button"
            >
              View Details
            </Link>

            {directionsUrl && (
              <a
                href={directionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hospital-directions-btn"
              >
                <Navigation size={15} />
                <span>Get Directions</span>
                <ExternalLink size={13} />
              </a>
            )}
          </div>
        </article>
      ) : (
        <div className="hm-select-prompt">
          <MapPin size={16} />
          <span>
            Showing {mappableHospitals.length} hospital marker(s). Click a marker on the map or choose a hospital below to view its info and directions.
          </span>
        </div>
      )}
    </div>
  );
}
