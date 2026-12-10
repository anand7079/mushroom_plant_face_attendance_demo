import axios, { type AxiosError, type InternalAxiosRequestConfig } from "axios";
import { env } from "../config/env";
import { getAccessToken } from "../auth/tokenStore";

export const apiClient = axios.create({
  baseURL: env.apiBaseUrl,
  timeout: 15000,
  headers: {
    Accept: "application/json",
  },
});

let onAuthFailure: (() => void) | null = null;

export function setAuthFailureHandler(handler: () => void): void {
  onAuthFailure = handler;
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
  (error: AxiosError) => {
    if (error.response?.status === 401 && onAuthFailure) {
      onAuthFailure();
    }
    return Promise.reject(error);
  }
);
