// src/pages/Advisors.js
import React from "react";
import Layout from "../components/Layout";
import { Hammer, Sparkles } from 'lucide-react';
import "./Advisors.css";

function Advisors({ modalMode = false, onClose = () => {} }) {
  const comingSoonContent = (
    <div className="coming-soon-container">
      {modalMode && <button className="modal-close" aria-label="Close" onClick={onClose}>×</button>}
      <div className="coming-soon-content">
        <div className="coming-soon-icon">
          <Hammer size={48} className="hammer-pulse" />
          <Sparkles size={24} className="sparkle-float" />
        </div>
        <h1>Coming Soon</h1>
        <p>Our Expert Advisor network is currently under development. 🏗️</p>
        <div className="coming-soon-details">
          <p>Soon you'll be able to:</p>
          <ul>
            <li>Connect with verified immigration experts</li>
            <li>Get personalized legal guidance</li>
            <li>Book quick consultation sessions</li>
          </ul>
        </div>
        <div className="notify-tag">Stay tuned for updates! 🚀</div>
        {modalMode && (
          <button className="primary-button" onClick={onClose} style={{ marginTop: '20px', width: 'auto', padding: '12px 24px' }}>
            Go Back
          </button>
        )}
      </div>
    </div>
  );

  if (modalMode) {
    return (
      <main className="advisors-modal-wrap">
        {comingSoonContent}
      </main>
    );
  }

  return (
    <Layout>
      <main className="advisors-page">
        {comingSoonContent}
      </main>
    </Layout>
  );
}

export default Advisors;

