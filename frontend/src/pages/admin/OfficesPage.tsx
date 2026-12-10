import { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { getOffice, createOffice, updateOffice } from "../../services/officeService";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import ErrorState from "../../components/common/ErrorState";
import EmptyState from "../../components/common/EmptyState";
import StatCard from "../../components/common/StatCard";
import type { Office, OfficeCreateRequest, OfficeUpdateRequest } from "../../types/office";
import { getApiErrorMessage } from "../../services/apiClient";

export default function OfficesPage() {
  const [office, setOffice] = useState<Office | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<{
    name: string;
    address: string;
    latitude: string;
    longitude: string;
    geofenceRadiusMeters: string;
    maxGpsAccuracyMeters: string;
    timeZone: string;
  }>({
    name: "",
    address: "",
    latitude: "",
    longitude: "",
    geofenceRadiusMeters: "",
    maxGpsAccuracyMeters: "",
    timeZone: "",
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const fetchOffice = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const officeData = await getOffice();
      setOffice(officeData);
      setForm({
        name: officeData.name,
        address: officeData.address || "",
        latitude: officeData.latitude ? officeData.latitude.toString() : "",
        longitude: officeData.longitude ? officeData.longitude.toString() : "",
        geofenceRadiusMeters: officeData.geofenceRadiusMeters ? officeData.geofenceRadiusMeters.toString() : "",
        maxGpsAccuracyMeters: officeData.maxGpsAccuracyMeters ? officeData.maxGpsAccuracyMeters.toString() : "",
        timeZone: officeData.timeZone || "",
      });
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 404) {
        setOffice(null);
        setForm({ name: "", address: "", latitude: "", longitude: "", geofenceRadiusMeters: "", maxGpsAccuracyMeters: "", timeZone: "" });
        setEditing(true);
      } else {
        setError(getApiErrorMessage(err, "Unable to load office configuration."));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchOffice();
  }, [fetchOffice]);

  const handleChange = (key: string, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);

    if (!form.name.trim()) {
      setFormError("Office name is required.");
      return;
    }
    const lat = parseFloat(form.latitude);
    const lng = parseFloat(form.longitude);
    if (isNaN(lat) || lat < -90 || lat > 90) {
      setFormError("Latitude must be between -90 and 90.");
      return;
    }
    if (isNaN(lng) || lng < -180 || lng > 180) {
      setFormError("Longitude must be between -180 and 180.");
      return;
    }
    const radius = form.geofenceRadiusMeters ? Number(form.geofenceRadiusMeters) : undefined;
    if (radius !== undefined && (!Number.isInteger(radius) || radius < 20 || radius > 50000)) {
      setFormError("Geofence radius must be a whole number between 20 and 50000 meters.");
      return;
    }
    const maxAccuracy = form.maxGpsAccuracyMeters ? Number(form.maxGpsAccuracyMeters) : undefined;
    if (maxAccuracy !== undefined && (!Number.isInteger(maxAccuracy) || maxAccuracy < 5 || maxAccuracy > 5000)) {
      setFormError("Maximum GPS accuracy must be a whole number between 5 and 5000 meters.");
      return;
    }

    setSaving(true);
    try {
      const request: OfficeCreateRequest | OfficeUpdateRequest = {
        name: form.name.trim(),
        address: form.address.trim() || undefined,
        latitude: lat,
        longitude: lng,
        geofenceRadiusMeters: radius,
        maxGpsAccuracyMeters: maxAccuracy,
        timeZone: form.timeZone.trim() || undefined,
      };

      if (office?.id) {
        await updateOffice(request);
      } else {
        await createOffice(request);
      }
      setEditing(false);
      await fetchOffice();
    } catch (err) {
      setFormError(getApiErrorMessage(err, "Unable to save office configuration. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <LoadingSpinner message="Loading office configuration..." />;
  }

  if (error) {
    return <ErrorState message={error} />;
  }

  return (
    <div className="offices-page">
      <div className="page-header-row">
        <Link to="/admin/dashboard" className="button button-small">Back to Dashboard</Link>
        <h1>Office / Geofence Configuration</h1>
      </div>

      {office ? (
        <>
          <div className="stat-grid">
            <StatCard label="Office Name" value={office.name} />
            <StatCard label="Address" value={office.address || "-"} />
            <StatCard label="Time Zone" value={office.timeZone || "-"} />
            <StatCard label="Geofence Radius" value={office.geofenceRadiusMeters ? `${office.geofenceRadiusMeters} m` : "-"} />
            <StatCard label="Status" value={office.active ? "Active" : "Inactive"} />
          </div>

          <div className="detail-grid">
            <div className="detail-card">
              <h2>Location</h2>
              <table className="detail-table">
                <tbody>
                <tr><th>Name</th><td>{office.name}</td></tr>
                <tr><th>Address</th><td>{office.address || "-"}</td></tr>
                <tr><th>Latitude</th><td>{office.latitude ? office.latitude.toString() : "-"}</td></tr>
                <tr><th>Longitude</th><td>{office.longitude ? office.longitude.toString() : "-"}</td></tr>
                <tr><th>Geofence Radius</th><td>{office.geofenceRadiusMeters ? `${office.geofenceRadiusMeters} meters` : "-"}</td></tr>
                <tr><th>Max GPS Accuracy</th><td>{office.maxGpsAccuracyMeters ? `${office.maxGpsAccuracyMeters} meters` : "-"}</td></tr>
                <tr><th>Time Zone</th><td>{office.timeZone || "-"}</td></tr>
                <tr><th>Active</th><td>{office.active ? "Yes" : "No"}</td></tr>
                <tr><th>Created At</th><td>{office.createdAt ? new Date(office.createdAt).toLocaleString() : "-"}</td></tr>
                <tr><th>Updated At</th><td>{office.updatedAt ? new Date(office.updatedAt).toLocaleString() : "-"}</td></tr>
                </tbody>
              </table>
            </div>

            <div className="detail-card actions-card">
              <h2>Actions</h2>
              <button type="button" className="button button-primary" onClick={() => setEditing(true)}>
                Edit Configuration
              </button>
              <p className="hint">Changes are saved to the Java backend. Geofence validation is enforced server-side.</p>
            </div>
          </div>
        </>
      ) : !editing ? (
        <EmptyState message="No office configuration found. Create one to get started." actionLabel="Create Office" onAction={() => setEditing(true)} />
      ) : null}

      {editing && (
        <div className="panel edit-panel">
          <h2>{office ? "Edit Office" : "Create Office"}</h2>
          <form onSubmit={handleSave} className="edit-form">
            <div className="field">
              <label>Office Name</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => handleChange("name", e.target.value)}
                required
                disabled={saving}
              />
            </div>
            <div className="field">
              <label>Address</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => handleChange("address", e.target.value)}
                disabled={saving}
              />
            </div>
            <div className="field">
              <label>Latitude</label>
              <input
                type="number"
                step="any"
                value={form.latitude}
                onChange={(e) => handleChange("latitude", e.target.value)}
                required
                disabled={saving}
              />
            </div>
            <div className="field">
              <label>Longitude</label>
              <input
                type="number"
                step="any"
                value={form.longitude}
                onChange={(e) => handleChange("longitude", e.target.value)}
                required
                disabled={saving}
              />
            </div>
            <div className="field">
              <label>Geofence Radius (meters)</label>
              <input
                type="number"
                min={20}
                max={50000}
                step={1}
                value={form.geofenceRadiusMeters}
                onChange={(e) => handleChange("geofenceRadiusMeters", e.target.value)}
                disabled={saving}
              />
            </div>
            <div className="field">
              <label>Max GPS Accuracy (meters)</label>
              <input
                type="number"
                min={5}
                max={5000}
                step={1}
                value={form.maxGpsAccuracyMeters}
                onChange={(e) => handleChange("maxGpsAccuracyMeters", e.target.value)}
                disabled={saving}
              />
            </div>
            <div className="field">
              <label>Time Zone</label>
              <input
                type="text"
                value={form.timeZone}
                onChange={(e) => handleChange("timeZone", e.target.value)}
                disabled={saving}
              />
            </div>
            {formError && <p className="error-message">{formError}</p>}
            <div className="form-actions">
              <button type="button" className="button" onClick={() => setEditing(false)} disabled={saving}>
                Cancel
              </button>
              <button type="submit" className="button button-primary" disabled={saving}>
                {saving ? "Saving..." : office ? "Update Office" : "Create Office"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
