export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
}

export interface EmployeeSummary {
  id: string;
  employeeCode: string;
  fullName: string;
  status: string;
  active: boolean;
  updatedAt: string;
}

export interface Employee {
  id: string;
  employeeCode: string;
  fullName: string;
  department: string | null;
  designation: string | null;
  joiningDate: string | null;
  status: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateEmployeeRequest {
  employeeCode: string;
  fullName: string;
  department?: string;
  designation?: string;
  joiningDate: string;
  rateType?: "HOURLY" | "DAILY";
  rateAmount?: number;
}

export interface UpdateEmployeeRequest {
  fullName: string;
  department?: string;
  designation?: string;
  joiningDate?: string;
}

export interface ProvisionEmployeeAccountRequest {
  email: string;
  password: string;
}

export interface EmployeeAccountResponse {
  accountId: string;
  employeeId: string;
  email: string;
  role: string;
  status: string;
}

export interface EmployeeFilters {
  page?: number;
  size?: number;
  sort?: string;
  active?: boolean;
}

export interface EmployeeListParams {
  page?: number;
  size?: number;
  sort?: string;
  active?: boolean | null;
}
