package com.mashcod.attendance.kiosk;

public class AttendanceAlreadyRecordedException extends RuntimeException {
    public AttendanceAlreadyRecordedException(String message) {
        super(message);
    }
}
