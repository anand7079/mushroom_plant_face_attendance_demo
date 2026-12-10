package com.mashcod.attendance.office.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public class OfficeCreateRequest {

    @NotBlank(message = "Office name is required")
    @Size(max = 120, message = "Office name must not exceed 120 characters")
    private String name;

    @Size(max = 500, message = "Address must not exceed 500 characters")
    private String address;

    @NotNull(message = "Latitude is required")
    @DecimalMin(value = "-90", message = "Latitude must be between -90 and 90")
    @DecimalMax(value = "90", message = "Latitude must be between -90 and 90")
    private BigDecimal latitude;

    @NotNull(message = "Longitude is required")
    @DecimalMin(value = "-180", message = "Longitude must be between -180 and 180")
    @DecimalMax(value = "180", message = "Longitude must be between -180 and 180")
    private BigDecimal longitude;

    @DecimalMin(value = "20", message = "Geofence radius must be between 20 and 50000 metres")
    @DecimalMax(value = "50000", message = "Geofence radius must be between 20 and 50000 metres")
    private Integer geofenceRadiusMeters;

    @DecimalMin(value = "5", message = "Max GPS accuracy must be between 5 and 5000 metres")
    @DecimalMax(value = "5000", message = "Max GPS accuracy must be between 5 and 5000 metres")
    private Integer maxGpsAccuracyMeters;

    @Size(max = 60, message = "Time zone must not exceed 60 characters")
    private String timeZone;

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getAddress() {
        return address;
    }

    public void setAddress(String address) {
        this.address = address;
    }

    public BigDecimal getLatitude() {
        return latitude;
    }

    public void setLatitude(BigDecimal latitude) {
        this.latitude = latitude;
    }

    public BigDecimal getLongitude() {
        return longitude;
    }

    public void setLongitude(BigDecimal longitude) {
        this.longitude = longitude;
    }

    public Integer getGeofenceRadiusMeters() {
        return geofenceRadiusMeters;
    }

    public void setGeofenceRadiusMeters(Integer geofenceRadiusMeters) {
        this.geofenceRadiusMeters = geofenceRadiusMeters;
    }

    public Integer getMaxGpsAccuracyMeters() {
        return maxGpsAccuracyMeters;
    }

    public void setMaxGpsAccuracyMeters(Integer maxGpsAccuracyMeters) {
        this.maxGpsAccuracyMeters = maxGpsAccuracyMeters;
    }

    public String getTimeZone() {
        return timeZone;
    }

    public void setTimeZone(String timeZone) {
        this.timeZone = timeZone;
    }
}
