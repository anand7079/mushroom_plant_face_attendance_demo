import axios from "axios";
import { env } from "../config/env";
import { setAccessToken } from "../auth/tokenStore";
import type { LoginResponse } from "../types/auth";

let refreshInFlight: Promise<LoginResponse> | null = null;

/** Shares refresh-token rotation between app startup and simultaneous 401 responses. */
export function refreshSession(): Promise<LoginResponse> {
  if (!refreshInFlight) {
    refreshInFlight = axios.post<LoginResponse>(
      `${env.apiBaseUrl}/api/v1/auth/refresh`, {},
      { withCredentials: true, headers: { Accept: "application/json" }, timeout: 120_000 },
    ).then(({ data }) => {
      setAccessToken(data.accessToken);
      return data;
    }).finally(() => { refreshInFlight = null; });
  }
  return refreshInFlight;
}
