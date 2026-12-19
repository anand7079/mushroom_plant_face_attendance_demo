package com.mashcod.attendance.kiosk;

import com.mashcod.attendance.persistence.entity.AttendanceEvent;
import com.mashcod.attendance.persistence.entity.Employee;
import com.mashcod.attendance.persistence.repository.AttendanceEventRepository;
import com.mashcod.attendance.persistence.repository.EmployeeRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.*;
import java.util.*;

@Service
public class AttendanceRangeService {
    private final EmployeeRepository employees;
    private final AttendanceEventRepository events;
    private final PayrollService payroll;

    public AttendanceRangeService(EmployeeRepository employees, AttendanceEventRepository events, PayrollService payroll) {
        this.employees = employees; this.events = events; this.payroll = payroll;
    }

    @Transactional(readOnly = true)
    public List<Day> forEmployee(UUID company, UUID employeeId, LocalDate from, LocalDate to) {
        PayrollService.validateRange(from, to);
        if (java.time.temporal.ChronoUnit.DAYS.between(from, to) > 3660)
            throw new IllegalArgumentException("Select a period of up to ten years");
        Employee employee = employees.findByIdAndCompanyId(employeeId, company)
                .orElseThrow(() -> new IllegalArgumentException("Employee not found"));
        ZoneId zone = payroll.zone(company);
        List<AttendanceEvent> range = events.findByCompanyIdAndEmployeeIdAndEventTimeGreaterThanEqualAndEventTimeLessThanOrderByEventTimeAsc(
                company, employeeId, from.atStartOfDay(zone).toOffsetDateTime(), to.plusDays(1).atStartOfDay(zone).toOffsetDateTime());
        Map<LocalDate, List<AttendanceEvent>> days = new HashMap<>();
        for (AttendanceEvent event : range)
            days.computeIfAbsent(event.getEventTime().atZoneSameInstant(zone).toLocalDate(), k -> new ArrayList<>()).add(event);
        List<Day> result = new ArrayList<>();
        for (LocalDate date = from; !date.isAfter(to); date = date.plusDays(1)) {
            List<AttendanceEvent> entries = days.getOrDefault(date, List.of());
            OffsetDateTime in = entries.stream().filter(e -> "CHECK_IN".equals(e.getEventType()))
                    .map(AttendanceEvent::getEventTime).min(OffsetDateTime::compareTo).orElse(null);
            OffsetDateTime out = entries.stream().filter(e -> "CHECK_OUT".equals(e.getEventType()))
                    .map(AttendanceEvent::getEventTime).max(OffsetDateTime::compareTo).orElse(null);
            String status = in != null && out != null && out.isAfter(in) ? "Present"
                    : in != null || out != null ? "Incomplete" : "Absent";
            result.add(new Day(date, employeeId, employee.getEmployeeCode(), employee.getFullName(), in, out, status));
        }
        return result;
    }

    public record Day(LocalDate date, UUID employeeId, String employeeCode, String fullName,
                      OffsetDateTime checkInTime, OffsetDateTime checkOutTime, String status) {}
}