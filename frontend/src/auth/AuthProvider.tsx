import { useCallback, useState, type ReactNode } from "react";
import { login as loginService } from "../services/authService";
import { setAccessToken } from "./tokenStore";
import { AuthContext } from "./authState";
import { getApiErrorMessage } from "../services/apiClient";
import type { AuthContextValue, LoginRequest, LoginResponse, AuthStatus, AuthUser } from "../types/auth";

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  // Access tokens are kept in memory only; a page reload starts unauthenticated.
  const [status, setStatus] = useState<AuthStatus>("unauthenticated");
  const [user, setUser] = useState<AuthUser | null>(null);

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
