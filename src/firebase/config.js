import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

// Your project's config (from Firebase console -> Project settings -> Web app)
const firebaseConfig = {
  apiKey: "AIzaSyB5GaqSwd5w_ypxTtovMLoMxtYSkIan0ao",
  authDomain: "placement-management-sys-595bc.firebaseapp.com",
  projectId: "placement-management-sys-595bc",
  storageBucket: "placement-management-sys-595bc.firebasestorage.app",
  messagingSenderId: "812277435764",
  appId: "1:812277435764:web:d879f38c7d349361517021",
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export default app;
