package com.mashcod.attendance.employee;

import com.mashcod.attendance.persistence.entity.Employee;
import com.mashcod.attendance.persistence.repository.EmployeeRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.UUID;

@Service
public class EmployeeRateService {
    private final EmployeeRepository employees;

    public EmployeeRateService(EmployeeRepository employees) { this.employees = employees; }

    @Transactional(readOnly = true)
    public Rate view(UUID company, UUID employeeId) {
        return response(employees.findByIdAndCompanyId(employeeId, company)
                .orElseThrow(() -> new IllegalArgumentException("Employee not found")));
    }

    @Transactional
    public Rate update(UUID company, UUID employeeId, String type, BigDecimal amount) {
        Employee employee = employees.findByIdAndCompanyIdForUpdate(employeeId, company)
                .orElseThrow(() -> new IllegalArgumentException("Employee not found"));
        apply(employee, type, amount);
        return response(employees.save(employee));
    }

    public static void apply(Employee employee, String type, BigDecimal amount) {
        String selected = type == null || type.isBlank() ? "HOURLY" : type.trim().toUpperCase(java.util.Locale.ROOT);
        BigDecimal value = amount == null ? BigDecimal.ZERO : amount;
        if (!selected.equals("HOURLY") && !selected.equals("DAILY"))
            throw new IllegalArgumentException("Select an hourly or daily rate");
        if (value.signum() < 0 || value.compareTo(new BigDecimal("99999999.99")) > 0)
            throw new IllegalArgumentException("Enter a valid rate");
        value = value.setScale(2, RoundingMode.HALF_UP);
        employee.setRateType(selected);
        employee.setHourlyRate(selected.equals("HOURLY") ? value : BigDecimal.ZERO.setScale(2));
        employee.setDailyRate(selected.equals("DAILY") ? value : BigDecimal.ZERO.setScale(2));
    }

    private Rate response(Employee e) {
        return new Rate(e.getId(), e.getEmployeeCode(), e.getFullName(), e.getRateType(),
                e.getHourlyRate(), e.getDailyRate(), e.getInitialPaidThrough());
    }

    public record Rate(UUID employeeId, String employeeCode, String employeeName, String rateType,
                       BigDecimal hourlyRate, BigDecimal dailyRate, LocalDate initialPaidThrough) {}
}