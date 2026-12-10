package com.mashcod.attendance.kiosk;

import java.time.OffsetDateTime;
import java.util.UUID;

public record KioskEmployeeResponse(
        UUID id,
        String employeeCode,
        String fullName,
        int displayNumber,
        String enrolledPhotoUrl,
        String nextEventType,
        OffsetDateTime eligibleAt,
        OffsetDateTime checkInTime,
        OffsetDateTime checkOutTime,
        boolean dayComplete,
        boolean captureAllowed,
        String attendanceState
) {}
