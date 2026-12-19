package com.mashcod.attendance.kiosk;

import com.mashcod.attendance.persistence.entity.Employee;
import com.mashcod.attendance.persistence.repository.EmployeeRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.*;

@Service
public class PaymentService {
    private final EmployeeRepository employees;
    private final PayrollService payroll;
    private final JdbcTemplate jdbc;

    public PaymentService(EmployeeRepository employees, PayrollService payroll, JdbcTemplate jdbc) {
        this.employees = employees; this.payroll = payroll; this.jdbc = jdbc;
    }

    @Transactional(readOnly = true)
    public List<PaymentStatus> status(UUID company, UUID employeeId) {
        return status(company, employeeId, false);
    }

    @Transactional(readOnly = true)
    public List<PaymentStatus> allStatuses(UUID company) {
        return status(company, null, true);
    }

    private List<PaymentStatus> status(UUID company, UUID employeeId, boolean includeInactive) {
        if (employeeId != null && employees.findByIdAndCompanyId(employeeId, company).isEmpty())
            throw new IllegalArgumentException("Employee not found");
        String zone = payroll.zone(company).getId();
        LocalDate today = LocalDate.now(payroll.zone(company));
        return jdbc.query("""
                WITH last_payment AS (
                    SELECT DISTINCT ON (employee_id) * FROM employee_payments WHERE company_id=?
                    ORDER BY employee_id, paid_through DESC, created_at DESC
                ), local_events AS (
                    SELECT employee_id, (event_time AT TIME ZONE ?)::date AS work_date, event_time, event_type
                    FROM attendance_events WHERE company_id=?
                ), days AS (
                    SELECT employee_id, work_date,
                        MIN(event_time) FILTER (WHERE event_type='CHECK_IN') AS time_in,
                        MAX(event_time) FILTER (WHERE event_type='CHECK_OUT') AS time_out
                    FROM local_events GROUP BY employee_id, work_date
                )
                SELECT e.id AS employee_id, e.employee_code, e.full_name, e.initial_paid_through,
                    p.id AS payment_id, p.paid_from, p.paid_through, p.amount, p.hourly_rate, p.daily_rate, p.created_at,
                    COUNT(d.work_date) AS unpaid_days,
                    COALESCE(SUM(EXTRACT(EPOCH FROM (d.time_out - d.time_in))), 0) AS seconds
                FROM employees e LEFT JOIN last_payment p ON p.employee_id=e.id
                LEFT JOIN days d ON d.employee_id=e.id AND d.time_out > d.time_in
                    AND (COALESCE(p.paid_through, e.initial_paid_through) IS NULL
                        OR d.work_date > COALESCE(p.paid_through, e.initial_paid_through)) AND d.work_date <= ?
                WHERE e.company_id=? AND (CAST(? AS uuid) IS NULL OR e.id=CAST(? AS uuid))
                    AND (e.status='ACTIVE' OR CAST(? AS uuid) IS NOT NULL OR ?)
                GROUP BY e.id, e.employee_code, e.full_name, e.initial_paid_through, p.id, p.paid_from, p.paid_through,
                    p.amount, p.hourly_rate, p.daily_rate, p.created_at ORDER BY e.employee_code
                """, (rs, n) -> {
            UUID paymentId = rs.getObject("payment_id", UUID.class);
            PaymentEntry payment = paymentId == null ? null : new PaymentEntry(paymentId,
                    rs.getDate("paid_from").toLocalDate(), rs.getDate("paid_through").toLocalDate(),
                    rs.getBigDecimal("amount"), rs.getBigDecimal("hourly_rate"), rs.getBigDecimal("daily_rate"),
                    rs.getObject("created_at", OffsetDateTime.class));
            int days = rs.getInt("unpaid_days");
            BigDecimal hours = rs.getBigDecimal("seconds").divide(BigDecimal.valueOf(3600), 2, RoundingMode.HALF_UP);
            return new PaymentStatus(rs.getObject("employee_id", UUID.class), rs.getString("employee_code"),
                    rs.getString("full_name"), payment,
                    rs.getDate("initial_paid_through") == null ? null : rs.getDate("initial_paid_through").toLocalDate(),
                    days, hours, days > 0 ? "UNPAID" : "NO_DUE");
        }, company, zone, company, java.sql.Date.valueOf(today), company, employeeId, employeeId, employeeId, includeInactive);
    }

