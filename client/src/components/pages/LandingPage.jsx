import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Stethoscope,
  Hospital,
  Ambulance,
  Activity,
  FileText,
  Pill,
  PhoneCall,
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  MapPin,
  Mail,
  Send,
  Zap,
  Clock,
  Sparkles,
  ChevronRight,
  TrendingDown,
} from "lucide-react";
import BrandLogo from "../common/BrandLogo";
import { useAuth } from "../../context/AuthContext";
import "./LandingPage.css";

export default function LandingPage() {
  const { user } = useAuth();
  const [activeServiceTab, setActiveServiceTab] = useState("doctors");
  const [contactSubmitted, setContactSubmitted] = useState(false);
  const [contactForm, setContactForm] = useState({
    name: "",
    email: "",
    subject: "",
    message: "",
  });

  function handleContactSubmit(e) {
    e.preventDefault();
    setContactSubmitted(true);
    setContactForm({ name: "", email: "", subject: "", message: "" });
  }

  return (
    <div className="hc-landing-root">
      {/* 1. Header Navigation */}
      <header className="hc-landing-nav">
        <div className="hc-nav-container">
          <Link to="/" className="hc-nav-brand-wrap">
            <BrandLogo size="default" showTagline={true} />
          </Link>

          <nav className="hc-nav-center-menu">
            <a href="#services" className="hc-nav-anchor">Healthcare Services</a>
            <a href="#how-it-works" className="hc-nav-anchor">How It Works</a>
            <a href="#affordability" className="hc-nav-anchor">Costs & Schemes</a>
            <a href="#about" className="hc-nav-anchor">About</a>
            <a href="#contact" className="hc-nav-anchor">Support</a>
          </nav>

          <div className="hc-nav-actions">
            <Link to="/emergency" className="hc-nav-emergency-pill">
              <span className="hc-pulse-indicator emergency" />
              <PhoneCall size={14} />
              <span>112 Emergency</span>
            </Link>

            {user ? (
              <Link to="/dashboard" className="hc-nav-btn-primary">
                <span>Dashboard</span>
                <ArrowRight size={15} />
              </Link>
            ) : (
              <div className="hc-nav-auth-group">
                <Link to="/login" className="hc-nav-btn-text">Sign In</Link>
                <Link to="/register" className="hc-nav-btn-primary">
                  <span>Get Started</span>
                  <ArrowRight size={15} />
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* 2. Split Hero Section */}
      <section className="hc-hero-section">
        <div className="hc-hero-container">
          {/* Left Column: Vision & CTAs */}
          <div className="hc-hero-copy">
            <div className="hc-hero-tag">
              <Sparkles size={14} className="tag-sparkle" />
              <span>CONNECTED CARE &mdash; ONE HEALTH PLATFORM</span>
            </div>

            <h1 className="hc-hero-headline">
              Your Health. <br />
              Your Care. <br />
              <span className="hc-gradient-text">All Connected.</span>
            </h1>

            <p className="hc-hero-subtext">
              HealthConnect AI bridges fragmented healthcare by uniting patients,
              verified doctors, accredited emergency hospitals, digital prescriptions,
              and GPS ambulance dispatch into one real-time medical network.
            </p>

            <div className="hc-hero-actions">
              <Link to={user ? "/dashboard" : "/doctors"} className="hc-btn-hero-primary">
                <span>Explore Healthcare</span>
                <ArrowRight size={18} />
              </Link>

              <Link to="/emergency" className="hc-btn-hero-emergency">
                <Ambulance size={18} />
                <span>Emergency Assistance</span>
              </Link>
            </div>

            <div className="hc-hero-metrics">
              <div className="metric-item">
                <div className="metric-val">50+</div>
                <div className="metric-label">Verified Hospitals</div>
              </div>
              <div className="metric-divider" />
              <div className="metric-item">
                <div className="metric-val">24/7</div>
                <div className="metric-label">Emergency Readiness</div>
              </div>
              <div className="metric-divider" />
              <div className="metric-item">
                <div className="metric-val">&lt; 15m</div>
                <div className="metric-label">Rapid Triage & Dispatch</div>
              </div>
            </div>
          </div>

          {/* Right Column: Original Connected Care Interactive Node Diagram Preview */}
          <div className="hc-hero-preview-col" aria-label="Interactive Connected Health Network Visual">
            <div className="hc-node-diagram-card">
              {/* SVG Glowing Connection Pathways */}
              <svg className="hc-diagram-svg-paths" viewBox="0 0 460 420" fill="none">
                <path
                  d="M230 210 L100 80"
                  stroke="rgba(8, 131, 149, 0.4)"
                  strokeWidth="2"
                  strokeDasharray="4 4"
                />
                <path
                  d="M230 210 L360 90"
                  stroke="rgba(16, 185, 129, 0.4)"
                  strokeWidth="2"
                  strokeDasharray="4 4"
                />
                <path
                  d="M230 210 L90 320"
                  stroke="rgba(220, 38, 38, 0.4)"
                  strokeWidth="2"
                  strokeDasharray="4 4"
                />
                <path
                  d="M230 210 L360 330"
                  stroke="rgba(14, 165, 233, 0.4)"
                  strokeWidth="2"
                  strokeDasharray="4 4"
                />
              </svg>

              {/* Central Core: Patient Hub Node */}
              <div className="hc-node-center">
                <div className="core-beacon" />
                <BrandLogo size="small" />
                <span className="core-label">Unified Patient Hub</span>
              </div>

              {/* Node 1: Verified Doctor */}
              <div className="hc-node-satellite node-doctor">
                <div className="node-icon-chip teal">
                  <Stethoscope size={16} />
                </div>
                <div className="node-body">
                  <strong>Verified Specialist</strong>
                  <span>Cardiology & General</span>
                  <div className="node-status-pill available">Slots Today</div>
                </div>
              </div>

              {/* Node 2: Hospital Emergency Bed */}
              <div className="hc-node-satellite node-hospital">
                <div className="node-icon-chip mint">
                  <Hospital size={16} />
                </div>
                <div className="node-body">
                  <strong>Trauma & ICU Center</strong>
                  <span>24/7 Verified Ready</span>
                  <div className="node-status-pill ready">Active Ward</div>
                </div>
              </div>

              {/* Node 3: Emergency & Ambulance Dispatch */}
              <div className="hc-node-satellite node-emergency">
                <div className="node-icon-chip red">
                  <Ambulance size={16} />
                </div>
                <div className="node-body">
                  <strong>ALS-04 Dispatch</strong>
                  <span>GPS Telemetry Active</span>
                  <div className="node-status-pill alert">Rapid Response</div>
                </div>
              </div>

              {/* Node 4: Medicine Pricing & Schemes */}
              <div className="hc-node-satellite node-pricing">
                <div className="node-icon-chip blue">
                  <Pill size={16} />
                </div>
                <div className="node-body">
                  <strong>Medicine Comparison</strong>
                  <span>Save up to 65%</span>
                  <div className="node-status-pill verified">PM-JAY Scheme</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Distinctive Service Explorer */}
      <section id="services" className="hc-services-explorer-section">
        <div className="hc-section-container">
          <div className="hc-section-heading">
            <span className="hc-subheading-tag">CONNECTED SERVICES</span>
            <h2>One Unified Platform for All Healthcare Pathways</h2>
            <p>
              Navigate every facet of your healthcare journey seamlessly &mdash; from primary consultations
              and emergency dispatch to transparent prescription tariffs.
            </p>
          </div>

          {/* Interactive Service Filter Tabs */}
          <div className="hc-service-tabs-bar">
            {[
              { id: "doctors", label: "Specialist Doctors", icon: Stethoscope },
              { id: "hospitals", label: "Hospital Network", icon: Hospital },
              { id: "emergency", label: "Emergency & Ambulances", icon: Ambulance },
              { id: "health-ai", label: "AI Symptom Triage", icon: Activity },
              { id: "costs", label: "Medicine & Costs", icon: Pill },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                className={`hc-service-tab-btn ${activeServiceTab === id ? "active" : ""}`}
                onClick={() => setActiveServiceTab(id)}
              >
                <Icon size={18} />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {/* Tab Content Display */}
          <div className="hc-service-showcase-card">
            {activeServiceTab === "doctors" && (
              <div className="showcase-content-grid">
                <div className="showcase-info">
                  <div className="showcase-badge teal">Verified Clinical Care</div>
                  <h3>Search & Consult Certified Doctors</h3>
                  <p>
                    Browse verified physicians and medical specialists across all major clinical disciplines.
                    Review degrees, experience, and consultation tariffs before instantly booking clinic visits or in-home appointments.
                  </p>
                  <ul className="showcase-feature-list">
                    <li><CheckCircle2 size={16} /> Verified medical credentials and practice license tracking.</li>
                    <li><CheckCircle2 size={16} /> Real-time slot reservation with calendar confirmations.</li>
                    <li><CheckCircle2 size={16} /> Request doctor home visits when travel is not possible.</li>
                  </ul>
                  <Link to="/doctors" className="showcase-action-btn">
                    <span>Find a Doctor</span>
                    <ArrowRight size={16} />
                  </Link>
                </div>
                <div className="showcase-visual-preview doctor-preview">
                  <div className="preview-mini-card">
                    <div className="preview-card-header">
                      <div className="preview-avatar">Dr</div>
                      <div>
                        <strong>Dr. Arvind Rao, MD</strong>
                        <span>Cardiologist &bull; 14 Yrs Exp</span>
                      </div>
                    </div>
                    <div className="preview-slot-row">
                      <span>Next Available: Today at 4:30 PM</span>
                      <strong className="fee">₹700</strong>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeServiceTab === "hospitals" && (
              <div className="showcase-content-grid">
                <div className="showcase-info">
                  <div className="showcase-badge blue">Accredited Facilities</div>
                  <h3>Network of Accredited Hospital Partners</h3>
                  <p>
                    Locate verified hospital centers equipped with multi-specialty ICUs, operation theaters,
                    and 24/7 casualty departments. Check emergency readiness before transit.
                  </p>
                  <ul className="showcase-feature-list">
                    <li><CheckCircle2 size={16} /> City-wide search with emergency readiness indicators.</li>
                    <li><CheckCircle2 size={16} /> Full department inventories, doctor panels, and contact numbers.</li>
                    <li><CheckCircle2 size={16} /> Direct routing into hospital triage protocols.</li>
                  </ul>
                  <Link to="/hospitals" className="showcase-action-btn">
                    <span>Explore Hospital Directory</span>
                    <ArrowRight size={16} />
                  </Link>
                </div>
                <div className="showcase-visual-preview hospital-preview">
                  <div className="preview-mini-card">
                    <div className="preview-card-header">
                      <Hospital size={24} className="icon-blue" />
                      <div>
                        <strong>City Apex Multi-Specialty Hospital</strong>
                        <span>Banjara Hills &bull; NABH Accredited</span>
                      </div>
                    </div>
                    <div className="preview-pill-row">
                      <span className="pill-emergency">24/7 Emergency Active</span>
                      <span className="pill-verified">ICU Available</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeServiceTab === "emergency" && (
              <div className="showcase-content-grid">
                <div className="showcase-info">
                  <div className="showcase-badge red">Zero Delay Response</div>
                  <h3>Instant Emergency SOS & Live Ambulance Telemetry</h3>
                  <p>
                    Trigger immediate medical emergency alerts with automatic GPS coordinates. Select accredited
                    hospitals and dispatch Advanced Life Support (ALS) or Basic Life Support (BLS) ambulances.
                  </p>
                  <ul className="showcase-feature-list">
                    <li><CheckCircle2 size={16} /> Integrated national 112 hotline fallback for critical trauma.</li>
                    <li><CheckCircle2 size={16} /> Live OpenStreetMap GPS telemetry tracking of assigned vehicles.</li>
                    <li><CheckCircle2 size={16} /> Driver contact, vehicle number, and telemetry timeline updates.</li>
                  </ul>
                  <Link to="/emergency" className="showcase-action-btn emergency">
                    <span>Request Emergency Assistance</span>
                    <ArrowRight size={16} />
                  </Link>
                </div>
                <div className="showcase-visual-preview emergency-preview">
                  <div className="preview-mini-card alert">
                    <div className="preview-card-header">
                      <span className="hc-pulse-indicator emergency" />
                      <div>
                        <strong>Ambulance TS-09-AB-1029</strong>
                        <span>ALS Unit &bull; Driver Assigned</span>
                      </div>
                    </div>
                    <div className="preview-timeline">
                      <span className="status-step done">Assigned</span> &rarr;
                      <span className="status-step active">En Route</span> &rarr;
                      <span className="status-step pending">Arrived</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeServiceTab === "health-ai" && (
              <div className="showcase-content-grid">
                <div className="showcase-info">
                  <div className="showcase-badge mint">Clinical Intelligence</div>
                  <h3>AI Symptom Screening & Clinical Triage</h3>
                  <p>
                    Report your symptoms in natural language. Our clinical guidance engine screens for emergency
                    red flags, classifies clinical urgency (Routine, Urgent, Emergency), and suggests next actions.
                  </p>
                  <ul className="showcase-feature-list">
                    <li><CheckCircle2 size={16} /> Immediate detection of life-threatening cardiovascular/respiratory flags.</li>
                    <li><CheckCircle2 size={16} /> Preserves previous screening history in your personal medical record.</li>
                    <li><CheckCircle2 size={16} /> Transparent clinical disclaimers with doctor escalation links.</li>
                  </ul>
                  <Link to={user ? "/health-ai" : "/login"} className="showcase-action-btn">
                    <span>Start Symptom Screening</span>
                    <ArrowRight size={16} />
                  </Link>
                </div>
                <div className="showcase-visual-preview ai-preview">
                  <div className="preview-mini-card">
                    <div className="preview-card-header">
                      <Activity size={24} className="icon-mint" />
                      <div>
                        <strong>Preliminary Triage Summary</strong>
                        <span>Urgency Level: Routine (Low Risk)</span>
                      </div>
                    </div>
                    <p className="preview-body-text">
                      &quot;Mild respiratory symptoms noted. Monitor hydration and consult a physician if fever exceeds 101&deg;F.&quot;
                    </p>
                  </div>
                </div>
              </div>
            )}

            {activeServiceTab === "costs" && (
              <div className="showcase-content-grid">
                <div className="showcase-info">
                  <div className="showcase-badge teal">Affordable Care</div>
                  <h3>Medicine Price Comparison & Healthcare Schemes</h3>
                  <p>
                    Compare prices of branded and generic medicines across licensed retail pharmacies.
                    Discover empanelled procedures under Ayushman Bharat (PM-JAY) and state health initiatives.
                  </p>
                  <ul className="showcase-feature-list">
                    <li><CheckCircle2 size={16} /> Real pharmacy price spread to save up to 70% on prescriptions.</li>
                    <li><CheckCircle2 size={16} /> Estimated surgery and hospital treatment tariff ranges.</li>
                    <li><CheckCircle2 size={16} /> Public health scheme empanelment notes and coverage checks.</li>
                  </ul>
                  <Link to="/costs" className="showcase-action-btn">
                    <span>Compare Costs & Schemes</span>
                    <ArrowRight size={16} />
                  </Link>
                </div>
                <div className="showcase-visual-preview cost-preview">
                  <div className="preview-mini-card">
                    <div className="preview-card-header">
                      <Pill size={24} className="icon-teal" />
                      <div>
                        <strong>Paracetamol 500mg</strong>
                        <span>Generic Acetaminophen</span>
                      </div>
                    </div>
                    <div className="preview-savings-row">
                      <span className="price-tag">Best Price: ₹12</span>
                      <span className="savings-pill"><TrendingDown size={14} /> Save 45%</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 4. How HealthConnect Works */}
      <section id="how-it-works" className="hc-how-it-works-section">
        <div className="hc-section-container">
          <div className="hc-section-heading">
            <span className="hc-subheading-tag">THE CONNECTED CARE WORKFLOW</span>
            <h2>How HealthConnect Works</h2>
            <p>
              A continuous, frictionless pathway uniting diagnosis, emergency response, and verified care.
            </p>
          </div>

          <div className="hc-pathway-steps-grid">
            <div className="hc-pathway-step-card">
              <div className="step-number-node">01</div>
              <div className="step-icon-wrap teal">
                <Activity size={24} />
              </div>
              <h3>Symptom Screening & Need Triage</h3>
              <p>
                Describe symptoms or medical requirements. The platform identifies clinical urgency,
                suggests specialists, or triggers emergency assistance if red flags are present.
              </p>
            </div>

            <div className="hc-pathway-step-card">
              <div className="step-number-node">02</div>
              <div className="step-icon-wrap blue">
                <Stethoscope size={24} />
              </div>
              <h3>Verified Provider Matching</h3>
              <p>
                Match with licensed doctors, accredited hospital emergency departments, or book home
                visits with instant booking confirmations and fee transparency.
              </p>
            </div>

            <div className="hc-pathway-step-card">
              <div className="step-number-node">03</div>
              <div className="step-icon-wrap mint">
                <FileText size={24} />
              </div>
              <h3>Continuous Medical Records</h3>
              <p>
                Every consultation, diagnostic lab test, and prescription is digitally linked to your
                patient profile, available anytime to verified physicians and emergency responders.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Healthcare Affordability & Schemes */}
      <section id="affordability" className="hc-affordability-section">
        <div className="hc-section-container">
          <div className="hc-affordability-card">
            <div className="affordability-copy">
              <span className="hc-subheading-tag light">HEALTHCARE TRANSPARENCY</span>
              <h2>Healthcare You Can Afford & Trust</h2>
              <p>
                Healthcare expenses shouldn&apos;t come as a surprise. HealthConnect AI publishes verified pharmacy price
                variations and procedure estimates across accredited institutions.
              </p>

              <div className="affordability-stats-row">
                <div className="affordability-stat">
                  <strong>Up to 70%</strong>
                  <span>Savings on Generic Medicines</span>
                </div>
                <div className="affordability-stat">
                  <strong>100%</strong>
                  <span>Transparent Hospital Tariffs</span>
                </div>
                <div className="affordability-stat">
                  <strong>PM-JAY & State</strong>
                  <span>Govt Scheme Discovery</span>
                </div>
              </div>

              <div className="affordability-actions">
                <Link to="/costs" className="hc-btn-affordability">
                  <span>Search Medicines & Schemes</span>
                  <ArrowRight size={16} />
                </Link>
              </div>
            </div>

            <div className="affordability-badge-stack">
              <div className="scheme-chip">
                <ShieldCheck size={20} className="icon-mint" />
                <div>
                  <strong>Ayushman Bharat (PM-JAY)</strong>
                  <span>National Health Protection Scheme Coverage</span>
                </div>
              </div>
              <div className="scheme-chip">
                <ShieldCheck size={20} className="icon-teal" />
                <div>
                  <strong>State Healthcare Subsidies</strong>
                  <span>Empanelled hospital procedures identified</span>
                </div>
              </div>
              <div className="scheme-chip">
                <Zap size={20} className="icon-blue" />
                <div>
                  <strong>Direct Pharmacy Price Comparison</strong>
                  <span>Compare Apollo, MedPlus, and Generic alternatives</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. About Section */}
      <section id="about" className="hc-about-section">
        <div className="hc-section-container">
          <div className="hc-about-grid">
            <div className="about-text-block">
              <span className="hc-subheading-tag">MISSION & INTEGRITY</span>
              <h2>Designed for India&apos;s Healthcare Realities</h2>
              <p>
                HealthConnect AI was built to solve the fragmentation that patients experience during medical emergencies
                and everyday care. By connecting verified healthcare providers directly with patients, we minimize emergency
                delays and eliminate unnecessary treatment markups.
              </p>
              <div className="about-points">
                <div className="about-point-item">
                  <Clock size={20} className="point-icon" />
                  <div>
                    <strong>National 112 Fallback</strong>
                    <p>Direct linkage with India&apos;s national emergency emergency lines ensures nobody is left without care.</p>
                  </div>
                </div>
                <div className="about-point-item">
                  <ShieldCheck size={20} className="point-icon" />
                  <div>
                    <strong>Data Privacy & Security</strong>
                    <p>Clinical histories, diagnoses, and personal information are strictly encrypted and role-protected.</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="about-visual-card">
              <div className="visual-card-inner">
                <BrandLogo size="large" light={true} />
                <h3>Connected Care Ecosystem</h3>
                <p>
                  Unifying patients, doctors, hospitals, and emergency fleets onto one trusted digital healthcare backbone.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Contact & Support Section */}
      <section id="contact" className="hc-contact-section">
        <div className="hc-section-container">
          <div className="hc-contact-grid">
            <div className="contact-info-col">
              <span className="hc-subheading-tag">PATIENT & HOSPITAL SUPPORT</span>
              <h2>Get in Touch with HealthConnect</h2>
              <p>
                Have questions about hospital onboarding, physician verification, or patient records?
                Our healthcare support desk is available to assist you.
              </p>

              <div className="contact-lines-list">
                <div className="contact-info-row">
                  <Mail size={18} />
                  <span>support@healthconnect.ai</span>
                </div>
                <div className="contact-info-row">
                  <PhoneCall size={18} />
                  <span>+91 40 2345 6789 (Mon-Sat, 9AM-6PM IST)</span>
                </div>
                <div className="contact-info-row">
                  <MapPin size={18} />
                  <span>Health Tech Innovation District, Hyderabad, India</span>
                </div>
              </div>

              <div className="contact-emergency-notice">
                <PhoneCall size={18} />
                <span>
                  For urgent, life-threatening emergencies, do not wait for email support.
                  Dial <b>112</b> immediately or trigger an emergency SOS.
                </span>
              </div>
            </div>

            <div className="contact-form-col">
              {contactSubmitted ? (
                <div className="contact-success-panel">
                  <CheckCircle2 size={36} className="icon-mint" />
                  <h3>Message Dispatched</h3>
                  <p>Our healthcare support coordinators have received your query and will reply via email shortly.</p>
                  <button
                    type="button"
                    className="send-another-btn"
                    onClick={() => setContactSubmitted(false)}
                  >
                    Send another query
                  </button>
                </div>
              ) : (
                <form onSubmit={handleContactSubmit} className="contact-form-card">
                  <h3>Send an Inquiry</h3>
                  <div className="form-input-group">
                    <label htmlFor="hp-name">Full Name</label>
                    <input
                      id="hp-name"
                      type="text"
                      required
                      placeholder="e.g. Dr. Ramesh Kumar"
                      value={contactForm.name}
                      onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                    />
                  </div>

                  <div className="form-input-group">
                    <label htmlFor="hp-email">Email Address</label>
                    <input
                      id="hp-email"
                      type="email"
                      required
                      placeholder="e.g. ramesh@example.com"
                      value={contactForm.email}
                      onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                    />
                  </div>

                  <div className="form-input-group">
                    <label htmlFor="hp-subject">Subject</label>
                    <input
                      id="hp-subject"
                      type="text"
                      required
                      placeholder="e.g. Hospital accreditation or account question"
                      value={contactForm.subject}
                      onChange={(e) => setContactForm({ ...contactForm, subject: e.target.value })}
                    />
                  </div>

                  <div className="form-input-group">
                    <label htmlFor="hp-msg">Message</label>
                    <textarea
                      id="hp-msg"
                      rows={4}
                      required
                      placeholder="Describe your inquiry..."
                      value={contactForm.message}
                      onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                    />
                  </div>

                  <button type="submit" className="contact-submit-action">
                    <Send size={16} />
                    <span>Send Message</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 8. Trustworthy Footer */}
      <footer className="hc-landing-footer">
        <div className="hc-section-container">
          <div className="footer-top-grid">
            <div className="footer-brand-summary">
              <BrandLogo size="default" light={true} showTagline={true} />
              <p>
                Connected Care &mdash; One Health Platform. Unifying patients, doctors,
                hospitals, pharmacies, and emergency fleets across India into a transparent digital ecosystem.
              </p>
            </div>

            <div className="footer-links-col">
              <h4>Healthcare Services</h4>
              <ul>
                <li><Link to="/doctors">Find Doctors</Link></li>
                <li><Link to="/appointments">Book Appointments</Link></li>
                <li><Link to="/hospitals">Hospital Directory</Link></li>
                <li><Link to="/home-visits">Doctor Home Visits</Link></li>
                <li><Link to="/emergency">Emergency SOS</Link></li>
                <li><Link to="/ambulance">Ambulance Dispatch</Link></li>
              </ul>
            </div>

            <div className="footer-links-col">
              <h4>Clinical Tools</h4>
              <ul>
                <li><Link to="/health-ai">AI Symptom Screening</Link></li>
                <li><Link to="/medical">Medical Records</Link></li>
                <li><Link to="/costs">Medicine Price Comparison</Link></li>
                <li><Link to="/costs">Treatment Cost Estimates</Link></li>
                <li><Link to="/profile">Patient Profile</Link></li>
              </ul>
            </div>

            <div className="footer-emergency-col">
              <h4>National Emergency</h4>
              <div className="emergency-callout-card">
                <strong>India Helpline 112</strong>
                <p>24/7 National Emergency Hotline</p>
                <a href="tel:112" className="dial-112-btn">
                  <PhoneCall size={16} />
                  <span>Call 112 Now</span>
                </a>
              </div>
            </div>
          </div>

          <div className="footer-bottom-bar">
            <p>
              &copy; {new Date().getFullYear()} HealthConnect AI. All rights reserved.
              HealthConnect AI provides healthcare connectivity and preliminary triage. It is not a substitute for
              professional medical diagnosis or national emergency ambulance services.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
