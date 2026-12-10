import { apiClient } from "./apiClient";
import type { LoginRequest, LoginResponse, AuthUser } from "../types/auth";

export async function login(request: LoginRequest): Promise<LoginResponse> {
  const response = await apiClient.post<LoginResponse>("/api/v1/auth/login", request);
  return response.data;
}

export async function refreshKioskSession(): Promise<LoginResponse> {
  const response = await apiClient.post<LoginResponse>("/api/v1/auth/refresh", {});
  return response.data;
}

let sessionRestore: Promise<LoginResponse> | null = null;
export function restoreKioskSession(): Promise<LoginResponse> {
  if (!sessionRestore) {
    sessionRestore = refreshKioskSession().finally(() => { sessionRestore = null; });
  }
  return sessionRestore;
}

export async function logoutKioskSession(): Promise<void> {
  await apiClient.post("/api/v1/auth/logout", {});
}

export async function reauthenticateAdmin(email: string, password: string): Promise<{ token: string; expiresInSeconds: number }> {
  const response = await apiClient.post<{ token: string; expiresInSeconds: number }>("/api/v1/auth/reauth", { email, password });
  return response.data;
}

export async function getCurrentUser(): Promise<AuthUser> {
  const response = await apiClient.get<AuthUser>("/api/v1/auth/me");
  return response.data;
}
