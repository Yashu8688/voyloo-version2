import React, { useState, useEffect, useRef } from "react";
import Layout from "../components/Layout";
import { auth } from "../firebase";
import axios from "axios";
import "./ImmigrationAssistant.css";

export default function ImmigrationAssistant() {
  const [inputValue, setInputValue] = useState("");
  const [messages, setMessages] = useState([
    {
      id: 1,
      type: "bot",
      content: "Hello — I am Vayloo, your immigration assistant. I provide guidance on OPT, STEM, and F‑1 matters. How may I assist you today?",
      time: "08:27 AM"
    },
    {
      id: 2,
      type: "bot",
      content: "<strong>Demo Mode Active</strong> — simulated responses are enabled for testing.",
      time: "08:27 AM"
    }
  ]);
  const [isLoading, setIsLoading] = useState(false);
  const [abortController, setAbortController] = useState(null);

  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Fast local responder for app-related queries to provide instant, professional replies
  const quickAnswer = (q, user) => {
    if (!q) return null;
    const text = q.toLowerCase().trim();

    // Greetings
    if (text === 'hi' || text === 'hello' || text === 'hey') {
      return 'Hello. How may I assist you today?';
    }

    if (text.includes('demo') || text.includes('demo mode')) {
      return 'Demo mode is active. Responses are simulated for testing purposes.';
    }

    // Documents
    if (text.includes('document') || text.includes('vault') || text.includes('upload')) {
      return 'To upload documents, open Vault and select "Add New Document." Ask "Check my documents" and I will summarize any missing mandatory items.';
    }

    // Show documents summary (attempt to read cached data)
    if (text.includes('show my documents') || text === 'show my documents' || text.includes('my documents')) {
      try {
        const docsJson = localStorage.getItem('vault_docs_summary');
        if (docsJson) {
          // assume stored as JSON string of array of docs
          const docs = JSON.parse(docsJson);
          if (Array.isArray(docs) && docs.length > 0) {
            const lines = docs.map((d, i) => `${i+1}. **${d.type || d.name || 'Document'}** — ${d.name || ''} — ${d.startDate || 'N/A'} to ${d.expiryDate || 'N/A'} — Status: ${d.status || 'unknown'}`);
            return `You have the following documents on file:\n${lines.join('\n')}`;
          }
        }
      } catch (e) {
        // fall through
      }
      return 'I could not find a local document summary. Please open Vault to view your uploaded documents.';
    }

    // Profile / name
    if (text.includes('what is my name') || text.includes('show my name') || (text.includes('my name') && text.indexOf('what') !== -1)) {
      try {
        if (user && user.displayName) return `Your account name is ${user.displayName}. You may update it in Settings → Profile.`;
        const cached = localStorage.getItem('profile_name');
        if (cached) return `Your account name is ${cached}. You may update it in Settings → Profile.`;
      } catch (e) {
        // ignore
      }
      return 'I cannot find a name on your account. Open Settings → Profile to view or update your name.';
    }

    // OPT timeline / deadlines
    if (text.includes('opt') || text.includes('timeline') || text.includes('deadline') || text.includes('expire')) {
      return 'I can show your OPT timeline and expiring documents instantly. Ask "Show me my OPT timeline" or open the Dashboard timeline.';
    }

    // Settings
    if (text.includes('settings') || text.includes('profile') || text.includes('notifications')) {
      return 'Open Settings from the profile icon to update your account, notification preferences, and integrations.';
    }

    // Fallback: no quick answer
    return null;
  };

  const sendMessage = async (predefinedQuery = null) => {
    const queryToSend = predefinedQuery || inputValue.trim();
    if (queryToSend === "") return;

    // Prevent multiple simultaneous requests
    if (isLoading) return;

    const user = auth.currentUser;
    if (!user) {
      alert("Please log in to use the Immigration Assistant.");
      return;
    }

    const userMessage = {
      id: messages.length + 1,
      type: "user",
      content: queryToSend,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    // Append user message and mark loading state (no 'thinking' message shown)
    setMessages(prev => [...prev, userMessage]);
    setIsLoading(true);
    const query = queryToSend;
    if (!predefinedQuery) setInputValue("");

    // Create abort controller for cancellation
    const controller = new AbortController();
    setAbortController(controller);

    const makeRequest = async (retryCount = 0) => {
      try {
        // Call the new immigration query API with timeout and signal
        const response = await axios.post(
          '/api/answerImmigrationQuery',
          {
            query: query,
            uid: user.uid
          },
          {
            headers: {
              'Content-Type': 'application/json'
            },
            timeout: 30000, // 30 second timeout
            signal: controller.signal
          }
        );

        // Add actual response
        const botResponse = {
          id: messages.length + 2,
          type: "bot",
          content: response.data.answer,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        };
        setMessages(prev => [...prev, botResponse]);

      } catch (error) {
        if (error.name === 'AbortError') {
          // Request was cancelled
          const cancelResponse = {
            id: messages.length + 2,
            type: "bot",
            content: "Request cancelled.",
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          };
          setMessages(prev => [...prev, cancelResponse]);
          return;
        }

        console.error("Error getting response:", error);

        // Retry logic with exponential backoff (don't retry on timeout)
        if (retryCount < 2 && error.code !== 'ECONNABORTED') {
          const delay = Math.pow(2, retryCount) * 1000; // 1s, 2s, 4s
          setTimeout(() => makeRequest(retryCount + 1), delay);
          return;
        }

        // Add error response
        const errorResponse = {
          id: messages.length + 2,
          type: "bot",
          content: error.code === 'ECONNABORTED'
            ? "The request timed out. Please try rephrasing your question or try again later."
            : "I'm sorry, I encountered an error while processing your question. Please try again or contact support if the issue persists.",
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        };
        setMessages(prev => [...prev, errorResponse]);
      } finally {
        setIsLoading(false);
        setAbortController(null);
      }
    };

    makeRequest();
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") {
      sendMessage();
    }
  };

  const cancelRequest = () => {
    if (abortController) {
      abortController.abort();
    }
  };

  return (
    <Layout>
      <div className="page">
        {/* ========== TOP CONTAINER ========= */}
        <div className="card header-card">
          <div className="header">
            <div className="avatar">🤖</div>
            <div>
              <h2>Immigration Assistant</h2>
              <p className="status">
                <span className="dot"></span>
                Online - Ready to help
              </p>
            </div>
          </div>

          <div className="demo-banner">
            ✦ <strong>Demo Mode Active</strong> - I'm providing simulated responses
            to showcase the Immigration Assistant features.
          </div>
        </div>

        {/* ========== BOTTOM CONTAINER ========= */}
        <div className="card chat-card">
          <div className="messages">
            {messages.map(msg => (
              <div key={msg.id} className={`msg ${msg.type === "user" ? "user" : ""}`}>
                {msg.type === "bot" && (
                  <div className="msg-header">
                    <span className="bot-icon">✦</span>
                    <span className="bot-name">Vayloo</span>
                  </div>
                )}
                <div className={`bubble ${msg.type === "bot" ? "green" : "blue"}`} dangerouslySetInnerHTML={{ __html: msg.content }} />
                <span className="time">{msg.time}</span>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          <div className="actions">
            <button
              onClick={() => sendMessage("Show me my OPT timeline")}
              disabled={isLoading}
            >
              📋 OPT Timeline
            </button>
            <button
              onClick={() => sendMessage("Check my documents")}
              disabled={isLoading}
            >
              📄 Document Check ✅
            </button>
            {isLoading && (
              <button className="cancel-btn" onClick={cancelRequest}>
                ❌ Cancel Request
              </button>
            )}
          </div>

          <div className="input-row">
            <input
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask me about OPT, STEM extensions, F-1 visa..."
              disabled={isLoading}
            />
            <button className="send" onClick={sendMessage} disabled={isLoading}>
              ➤
            </button>
          </div>

          <p className="footer">
            AI can make mistakes. Verify important information with official
            sources.
          </p>
        </div>
      </div>
    </Layout>

  );
}

