import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  auth,
  googleProvider,
  parseFriendlyError,
  testConnection,
  usernameToAuthEmail,
} from '../lib/firebase';
import { ensureUserProfile, fetchAppSettings, updateOwnPresence } from '../lib/firestoreService';
import { DEFAULT_SETTINGS, type AppSettings, type UserProfile } from '../types';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  authReady: boolean;
  authLoading: boolean;
  authError: string | null;
  settings: AppSettings;
  signInWithUsernamePassword: (username: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [settings, setSettings] = useState<AppSettings>({
    ...DEFAULT_SETTINGS,
    updatedAt: null,
  });
  const lastPresencePingRef = useRef<number>(0);

  const refreshSettings = useCallback(async () => {
    const data = await fetchAppSettings();
    setSettings(data);
  }, []);

  const syncProfile = useCallback(async (user: User) => {
    try {
      const result = await ensureUserProfile({
        uid: user.uid,
        displayName: user.displayName,
        email: user.email,
        emailVerified: user.emailVerified,
        photoURL: user.photoURL,
      });
      setProfile(result.profile);
      setIsAdmin(result.isAdmin);
      setAuthError(null);
    } catch (err) {
      setAuthError(parseFriendlyError(err));
    }
  }, []);

  useEffect(() => {
    testConnection();
    refreshSettings();
  }, [refreshSettings]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await syncProfile(user);
      } else {
        setProfile(null);
        setIsAdmin(false);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [syncProfile]);

  // Quota-safe presence tracking (1 write on login/focus >=45s, 1 write every 2min while visible)
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid || !profile) return;

    const ping = (force = false) => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (!force && now - lastPresencePingRef.current < 45_000) return;
      lastPresencePingRef.current = now;
      void updateOwnPresence(uid, true);
    };

    ping(true);

    const interval = window.setInterval(() => {
      ping(false);
    }, 120_000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        ping(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [firebaseUser?.uid, profile?.uid]);

  const signInWithUsernamePassword = useCallback(async (username: string, password: string) => {
    setAuthError(null);
    const trimmedUser = username.trim();
    if (trimmedUser.length < 2) {
      setAuthError('Digite seu nome de usuário.');
      return;
    }
    if (password.length < 6) {
      setAuthError('Digite sua senha (mínimo 6 caracteres).');
      return;
    }
    setAuthLoading(true);
    try {
      const authEmail = usernameToAuthEmail(trimmedUser);
      await signInWithEmailAndPassword(auth, authEmail, password);
    } catch (err) {
      setAuthError(parseFriendlyError(err));
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(parseFriendlyError(err));
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    if (firebaseUser?.uid) {
      await updateOwnPresence(firebaseUser.uid, false);
    }
    lastPresencePingRef.current = 0;
    await firebaseSignOut(auth);
  }, [firebaseUser?.uid]);

  const refreshProfile = useCallback(async () => {
    if (firebaseUser) {
      await syncProfile(firebaseUser);
    }
  }, [firebaseUser, syncProfile]);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        isAdmin,
        authReady,
        authLoading,
        authError,
        settings,
        signInWithUsernamePassword,
        signInWithGoogle,
        signOut,
        refreshProfile,
        refreshSettings,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser utilizado dentro de AuthProvider');
  return ctx;
}
