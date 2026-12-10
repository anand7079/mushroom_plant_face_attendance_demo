export interface DashboardMetrics {
  totalEmployees: number;
  activeEmployees: number;
}

export interface DashboardState {
  metrics: DashboardMetrics | null;
  loading: boolean;
  error: string | null;
}
