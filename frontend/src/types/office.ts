export interface Office {
  id: string;
  name: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  geofenceRadiusMeters: number | null;
  maxGpsAccuracyMeters: number | null;
  timeZone: string | null;
  active: boolean | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface OfficeCreateRequest {
  name: string;
  address?: string;
  latitude: number;
  longitude: number;
  geofenceRadiusMeters?: number;
  maxGpsAccuracyMeters?: number;
  timeZone?: string;
}

export interface OfficeUpdateRequest {
  name: string;
  address?: string;
  latitude: number;
  longitude: number;
  geofenceRadiusMeters?: number;
  maxGpsAccuracyMeters?: number;
  timeZone?: string;
}
