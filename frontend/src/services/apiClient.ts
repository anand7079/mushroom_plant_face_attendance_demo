import axios, { type AxiosError, type InternalAxiosRequestConfig } from "axios";
import { env } from "../config/env";
import { getAccessToken } from "../auth/tokenStore";
import { setAccessToken } from "../auth/tokenStore";

export const apiClient = axios.create({
  baseURL: env.apiBaseUrl,
  timeout: 15000,
  withCredentials: true,
  headers: {
    Accept: "application/json",
  },
});

let onAuthFailure: (() => void) | null = null;

export function setAuthFailureHandler(handler: () => void): void {
  onAuthFailure = handler;
}

let refreshInFlight: Promise<string> | null = null;
function refreshAccessToken(): Promise<string> {
  if (!refreshInFlight) {
    refreshInFlight = axios.post<{ accessToken: string }>(
      `${env.apiBaseUrl}/api/v1/auth/refresh`, {},
      { withCredentials: true, headers: { Accept: "application/json" } },
    ).then((response) => {
      setAccessToken(response.data.accessToken);
      return response.data.accessToken;
    }).finally(() => { refreshInFlight = null; });
  }
  return refreshInFlight;
}

export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const body = error.response?.data as { message?: unknown } | undefined;
    if (typeof body?.message === "string" && body.message.trim()) return body.message;
    if (!error.response) return "Could not reach the server. Check your connection and try again.";
  }
  return fallback;
}

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = getAccessToken();

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  } else {
    delete config.headers.Authorization;
  }

  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as (InternalAxiosRequestConfig & { _sessionRetry?: boolean }) | undefined;
    const url = original?.url ?? "";
    const isSessionEndpoint = url.includes("/api/v1/auth/login")
      || url.includes("/api/v1/auth/refresh")
      || url.includes("/api/v1/auth/logout");
    if (error.response?.status === 401 && original && !original._sessionRetry && !isSessionEndpoint) {
      original._sessionRetry = true;
      try {
        const token = await refreshAccessToken();
        original.headers.Authorization = `Bearer ${token}`;
        return await apiClient(original);
      } catch (refreshError) {
        if (axios.isAxiosError(refreshError) && refreshError.response?.status === 401) {
          setAccessToken(null);
          if (onAuthFailure) onAuthFailure();
        }
      }
    } else if (error.response?.status === 401 && !isSessionEndpoint && onAuthFailure) {
      onAuthFailure();
    }
    return Promise.reject(error);
  }
);
