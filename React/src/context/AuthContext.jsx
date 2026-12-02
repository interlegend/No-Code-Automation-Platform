import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { apiFetch, setOnUnauthorizedHandler } from "../utils/apiClient.js";
import { clearExtensionScheduler } from "../utils/extensionBridge.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  const refreshAuth = useCallback(async () => {
    try {
      const response = await apiFetch("/api/auth/me", {
        skipUnauthorizedHook: true,
      });
      if (!response.ok) {
        setUser(null);
        return null;
      }
      const data = await response.json();
      setUser(data.user || null);
      return data.user || null;
    } catch {
      setUser(null);
      return null;
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  useEffect(() => {
    setOnUnauthorizedHandler(() => {
      setUser(null);
    });
    return () => setOnUnauthorizedHandler(null);
  }, []);

  const login = async (email, password) => {
    const response = await apiFetch("/api/auth/login", {
      method: "POST",
      skipUnauthorizedHook: true,
      body: JSON.stringify({ email: String(email || "").trim(), password }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || `Login failed (${response.status})`);
    }

    const verifyRes = await apiFetch("/api/auth/me", {
      skipUnauthorizedHook: true,
    });
    if (!verifyRes.ok) {
      throw new Error(
        "Sign-in succeeded, but the session cookie was not saved by your browser. Please allow cookies or open the app in a new tab.",
      );
    }
    const verifyData = await verifyRes.json().catch(() => ({}));
    const verifiedUser = verifyData.user || data.user;
    setUser(verifiedUser);
    return verifiedUser;
  };

  const register = async (email, password) => {
    const response = await apiFetch("/api/auth/register", {
      method: "POST",
      skipUnauthorizedHook: true,
      body: JSON.stringify({ email: String(email || "").trim(), password }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(
        data.message || `Registration failed (${response.status})`,
      );
    }

    const verifyRes = await apiFetch("/api/auth/me", {
      skipUnauthorizedHook: true,
    });
    if (!verifyRes.ok) {
      setUser(null);
      return { user: data.user, sessionActive: false };
    }
    const verifyData = await verifyRes.json().catch(() => ({}));
    const verifiedUser = verifyData.user || data.user;
    setUser(verifiedUser);
    return { user: verifiedUser, sessionActive: true };
  };

  const logout = async () => {
    try {
      await Promise.allSettled([
        apiFetch("/api/auth/logout", {
          method: "POST",
          skipUnauthorizedHook: true,
        }),
        clearExtensionScheduler(),
      ]);
    } finally {
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{ user, authLoading, login, register, logout, refreshAuth }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside an AuthProvider");
  }
  return ctx;
}
