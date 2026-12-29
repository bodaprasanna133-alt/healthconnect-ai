import "./BrandLogo.css";

export default function BrandLogo({ size = "default", light = false, showTagline = false }) {
  // size can be 'small', 'default', 'large'
  return (
    <div className={`hc-brand-logo ${size} ${light ? "light" : ""}`}>
      <div className="hc-logo-mark" aria-hidden="true">
        <svg viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
          {/* Connected Care Nodal Pathway Graphic */}
          <rect width="40" height="40" rx="12" className="hc-logo-bg" />
          
          {/* Interconnecting Circuit/Pathway Lines */}
          <path
            d="M20 7V33M7 20H33"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            className="hc-logo-pathway"
          />
          <path
            d="M13 13L27 27M27 13L13 27"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeDasharray="2 3"
            className="hc-logo-diagonal"
          />

          {/* Central Heartbeat / Pulse Node */}
          <circle cx="20" cy="20" r="5.5" className="hc-logo-core" />
          <path
            d="M17 20H18.5L19.5 17.5L20.5 22.5L21.5 20H23"
            stroke="#ffffff"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* 4 Connected Satellite Care Nodes */}
          <circle cx="20" cy="8" r="2.8" className="hc-logo-node top" />
          <circle cx="32" cy="20" r="2.8" className="hc-logo-node right" />
          <circle cx="20" cy="32" r="2.8" className="hc-logo-node bottom" />
          <circle cx="8" cy="20" r="2.8" className="hc-logo-node left" />
        </svg>
      </div>

      <div className="hc-logo-text">
        <div className="hc-logo-wordmark">
          <span className="hc-logo-primary">HealthConnect</span>
          <span className="hc-logo-ai-badge">AI</span>
        </div>
        {showTagline && <span className="hc-logo-tagline">Connected Care</span>}
      </div>
    </div>
  );
}
