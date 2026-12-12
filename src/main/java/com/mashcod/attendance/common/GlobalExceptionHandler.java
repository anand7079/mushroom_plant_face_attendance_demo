package com.mashcod.attendance.common;

import com.mashcod.attendance.auth.service.AuthService.InvalidCredentialsException;
import com.mashcod.attendance.employee.ActiveEmployeeLimitReachedException;
import com.mashcod.attendance.employee.AccountEmailAlreadyExistsException;
import com.mashcod.attendance.employee.EmployeeCodeAlreadyExistsException;
import com.mashcod.attendance.employee.EmployeeAccountAlreadyExistsException;
import com.mashcod.attendance.employee.EmployeeNotFoundException;
import com.mashcod.attendance.face.exception.EmployeeNotEnrolledException;
import com.mashcod.attendance.face.exception.FaceServiceException;
import com.mashcod.attendance.face.exception.FaceServiceUnavailableException;
import com.mashcod.attendance.office.OfficeAlreadyExistsException;
import com.mashcod.attendance.office.OfficeNotFoundException;
import com.mashcod.attendance.kiosk.AttendanceAlreadyRecordedException;
import jakarta.validation.ConstraintViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.InsufficientAuthenticationException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;

import java.util.HashMap;
import java.util.Map;

@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(InvalidCredentialsException.class)
    public ResponseEntity<ApiError> handleInvalidCredentials(InvalidCredentialsException ex, WebRequest request) {
        ApiError error = new ApiError(401, "INVALID_CREDENTIALS", "Invalid login credentials");
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(error);
    }

    @ExceptionHandler(AuthenticationException.class)
    public ResponseEntity<ApiError> handleAuthenticationException(AuthenticationException ex, WebRequest request) {
        ApiError error = new ApiError(401, "UNAUTHENTICATED", "Authentication required");
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(error);
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ApiError> handleAccessDeniedException(AccessDeniedException ex, WebRequest request) {
        ApiError error = new ApiError(403, "FORBIDDEN", "Insufficient permissions");
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(error);
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiError> handleValidationException(MethodArgumentNotValidException ex, WebRequest request) {
        Map<String, String> fieldErrors = new HashMap<>();
        for (FieldError fieldError : ex.getBindingResult().getFieldErrors()) {
            fieldErrors.put(fieldError.getField(), fieldError.getDefaultMessage());
        }
        ApiError error = new ApiError(400, "VALIDATION_ERROR", "Validation failed");
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(error);
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public ResponseEntity<ApiError> handleConstraintViolation(ConstraintViolationException ex, WebRequest request) {
        ApiError error = new ApiError(400, "VALIDATION_ERROR", ex.getMessage());
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(error);
    }

    @ExceptionHandler(EmployeeNotFoundException.class)
    public ResponseEntity<ApiError> handleEmployeeNotFound(EmployeeNotFoundException ex, WebRequest request) {
        ApiError error = new ApiError(404, "EMPLOYEE_NOT_FOUND", ex.getMessage());
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(error);
    }

    @ExceptionHandler(EmployeeCodeAlreadyExistsException.class)
    public ResponseEntity<ApiError> handleEmployeeCodeAlreadyExists(EmployeeCodeAlreadyExistsException ex, WebRequest request) {
        ApiError error = new ApiError(409, "EMPLOYEE_CODE_ALREADY_EXISTS", ex.getMessage());
        return ResponseEntity.status(HttpStatus.CONFLICT).body(error);
    }

    @ExceptionHandler(ActiveEmployeeLimitReachedException.class)
    public ResponseEntity<ApiError> handleActiveEmployeeLimitReached(ActiveEmployeeLimitReachedException ex, WebRequest request) {
        ApiError error = new ApiError(409, "ACTIVE_EMPLOYEE_LIMIT_REACHED", ex.getMessage());
        return ResponseEntity.status(HttpStatus.CONFLICT).body(error);
    }

    @ExceptionHandler(EmployeeAccountAlreadyExistsException.class)
    public ResponseEntity<ApiError> handleEmployeeAccountAlreadyExists(EmployeeAccountAlreadyExistsException ex,
                                                                       WebRequest request) {
        ApiError error = new ApiError(409, "EMPLOYEE_ACCOUNT_ALREADY_EXISTS", ex.getMessage());
        return ResponseEntity.status(HttpStatus.CONFLICT).body(error);
    }

    @ExceptionHandler(AccountEmailAlreadyExistsException.class)
    public ResponseEntity<ApiError> handleAccountEmailAlreadyExists(AccountEmailAlreadyExistsException ex,
                                                                    WebRequest request) {
        ApiError error = new ApiError(409, "ACCOUNT_EMAIL_ALREADY_EXISTS", ex.getMessage());
        return ResponseEntity.status(HttpStatus.CONFLICT).body(error);
    }

    @ExceptionHandler(OfficeNotFoundException.class)
    public ResponseEntity<ApiError> handleOfficeNotFound(OfficeNotFoundException ex, WebRequest request) {
        ApiError error = new ApiError(404, "OFFICE_NOT_FOUND", ex.getMessage());
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(error);
    }

    @ExceptionHandler(OfficeAlreadyExistsException.class)
    public ResponseEntity<ApiError> handleOfficeAlreadyExists(OfficeAlreadyExistsException ex, WebRequest request) {
        ApiError error = new ApiError(409, "OFFICE_ALREADY_EXISTS", ex.getMessage());
        return ResponseEntity.status(HttpStatus.CONFLICT).body(error);
    }

    @ExceptionHandler(EmployeeNotEnrolledException.class)
    public ResponseEntity<ApiError> handleEmployeeNotEnrolled(EmployeeNotEnrolledException ex, WebRequest request) {
        ApiError error = new ApiError(404, "EMPLOYEE_NOT_ENROLLED", ex.getMessage());
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(error);
    }

    @ExceptionHandler(AttendanceAlreadyRecordedException.class)
    public ResponseEntity<ApiError> handleAttendanceAlreadyRecorded(AttendanceAlreadyRecordedException ex, WebRequest request) {
        ApiError error = new ApiError(409, "ATTENDANCE_ALREADY_RECORDED", ex.getMessage());
        return ResponseEntity.status(HttpStatus.CONFLICT).body(error);
    }

    @ExceptionHandler(FaceServiceUnavailableException.class)
    public ResponseEntity<ApiError> handleFaceServiceUnavailable(FaceServiceUnavailableException ex, WebRequest request) {
        ApiError error = new ApiError(503, "FACE_SERVICE_UNAVAILABLE", ex.getMessage());
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(error);
    }

    @ExceptionHandler(FaceServiceException.class)
    public ResponseEntity<ApiError> handleFaceServiceException(FaceServiceException ex, WebRequest request) {
        ApiError error = new ApiError(500, ex.getErrorCode(), ex.getMessage());
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(error);
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<ApiError> handleIllegalArgument(IllegalArgumentException ex, WebRequest request) {
        ApiError error = new ApiError(400, "BAD_REQUEST", ex.getMessage());
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(error);
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiError> handleGenericException(Exception ex, WebRequest request) {
        ApiError error = new ApiError(500, "INTERNAL_SERVER_ERROR", "An unexpected error occurred");
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(error);
    }
}
