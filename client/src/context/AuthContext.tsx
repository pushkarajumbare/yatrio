import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as fbSignOut,
  onAuthStateChanged,
  User as FirebaseUser,
  updateProfile,
  sendPasswordResetEmail
} from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured, hasVerifiedFirebaseAuth, getFirebaseErrorMessage } from '../lib/firebase.js';
import { UserProfile } from '../types/index.js';

interface AuthContextType {
  user: UserProfile | null;
  loading: boolean;
  isFirebaseActive: boolean;
  isFirebaseAuthenticated: boolean;
  loginWithEmail: (email: string, pass: string) => Promise<void>;
  signupWithEmail: (email: string, pass: string, name: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  loginAsDemoUser: () => void;
  logout: () => Promise<void>;
  continueAsGuest: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

async function ensureUserProfileDoc(profile: UserProfile): Promise<void> {
  if (!isFirebaseConfigured || !db || !auth?.currentUser || auth.currentUser.uid !== profile.uid) return;
  try {
    await setDoc(
      doc(db, 'users', profile.uid),
      {
        uid: profile.uid,
        email: profile.email || '',
        displayName: profile.displayName || 'Traveller',
        photoURL: profile.photoURL || null,
        updatedAt: new Date().toISOString()
      },
      { merge: true }
    );
  } catch (err) {
    console.warn('Could not sync user profile document:', err);
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(() => {
    try {
      const saved = localStorage.getItem('yatrio_user');
      if (!saved) return null;
      const parsed = JSON.parse(saved) as UserProfile;
      // If Firebase is active, only pre-hydrate local guest or demo profiles;
      // real Firebase accounts will hydrate immediately via onAuthStateChanged.
      if (isFirebaseConfigured && !parsed.isGuest && parsed.uid !== 'demo-user-101') {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [firebaseAuthReady, setFirebaseAuthReady] = useState<boolean>(false);

  useEffect(() => {
    if (isFirebaseConfigured && auth) {
      const unsubscribe = onAuthStateChanged(auth, (fbUser: FirebaseUser | null) => {
        if (fbUser) {
          const profile: UserProfile = {
            uid: fbUser.uid,
            email: fbUser.email,
            displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Traveller',
            photoURL: fbUser.photoURL,
            isGuest: false
          };
          setUser(profile);
          setFirebaseAuthReady(true);
          localStorage.setItem('yatrio_user', JSON.stringify(profile));
          ensureUserProfileDoc(profile);
        } else {
          setFirebaseAuthReady(false);
          try {
            const localUser = localStorage.getItem('yatrio_user');
            if (localUser) {
              const parsed = JSON.parse(localUser) as UserProfile;
              if (parsed.isGuest || parsed.uid === 'demo-user-101') {
                setUser(parsed);
              } else {
                setUser(null);
                localStorage.removeItem('yatrio_user');
              }
            } else {
              setUser(null);
            }
          } catch {
            setUser(null);
          }
        }
        setLoading(false);
      });
      return () => unsubscribe();
    } else {
      setLoading(false);
    }
  }, []);

  const loginWithEmail = async (email: string, pass: string) => {
    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('Please enter a valid email address.');
    }
    if (!pass) {
      throw new Error('Please enter your password.');
    }

    setLoading(true);
    try {
      if (isFirebaseConfigured && auth) {
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, pass);
        const profile: UserProfile = {
          uid: cred.user.uid,
          email: cred.user.email,
          displayName: cred.user.displayName || cleanEmail.split('@')[0],
          photoURL: cred.user.photoURL,
          isGuest: false
        };
        setUser(profile);
        setFirebaseAuthReady(true);
        localStorage.setItem('yatrio_user', JSON.stringify(profile));
        await ensureUserProfileDoc(profile);
      } else {
        const mockProfile: UserProfile = {
          uid: `user-${Date.now()}`,
          email: cleanEmail,
          displayName: cleanEmail.split('@')[0],
          isGuest: false
        };
        setUser(mockProfile);
        localStorage.setItem('yatrio_user', JSON.stringify(mockProfile));
      }
    } catch (err: any) {
      throw new Error(getFirebaseErrorMessage(err, 'Unable to sign in. Please verify your email and password.'));
    } finally {
      setLoading(false);
    }
  };

  const signupWithEmail = async (email: string, pass: string, name: string) => {
    const cleanEmail = email.trim();
    const cleanName = name.trim();
    if (!cleanName) {
      throw new Error('Please enter your name.');
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('Please enter a valid email address.');
    }
    if (!pass || pass.length < 6) {
      throw new Error('Password should be at least 6 characters long.');
    }

    setLoading(true);
    try {
      if (isFirebaseConfigured && auth) {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, pass);
        await updateProfile(cred.user, { displayName: cleanName });
        const profile: UserProfile = {
          uid: cred.user.uid,
          email: cred.user.email,
          displayName: cleanName,
          photoURL: null,
          isGuest: false
        };
        setUser(profile);
        setFirebaseAuthReady(true);
        localStorage.setItem('yatrio_user', JSON.stringify(profile));
        await ensureUserProfileDoc(profile);
      } else {
        const mockProfile: UserProfile = {
          uid: `user-${Date.now()}`,
          email: cleanEmail,
          displayName: cleanName,
          isGuest: false
        };
        setUser(mockProfile);
        localStorage.setItem('yatrio_user', JSON.stringify(mockProfile));
      }
    } catch (err: any) {
      throw new Error(getFirebaseErrorMessage(err, 'Failed to create account.'));
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async (email: string) => {
    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('Please enter a valid email address.');
    }
    if (!isFirebaseConfigured || !auth) {
      throw new Error('Password reset requires Firebase Authentication.');
    }
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
    } catch (err: any) {
      throw new Error(getFirebaseErrorMessage(err, 'Unable to send password reset email.'));
    }
  };

  const loginAsDemoUser = () => {
    if (isFirebaseConfigured && auth?.currentUser) {
      fbSignOut(auth).catch(() => {});
    }
    setFirebaseAuthReady(false);
    const demoProfile: UserProfile = {
      uid: 'demo-user-101',
      email: 'explorer@yatrio.com',
      displayName: 'Aarav (Demo Explorer)',
      photoURL: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80',
      isGuest: false
    };
    setUser(demoProfile);
    localStorage.setItem('yatrio_user', JSON.stringify(demoProfile));
  };

  const continueAsGuest = () => {
    if (isFirebaseConfigured && auth?.currentUser) {
      fbSignOut(auth).catch(() => {});
    }
    setFirebaseAuthReady(false);
    const guestProfile: UserProfile = {
      uid: `guest-${Date.now()}`,
      email: null,
      displayName: 'Guest Explorer',
      isGuest: true
    };
    setUser(guestProfile);
    localStorage.setItem('yatrio_user', JSON.stringify(guestProfile));
  };

  const logout = async () => {
    if (isFirebaseConfigured && auth) {
      await fbSignOut(auth);
    }
    setFirebaseAuthReady(false);
    setUser(null);
    localStorage.removeItem('yatrio_user');
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isFirebaseActive: isFirebaseConfigured,
        isFirebaseAuthenticated: firebaseAuthReady && hasVerifiedFirebaseAuth(user?.uid),
        loginWithEmail,
        signupWithEmail,
        resetPassword,
        loginAsDemoUser,
        logout,
        continueAsGuest
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
