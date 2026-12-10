import { useCallback, useEffect, useState, type ReactNode } from "react";
import { login as loginService, logoutKioskSession, restoreKioskSession } from "../services/authService";
import { setAccessToken } from "./tokenStore";
import { AuthContext } from "./authState";
import { getApiErrorMessage } from "../services/apiClient";
import type { AuthContextValue, LoginRequest, LoginResponse, AuthStatus, AuthUser } from "../types/auth";

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  // The httpOnly kiosk refresh cookie restores the admin session after a page reload.
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    let active = true;
    restoreKioskSession().then((response) => {
      if (!active) return;
      setAccessToken(response.accessToken);
      setUser(response.user);
      setStatus("authenticated");
    }).catch(() => {
      if (!active) return;
      setAccessToken(null);
      setUser(null);
      setStatus("unauthenticated");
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
        setStatus("authenticated");
        return response.user;
      } catch (error) {
        setAccessToken(null);
        setUser(null);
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
