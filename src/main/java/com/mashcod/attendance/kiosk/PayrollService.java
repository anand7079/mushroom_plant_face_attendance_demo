package com.mashcod.attendance.kiosk;

import com.mashcod.attendance.persistence.entity.*;
import com.mashcod.attendance.persistence.repository.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.*;
import java.util.*;

@Service
public class PayrollService {
    private final EmployeeRepository employees;
    private final AttendanceEventRepository events;
    private final OfficeRepository offices;
    private final PayrollRecordRepository records;
    private final AppUserRepository users;
    private final JdbcTemplate jdbc;

    public PayrollService(EmployeeRepository employees, AttendanceEventRepository events, OfficeRepository offices,
                          PayrollRecordRepository records, AppUserRepository users, JdbcTemplate jdbc) {
        this.employees = employees; this.events = events; this.offices = offices;
        this.records = records; this.users = users; this.jdbc = jdbc;
    }

    @Transactional
    public PayrollResponse generate(UUID employeeId, UUID companyId, LocalDate from, LocalDate to, String actorEmail) {
        validateRange(from, to);
        Employee employee = employees.findByIdAndCompanyId(employeeId, companyId)
                .orElseThrow(() -> new IllegalArgumentException("Employee not found"));
        if (!"ACTIVE".equals(employee.getStatus())) throw new IllegalArgumentException("Employee is not active");
        BigDecimal hourlyRate = employee.getHourlyRate();
        BigDecimal dailyRate = employee.getDailyRate();
        Totals totals = totals(companyId, employeeId, from, to);
        BigDecimal hourlyAmount = money(totals.hours().multiply(hourlyRate));
        BigDecimal dailyAmount = money(BigDecimal.valueOf(totals.days()).multiply(dailyRate));
        AppUser actor = users.findByCompanyIdAndEmail(companyId, actorEmail.toLowerCase().trim()).orElse(null);
        PayrollRecord record = new PayrollRecord();
        record.setCompanyId(companyId); record.setEmployeeId(employeeId);
        record.setDateFrom(from); record.setDateTo(to); record.setHoursWorked(totals.hours());
        record.setHourlyRate(hourlyRate); record.setDailyRate(dailyRate); record.setDaysWorked(totals.days());
        record.setTotalAmount(hourlyAmount); record.setDailyAmount(dailyAmount);
        record.setGeneratedByUserId(actor == null ? null : actor.getId());
        PayrollRecord saved = records.saveAndFlush(record);
        jdbc.update("INSERT INTO audit_logs (id, company_id, actor_user_id, action, entity_type, entity_id, reason, metadata) " +
                "VALUES (gen_random_uuid(), ?, ?, 'PAYROLL_GENERATED', 'PAYROLL', ?, ?, '{}'::jsonb)",
                companyId, actor == null ? null : actor.getId(), saved.getId(),
                employee.getEmployeeCode() + " " + from + ".." + to);
        return response(records.findById(saved.getId()).orElse(saved), employee);
    }

    @Transactional(readOnly = true)
    public List<PayrollResponse> recent(UUID companyId) {
        List<PayrollResponse> result = new ArrayList<>();
        for (PayrollRecord record : records.findTop50ByCompanyIdOrderByCreatedAtDesc(companyId))
            employees.findByIdAndCompanyId(record.getEmployeeId(), companyId)
                    .ifPresent(e -> result.add(response(record, e)));
        return result;
    }

    public ZoneId zone(UUID companyId) {
        return offices.findFirstByCompanyId(companyId).map(Office::getTimezone).map(id -> {
            try { return ZoneId.of(id); } catch (DateTimeException ex) { return ZoneId.of("Asia/Kolkata"); }
        }).orElse(ZoneId.of("Asia/Kolkata"));
    }

    public Totals totals(UUID companyId, UUID employeeId, LocalDate from, LocalDate to) {
        validateRange(from, to);
        ZoneId zone = zone(companyId);
        List<AttendanceEvent> range = events.findByCompanyIdAndEmployeeIdAndEventTimeGreaterThanEqualAndEventTimeLessThanOrderByEventTimeAsc(
                companyId, employeeId, from.atStartOfDay(zone).toOffsetDateTime(),
                to.plusDays(1).atStartOfDay(zone).toOffsetDateTime());
        Map<LocalDate, List<AttendanceEvent>> days = new HashMap<>();
        for (AttendanceEvent event : range)
            days.computeIfAbsent(event.getEventTime().atZoneSameInstant(zone).toLocalDate(), k -> new ArrayList<>()).add(event);
        long seconds = 0; int present = 0;
        for (List<AttendanceEvent> day : days.values()) {
            OffsetDateTime in = day.stream().filter(e -> "CHECK_IN".equals(e.getEventType()))
                    .map(AttendanceEvent::getEventTime).min(OffsetDateTime::compareTo).orElse(null);
            OffsetDateTime out = day.stream().filter(e -> "CHECK_OUT".equals(e.getEventType()))
                    .map(AttendanceEvent::getEventTime).max(OffsetDateTime::compareTo).orElse(null);
            if (in != null && out != null && out.isAfter(in)) {
                seconds += Duration.between(in, out).getSeconds(); present++;
            }
        }
        return new Totals(BigDecimal.valueOf(seconds).divide(BigDecimal.valueOf(3600), 2, RoundingMode.HALF_UP), present);
    }

    public static void validateRange(LocalDate from, LocalDate to) {
        if (from == null || to == null || to.isBefore(from))
            throw new IllegalArgumentException("Select a valid date range");
    }

    public static BigDecimal rate(BigDecimal value) {
        if (value == null) return BigDecimal.ZERO.setScale(2);
        if (value.signum() < 0 || value.compareTo(new BigDecimal("99999999.99")) > 0)
            throw new IllegalArgumentException("Rates must be between 0 and 99999999.99");
        return money(value);
    }

    public static BigDecimal money(BigDecimal value) { return value.setScale(2, RoundingMode.HALF_UP); }

    private PayrollResponse response(PayrollRecord r, Employee e) {
        return new PayrollResponse(r.getId(), e.getId(), e.getEmployeeCode(), e.getFullName(),
                r.getDateFrom(), r.getDateTo(), r.getHoursWorked(), r.getHourlyRate(), r.getTotalAmount(),
                r.getDaysWorked(), r.getDailyRate(), r.getDailyAmount(), r.getCreatedAt());
    }

    public record Totals(BigDecimal hours, int days) {}
    public record PayrollResponse(UUID id, UUID employeeId, String employeeCode, String employeeName,
            LocalDate dateFrom, LocalDate dateTo, BigDecimal hoursWorked, BigDecimal hourlyRate,
            BigDecimal totalAmount, int daysWorked, BigDecimal dailyRate, BigDecimal dailyAmount, OffsetDateTime createdAt) {}
}
