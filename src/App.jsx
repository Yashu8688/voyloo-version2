// src/App.js
import React, { useState, useEffect } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import News from "./pages/News";
import Vault from "./pages/Vault";
import Advisors from "./pages/Advisors";
import Notifications from "./pages/Notifications";
import ImmigrationAssistant from "./pages/ImmigrationAssistant";
import Onboarding from "./components/Onboarding";
import LandingPage from "./pages/LandingPage";
import { auth } from "./firebase";
import "./App.css";
import axios from "axios";
import { getFirestore, getDoc, doc, collection, query, orderBy, getDocs } from "firebase/firestore";

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [onboardingCompleted, setOnboardingCompleted] = useState(false);

  useEffect(() => {
    const unsubscribe = auth.onIdTokenChanged(user => {
      setUser(user);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // News Prefetcher (Turbo Mode)
  useEffect(() => {
    if (user && user.emailVerified) {
      const prefetchNews = async () => {
        try {
          const cached = localStorage.getItem('uscis_news_cache');
          if (!cached) {
            console.log("[Turbo] Prefetching news in background...");
            const response = await axios.post('/api/getUSCISNewsPPLX', {
              userProfile: {}
            }, { timeout: 15000 });
            if (response.data.news) {
              localStorage.setItem('uscis_news_cache', JSON.stringify(response.data.news));
              console.log("[Turbo] News prefetched and cached.");
            }
          }
        } catch (e) {
          console.warn("[Turbo] News prefetch failed (non-critical):", e.message);
        }
      };
      prefetchNews();

      // Profile Prefetcher
      const prefetchProfile = async () => {
        try {
          const cached = localStorage.getItem('user_profile_cache');
          if (!cached) {
            console.log("[Turbo] Prefetching profile in background...");
            const userDoc = await getDoc(doc(getFirestore(), 'users', user.uid, 'profile', 'info'));
            if (userDoc.exists()) {
              localStorage.setItem('user_profile_cache', JSON.stringify(userDoc.data()));
              console.log("[Turbo] Profile prefetched.");
            }
          }
        } catch (e) {
          console.warn("[Turbo] Profile prefetch failed:", e.message);
        }
      };
      prefetchProfile();

      // Documents Prefetcher (Turbo 4.0)
      const prefetchDocs = async () => {
        try {
          if (!localStorage.getItem('dashboard_recent_docs')) {
            console.log("[Turbo] Prefetching documents metadata...");
            const q = query(collection(getFirestore(), 'users', user.uid, 'documents'), orderBy('uploadedAt', 'desc'));
            const snapshot = await getDocs(q);
            const allDocs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

            localStorage.setItem('dashboard_recent_docs', JSON.stringify(allDocs.slice(0, 5)));

            const mandatoryTypes = ['PASSPORT', 'VISA', 'I_94', 'DRIVING-LICENCE', 'I_20'];
            const currentUploadedTypes = allDocs
              .filter(doc => mandatoryTypes.includes(doc.type || doc.documentType))
              .map(doc => doc.type || doc.documentType);

            localStorage.setItem('dashboard_uploaded_types', JSON.stringify([...new Set(currentUploadedTypes)]));
            localStorage.setItem('dashboard_total_docs', new Set(currentUploadedTypes).size.toString());
            localStorage.setItem('dashboard_missing_docs', JSON.stringify(mandatoryTypes.filter(type => !new Set(currentUploadedTypes).has(type))));
            console.log("[Turbo] Documents prefetch complete.");
          }
        } catch (e) {
          console.warn("[Turbo] Documents prefetch failed:", e.message);
        }
      };
      prefetchDocs();
    }
  }, [user]);

  useEffect(() => {
    const completed = localStorage.getItem('onboardingCompleted') === 'true';
    setOnboardingCompleted(completed);
  }, []);

  const handleOnboardingComplete = () => {
    localStorage.setItem('onboardingCompleted', 'true');
    setOnboardingCompleted(true);
    window.location.href = '/login';
  };

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="loader"></div>
        <p>Loading Voyloo...</p>
      </div>
    );
  }

  const isAuthenticated = !!user;

  return (
    <Router>
      <Routes>
        <Route path="/onboarding" element={<Onboarding onComplete={handleOnboardingComplete} />} />
        
        {/* Public Routes */}
        <Route 
          path="/" 
          element={isAuthenticated ? <Navigate to="/dashboard" /> : <LandingPage />} 
        />
        <Route 
          path="/login" 
          element={isAuthenticated ? <Navigate to="/dashboard" /> : <Login />} 
        />

        {/* Protected Routes */}
        <Route 
          path="/dashboard" 
          element={isAuthenticated ? <Dashboard user={user} /> : <Navigate to="/" />} 
        />
        <Route 
          path="/news" 
          element={isAuthenticated ? <News /> : <Navigate to="/login" />} 
        />
        <Route 
          path="/vault" 
          element={isAuthenticated ? <Vault /> : <Navigate to="/login" />} 
        />
        <Route 
          path="/notifications" 
          element={isAuthenticated ? <Notifications /> : <Navigate to="/login" />} 
        />
        <Route 
          path="/advisors" 
          element={isAuthenticated ? <Advisors /> : <Navigate to="/login" />} 
        />
        <Route 
          path="/immigration-assistant" 
          element={isAuthenticated ? <ImmigrationAssistant /> : <Navigate to="/login" />} 
        />
        
        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>

      {isAuthenticated && (
        <button className="assistant-icon-btn" onClick={() => window.location.href = '/immigration-assistant'}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path
              d="M21 15C21 15.5304 20.7893 16.0391 20.4142 16.4142C20.0391 16.7893 19.5304 17 19 17H7L3 21V5C3 4.46957 3.21071 3.96086 3.58579 3.58579C3.96086 3.21071 4.46957 3 5 3H19C19.5304 3 20.0391 3.21071 20.4142 3.58579C20.7893 3.96086 21 4.46957 21 5V15Z"
              fill="white"
              stroke="white"
              strokeWidth="2"
            />
          </svg>
        </button>
      )}
    </Router>
  );
}

export default App;
