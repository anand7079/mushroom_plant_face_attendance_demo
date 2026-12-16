import { apiClient } from "./apiClient";
import type { LoginRequest, LoginResponse, AuthUser } from "../types/auth";
import { refreshSession } from "./sessionRefresh";

export async function login(request: LoginRequest): Promise<LoginResponse> {
  const response = await apiClient.post<LoginResponse>("/api/v1/auth/login", request);
  return response.data;
}

export async function refreshKioskSession(): Promise<LoginResponse> {
  return refreshSession();
}

export function restoreKioskSession(): Promise<LoginResponse> {
  return refreshKioskSession();
}

export async function logoutKioskSession(): Promise<void> {
  await apiClient.post("/api/v1/auth/logout", {});
}

export async function reauthenticateAdmin(email: string, password: string): Promise<{ token: string; expiresInSeconds: number }> {
  const response = await apiClient.post<{ token: string; expiresInSeconds: number }>(
    "/api/v1/auth/reauth", { email, password }, { timeout: 120_000 },
  );
  return response.data;
}

export async function getCurrentUser(): Promise<AuthUser> {
  const response = await apiClient.get<AuthUser>("/api/v1/auth/me");
  return response.data;
}
