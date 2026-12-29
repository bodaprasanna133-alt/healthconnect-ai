import { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Pill,
  Stethoscope,
  ShieldCheck,
  Search,
  MapPin,
  Building2,
  Phone,
  AlertCircle,
  HelpCircle,
  ArrowRight,
  TrendingDown,
  Info,
  CheckCircle2,
  Tag,
  ChevronDown,
  ChevronUp,
  FileCheck2,
  Layers,
  CalendarDays,
  ExternalLink,
} from "lucide-react";
import Navbar from "../../Navbar";
import api from "../../../lib/api";
import "./CostComparison.css";

export default function CostComparison({ initialTab }) {
  const [searchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const [activeTab, setActiveTab] = useState(
    initialTab ||
      (["medicines", "treatments", "schemes"].includes(tabParam)
        ? tabParam
        : "treatments")
  );

  // Medicine state
  const [medQuery, setMedQuery] = useState("");
  const [medicines, setMedicines] = useState([]);
  const [medLoading, setMedLoading] = useState(false);
  const [medError, setMedError] = useState("");
  const [expandedMed, setExpandedMed] = useState(null);

  // Treatment state
  const [treatQuery, setTreatQuery] = useState("");
  const [treatCity, setTreatCity] = useState("");
  const [treatCategory, setTreatCategory] = useState("");
  const [selectedProcedure, setSelectedProcedure] = useState("");
  const [treatments, setTreatments] = useState([]);
  const [availableProcedures, setAvailableProcedures] = useState([]);
  const [availableCategories, setAvailableCategories] = useState([]);
  const [treatLoading, setTreatLoading] = useState(false);
  const [treatError, setTreatError] = useState("");
  const [treatNote, setTreatNote] = useState("");

  // Scheme state
  const [schemeCity, setSchemeCity] = useState("");
  const [schemeCode, setSchemeCode] = useState("");
  const [schemes, setSchemes] = useState([]);
  const [schemeLoading, setSchemeLoading] = useState(false);
  const [schemeError, setSchemeError] = useState("");
  const [schemeNote, setSchemeNote] = useState("");

  // Load initial data
  useEffect(() => {
    fetchMedicines("");
    fetchTreatments("", "", "", "");
    fetchSchemes("", "");
  }, []);

  async function fetchMedicines(query) {
    setMedLoading(true);
    setMedError("");
    try {
      const res = await api.get(
        `/costs/medicines?search=${encodeURIComponent(query)}`
      );
      if (res.data?.success) {
        setMedicines(res.data.medicines || []);
      }
    } catch (err) {
      setMedError(
        err.response?.data?.message || "Failed to load medicine prices."
      );
    } finally {
      setMedLoading(false);
    }
  }

  async function fetchTreatments(query, city, category, procedure) {
    setTreatLoading(true);
    setTreatError("");
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.append("search", query.trim());
      if (city.trim()) params.append("city", city.trim());
      if (category.trim()) params.append("category", category.trim());
      if (procedure.trim()) params.append("procedure", procedure.trim());

      const res = await api.get(`/costs/treatments?${params.toString()}`);
      if (res.data?.success) {
        setTreatments(res.data.treatments || []);
        if (Array.isArray(res.data.availableProcedures)) {
          setAvailableProcedures(res.data.availableProcedures);
        }
        if (Array.isArray(res.data.availableCategories)) {
          setAvailableCategories(res.data.availableCategories);
        }
        setTreatNote(res.data.note || "");
      }
    } catch (err) {
      setTreatError(
        err.response?.data?.message || "Failed to load treatment estimates."
      );
    } finally {
      setTreatLoading(false);
    }
  }

  async function fetchSchemes(city, scheme) {
    setSchemeLoading(true);
    setSchemeError("");
    try {
      const params = new URLSearchParams();
      if (city.trim()) params.append("city", city.trim());
      if (scheme.trim()) params.append("scheme", scheme.trim());

      const res = await api.get(`/costs/schemes?${params.toString()}`);
      if (res.data?.success) {
        setSchemes(res.data.schemes || []);
        setSchemeNote(res.data.note || "");
      }
    } catch (err) {
      setSchemeError(
        err.response?.data?.message || "Failed to load healthcare schemes."
      );
    } finally {
      setSchemeLoading(false);
    }
  }

  function handleMedSearch(e) {
    e.preventDefault();
    fetchMedicines(medQuery);
  }

  function handleTreatSearch(e) {
    e.preventDefault();
    fetchTreatments(treatQuery, treatCity, treatCategory, selectedProcedure);
  }

  function handleSelectProcedure(proc) {
    const next = selectedProcedure === proc ? "" : proc;
    setSelectedProcedure(next);
    fetchTreatments(treatQuery, treatCity, treatCategory, next);
  }

  function handleClearTreatFilters() {
    setTreatQuery("");
    setTreatCity("");
    setTreatCategory("");
    setSelectedProcedure("");
    fetchTreatments("", "", "", "");
  }

  function handleSchemeFilter(e) {
    e.preventDefault();
    fetchSchemes(schemeCity, schemeCode);
  }

  function handleClearSchemeFilters() {
    setSchemeCity("");
    setSchemeCode("");
    fetchSchemes("", "");
  }

  function toggleExpandMed(id) {
    setExpandedMed((prev) => (prev === id ? null : id));
  }

  function formatCurrency(num) {
    if (num == null) return "N/A";
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(num);
  }

  function formatDate(isoString) {
    if (!isoString) return null;
    try {
      return new Date(isoString).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    } catch {
      return null;
    }
  }

  return (
    <>
      <Navbar />

      <main className="cost-page">
        {/* Header */}
        <section className="cost-header">
          <div className="cost-header-container">
            <span className="cost-badge">
              <ShieldCheck size={16} /> Transparent Healthcare Pricing
            </span>
            <h1>Treatment Cost Comparison &amp; Healthcare Schemes</h1>
            <p>
              Compare verified surgical and procedural estimates across network hospitals,
              evaluate pharmacy retail medicines, and review empanelled government healthcare schemes.
            </p>

            <div className="cost-disclaimer-card">
              <Info size={18} className="disclaimer-icon" />
              <div>
                <strong>Transparency Notice</strong>
                <p>
                  Procedure prices and coverage packages reflect stored hospital tariff records.
                  These are indicative estimates, not official binding quotations. Final inpatient quotes vary
                  based on medical acuity, surgeon tier, room category, and pre-existing complications.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Tab Navigation */}
        <div className="cost-tab-nav">
          <button
            type="button"
            className={`cost-tab-btn ${activeTab === "treatments" ? "active" : ""}`}
            onClick={() => setActiveTab("treatments")}
          >
            <Stethoscope size={18} />
            Treatment &amp; Surgery Estimates
            {treatments.length > 0 && (
              <span className="tab-count">{treatments.length}</span>
            )}
          </button>
          <button
            type="button"
            className={`cost-tab-btn ${activeTab === "schemes" ? "active" : ""}`}
            onClick={() => setActiveTab("schemes")}
          >
            <ShieldCheck size={18} />
            Government Healthcare Schemes
            {schemes.length > 0 && (
              <span className="tab-count">{schemes.length}</span>
            )}
          </button>
          <button
            type="button"
            className={`cost-tab-btn ${activeTab === "medicines" ? "active" : ""}`}
            onClick={() => setActiveTab("medicines")}
          >
            <Pill size={18} />
            Medicine Price Comparison
            {medicines.length > 0 && (
              <span className="tab-count">{medicines.length}</span>
            )}
          </button>
        </div>

        {/* TAB 1: TREATMENT & SURGERY ESTIMATES */}
        {activeTab === "treatments" && (
          <section className="cost-content-section">
            <form onSubmit={handleTreatSearch} className="cost-search-form multi-filter">
              <div className="search-input-group flex-2">
                <Search size={18} className="search-icon" />
                <input
                  type="text"
                  placeholder="Procedure keyword (e.g. Knee Replacement, Angioplasty, Gallbladder)..."
                  value={treatQuery}
                  onChange={(e) => setTreatQuery(e.target.value)}
                  className="search-input"
                />
              </div>

              <div className="search-input-group flex-1">
                <MapPin size={18} className="search-icon" />
                <input
                  type="text"
                  placeholder="City (e.g. Hyderabad)..."
                  value={treatCity}
                  onChange={(e) => setTreatCity(e.target.value)}
                  className="search-input"
                />
              </div>

              {availableCategories.length > 0 && (
                <div className="search-input-group flex-1">
                  <select
                    value={treatCategory}
                    onChange={(e) => {
                      setTreatCategory(e.target.value);
                      fetchTreatments(treatQuery, treatCity, e.target.value, selectedProcedure);
                    }}
                    className="search-select"
                  >
                    <option value="">All Specialties</option>
                    {availableCategories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button type="submit" className="search-submit-btn" disabled={treatLoading}>
                {treatLoading ? "Searching..." : "Compare Estimates"}
              </button>
            </form>

            {/* Quick Procedure Comparison Selector */}
            {availableProcedures.length > 0 && (
              <div className="procedure-selector-block">
                <div className="procedure-selector-header">
                  <Layers size={16} />
                  <span>Select a procedure to compare across hospitals:</span>
                  {selectedProcedure && (
                    <button
                      type="button"
                      className="btn-clear-proc"
                      onClick={() => handleSelectProcedure(selectedProcedure)}
                    >
                      Clear Selection
                    </button>
                  )}
                </div>
                <div className="procedure-pills-row">
                  {availableProcedures.map((proc) => {
                    const isSelected = selectedProcedure === proc;
                    return (
                      <button
                        key={proc}
                        type="button"
                        className={`procedure-pill ${isSelected ? "selected" : ""}`}
                        onClick={() => handleSelectProcedure(proc)}
                      >
                        {proc}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {treatNote && (
              <div className="cost-info-banner">
                <Info size={16} />
                <span>{treatNote}</span>
              </div>
            )}

            {treatError && (
              <div className="cost-alert-error">
                <AlertCircle size={18} />
                <span>{treatError}</span>
              </div>
            )}

            {treatLoading ? (
              <div className="cost-loading-state">
                <div className="spinner" />
                <p>Loading hospital procedure estimates and tariff schedules...</p>
              </div>
            ) : treatments.length === 0 ? (
              <div className="cost-empty-state">
                <Stethoscope size={48} className="empty-icon" />
                <h3>No treatment procedures found</h3>
                <p>
                  No procedures matched your search criteria. Try clearing the procedure or city filters.
                </p>
                {(treatQuery || treatCity || treatCategory || selectedProcedure) && (
                  <button
                    type="button"
                    onClick={handleClearTreatFilters}
                    className="clear-search-btn"
                  >
                    View all procedures
                  </button>
                )}
              </div>
            ) : (
              <div className="treat-list">
                {treatments.map((t) => {
                  const hasPrice = t.minCost != null || t.maxCost != null;

                  return (
                    <div key={t.id} className="treatment-card">
                      <div className="treatment-main">
                        <div className="treatment-badge-row">
                          <span className="category-tag">
                            {t.category || "General Procedure"}
                          </span>
                          <span className="demo-tariff-tag">Estimate Only</span>
                          {t.hospital?.emergencyAvailable && (
                            <span className="emergency-badge">24/7 Casualty</span>
                          )}
                        </div>

                        <h3 className="treatment-title">{t.name}</h3>
                        {t.description && <p className="treatment-desc">{t.description}</p>}

                        <div className="hospital-details-box">
                          <div className="hospital-header">
                            <Building2 size={16} />
                            <strong>{t.hospital?.name || "Healthcare Facility"}</strong>
                            <span className="hospital-verified-pill">Verified</span>
                          </div>
                          <p className="hospital-address">
                            <MapPin size={14} />
                            <span>
                              {t.hospital?.address ? `${t.hospital.address}, ` : ""}
                              {t.hospital?.city || "Unspecified City"}
                              {t.hospital?.state ? `, ${t.hospital.state}` : ""}
                            </span>
                          </p>
                          {t.hospital?.phone && (
                            <p className="hospital-phone">
                              <Phone size={14} />
                              <a href={`tel:${t.hospital.phone}`}>{t.hospital.phone}</a>
                            </p>
                          )}
                        </div>

                        {t.acceptedSchemes && t.acceptedSchemes.length > 0 && (
                          <div className="accepted-schemes-box">
                            <span className="schemes-title">
                              <CheckCircle2 size={14} /> Accepted Government &amp; Insurance Schemes:
                            </span>
                            <div className="schemes-tags">
                              {t.acceptedSchemes.map((s) => (
                                <span
                                  key={s.id}
                                  className="scheme-tag"
                                  title={s.description || s.notes}
                                >
                                  {s.name} ({s.code || "Active"})
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="treatment-pricing-sidebar">
                        <div className="price-tag-container">
                          <span className="price-estimate-label">Estimated Tariff</span>

                          {hasPrice ? (
                            <div className="price-range">
                              <span className="min-cost">
                                {t.minCost != null ? formatCurrency(t.minCost) : "Base not set"}
                              </span>
                              {t.maxCost != null && t.maxCost !== t.minCost && (
                                <span className="max-cost"> – {formatCurrency(t.maxCost)}</span>
                              )}
                            </div>
                          ) : (
                            <div className="price-unlisted-box">
                              <strong>Price upon consultation</strong>
                              <span>Tariff requires clinical review</span>
                            </div>
                          )}

                          <span className="price-currency-badge">
                            Currency: {t.currency || "INR"} (₹)
                          </span>
                          <span className="price-disclaimer-sub">
                            {t.pricingNote || "Indicative base package estimate"}
                          </span>
                          {t.lastUpdated && (
                            <span className="price-date-meta">
                              Tariff updated: {formatDate(t.lastUpdated)}
                            </span>
                          )}
                          <span className="price-source-meta">
                            Source: {t.priceSource || "Hospital Tariff Disclosures"}
                          </span>
                        </div>

                        <Link
                          to={`/appointments/new?hospitalId=${t.hospital?.id || ""}&treatment=${encodeURIComponent(
                            t.name
                          )}&reason=Consultation+for+${encodeURIComponent(
                            t.name
                          )}+at+${encodeURIComponent(t.hospital?.name || "")}`}
                          className="book-consult-btn"
                        >
                          Book Consultation <ArrowRight size={15} />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 2: GOVERNMENT HEALTHCARE SCHEMES */}
        {activeTab === "schemes" && (
          <section className="cost-content-section">
            <form onSubmit={handleSchemeFilter} className="cost-search-form multi-filter">
              <div className="search-input-group flex-2">
                <MapPin size={18} className="search-icon" />
                <input
                  type="text"
                  placeholder="Filter empanelled hospitals by city (e.g. Hyderabad)..."
                  value={schemeCity}
                  onChange={(e) => setSchemeCity(e.target.value)}
                  className="search-input"
                />
              </div>

              <div className="search-input-group flex-1">
                <select
                  value={schemeCode}
                  onChange={(e) => {
                    setSchemeCode(e.target.value);
                    fetchSchemes(schemeCity, e.target.value);
                  }}
                  className="search-select"
                >
                  <option value="">All Schemes (PM-JAY, Aarogyasri, CGHS, ESIC)</option>
                  <option value="PMJAY">Ayushman Bharat PM-JAY</option>
                  <option value="AAROGYASRI">Aarogyasri Health Scheme</option>
                  <option value="CGHS">Central Government Health Scheme (CGHS)</option>
                  <option value="ESIC">Employees State Insurance (ESIC)</option>
                </select>
              </div>

              <button type="submit" className="search-submit-btn" disabled={schemeLoading}>
                {schemeLoading ? "Filtering..." : "Filter Schemes"}
              </button>
            </form>

            <div className="scheme-policy-disclaimer">
              <Info size={18} className="icon-blue" />
              <div>
                <strong>Important Policy Notice:</strong>
                <p>
                  Information displayed below reflects stored hospital empanelment partnerships.
                  HealthConnect AI does not guarantee individual patient eligibility, admission priority, or cashless pre-authorization.
                  Beneficiaries must verify their eligibility using official government portals or at the hospital empanelment assistance desk.
                </p>
              </div>
            </div>

            {schemeNote && (
              <div className="cost-info-banner">
                <Info size={16} />
                <span>{schemeNote}</span>
              </div>
            )}

            {schemeError && (
              <div className="cost-alert-error">
                <AlertCircle size={18} />
                <span>{schemeError}</span>
              </div>
            )}

            {schemeLoading ? (
              <div className="cost-loading-state">
                <div className="spinner" />
                <p>Loading empanelled healthcare schemes and eligibility rules...</p>
              </div>
            ) : schemes.length === 0 ? (
              <div className="cost-empty-state">
                <ShieldCheck size={48} className="empty-icon" />
                <h3>No scheme records found</h3>
                <p>No hospital-scheme partnerships found matching your filters.</p>
                {(schemeCity || schemeCode) && (
                  <button
                    type="button"
                    onClick={handleClearSchemeFilters}
                    className="clear-search-btn"
                  >
                    View all schemes
                  </button>
                )}
              </div>
            ) : (
              <div className="schemes-grid">
                {schemes.map((entry) => {
                  const verified = entry.scheme?.verifiedDetails;

                  return (
                    <div key={entry.id} className="scheme-card-v2">
                      <div className="scheme-card-header">
                        <div className="scheme-icon-pill">
                          <Tag size={16} />
                          <span>{entry.scheme?.code || "SCHEME"}</span>
                        </div>
                        <div>
                          <h3>{entry.scheme?.name || "Government Healthcare Scheme"}</h3>
                          <span className="scheme-authority">
                            Authority: <b>{entry.scheme?.authority || "Government Health Body"}</b>
                          </span>
                        </div>
                      </div>

                      {entry.scheme?.description && (
                        <p className="scheme-description">{entry.scheme.description}</p>
                      )}

                      {/* Verified details block if present */}
                      {verified && (
                        <div className="verified-scheme-details-box">
                          <div className="v-detail-row">
                            <span className="v-label">Coverage Limit:</span>
                            <span className="v-val highlight">{verified.annualCoverageLimit}</span>
                          </div>

                          <div className="v-detail-row">
                            <span className="v-label">Coverage Scope:</span>
                            <span className="v-val">{verified.coverageScope}</span>
                          </div>

                          <div className="v-detail-row">
                            <span className="v-label">Eligibility Criteria:</span>
                            <span className="v-val">{verified.eligibilityCriteria}</span>
                          </div>

                          {verified.requiredDocuments && (
                            <div className="v-docs-block">
                              <span className="v-label">Required Verification Documents:</span>
                              <ul className="v-docs-list">
                                {verified.requiredDocuments.map((doc, idx) => (
                                  <li key={idx}>
                                    <FileCheck2 size={13} /> {doc}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Empanelled Hospital Info */}
                      <div className="scheme-hospital-info">
                        <strong>Empanelled Network Hospital:</strong>
                        <p className="scheme-h-name">
                          <Building2 size={15} /> {entry.hospital?.name}
                        </p>
                        <p className="scheme-h-loc">
                          <MapPin size={14} /> {entry.hospital?.address}, {entry.hospital?.city},{" "}
                          {entry.hospital?.state}
                        </p>
                        {entry.hospital?.phone && (
                          <p className="scheme-h-phone">
                            <Phone size={14} /> {entry.hospital?.phone}
                          </p>
                        )}
                      </div>

                      {/* Covered Procedure if specific */}
                      {entry.treatment && (
                        <div className="scheme-treatment-covered">
                          <span className="covered-label">Specific Treatment Covered:</span>
                          <div className="covered-details">
                            <strong>{entry.treatment.name}</strong>
                            {(entry.treatment.minCost != null ||
                              entry.treatment.maxCost != null) && (
                              <span className="covered-cost">
                                {formatCurrency(entry.treatment.minCost)}
                                {entry.treatment.maxCost
                                  ? ` – ${formatCurrency(entry.treatment.maxCost)}`
                                  : ""}
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {entry.notes && (
                        <div className="scheme-notes">
                          <HelpCircle size={14} />
                          <span>{entry.notes}</span>
                        </div>
                      )}

                      <div className="scheme-card-footer">
                        <span className="demo-label">Seeded Demonstration Tie-up</span>
                        <Link
                          to={`/appointments/new?hospitalId=${entry.hospital?.id || ""}&reason=Consultation+regarding+${encodeURIComponent(
                            entry.scheme?.name || ""
                          )}+at+${encodeURIComponent(entry.hospital?.name || "")}`}
                          className="btn-scheme-consult"
                        >
                          Book Hospital Consult <ArrowRight size={13} />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: MEDICINE PRICE COMPARISON */}
        {activeTab === "medicines" && (
          <section className="cost-content-section">
            <form onSubmit={handleMedSearch} className="cost-search-form">
              <div className="search-input-group">
                <Search size={20} className="search-icon" />
                <input
                  type="text"
                  placeholder="Search medicine brand or generic name (e.g. Paracetamol, Metformin, Amoxicillin)..."
                  value={medQuery}
                  onChange={(e) => setMedQuery(e.target.value)}
                  className="search-input"
                />
              </div>
              <button type="submit" className="search-submit-btn" disabled={medLoading}>
                {medLoading ? "Searching..." : "Search Prices"}
              </button>
            </form>

            {medError && (
              <div className="cost-alert-error">
                <AlertCircle size={18} />
                <span>{medError}</span>
              </div>
            )}

            {medLoading ? (
              <div className="cost-loading-state">
                <div className="spinner" />
                <p>Searching pharmacy pricing records...</p>
              </div>
            ) : medicines.length === 0 ? (
              <div className="cost-empty-state">
                <Pill size={48} className="empty-icon" />
                <h3>No medicine records found</h3>
                <p>
                  Try searching with a generic name (e.g., &quot;Paracetamol&quot; or &quot;Pantoprazole&quot;) or clear your search
                  filter.
                </p>
                {medQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setMedQuery("");
                      fetchMedicines("");
                    }}
                    className="clear-search-btn"
                  >
                    View all medicines
                  </button>
                )}
              </div>
            ) : (
              <div className="med-grid">
                {medicines.map((med) => {
                  const hasSpread =
                    med.lowestRecordedPrice != null &&
                    med.highestRecordedPrice != null &&
                    med.lowestRecordedPrice !== med.highestRecordedPrice;
                  const savings = hasSpread
                    ? Math.round(
                        ((med.highestRecordedPrice - med.lowestRecordedPrice) /
                          med.highestRecordedPrice) *
                          100
                      )
                    : 0;

                  return (
                    <div key={med.id} className="med-card">
                      <div className="med-card-header">
                        <div className="med-title-block">
                          <h3>{med.name}</h3>
                          <span className="med-generic">
                            Generic: <b>{med.genericName || "Standard"}</b>
                          </span>
                        </div>
                        <div className="med-specs">
                          {med.strength && <span className="spec-tag">{med.strength}</span>}
                          {med.dosageForm && (
                            <span className="spec-tag dosage">{med.dosageForm}</span>
                          )}
                        </div>
                      </div>

                      <div className="med-price-summary">
                        <div className="price-box lowest">
                          <span className="price-label">Lowest Recorded Price</span>
                          <span className="price-val">
                            {formatCurrency(med.lowestRecordedPrice)}
                          </span>
                        </div>
                        {hasSpread && (
                          <div className="price-box spread">
                            <span className="price-label">Highest</span>
                            <span className="price-val-dim">
                              {formatCurrency(med.highestRecordedPrice)}
                            </span>
                          </div>
                        )}
                      </div>

                      {savings > 0 && (
                        <div className="med-savings-banner">
                          <TrendingDown size={16} />
                          <span>Save up to <b>{savings}%</b> by comparing pharmacies</span>
                        </div>
                      )}

                      {med.prices && med.prices.length > 0 && (
                        <div className="med-pharmacies-toggle">
                          <button
                            type="button"
                            className="toggle-expand-btn"
                            onClick={() => toggleExpandMed(med.id)}
                          >
                            <span>
                              {expandedMed === med.id ? "Hide" : "Compare"} {med.prices.length} Pharmacy Quotes
                            </span>
                            {expandedMed === med.id ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                          </button>

                          {expandedMed === med.id && (
                            <div className="pharmacy-list">
                              {med.prices.map((p, idx) => (
                                <div key={idx} className="pharmacy-row">
                                  <div className="pharmacy-name">
                                    <Building2 size={14} />
                                    <span>{p.pharmacy}</span>
                                  </div>
                                  <div className="pharmacy-price-col">
                                    <span className="pharmacy-cost">{formatCurrency(p.price)}</span>
                                    {p.price === med.lowestRecordedPrice && (
                                      <span className="best-price-badge">Best Price</span>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>
    </>
  );
}
