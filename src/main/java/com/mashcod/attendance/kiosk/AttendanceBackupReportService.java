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
public class AttendanceBackupReportService {
    private final EmployeeRepository employees;
    private final AttendanceEventRepository events;
    private final PaymentService payments;
    private final PayrollService payroll;

    public AttendanceBackupReportService(EmployeeRepository employees, AttendanceEventRepository events,
            PaymentService payments, PayrollService payroll) {
        this.employees = employees; this.events = events; this.payments = payments; this.payroll = payroll;
    }

    @Transactional(readOnly = true)
    public Report generate(UUID company, int days) {
        if (!Set.of(1, 2, 3, 7, 10).contains(days))
            throw new IllegalArgumentException("Select 1, 2, 3, 7 or 10 days");
        ZoneId zone = payroll.zone(company);
        LocalDate to = LocalDate.now(zone);
        LocalDate from = to.minusDays(days - 1);
        List<Employee> staff = employees.findByCompanyIdOrderByEmployeeCodeAsc(company);
        Map<UUID, PaymentService.PaymentStatus> paymentStatus = new HashMap<>();
        for (PaymentService.PaymentStatus status : payments.allStatuses(company))
            paymentStatus.put(status.employeeId(), status);

        Map<UUID, Set<LocalDate>> checkIns = new HashMap<>();
        for (AttendanceEvent event : events.findByCompanyIdAndEventTimeGreaterThanEqualAndEventTimeLessThanOrderByEventTimeAsc(
                company, from.atStartOfDay(zone).toOffsetDateTime(), to.plusDays(1).atStartOfDay(zone).toOffsetDateTime())) {
            if ("CHECK_IN".equals(event.getEventType()))
                checkIns.computeIfAbsent(event.getEmployeeId(), k -> new HashSet<>())
                        .add(event.getEventTime().atZoneSameInstant(zone).toLocalDate());
        }

        List<String> lines = new ArrayList<>();
        lines.add("Attendance and payment report");
        lines.add("Period: " + from + " to " + to + " (inclusive)");
        lines.add("Time zone: " + zone + " | Employees: " + staff.size());
        lines.add("Absent = no recorded check-in on a calendar day from joining onward.");
        lines.add("Today is included. Weekends and holidays are included.");
        lines.add("Inactive employees are listed without inferred absences.");
        lines.add("");
        for (Employee e : staff) {
            addWrapped(lines, e.getEmployeeCode() + " - " + e.getFullName());
            lines.add("Employment status: " + e.getStatus() + " | Joining date: " +
                    (e.getJoiningDate() == null ? "Unknown" : e.getJoiningDate()));
            PaymentService.PaymentStatus p = paymentStatus.get(e.getId());
            LocalDate paidThrough = p == null ? null : p.lastPayment() != null
                    ? p.lastPayment().paidThrough() : p.initialPaidThrough();
            String paymentLabel = p == null ? "Unknown" : "UNPAID".equals(p.status()) ? "Unpaid"
                    : p.lastPayment() != null ? "Paid / no due" : "No payment / no due";
            lines.add("Payment status: " + paymentLabel + " | Paid through: " +
                    (paidThrough == null ? "Not set" : paidThrough) +
                    (p != null && p.lastPayment() == null && paidThrough != null ? " (initial date)" : ""));
            if (p != null && p.lastPayment() != null)
                lines.add("Last payment: " + p.lastPayment().amount().toPlainString() + " on " +
                        p.lastPayment().createdAt().atZoneSameInstant(zone).toLocalDate());
            if (!"ACTIVE".equals(e.getStatus())) {
                lines.add("Absent dates: Not calculated for inactive employee");
            } else {
                List<String> absent = new ArrayList<>();
                Set<LocalDate> present = checkIns.getOrDefault(e.getId(), Set.of());
                LocalDate start = e.getJoiningDate() != null && e.getJoiningDate().isAfter(from) ? e.getJoiningDate() : from;
                for (LocalDate d = start; !d.isAfter(to); d = d.plusDays(1))
                    if (!present.contains(d)) absent.add(d.toString());
                lines.add("Absent days: " + absent.size());
                addWrapped(lines, "Absent dates: " + (absent.isEmpty() ? "None" : String.join(", ", absent)));
            }
            lines.add("");
        }
        return new Report("attendance-report-" + from + "-to-" + to + ".pdf", SimplePdf.create(lines));
    }

    private void addWrapped(List<String> lines, String text) {
        while (text.length() > 85) {
            int split = text.lastIndexOf(' ', 85);
            if (split < 1) split = 85;
            lines.add(text.substring(0, split));
            text = text.substring(split).stripLeading();
        }
        lines.add(text);
    }

    public record Report(String filename, byte[] pdf) {}
}
