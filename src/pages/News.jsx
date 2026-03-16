import React, { useState, useEffect, useRef } from "react";
import Layout from "../components/Layout";

import axios from "axios";
import { getFirestore, getDoc, doc } from "firebase/firestore";
import { auth } from "../firebase";
import { onAuthStateChanged } from "firebase/auth";

const ImmigrationNews = () => {
  const [newsData, setNewsData] = useState(() => {
    try {
      const cached = sessionStorage.getItem('uscis_news_cache');
      if (cached) {
        console.log("[News] Super-Turbo: Initializing from cache");
        return JSON.parse(cached);
      }
    } catch (e) {
      console.error("Cache init error:", e);
    }
    return [];
  });

  const [loading, setLoading] = useState(() => {
    // Only show loader if we have absolutely no data
    return !sessionStorage.getItem('uscis_news_cache');
  });

  const [userProfile, setUserProfile] = useState(() => {
    const cached = sessionStorage.getItem('user_profile_cache');
    return cached ? JSON.parse(cached) : null;
  });
  const [visibleCount, setVisibleCount] = useState(5);
  const [showOnlyHighPriority, setShowOnlyHighPriority] = useState(false);
  const fetchingRef = useRef(false);
  const initializedRef = useRef(false);





  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        try {
          const userDoc = await getDoc(doc(getFirestore(), 'users', user.uid, 'profile', 'info'));
          if (userDoc.exists()) {
            const data = userDoc.data();
            setUserProfile(data);
            sessionStorage.setItem('user_profile_cache', JSON.stringify(data));
          } else {
            console.warn("User profile document not found, using default");
            setUserProfile({});
          }
        } catch (error) {
          console.error("Error fetching user profile:", error);
          setUserProfile({});
        }
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const fetchNews = async (isRefresh = false) => {
      if (fetchingRef.current) return;

      const cachedNews = sessionStorage.getItem('uscis_news_cache');
      const lastFetchTime = sessionStorage.getItem('uscis_last_fetch_time');
      const now = Date.now();

      // Strict 0.2s Policy: If cache exists and is fresh (last 24 hours), NEVER hit the cloud on mount
      if (!isRefresh && cachedNews && lastFetchTime && (now - parseInt(lastFetchTime) < 86400000)) {
        console.log("[News] Data is fresh. Enjoy 0.2s speed.");
        setLoading(false);
        return;
      }

      try {
        fetchingRef.current = true;
        setLoading(true);

        const response = await axios.post('/api/getUSCISNewsPPLX', {
          userProfile: userProfile || {}
        }, { timeout: 15000 });

        let newsItems = response.data.news || [];

        // Fast Sort/Filter
        newsItems.sort((a, b) => new Date(b.date) - new Date(a.date));
        const seenUrls = new Set();
        newsItems = newsItems.filter(n => {
          if (!n.title || !n.url) return false;
          const fullUrl = n.url.startsWith('http') ? n.url : `https://www.uscis.gov${n.url}`;
          if (seenUrls.has(fullUrl)) return false;
          seenUrls.add(fullUrl);
          return true;
        });

        setNewsData(newsItems);
        sessionStorage.setItem('uscis_news_cache', JSON.stringify(newsItems));
        sessionStorage.setItem('uscis_last_fetch_time', now.toString());
      } catch (error) {
        console.error("Cloud Fetch Error:", error.message);
      } finally {
        setLoading(false);
        fetchingRef.current = false;
      }
    };

    if (userProfile !== null && !initializedRef.current) {
      initializedRef.current = true;
      fetchNews();
    }
  }, [userProfile, newsData.length]);







  const formatDate = (dateString) => {
    if (!dateString) return "N/A";
    const options = { year: 'numeric', month: 'long', day: 'numeric' };
    try {
      return new Date(dateString).toLocaleDateString(undefined, options);
    } catch (e) {
      return "N/A";
    }
  }

  const handleRefreshNews = async () => {
    if (fetchingRef.current) return;
    sessionStorage.removeItem('uscis_news_cache');
    sessionStorage.removeItem('uscis_last_fetch_time');
    setLoading(true);

    try {
      fetchingRef.current = true;
      const response = await axios.post('/api/getUSCISNewsPPLX', {
        userProfile: userProfile
      }, { timeout: 15000 });
      let newsItems = response.data.news || [];

      // Get today's date at start of day for filtering
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      // Sort by date (newest first) BEFORE filtering
      newsItems.sort((a, b) => new Date(b.date) - new Date(a.date));

      // Validate news items - only require title and URL, and date must not be in the future
      newsItems = newsItems.filter(n => {
        // Must have title
        if (!n.title || n.title.length < 5) return false;
        // Must have URL
        if (!n.url) return false;
        // Date must not be in the future (strictly AFTER today)
        if (n.date) {
          const newsDate = new Date(n.date);
          // Parse the date properly - handle ISO strings
          const parsedDate = new Date(newsDate.toISOString().split('T')[0]);
          // Get today's date string for comparison
          const todayStr = today.toISOString().split('T')[0];
          const parsedDateStr = parsedDate.toISOString().split('T')[0];

          if (parsedDateStr > todayStr) {
            console.warn(`Filtering out future-dated news: ${n.title} (${n.date}) - news date: ${parsedDateStr}, today: ${todayStr}`);
            return false;
          }
        }
        return true;
      });

      // Remove duplicate URLs to prevent collisions
      const seenUrls = new Set();
      newsItems = newsItems.filter(n => {
        const fullUrl = n.url.startsWith('http') ? n.url : `https://www.uscis.gov${n.url}`;
        if (seenUrls.has(fullUrl)) {
          return false; // Duplicate URL
        }
        seenUrls.add(fullUrl);
        return true;
      });

      // Show all available news
      // newsItems = newsItems.slice(0, 50); // Removed limit to show all news

      // Sort by date (newest first)
      newsItems.sort((a, b) => new Date(b.date) - new Date(a.date));

      // Removed specific December date filtering as it's no longer relevant and might be causing issues
      // newsItems = newsItems.filter(n => !formatDate(n.date).includes('December 26') && !formatDate(n.date).includes('December 27') && !formatDate(n.date).includes('December 28'));

      setNewsData(newsItems);
      // Update cache and timestamp after successful refresh
      sessionStorage.setItem('uscis_news_cache', JSON.stringify(newsItems));
      sessionStorage.setItem('uscis_last_fetch_time', Date.now().toString());
      console.log(`USCIS news refreshed successfully! ${newsItems.length} items`);
    } catch (error) {
      console.error("Error refreshing USCIS news:", error);
      alert("Failed to refresh news. Please try again.");
    } finally {
      setLoading(false);
      fetchingRef.current = false; // RESET THE LOCK
    }
  };



  const isNewsRelatedToUserVisa = (newsItem) => {
    if (!userProfile || !userProfile.visaType) return false;

    const text = (newsItem.title + ' ' + (newsItem.summary || '') + ' ' + (newsItem.content || '')).toLowerCase();
    const userVisaLower = userProfile.visaType.toLowerCase();

    // Check various visa type patterns
    if (userVisaLower.includes('f-1') && (text.includes('f-1') || text.includes('student') || text.includes('opt') || text.includes('sevis'))) {
      return true;
    }
    if (userVisaLower.includes('h-1b') && (text.includes('h-1b') || text.includes('employment') || text.includes('work visa'))) {
      return true;
    }
    if (userVisaLower.includes('j-1') && (text.includes('j-1') || text.includes('exchange'))) {
      return true;
    }
    if (userVisaLower.includes('m-1') && (text.includes('m-1') || text.includes('vocational'))) {
      return true;
    }
    if (userVisaLower.includes('opt') && (text.includes('opt') || text.includes('practical training'))) {
      return true;
    }
    if (userVisaLower.includes('cpt') && (text.includes('cpt') || text.includes('curricular'))) {
      return true;
    }

    return false;
  };

  const filteredNewsData = showOnlyHighPriority
    ? newsData.filter(isNewsRelatedToUserVisa)
    : newsData;

  const highPriorityCount = newsData.filter(isNewsRelatedToUserVisa).length;
  const totalUpdates = newsData.length;

  useEffect(() => {
    setVisibleCount(Math.min(5, filteredNewsData.length || 0));
  }, [showOnlyHighPriority, newsData.length, filteredNewsData.length]);

  const displayedNews = filteredNewsData.slice(0, visibleCount);

  const handleLoadMore = () => {
    setVisibleCount((prev) => Math.min(prev + 5, filteredNewsData.length));
  };

  // Component to fetch and display AI analysis for each news item
  // Component to fetch and display AI analysis for each news item
  const WhyItMatters = ({ newsItem, visaType, autoStart = false }) => {
    const [analysis, setAnalysis] = useState("");
    const [analyzing, setAnalyzing] = useState(false);
    const [error, setError] = useState(false);
    const newsKey = `why-${newsItem.url}`;

    useEffect(() => {
      const fetchAnalysis = async () => {
        setAnalyzing(true);
        setError(false);
        try {
          const response = await axios.post('/api/generateNewsWhyItMatters', {
            newsTitle: newsItem.title,
            newsSummary: newsItem.summary,
            newsContent: newsItem.content,
            visaType: visaType
          }, { timeout: 25000 });

          const result = response.data.whyItMatters;
          setAnalysis(result);
          sessionStorage.setItem(newsKey, result);
          setError(false);
        } catch (err) {
          console.error("Error fetching AI analysis:", err);
          setError(true);
        } finally {
          setAnalyzing(false);
        }
      };

      const cached = sessionStorage.getItem(newsKey);
      if (cached) {
        setAnalysis(cached);
      } else if (autoStart && visaType && newsItem.title && !analyzing && !analysis && !error) {
        const timer = setTimeout(fetchAnalysis, Math.floor(Math.random() * 3000));
        return () => clearTimeout(timer);
      }
    }, [newsItem.title, newsItem.summary, newsItem.content, visaType, autoStart, newsKey, analyzing, analysis, error]);

    const handleManualFetch = () => {
      // Small helper for the manual button
      const fetchAnalysisManual = async () => {
        setAnalyzing(true);
        setError(false);
        try {
          const response = await axios.post('/api/generateNewsWhyItMatters', {
            newsTitle: newsItem.title,
            newsSummary: newsItem.summary,
            newsContent: newsItem.content,
            visaType: visaType
          }, { timeout: 25000 });

          const result = response.data.whyItMatters;
          setAnalysis(result);
          sessionStorage.setItem(newsKey, result);
        } catch (err) {
          console.error("Error manual fetching AI analysis:", err);
          setError(true);
        } finally {
          setAnalyzing(false);
        }
      };
      fetchAnalysisManual();
    };

    if (analyzing) {
      return <div style={{ fontSize: '13px', color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}><span className="loader-spin"></span> AI is analyzing impact...</div>;
    }

    if (error) {
      return (
        <div style={{ padding: '12px', background: '#fff5f5', borderRadius: '10px', marginBottom: '12px' }}>
          <p style={{ margin: '0 0 8px', fontSize: '13px', color: '#c53030' }}>Unable to generate auto-analysis.</p>
          <button onClick={handleManualFetch} className="retry-btn">Try again ✨</button>
        </div>
      );
    }

    if (!analysis) {
      return (
        <button onClick={handleManualFetch} className="generate-analysis-btn" style={{ marginBottom: '12px', outline: 'none' }}>
          ✨ See why this matters to you
        </button>
      );
    }

    return <p className="analysis-content animate-fade-in">{analysis}</p>;
  };

  return (
    <Layout>
      <style>{`
        :root {
          --primary: #4F6EF7;
          --accent: #6C6FF5;
          --soft-bg: #F4F8FF;
          --card-bg: #FFFFFF;
          --border: #E3EBF5;
          --text: #1F2937;
          --muted: #6B7280;
          --verified: #22C55E;
        }

        * {
          box-sizing: border-box;
          font-family: Inter, system-ui, sans-serif;
        }

        body {
          margin: 0;
          background: linear-gradient(180deg, #ffffff, var(--soft-bg));
          color: var(--text);
        }

        main {
          max-width: 1100px;
          margin: auto;
          padding: 30px 20px 40px;
        }

        h1 {
          text-align: center;
          color: var(--primary);
          margin-bottom: 6px;
        }

        .subtitle {
          text-align: center;
          color: var(--muted);
          margin-bottom: 24px;
        }
        
        .loading-container, .no-news-container {
            text-align: center;
            padding: 50px 20px;
            color: var(--muted);
        }

        .notify-card {
          max-width: 420px;
          margin: 0 auto 30px;
          background: var(--card-bg);
          border: 1px solid var(--border);
          border-radius: 14px;
          padding: 16px;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        .notify-left {
          display: flex;
          gap: 12px;
          align-items: center;
        }

        .notify-icon {
          width: 36px;
          height: 36px;
          border-radius: 50%;
          background: var(--accent);
          color: white;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .stats {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(220px,1fr));
          gap: 16px;
          margin-bottom: 26px;
        }

        .stat {
          background: var(--card-bg);
          border: 1px solid var(--border);
          border-radius: 14px;
          padding: 18px;
          display: flex;
          gap: 14px;
          align-items: center;
        }

        .stat-icon {
          width: 44px;
          height: 44px;
          border-radius: 50%;
          background: #EEF2FF;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 700;
          color: var(--primary);
        }

        .news-card {
          margin-top: 12px;
          background: var(--card-bg);
          border: 1px solid var(--border);
          border-radius: 18px;
          padding: 12px;
          margin-bottom: 16px;
        }

        .news-card:last-child {
          margin-bottom: 60px;
        }

        .card-top {
          display: flex;
          gap: 14px;
          margin-bottom: 8px;
        }

        .card-icon {
          width: 42px;
          height: 42px;
          border-radius: 50%;
          background: var(--primary);
          color: white;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .badges {
          display: flex;
          gap: 8px;
          align-items: center;
          margin-bottom: 6px;
        }

        .badge {
          font-size: 13px;
          font-weight: 600;
          padding: 3px 10px;
          border-radius: 999px;
          background: #EEF2FF;
          color: var(--primary);
        }
        
        .news-source {
            font-size: 13px;
            font-weight: 600;
            color: var(--verified);
        }

        .news-title {
          font-size: 18px;
          font-weight: 700;
          color: var(--text);
        }
        
        .news-title-link {
            text-decoration: none;
            color: inherit;
        }
        .news-title-link:hover {
            text-decoration: underline;
        }

        .news-desc {
          margin-left: 8px;
          margin-right: 8px;
          font-size: 14px;
          color: var(--muted);
          line-height: 1.5;
          margin-bottom: 8px;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }

        .news-footer {
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 13px;
          color: var(--muted);
          border-top: 1px solid var(--border);
          padding-top: 8px;
          margin-top: 12px;
        }

        .read-more-btn {
          background: var(--primary);
          color: white;
          border: none;
          padding: 6px 12px;
          border-radius: 6px;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          text-decoration: none;
          display: inline-block;
          transition: background 0.2s;
        }

        .read-more-btn:hover {
          background: var(--accent);
        }

        .load-more-wrapper {
          text-align: center;
          margin: 16px 0 32px;
        }

        .load-more-btn {
          background: transparent;
          color: var(--primary);
          border: 1px solid var(--primary);
          padding: 10px 24px;
          border-radius: 999px;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.2s ease, color 0.2s ease;
        }

        .load-more-btn:hover {
          background: var(--primary);
          color: #ffffff;
        }
            .stats-row {
               display: grid;
               grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
               gap: 16px;
               margin-bottom: 24px;
               width: 100%;
            }

            .stat-card {
              min-height: 62px;
              background: #ffffff;
              border-radius: 14px;
              padding: 10px 16px;
              display: flex;
              align-items: center;
              gap: 12px;
              box-shadow: 0 4px 15px rgba(0, 0, 0, 0.05);
              border: 1px solid var(--border);
              width: 100%;
              min-width: 0;
            }

            .stat-card.interactive {
              cursor: pointer;
              transition: transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease;
              position: relative;
              outline: none;
            }

            .stat-card.interactive:hover {
              transform: translateY(-2px);
              box-shadow: 0 8px 20px rgba(0, 0, 0, 0.08);
            }

            .stat-card.interactive.active {
              border-color: var(--primary);
              box-shadow: 0 12px 28px rgba(79, 110, 247, 0.15);
              background: #ffffff;
            }

            .stat-card.interactive:focus-visible {
              box-shadow: 0 0 0 3px rgba(79, 110, 247, 0.35);
            }

            .stat-icon {
              width: 38px;
              height: 38px;
              border-radius: 12px;
              display: flex;
              align-items: center;
              justify-content: center;
              font-weight: bold;
              flex-shrink: 0;
            }

            .stat-icon.blue {
              background: #EEF2FF;
              color: var(--primary);
            }

            .stat-icon.green {
              background: #F0FDF4;
              color: var(--verified);
            }

            .stat-card h2 {
              font-size: 20px;
              color: #111827;
              margin: 0;
              line-height: 1.1;
            }

            .stat-card span {
              color: #6b7280;
              font-size: 14px;
            }
            .why-this-matter-use-for-user {
                margin-left: 8px;
                margin-right: 8px;
                padding: 10px 14px;
                border-radius: 10px;
                margin-bottom: 10px;
                background-color: #e2ebff;
                border-left: 4px solid #3f51b5;
                display: flex;
                flex-direction: column;
                gap: 2px; /* Reduced gap */
            }

            .why-this-matter-use-for-user h5 {
                margin: 0;
                font-size: 13px;
                text-transform: uppercase;
                letter-spacing: 0.5px;
                color: #3f51b5;
                font-weight: 700;
            }

            .analyzing-text {
              font-size: 13px;
              color: var(--primary);
              font-style: italic;
              display: flex;
              align-items: center;
              gap: 8px;
              margin: 0;
            }

            .analysis-content {
              font-size: 14px;
              color: var(--text);
              font-weight: 500;
              margin: 0;
              line-height: 1.4;
            }

            .generate-analysis-btn {
              background: #EEF2FF;
              color: var(--primary);
              border: 1px dashed var(--primary);
              padding: 6px 12px;
              border-radius: 8px;
              font-size: 12px;
              font-weight: 600;
              cursor: pointer;
              transition: all 0.2s;
              width: fit-content;
              outline: none;
            }

            .generate-analysis-btn:hover {
              background: var(--primary);
              color: white;
              border-style: solid;
            }

            .analysis-error {
              display: flex;
              align-items: center;
              gap: 8px;
            }

            .analysis-error p {
              font-size: 12px;
              color: #EF4444;
              margin: 0;
            }

            .retry-btn {
              background: none;
              border: none;
              color: var(--primary);
              text-decoration: underline;
              font-size: 12px;
              cursor: pointer;
              padding: 0;
            }

            .loader-small {
              width: 12px;
              height: 12px;
              border: 2px solid var(--primary);
              border-bottom-color: transparent;
              border-radius: 50%;
              display: inline-block;
              animation: rotation 1s linear infinite;
            }

            @keyframes rotation {
              0% { transform: rotate(0deg); }
              100% { transform: rotate(360deg); }
            }

            .animate-fade-in {
              animation: fadeIn 0.4s ease-out;
            }

            @keyframes fadeIn {
              from { opacity: 0; transform: translateY(4px); }
              to { opacity: 1; transform: translateY(0); }
            }

            @media (max-width: 768px) {
              main {
                padding: 15px 12px 60px;
              }
              
              h1 {
                font-size: 24px;
              }
              
              .subtitle {
                font-size: 14px;
                margin-bottom: 20px;
              }
              
              .notify-card {
                flex-direction: column;
                gap: 12px;
                text-align: center;
              }
              
              .stats-row {
                grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
                gap: 12px;
              }
              
              .stat-card {
                padding: 10px 12px;
                min-height: 58px;
              }
              
              .news-card {
                padding: 12px;
                margin-bottom: 16px;
                border-radius: 14px;
              }
              
              .news-desc {
                margin: 0 0 12px 0;
                font-size: 13.5px;
                line-height: 1.4;
              }

              .news-title {
                font-size: 16px;
              }
              
              .card-top {
                gap: 10px;
              }
              
              .card-icon {
                width: 36px;
                height: 36px;
              }

              .analysis-box {
                padding: 12px;
              }
            }

            @media (max-width: 480px) {
              h1 {
                font-size: 20px;
              }
              
              .stat-card h2 {
                font-size: 18px;
              }

              .stat-card span {
                font-size: 11px;
              }
              
              .news-footer {
                padding-top: 10px;
                margin-top: 10px;
              }
              
              .read-more-btn {
                padding: 6px 14px;
                border-radius: 8px;
                font-size: 12px;
              }
            }
      `}</style>

      <main>
        <h1>Latest Immigration News</h1>
        <p className="subtitle">
          Stay updated with the latest visa, immigration, and policy changes from genuine sources.
        </p>





        <div style={{
          maxWidth: '420px',
          margin: '0 auto 20px',
          textAlign: 'center'
        }}>
          <button
            onClick={handleRefreshNews}
            disabled={loading}
            style={{
              background: 'var(--primary)',
              color: 'white',
              border: 'none',
              padding: '10px 20px',
              borderRadius: '8px',
              cursor: loading ? 'not-allowed' : 'pointer',
              fontWeight: 600,
              opacity: loading ? 0.6 : 1
            }}
          >
            {loading ? 'Loading...' : '🔄 Refresh Latest News'}
          </button>
        </div>

        <div className="stats-row">
          <div
            className={`stat-card interactive ${showOnlyHighPriority ? 'active' : ''}`}
            onClick={() => setShowOnlyHighPriority(true)}
            role="button"
            tabIndex={0}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                setShowOnlyHighPriority(true);
              }
            }}
            aria-pressed={showOnlyHighPriority}
          >
            <div className="stat-icon blue">!</div>
            <div>
              <h2>{highPriorityCount}</h2>
              <span>High Priority</span>
            </div>
          </div>

          <div
            className={`stat-card interactive ${!showOnlyHighPriority ? 'active' : ''}`}
            onClick={() => setShowOnlyHighPriority(false)}
            role="button"
            tabIndex={0}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                setShowOnlyHighPriority(false);
              }
            }}
            aria-pressed={!showOnlyHighPriority}
          >
            <div className="stat-icon green">↗</div>
            <div>
              <h2>{totalUpdates}</h2>
              <span>Total Updates</span>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="loading-container">
            <p>Loading news...</p>
          </div>
        ) : filteredNewsData.length > 0 ? (
          <>
            {displayedNews.map((n, i) => {
              const newsKey = `${n.title}-${i}`;

              return (
                <div className="news-card" key={newsKey}>
                  <div className="card-top">
                    <div className="card-icon">🛡</div>
                    <div>
                      <div className="badges">
                        <span className="news-source">✔ {n.source || "USCIS News"}</span>
                        {isNewsRelatedToUserVisa(n) && (
                          <span className="badge" style={{ background: '#FEF3C7', color: '#D97706' }}>
                            High Priority
                          </span>
                        )}
                      </div>
                      <a href={
                        n.url.startsWith('http') ? n.url :
                          n.url.startsWith('www.uscis.gov') ? `https://${n.url}` :
                            n.url.startsWith('/') ? `https://www.uscis.gov${n.url}` :
                              `https://www.uscis.gov/${n.url}`
                      } target="_blank" rel="noopener noreferrer" className="news-title-link">
                        <div className="news-title">{n.title}</div>
                      </a>
                    </div>

                  </div>

                  <div className="news-desc">
                    {n.summary || n.content || "No summary available"}
                  </div>
                  <div className="why-this-matter-use-for-user">
                    <h5>Why this matters to you:</h5>
                    <WhyItMatters
                      newsItem={n}
                      visaType={userProfile?.visaType || "F-1 (Student)"}
                      autoStart={i < 3}
                    />
                  </div>


                  <div className="news-footer">
                    <span>📅 {formatDate(n.date)}</span>
                    <a
                      href={
                        n.url.startsWith('http') ? n.url :
                          n.url.startsWith('www.uscis.gov') ? `https://${n.url}` :
                            n.url.startsWith('/') ? `https://www.uscis.gov${n.url}` :
                              `https://www.uscis.gov/${n.url}`
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="read-more-btn"
                    >
                      Read More
                    </a>
                  </div>
                </div>
              );
            })}

            {visibleCount < filteredNewsData.length && (
              <div className="load-more-wrapper">
                <button className="load-more-btn" onClick={handleLoadMore}>
                  Load More Updates
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="no-news-container">
            <p>
              {showOnlyHighPriority
                ? 'No high priority news found for your visa type right now. Try checking All Updates.'
                : 'No relevant news articles found at the moment. Please check back later.'}
            </p>
          </div>
        )}
      </main>
    </Layout>
  );
};


export default ImmigrationNews;