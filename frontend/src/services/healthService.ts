import { apiClient } from "./apiClient";
import type { HealthResponse } from "../types/api";

export async function getBackendHealth(): Promise<HealthResponse> {
  const response = await apiClient.get<HealthResponse>("/api/v1/health");
  return response.data;
}

export async function getPythonHealth(): Promise<HealthResponse> {
  const response = await apiClient.get<HealthResponse>("/api/v1/health/python", { timeout: 3000 });
  return response.data;
}
