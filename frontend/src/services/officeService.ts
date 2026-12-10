import { apiClient } from "./apiClient";
import type { Office, OfficeCreateRequest, OfficeUpdateRequest } from "../types/office";

const OFFICE_BASE = "/api/v1/admin/office";

export async function getOffice(): Promise<Office> {
  const response = await apiClient.get<Office>(OFFICE_BASE);
  return response.data;
}

export async function createOffice(
  request: OfficeCreateRequest
): Promise<Office> {
  const response = await apiClient.post<Office>(OFFICE_BASE, request);
  return response.data;
}

export async function updateOffice(
  request: OfficeUpdateRequest
): Promise<Office> {
  const response = await apiClient.put<Office>(OFFICE_BASE, request);
  return response.data;
}
