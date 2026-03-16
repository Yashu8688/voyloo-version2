import { initializeApp } from 'firebase/app';
import { getFirestore, enableIndexedDbPersistence } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import { getStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: "AIzaSyCgo_6PdguGtCkbelyUvYAxc1jqGYHIIjw",
  authDomain: "voyloo-190a9.firebaseapp.com",
  projectId: "voyloo-190a9",
  storageBucket: "voyloo-190a9.firebasestorage.app",
  messagingSenderId: "41844885212",
  appId: "1:41844885212:web:a8129bf4c1576459f65619"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);
const storage = getStorage(app);

// Enable offline persistence
enableIndexedDbPersistence(db).catch((err) => {
  if (err.code === 'failed-precondition') {
    // Multiple tabs open, persistence can only be enabled in one tab at a a time.
    console.warn('Firestore persistence failed: Multiple tabs open');
  } else if (err.code === 'unimplemented') {
    // The current browser does not support all of the features required to enable persistence
    console.warn('Firestore persistence failed: Browser not supported');
  }
});

export { db, auth, storage };
