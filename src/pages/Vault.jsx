import React, { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { collection, query, onSnapshot, deleteDoc, doc } from "firebase/firestore";
import { ref, deleteObject } from "firebase/storage";
import { auth, db, storage } from "../firebase";
import Layout from "../components/Layout";
import UploadDocumentModal from "../components/UploadDocumentModal";
import "./Vault.css";

function Vault() {
  const location = useLocation();
  const navigate = useNavigate();
  const [showModal, setShowModal] = useState(false);
  const [initialDocType, setInitialDocType] = useState(null);
  const [allDocuments, setAllDocuments] = useState(() => {
    const cached = sessionStorage.getItem('vault_docs_cache');
    return cached ? JSON.parse(cached) : [];
  });
  const [loading, setLoading] = useState(() => {
    return sessionStorage.getItem('vault_docs_cache') ? false : true;
  });

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;

    const q = query(collection(db, 'users', user.uid, 'documents'));
    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const docs = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        // Handle both old and new field names for backward compatibility
        const normalizedDoc = {
          id: doc.id,
          name: data.name || data.fileName || 'Unnamed Document',
          type: data.type || data.documentType || 'UNKNOWN',
          size: data.size || data.fileSize || 0,
          fileURL: data.fileURL || data.downloadURL || '',
          storagePath: data.storagePath || '',
          uploadedAt: data.uploadedAt,
          startDate: data.startDate,
          expiryDate: data.expiryDate,
          reminders: data.reminders || [],
          status: data.status || 'active'
        };
        docs.push(normalizedDoc);
      });
      setAllDocuments(docs);
      sessionStorage.setItem('vault_docs_cache', JSON.stringify(docs));
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (location.state?.openUpload) {
      if (location.state.initialDocType) {
        setInitialDocType(location.state.initialDocType);
      }
      setShowModal(true);
      // Clear state so it doesn't reopen on refresh
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location, navigate]);

  // Helper to safely format dates from Firestore timestamps, Date objects, or raw values
  const formatDate = (date) => {
    if (!date) return 'N/A';
    // Firestore Timestamp objects have a toDate method
    if (typeof date.toDate === 'function') {
      return date.toDate().toLocaleDateString();
    }
    // Native Date instance
    if (date instanceof Date) {
      return date.toLocaleDateString();
    }
    // Try parsing other representations (ISO string, number, etc.)
    const parsed = new Date(date);
    return isNaN(parsed) ? 'Invalid Date' : parsed.toLocaleDateString();
  };

  const handleDownloadDocument = (doc) => {
    if (doc.fileURL) {
      const link = document.createElement('a');
      link.href = doc.fileURL;
      link.download = doc.name;
      link.target = '_blank';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else {
      alert('Document URL not available');
    }
  };

  const handleDelete = async (docId, storagePath) => {
    const user = auth.currentUser;
    if (!user) return;

    try {
      // 1. Delete from Firestore first
      await deleteDoc(doc(db, 'users', user.uid, 'documents', docId));

      // 2. Delete from Storage
      if (storagePath) {
        try {
          const storageRef = ref(storage, storagePath);
          await deleteObject(storageRef);
        } catch (storageError) {
          // If the file is already missing (404), we don't need to throw an error
          if (storageError.code === 'storage/object-not-found') {
            console.warn("Storage object already gone, continuing...");
          } else {
            throw storageError; // Re-throw if it's a different error (like permissions)
          }
        }
      }
    } catch (error) {
      console.error("Error deleting document: ", error);
    }
  };

  return (
    <Layout>
      <main className="vault-content">
        <div className="vault-banner">
          <div className="vault-banner-left">
            <h1>Document Vault <span className="lock">🔒</span></h1>
            <p>Securely manage your immigration documents</p>
          </div>
        </div>

        <section className="vault-panel">
          <div className="vault-panel-header">
            <div>
              <h2>Document Vault</h2>
              <p className="sub">{allDocuments.length} documents uploaded</p>
            </div>
            <button className="upload-btn" onClick={() => setShowModal(true)}>Upload</button>
          </div>

          <div className="storage-row">
            <div className="storage-label">Storage Used</div>
            <div className="storage-value">{(allDocuments.reduce((acc, doc) => acc + doc.size, 0) / 1024 / 1024 / 1024).toFixed(2)} GB / 10 GB</div>
          </div>
          <div className="storage-bar">
            <div className="storage-fill" style={{ width: `${(allDocuments.reduce((acc, doc) => acc + doc.size, 0) / (10 * 1024 * 1024 * 1024)) * 100}%` }}></div>
          </div>

          <div className="docs-list">
            {loading ? (
              <p>Loading documents...</p>
            ) : (
              allDocuments.map(doc => (
                <div key={doc.id} className="doc-item">
                  <div className="doc-left">
                    <div className="doc-icon">📄</div>
                    <div>
                      <div className="doc-title">{doc.name} <span className={`doc-type ${doc.type}`}>{doc.type}</span></div>
                      <div className="doc-meta">Uploaded {formatDate(doc.uploadedAt)} • {(doc.size / 1024 / 1024).toFixed(1)} MB • {doc.startDate && `Starts: ${formatDate(doc.startDate)} • `} Expires: {doc.expiryDate ? formatDate(doc.expiryDate) : 'N/A'}</div>
                    </div>
                  </div>
                  <div className="doc-actions">
                    <button className="icon-btn" aria-label="Download" onClick={() => handleDownloadDocument(doc)}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M21 15V19C21 20.1046 20.1046 21 19 21H5C3.89543 21 3 20.1046 3 19V15" stroke="#374151" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /><path d="M7 10L12 15L17 10" stroke="#374151" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /><path d="M12 15V3" stroke="#374151" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    </button>
                    <button className="icon-btn" aria-label="Delete" onClick={() => handleDelete(doc.id, doc.storagePath)}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 6H5H21" stroke="#EF4444" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /><path d="M8 6V4C8 3.46957 8.21071 2.96086 8.58579 2.58579C8.96086 2.21071 9.46957 2 10 2H14C14.5304 2 15.0391 2.21071 15.4142 2.58579C15.7893 2.96086 16 3.46957 16 4V6M19 6V20C19 20.5304 18.7893 21.0391 18.4142 21.4142C18.0391 21.7893 17.5304 22 17 22H7C6.46957 22 5.96086 21.7893 5.58579 21.4142C5.21071 21.0391 5 20.5304 5 20V6H19Z" stroke="#EF4444" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="encryption-note">
            <div className="enc-left">🔐</div>
            <div className="enc-content">
              <div className="enc-title">Bank-level encryption</div>
              <div className="enc-desc">Your documents are encrypted and stored securely. Only you can access them.</div>
            </div>
          </div>

        </section>

      </main>

      {showModal && (
        <UploadDocumentModal
          onClose={() => {
            setShowModal(false);
            setInitialDocType(null);
          }}
          onUploadSuccess={() => {
            setShowModal(false);
            setInitialDocType(null);
          }}
          initialDocType={initialDocType}
        />
      )}
    </Layout>
  );
}

export default Vault;