    @Transactional(readOnly = true)
    public Due due(UUID company, UUID employeeId, LocalDate through) {
        Employee e = employees.findByIdAndCompanyId(employeeId, company)
                .orElseThrow(() -> new IllegalArgumentException("Employee not found"));
        return calculate(company, e, through);
    }

    private Due calculate(UUID company, Employee e, LocalDate through) {
        LocalDate today = LocalDate.now(payroll.zone(company));
        if (through == null || through.isAfter(today)) throw new IllegalArgumentException("Select a payment date no later than today");
        BigDecimal hourly = e.getHourlyRate();
        BigDecimal daily = e.getDailyRate();
        PaymentEntry last = last(company, e.getId());
        LocalDate start = startDate(company, e, last, through);
        if (start.isAfter(through)) throw new IllegalArgumentException("Payment date must be after the last paid date");
        PayrollService.Totals totals = payroll.totals(company, e.getId(), start, through);
        return new Due(e.getId(), start, through, totals.hours(), totals.days(), hourly, daily,
                PayrollService.money(totals.hours().multiply(hourly)),
                PayrollService.money(BigDecimal.valueOf(totals.days()).multiply(daily)), last);
    }

    private LocalDate startDate(UUID company, Employee e, PaymentEntry last, LocalDate fallback) {
        if (last != null) return last.paidThrough().plusDays(1);
        if (e.getInitialPaidThrough() != null) return e.getInitialPaidThrough().plusDays(1);
        java.sql.Date first = jdbc.queryForObject(
                "SELECT MIN(event_time AT TIME ZONE ?)::date FROM attendance_events WHERE company_id=? AND employee_id=?",
                java.sql.Date.class, payroll.zone(company).getId(), company, e.getId());
        LocalDate earliest = first == null ? fallback : first.toLocalDate();
        if (e.getJoiningDate() != null && e.getJoiningDate().isBefore(earliest)) earliest = e.getJoiningDate();
        return earliest;
    }

    @Transactional
    public PaymentEntry mark(UUID company, UUID employeeId, LocalDate through, BigDecimal amount) {
        Employee e = employees.findByIdAndCompanyIdForUpdate(employeeId, company)
                .orElseThrow(() -> new IllegalArgumentException("Employee not found"));
        if (amount == null || amount.signum() < 0 || amount.compareTo(new BigDecimal("9999999999.99")) > 0)
            throw new IllegalArgumentException("Enter a valid payment amount");
        Due due = calculate(company, e, through);
        if (due.daysWorked() == 0) throw new IllegalArgumentException("No completed attendance to pay in this period");
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO employee_payments (id,company_id,employee_id,paid_from,paid_through,amount,hourly_rate,daily_rate) VALUES (?,?,?,?,?,?,?,?)",
                id, company, employeeId, due.from(), through, PayrollService.money(amount), due.hourlyRate(), due.dailyRate());
        return last(company, employeeId);
    }

    private PaymentEntry last(UUID company, UUID employee) {
        List<PaymentEntry> rows = jdbc.query("""
                SELECT id, paid_from, paid_through, amount, hourly_rate, daily_rate, created_at
                FROM employee_payments WHERE company_id=? AND employee_id=?
                ORDER BY paid_through DESC, created_at DESC LIMIT 1
                """, (rs, n) -> new PaymentEntry(rs.getObject("id", UUID.class), rs.getDate("paid_from").toLocalDate(),
                rs.getDate("paid_through").toLocalDate(), rs.getBigDecimal("amount"), rs.getBigDecimal("hourly_rate"),
                rs.getBigDecimal("daily_rate"), rs.getObject("created_at", OffsetDateTime.class)), company, employee);
        return rows.isEmpty() ? null : rows.get(0);
    }

    public record PaymentEntry(UUID id, LocalDate paidFrom, LocalDate paidThrough, BigDecimal amount,
            BigDecimal hourlyRate, BigDecimal dailyRate, OffsetDateTime createdAt) {}
    public record PaymentStatus(UUID employeeId, String employeeCode, String employeeName, PaymentEntry lastPayment, LocalDate initialPaidThrough,
            int unpaidDays, BigDecimal unpaidHours, String status) {}
    public record Due(UUID employeeId, LocalDate from, LocalDate through, BigDecimal hoursWorked, int daysWorked,
            BigDecimal hourlyRate, BigDecimal dailyRate, BigDecimal hourlyAmount, BigDecimal dailyAmount, PaymentEntry lastPayment) {}
}
