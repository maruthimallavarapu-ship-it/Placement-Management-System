import { createContext, useContext, useEffect, useState } from "react";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  deleteUser,
  onAuthStateChanged,
} from "firebase/auth";
import { doc, setDoc, getDoc } from "firebase/firestore";
import { auth, db } from "../firebase/config";

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null); // Firebase auth user
  const [profile, setProfile] = useState(null); // Firestore profile (role, branch, cgpa...)
  const [loading, setLoading] = useState(true);

  // Register a new user: creates Firebase Auth account + Firestore profile doc.
  // For students, rollNumber and phone must be unique — this is enforced using
  // "lock" documents (rollNumbers/{value}, phoneNumbers/{value}) that Firestore's
  // security rules only allow to be created once, never overwritten. If either is
  // already taken, the just-created auth account is deleted (rolled back) so the
  // email isn't left stuck on a failed registration.
  const register = async (email, password, profileData) => {
    const cred = await createUserWithEmailAndPassword(auth, email, password);

    try {
      if (profileData.role === "student") {
        const rollNumber = (profileData.rollNumber || "").trim();
        const phone = (profileData.phone || "").trim();

        if (rollNumber) {
          try {
            await setDoc(doc(db, "rollNumbers", rollNumber), { uid: cred.user.uid });
          } catch {
            throw new Error("This roll number is already registered.");
          }
        }
        if (phone) {
          try {
            await setDoc(doc(db, "phoneNumbers", phone), { uid: cred.user.uid });
          } catch {
            throw new Error("This phone number is already registered.");
          }
        }
      }

      const profileDoc = {
        email,
        ...profileData,
        createdAt: new Date().toISOString(),
      };
      await setDoc(doc(db, "users", cred.user.uid), profileDoc);
      // Set it directly here rather than waiting for the onAuthStateChanged
      // listener below to re-fetch it — that listener can fire before this
      // write finishes and cache a stale "no profile" result.
      setProfile(profileDoc);
    } catch (err) {
      await deleteUser(cred.user).catch(() => {});
      throw err;
    }

    return cred.user;
  };

  const login = (email, password) => signInWithEmailAndPassword(auth, email, password);
  const logout = () => signOut(auth);

  // Watch auth state; whenever it changes, fetch matching Firestore profile
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (user) {
        const snap = await getDoc(doc(db, "users", user.uid));
        setProfile(snap.exists() ? snap.data() : null);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  return (
    <AuthContext.Provider value={{ currentUser, profile, register, login, logout, loading }}>
      {!loading && children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
