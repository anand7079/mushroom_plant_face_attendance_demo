export type Role = "ADMIN" | "EMPLOYEE";

export interface AuthUser {
  id: string;
  email: string;
  role: Role;
  companyId: string | null;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  accessToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  user: AuthUser;
}

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

export interface AuthContextValue {
  status: AuthStatus;
  user: AuthUser | null;
  loginWithCredentials: (request: LoginRequest) => Promise<AuthUser>;
  logout: () => void;
}
