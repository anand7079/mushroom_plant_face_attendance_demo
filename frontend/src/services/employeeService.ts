import { apiClient } from "./apiClient";
import type {
  PageResponse,
  EmployeeSummary,
  Employee,
  CreateEmployeeRequest,
  UpdateEmployeeRequest,
  ProvisionEmployeeAccountRequest,
  EmployeeAccountResponse,
  EmployeeListParams,
} from "../types/employee";

const EMPLOYEE_BASE = "/api/v1/admin/employees";

export async function listEmployees(
  params: EmployeeListParams = {}
): Promise<PageResponse<EmployeeSummary>> {
  const page = params.page ?? 0;
  const size = params.size ?? 10;
  const query = new URLSearchParams();
  query.set("page", String(page));
  query.set("size", String(size));
  if (params.sort) query.set("sort", params.sort);
  if (params.active !== null && params.active !== undefined) {
    query.set("active", String(params.active));
  }

  const response = await apiClient.get<PageResponse<EmployeeSummary>>(
    `${EMPLOYEE_BASE}?${query.toString()}`
  );
  return response.data;
}

export async function getEmployee(employeeId: string): Promise<Employee> {
  const response = await apiClient.get<Employee>(`${EMPLOYEE_BASE}/${employeeId}`);
  return response.data;
}

export async function createEmployee(
  request: CreateEmployeeRequest
): Promise<Employee> {
  const response = await apiClient.post<Employee>(EMPLOYEE_BASE, request);
  return response.data;
}

export async function updateEmployee(
  employeeId: string,
  request: UpdateEmployeeRequest
): Promise<Employee> {
  const response = await apiClient.put<Employee>(
    `${EMPLOYEE_BASE}/${employeeId}`,
    request
  );
  return response.data;
}

export async function deactivateEmployee(
  employeeId: string
): Promise<Employee> {
  const response = await apiClient.patch<Employee>(
    `${EMPLOYEE_BASE}/${employeeId}/deactivate`
  );
  return response.data;
}

export async function activateEmployee(
  employeeId: string
): Promise<Employee> {
  const response = await apiClient.patch<Employee>(
    `${EMPLOYEE_BASE}/${employeeId}/activate`
  );
  return response.data;
}

export async function provisionEmployeeAccount(
  employeeId: string,
  request: ProvisionEmployeeAccountRequest
): Promise<EmployeeAccountResponse> {
  const response = await apiClient.post<EmployeeAccountResponse>(
    `${EMPLOYEE_BASE}/${employeeId}/account`,
    request
  );
  return response.data;
}
