'use client';

/**
 * ReachInbox Frontend -- Authentication Context & Provider
 *
 * Manages the full auth lifecycle:
 * 1. Demo login via POST /auth/demo-login
 * 2. Token persistence in localStorage
 * 3. Auto-rehydration on page reload via GET /auth/me
 * 4. Logout with cookie + token cleanup
 *
 * The AuthProvider wraps the entire app tree and gates protected
 * routes by exposing `isAuthenticated` and `isLoading` flags.
 */

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from 'react';
import { apiPost, apiGet } from '@/lib/api-client';
import type { UserProfile, AuthTokenPayload } from '@/lib/types';

// ---------------------------------------------------------------------------
// Context Shape
// ---------------------------------------------------------------------------

interface AuthContextValue {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  loginWithDemo: () => Promise<void>;
  logout: () => Promise<void>;
  getGoogleOAuthUrl: () => string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// ---------------------------------------------------------------------------
// Storage Keys
// ---------------------------------------------------------------------------

const TOKEN_STORAGE_KEY = 'reachinbox_token';
const REFRESH_TOKEN_STORAGE_KEY = 'reachinbox_refresh_token';

// ---------------------------------------------------------------------------
// Provider Component
// ---------------------------------------------------------------------------

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  /**
   * Attempts to rehydrate the authenticated session on mount.
   * Reads the stored JWT and fetches the user profile from /auth/me.
   * If the token is expired or invalid, clears state silently.
   */
  useEffect(() => {
    async function rehydrateSession() {
      // Check for token in URL query params (Google OAuth callback redirect)
      if (typeof window !== 'undefined') {
        const urlParams = new URLSearchParams(window.location.search);
        const urlToken = urlParams.get('token');
        if (urlToken) {
          localStorage.setItem(TOKEN_STORAGE_KEY, urlToken);
          // Clean URL without reload
          window.history.replaceState({}, '', window.location.pathname);
        }
      }

      const storedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
      if (!storedToken) {
        setIsLoading(false);
        return;
      }

      try {
        const profileResponse = await apiGet<{ user: UserProfile }>('/auth/me');
        setUser(profileResponse.user);
      } catch {
        // Token is expired or invalid -- clear stale credentials
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
      } finally {
        setIsLoading(false);
      }
    }

    rehydrateSession();
  }, []);

  /**
   * Authenticates using the sandbox demo identity.
   * The backend provisions a demo user and returns JWT tokens.
   */
  const loginWithDemo = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await apiPost<AuthTokenPayload>('/auth/demo-login');

      localStorage.setItem(TOKEN_STORAGE_KEY, response.token);
      if (response.refreshToken) {
        localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, response.refreshToken);
      }

      setUser(response.user);
    } finally {
      setIsLoading(false);
    }
  }, []);

  /**
   * Terminates the active session by clearing cookies and local storage.
   */
  const logout = useCallback(async () => {
    try {
      await apiPost('/auth/logout');
    } catch {
      // Server-side cleanup may fail if token is already expired
    } finally {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
      setUser(null);
    }
  }, []);

  /**
   * Returns the Google OAuth initiation URL for the "Continue with Google" button.
   */
  const getGoogleOAuthUrl = useCallback((): string => {
    const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
    return `${apiBase}/auth/google`;
  }, []);

  const contextValue: AuthContextValue = {
    user,
    isAuthenticated: user !== null,
    isLoading,
    loginWithDemo,
    logout,
    getGoogleOAuthUrl,
  };

  return (
    <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>
  );
}

// ---------------------------------------------------------------------------
// Consumer Hook
// ---------------------------------------------------------------------------

/**
 * Retrieves the AuthContext value. Must be called within an AuthProvider tree.
 */
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
