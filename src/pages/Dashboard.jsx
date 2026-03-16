// src/pages/Dashboard.js
import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { collection, query, onSnapshot, orderBy, limit, where, getDoc, doc } from "firebase/firestore";
import { auth, db } from "../firebase";
import Header from "../components/Header";
import BottomNav from "../components/BottomNav";
import Settings from "../components/Settings";
import Layout from "../components/Layout";
import SetReminderModal from "../components/SetReminderModal";
import "./Dashboard.css";
import Advisors from "./Advisors";
import TimelineSetupModal from "../components/TimelineSetupModal";

function Dashboard({ user: propUser }) {
  const navigate = useNavigate();
  const user = propUser || auth.currentUser;
  const timelineRef = React.useRef(null);

  const scrollToTimeline = () => {
    timelineRef.current?.scrollIntoView({ behavior: 'smooth' });
  };
  const [recentDocuments, setRecentDocuments] = useState(() => {
    const cached = localStorage.getItem('dashboard_recent_docs');
    return cached ? JSON.parse(cached) : [];
  });
  const [expiringDocuments, setExpiringDocuments] = useState(() => {
    const cached = localStorage.getItem('dashboard_expiring_docs');
    return cached ? JSON.parse(cached) : [];
  });
  const [totalDocuments, setTotalDocuments] = useState(() => {
    const cached = localStorage.getItem('dashboard_total_docs');
    return cached ? parseInt(cached, 10) : 0;
  });
  const [userProfile, setUserProfile] = useState(() => {
    const cached = localStorage.getItem('user_profile_cache');
    return cached ? JSON.parse(cached) : null;
  });
  const [uploadedTypes, setUploadedTypes] = useState(() => {
    const cached = localStorage.getItem('dashboard_uploaded_types');
    return cached ? new Set(JSON.parse(cached)) : new Set();
  });
  const [activeTimelineItem, setActiveTimelineItem] = useState(null);
  const [alertsExpanded, setAlertsExpanded] = useState(false);
  const [showReminderModal, setShowReminderModal] = useState(false);
  const [showAdvisorsModal, setShowAdvisorsModal] = useState(false);
  const [showTimelineSetupModal, setShowTimelineSetupModal] = useState(false);
  const [missingDocs, setMissingDocs] = useState(() => {
    const cached = localStorage.getItem('dashboard_missing_docs');
    return cached ? JSON.parse(cached) : [];
  });

  useEffect(() => {
    if (!user) return;

    // Background sync user profile
    const syncProfile = async () => {
      try {
        const profileDoc = await getDoc(doc(db, 'users', user.uid, 'profile', 'info'));
        if (profileDoc.exists()) {
          const data = profileDoc.data();
          // Only update if data is different
          if (JSON.stringify(data) !== localStorage.getItem('user_profile_cache')) {
            setUserProfile(data);
            localStorage.setItem('user_profile_cache', JSON.stringify(data));
          }
        }
      } catch (error) {
        console.error("Error syncing profile:", error);
      }
    };
    syncProfile();

    const mandatoryTypes = ['PASSPORT', 'VISA', 'I_94', 'DRIVING-LICENCE', 'I_20'];
    const qAll = query(collection(db, 'users', user.uid, 'documents'), orderBy('uploadedAt', 'desc'));

    const unsubscribe = onSnapshot(qAll, (querySnapshot) => {
      const allDocs = [];
      querySnapshot.forEach((doc) => {
        allDocs.push({ id: doc.id, ...doc.data() });
      });

      // 1. Recent Documents (Top 5)
      const top5 = allDocs.slice(0, 5);
      setRecentDocuments(top5);
      localStorage.setItem('dashboard_recent_docs', JSON.stringify(top5));

      // 2. Uploaded Mandatory Types
      const currentUploadedTypes = new Set(
        allDocs
          .filter(doc => mandatoryTypes.includes(doc.type || doc.documentType))
          .map(doc => doc.type || doc.documentType)
      );
      setUploadedTypes(currentUploadedTypes);
      setTotalDocuments(currentUploadedTypes.size);
      const missing = mandatoryTypes.filter(type => !currentUploadedTypes.has(type));
      setMissingDocs(missing);
      localStorage.setItem('dashboard_missing_docs', JSON.stringify(missing));
      localStorage.setItem('dashboard_uploaded_types', JSON.stringify([...currentUploadedTypes]));
      localStorage.setItem('dashboard_total_docs', currentUploadedTypes.size.toString());

      // 3. Expiring Documents
      const expDocs = allDocs.filter(data => data.startDate || data.expiryDate);
      expDocs.sort((a, b) => {
        const aDate = a.startDate || a.expiryDate;
        const bDate = b.startDate || b.expiryDate;
        const aDateObj = aDate.toDate ? aDate.toDate() : new Date(aDate);
        const bDateObj = bDate.toDate ? bDate.toDate() : new Date(bDate);
        return aDateObj - bDateObj;
      });
      setExpiringDocuments(expDocs);
      localStorage.setItem('dashboard_expiring_docs', JSON.stringify(expDocs));

      if (expDocs.length > 0 && !activeTimelineItem) {
        setActiveTimelineItem(expDocs[0].id);
      }
    });

    return () => unsubscribe();
  }, []);

  const calculateDaysLeft = (date) => {
    if (!date) return null;
    const today = new Date();
    const targetDate = date.toDate ? date.toDate() : new Date(date);
    const diffTime = targetDate - today;
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  };

  const calculateDocumentProgress = (doc) => {
    const startDate = doc.startDate;
    const expiryDate = doc.expiryDate;
    const today = new Date();
    let progress = 0;

    if (startDate && expiryDate) {
      const start = startDate.toDate ? startDate.toDate() : new Date(startDate);
      const expiry = expiryDate.toDate ? expiryDate.toDate() : new Date(expiryDate);
      const totalDuration = expiry - start;
      const elapsed = today - start;
      progress = Math.min(100, Math.max(0, (elapsed / totalDuration) * 100));
    } else if (expiryDate) {
      const daysLeft = calculateDaysLeft(expiryDate);
      progress = daysLeft > 0 ? 0 : 100;
    } else if (startDate) {
      progress = 50;
    }

    return Math.floor(progress);
  };


  // Calculate overall progress as average of all expiring documents
  const overallProgress = expiringDocuments.length > 0
    ? Math.floor(expiringDocuments.reduce((sum, doc) => sum + calculateDocumentProgress(doc), 0) / expiringDocuments.length)
    : 0;

  return (
    <Layout onPremiumClick={() => setShowAdvisorsModal(true)}>
      <div className="dashboard-container">
        <main className="dashboard-content">
          <div className="welcome-banner">
            <div className="welcome-text">
              <h1>Welcome back, {userProfile?.fullName?.split(' ')[0] || "Kumba"}! 👋</h1>
              <p>Your Immigration Journey Starts Here</p>
            </div>
          </div>

          <div className="info-cards-row">
            <div className="info-card deadline-card" onClick={scrollToTimeline} style={{ cursor: 'pointer' }}>
              <div className="card-icon warning-icon" style={{ backgroundColor: '#fffbeb' }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M12 9V13M12 17H12.01M10.29 3.86L1.82 18C1.64531 18.3024 1.55299 18.6452 1.55197 18.9945C1.55095 19.3437 1.64126 19.6871 1.81445 19.9905C1.98765 20.2939 2.23784 20.5467 2.54085 20.7238C2.84386 20.9008 3.18942 20.9959 3.54162 21H20.4583C20.8105 20.9959 21.1561 20.9008 21.4591 20.7238C21.7621 20.5467 22.0123 20.2939 22.1855 19.9905C22.3587 19.6871 22.449 19.3437 22.448 18.9945C22.447 18.6452 22.3547 18.3024 22.18 18L13.71 3.86C13.5317 3.56619 13.2807 3.3231 12.9812 3.15449C12.6817 2.98588 12.3437 2.89746 12 2.89746C11.6563 2.89746 11.3183 2.98588 11.0188 3.15449C10.7193 3.3231 10.4683 3.56619 10.29 3.86V3.86Z"
                    stroke="#D97706"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <div className="card-content">
                <div className="card-label">OPT Application Deadline</div>
                <div className="card-value">45 Days Left</div>
                <div className="card-link">
                  Tap to View Timeline <span style={{ marginLeft: '4px' }}>›</span>
                </div>
              </div>
            </div>

            <div className="info-card documents-card" onClick={() => navigate('/vault')} style={{ cursor: 'pointer' }}>
              <div className={`card-icon ${totalDocuments === 5 ? 'success-icon' : 'warning-icon'}`} style={{ backgroundColor: totalDocuments === 5 ? '#ecfdf5' : '#fffbeb' }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="9" stroke={totalDocuments === 5 ? "#10B981" : "#F59E0B"} strokeWidth="2" fill="none" />
                  <path d="M9 12L11 14L15 10" stroke={totalDocuments === 5 ? "#10B981" : "#F59E0B"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <div className="card-content">
                <div className="card-value-large">{totalDocuments}</div>
                <div className="card-label">Documents Uploaded</div>
                <div className="doc-tags">
                  <span className={`doc-tag ${uploadedTypes.has('PASSPORT') ? 'uploaded' : ''}`}>Passport</span>
                  <span className={`doc-tag ${uploadedTypes.has('VISA') ? 'uploaded' : ''}`}>Visa</span>
                  <span className={`doc-tag ${uploadedTypes.has('I_94') ? 'uploaded' : ''}`}>I-94</span>
                  <span className={`doc-tag ${uploadedTypes.has('DRIVING-LICENCE') ? 'uploaded' : ''}`}>DL/State ID</span>
                  <span className={`doc-tag ${uploadedTypes.has('I_20') ? 'uploaded' : ''}`}>I-20</span>
                </div>
              </div>
            </div>

          </div>

          <div className={`alerts-card ${alertsExpanded ? 'expanded' : ''}`} onClick={() => setAlertsExpanded(!alertsExpanded)}>
            <div className="alerts-card-header">
              <div className="alert-icon" style={{ backgroundColor: '#0f172a' }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                  <path d="M12 9V13M12 17H12.01M21 12C21 16.9706 16.9706 21 12 21C7.02944 21 3 16.9706 3 12C3 7.02944 7.02944 3 12 3C16.9706 3 21 7.02944 21 12Z" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <div className="alert-content">
                <div className="alert-title">Important Alerts</div>
                <div className="alert-subtitle">
                  You have {missingDocs.length + 1} pending actions
                </div>
              </div>
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" className={`chevron-icon ${alertsExpanded ? 'rotated' : ''}`}>
                <path d="M5 7.5L10 12.5L15 7.5" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>

            {alertsExpanded && (
              <div className="alerts-expanded-content" onClick={(e) => e.stopPropagation()}>
                {missingDocs.map((docType) => {
                  const labels = {
                    'PASSPORT': 'Passport',
                    'VISA': 'Visa',
                    'I_94': 'I-94 Travel History',
                    'DRIVING-LICENCE': 'DL/State ID',
                    'I_20': 'I-20 Form'
                  };
                  return (
                    <div key={docType} className="expanded-alert-item orange-alert" style={{ marginBottom: '12px' }}>
                      <div className="expanded-alert-icon">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                          <polyline points="14 2 14 8 20 8"></polyline>
                          <line x1="9" y1="15" x2="15" y2="15"></line>
                          <line x1="9" y1="11" x2="15" y2="11"></line>
                          <line x1="9" y1="19" x2="11" y2="19"></line>
                        </svg>
                      </div>
                      <div className="expanded-alert-info">
                        <div className="expanded-alert-title">Upload Missing Document</div>
                        <div className="expanded-alert-subtitle">{labels[docType]} is required for your application</div>
                        <button
                          className="expand-action-btn orange-btn"
                          onClick={() => navigate('/vault', { state: { openUpload: true, initialDocType: docType } })}
                        >
                          Upload Now →
                        </button>
                      </div>
                    </div>
                  );
                })}

                <div className="expanded-alert-item red-alert">
                  <div className="expanded-alert-icon">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                      <line x1="16" y1="2" x2="16" y2="6"></line>
                      <line x1="8" y1="2" x2="8" y2="6"></line>
                      <line x1="3" y1="10" x2="21" y2="10"></line>
                    </svg>
                  </div>
                  <div className="expanded-alert-info">
                    <div className="expanded-alert-title">OPT Application Deadline</div>
                    <div className="expanded-alert-subtitle">45 days remaining - Submit your application soon</div>
                    <button className="expand-action-btn red-btn">View Timeline →</button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="section-title">Quick Actions</div>
          <div className="quick-actions-grid">
            <button className="quick-action-card">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                <line x1="16" y1="2" x2="16" y2="6"></line>
                <line x1="8" y1="2" x2="8" y2="6"></line>
                <line x1="3" y1="10" x2="21" y2="10"></line>
              </svg>
              <span>View Full OPT Timeline</span>
            </button>

            <button className="quick-action-card" onClick={() => navigate('/vault', { state: { openUpload: true } })}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                <polyline points="14 2 14 8 20 8"></polyline>
                <line x1="12" y1="18" x2="12" y2="12"></line>
                <line x1="9" y1="15" x2="15" y2="15"></line>
              </svg>
              <span>Add New Document</span>
            </button>
          </div>

          <div className="timeline-section" ref={timelineRef}>
            <div className="timeline-header">
              <div className="timeline-header-left">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="timeline-icon-main">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                  <line x1="16" y1="2" x2="16" y2="6"></line>
                  <line x1="8" y1="2" x2="8" y2="6"></line>
                  <line x1="3" y1="10" x2="21" y2="10"></line>
                </svg>
                <div>
                  <div className="timeline-title">Visa Timeline</div>
                  <div className="timeline-subtitle">Your complete immigration journey</div>
                </div>
              </div>
            </div>

            <div className="timeline-setup-container">
              <div className="setup-center-content">
                <div className="target-icon-wrapper">
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10"></circle>
                    <circle cx="12" cy="12" r="6"></circle>
                    <circle cx="12" cy="12" r="2"></circle>
                  </svg>
                </div>
                <h2 className="setup-title">Build Your Complete Journey</h2>
                <p className="setup-description">
                  From F-1 student to Green Card - we'll map your entire immigration path with dates, deadlines, and reminders for every step.
                </p>
                <button className="setup-timeline-btn" onClick={() => alert("Coming Soon! 🚀 We are working hard to bring this feature to you.")}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="sparkle-icon">
                    <path d="M12 3l1.912 5.813 6.088.087-4.873 3.648 1.838 5.952L12 14.854l-5.025 3.646 1.838-5.952L3.94 8.9l6.088-.087L12 3z"></path>
                  </svg>
                  Setup My Timeline
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="arrow-icon">
                    <line x1="5" y1="12" x2="19" y2="12"></line>
                    <polyline points="12 5 19 12 12 19"></polyline>
                  </svg>
                </button>
              </div>

              <div className="timeline-categories-row">
                <div className="category-card f1-card">
                  <div className="category-icon">🎓</div>
                  <span className="category-label">F-1 Student</span>
                </div>
                <div className="category-card opt-card">
                  <div className="category-icon">💼</div>
                  <span className="category-label">OPT/STEM</span>
                </div>
                <div className="category-card h1b-card">
                  <div className="category-icon">🏢</div>
                  <span className="category-label">H-1B</span>
                </div>
                <div className="category-card greencard-card">
                  <div className="category-icon US-text">US</div>
                  <span className="category-label">Green Card</span>
                </div>
              </div>
            </div>
          </div>

          <div className="footer-disclaimer">
            Voyloo provides guidance, not legal advice. For legal review, consult a licensed attorney. We connect you with verified immigration experts when needed.
          </div>
        </main>
      </div>

      <SetReminderModal
        isOpen={showReminderModal}
        onClose={() => setShowReminderModal(false)}
        taskName="OPT Application"
        dueDate="Jan 5, 2026"
      />
      <TimelineSetupModal
        isOpen={showTimelineSetupModal}
        onClose={() => setShowTimelineSetupModal(false)}
      />
      {showAdvisorsModal && (
        <div className="advisors-overlay" onClick={() => setShowAdvisorsModal(false)}>
          <div className="advisors-overlay-inner" onClick={(e) => e.stopPropagation()}>
            <Advisors modalMode={true} onClose={() => setShowAdvisorsModal(false)} />
          </div>
        </div>
      )}
    </Layout>
  );
}

export default Dashboard;
