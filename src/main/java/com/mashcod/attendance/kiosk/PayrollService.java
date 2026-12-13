package com.mashcod.attendance.kiosk;

import com.mashcod.attendance.persistence.entity.AppUser;
import com.mashcod.attendance.persistence.entity.AttendanceEvent;
import com.mashcod.attendance.persistence.entity.Employee;
import com.mashcod.attendance.persistence.entity.Office;
import com.mashcod.attendance.persistence.entity.PayrollRecord;
import com.mashcod.attendance.persistence.repository.AppUserRepository;
import com.mashcod.attendance.persistence.repository.AttendanceEventRepository;
import com.mashcod.attendance.persistence.repository.EmployeeRepository;
import com.mashcod.attendance.persistence.repository.OfficeRepository;
import com.mashcod.attendance.persistence.repository.PayrollRecordRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class PayrollService {
    private static final BigDecimal HOURLY_RATE = new BigDecimal("40.00");
    private static final String CHECK_IN = "CHECK_IN";
    private static final String CHECK_OUT = "CHECK_OUT";

    private final EmployeeRepository employees;
    private final AttendanceEventRepository events;
    private final OfficeRepository offices;
    private final PayrollRecordRepository payrollRecords;
    private final AppUserRepository users;
    private final JdbcTemplate jdbc;

    public PayrollService(EmployeeRepository employees, AttendanceEventRepository events, OfficeRepository offices,
                         PayrollRecordRepository payrollRecords, AppUserRepository users, JdbcTemplate jdbc) {
        this.employees = employees;
        this.events = events;
        this.offices = offices;
        this.payrollRecords = payrollRecords;
        this.users = users;
        this.jdbc = jdbc;
    }

    @Transactional
    public PayrollResponse generate(UUID employeeId, UUID companyId, LocalDate dateFrom, LocalDate dateTo,
                                    String actorEmail) {
        if (dateFrom == null || dateTo == null || dateTo.isBefore(dateFrom))
            throw new IllegalArgumentException("Select a valid payroll date range");
        Employee employee = employees.findByIdAndCompanyId(employeeId, companyId)
                .orElseThrow(() -> new IllegalArgumentException("Employee not found"));
        if (!"ACTIVE".equals(employee.getStatus())) throw new IllegalArgumentException("Employee is not active");

        ZoneId zone = offices.findFirstByCompanyId(companyId).map(Office::getTimezone)
                .map(this::safeZone).orElse(ZoneId.of("Asia/Kolkata"));
        OffsetDateTime start = dateFrom.atStartOfDay(zone).toOffsetDateTime();
        OffsetDateTime end = dateTo.plusDays(1).atStartOfDay(zone).toOffsetDateTime();
        List<AttendanceEvent> rangeEvents = events
                .findByCompanyIdAndEmployeeIdAndEventTimeGreaterThanEqualAndEventTimeLessThanOrderByEventTimeAsc(
                        companyId, employeeId, start, end);

        Map<LocalDate, List<AttendanceEvent>> byDay = new HashMap<>();
        for (AttendanceEvent event : rangeEvents) {
            LocalDate localDate = event.getEventTime().atZoneSameInstant(zone).toLocalDate();
            byDay.computeIfAbsent(localDate, ignored -> new ArrayList<>()).add(event);
        }

        long completedSeconds = 0;
        int completedDays = 0;
        for (List<AttendanceEvent> dayEvents : byDay.values()) {
            OffsetDateTime in = dayEvents.stream().filter(e -> CHECK_IN.equals(e.getEventType()))
                    .map(AttendanceEvent::getEventTime).min(OffsetDateTime::compareTo).orElse(null);
            OffsetDateTime out = dayEvents.stream().filter(e -> CHECK_OUT.equals(e.getEventType()))
                    .map(AttendanceEvent::getEventTime).max(OffsetDateTime::compareTo).orElse(null);
            if (in != null && out != null && out.isAfter(in)) {
                completedSeconds += Duration.between(in, out).getSeconds();
                completedDays++;
            }
        }

        BigDecimal hours = BigDecimal.valueOf(completedSeconds)
                .divide(BigDecimal.valueOf(3600), 2, RoundingMode.HALF_UP);
        BigDecimal amount = hours.multiply(HOURLY_RATE).setScale(2, RoundingMode.HALF_UP);
        AppUser actor = users.findByCompanyIdAndEmail(companyId, actorEmail.toLowerCase().trim()).orElse(null);
        PayrollRecord record = new PayrollRecord();
        record.setCompanyId(companyId);
        record.setEmployeeId(employeeId);
        record.setDateFrom(dateFrom);
        record.setDateTo(dateTo);
        record.setHoursWorked(hours);
        record.setHourlyRate(HOURLY_RATE);
        record.setTotalAmount(amount);
        record.setGeneratedByUserId(actor == null ? null : actor.getId());
        PayrollRecord saved = payrollRecords.saveAndFlush(record);
        jdbc.update("INSERT INTO audit_logs (id, company_id, actor_user_id, action, entity_type, entity_id, reason, metadata) " +
                        "VALUES (gen_random_uuid(), ?, ?, 'PAYROLL_GENERATED', 'PAYROLL', ?, ?, '{}'::jsonb)",
                companyId, actor == null ? null : actor.getId(), saved.getId(),
                employee.getEmployeeCode() + " " + dateFrom + ".." + dateTo + " hours=" + hours + " amount=" + amount);
        return toResponse(payrollRecords.findById(saved.getId()).orElse(saved), employee);
    }

    @Transactional(readOnly = true)
    public List<PayrollResponse> recent(UUID companyId) {
        List<PayrollResponse> result = new ArrayList<>();
        for (PayrollRecord record : payrollRecords.findTop50ByCompanyIdOrderByCreatedAtDesc(companyId)) {
            employees.findByIdAndCompanyId(record.getEmployeeId(), companyId)
                    .ifPresent(employee -> result.add(toResponse(record, employee)));
        }
        return result;
    }

    private PayrollResponse toResponse(PayrollRecord record, Employee employee) {
        return new PayrollResponse(record.getId(), employee.getId(), employee.getEmployeeCode(), employee.getFullName(),
                record.getDateFrom(), record.getDateTo(), record.getHoursWorked(), record.getHourlyRate(),
                record.getTotalAmount(), record.getCreatedAt());
    }

    private ZoneId safeZone(String id) {
        try { return ZoneId.of(id); } catch (Exception ignored) { return ZoneId.of("Asia/Kolkata"); }
    }

    public record PayrollResponse(UUID id, UUID employeeId, String employeeCode, String employeeName,
                                  LocalDate dateFrom, LocalDate dateTo, BigDecimal hoursWorked,
                                  BigDecimal hourlyRate, BigDecimal totalAmount, OffsetDateTime createdAt) {}
}
