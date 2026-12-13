import { useCallback, useEffect, useState, type ReactNode } from "react";
import { login as loginService, logoutKioskSession, restoreKioskSession } from "../services/authService";
import { setAccessToken } from "./tokenStore";
import { AuthContext } from "./authState";
import { getApiErrorMessage } from "../services/apiClient";
import type { AuthContextValue, LoginRequest, LoginResponse, AuthStatus, AuthUser } from "../types/auth";
import axios from "axios";

const CACHED_USER_KEY = "mashcod.auth.user";

function readCachedUser(): AuthUser | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(CACHED_USER_KEY) ?? "null");
    if (value && typeof value === "object" && "id" in value && "email" in value && "role" in value && "companyId" in value) {
      const user = value as AuthUser;
      if (typeof user.id === "string" && typeof user.email === "string" && (user.role === "ADMIN" || user.role === "EMPLOYEE")) return user;
    }
  } catch { /* Ignore unavailable or malformed local cache. */ }
  return null;
}

function cacheUser(user: AuthUser | null) {
  try {
    if (user) localStorage.setItem(CACHED_USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(CACHED_USER_KEY);
  } catch { /* Keep the current page usable if storage is unavailable. */ }
}

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  // The httpOnly kiosk refresh cookie restores the admin session after a page reload.
  const [user, setUser] = useState<AuthUser | null>(readCachedUser);
  const [status, setStatus] = useState<AuthStatus>(() => readCachedUser() ? "authenticated" : "loading");

  useEffect(() => {
    let active = true;
    restoreKioskSession().then((response) => {
      if (!active) return;
      setAccessToken(response.accessToken);
      setUser(response.user);
      cacheUser(response.user);
      setStatus("authenticated");
    }).catch((restoreError: unknown) => {
      if (!active) return;
      setAccessToken(null);
      const unauthorized = axios.isAxiosError(restoreError) && restoreError.response?.status === 401;
      if (unauthorized) {
        setUser(null);
        cacheUser(null);
        setStatus("unauthenticated");
      } else if (readCachedUser()) {
        setStatus("authenticated");
      } else {
        setUser(null);
        setStatus("unauthenticated");
      }
    });
    return () => { active = false; };
  }, []);

  const loginWithCredentials = useCallback(
    async (request: LoginRequest): Promise<AuthUser> => {
      setStatus("loading");
      try {
        const response: LoginResponse = await loginService(request);

        if (!response.accessToken || !response.user) {
          throw new Error("Invalid response from server");
        }

        setAccessToken(response.accessToken);
        setUser(response.user);
        cacheUser(response.user);
        setStatus("authenticated");
        return response.user;
      } catch (error) {
        setAccessToken(null);
        setUser(null);
        cacheUser(null);
        setStatus("unauthenticated");
        throw new Error(getApiErrorMessage(error, "Unable to sign in. Please try again."), { cause: error });
      }
    },
    []
  );

  const logout = useCallback((): void => {
    void logoutKioskSession().catch(() => undefined);
    setAccessToken(null);
    setUser(null);
    cacheUser(null);
    setStatus("unauthenticated");
  }, []);

  const value: AuthContextValue = {
    status,
    user,
    loginWithCredentials,
    logout,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
