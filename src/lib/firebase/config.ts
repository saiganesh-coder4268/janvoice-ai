import { initializeApp, getApps, getApp, FirebaseApp } from "firebase/app";
import { getAuth, Auth } from "firebase/auth";
import { getFirestore, Firestore } from "firebase/firestore";
import { getStorage, FirebaseStorage } from "firebase/storage";
import { isDemoMode } from "../demo/demoData";

const envStr = (value: string | undefined, fallback?: string): string => {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : fallback || "";
};

const firebaseConfig = {
  apiKey: envStr(process.env.NEXT_PUBLIC_FIREBASE_API_KEY, "AIzaSyDummyDemoKeyForBuildWithoutEnv123"),
  authDomain: envStr(process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN, "janvoice-demo.firebaseapp.com"),
  projectId: envStr(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, "janvoice-demo"),
  storageBucket: envStr(process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET, "janvoice-demo.firebasestorage.app"),
  messagingSenderId: envStr(process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID, "1234567890"),
  appId: envStr(process.env.NEXT_PUBLIC_FIREBASE_APP_ID, "1:1234567890:web:demoappid12345"),
  measurementId: envStr(process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID) || undefined,
};

let app: FirebaseApp;
try {
  app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
} catch (error) {
  try {
    app = getApps()[0] || initializeApp(firebaseConfig, "fallback-app");
  } catch {
    app = {} as FirebaseApp;
  }
}

let auth: Auth;
let db: Firestore;
let storage: FirebaseStorage;

try {
  auth = getAuth(app);
} catch (error) {
  auth = {} as Auth;
}

try {
  db = getFirestore(app);
} catch (error) {
  db = {} as Firestore;
}

try {
  storage = getStorage(app);
} catch (error) {
  storage = {} as FirebaseStorage;
}

export { app, auth, db, storage, isDemoMode };
