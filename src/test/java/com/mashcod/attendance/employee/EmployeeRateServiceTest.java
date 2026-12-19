package com.mashcod.attendance.employee;

import com.mashcod.attendance.persistence.entity.Employee;
import org.junit.jupiter.api.Test;
import java.math.BigDecimal;
import static org.junit.jupiter.api.Assertions.*;

class EmployeeRateServiceTest {
    @Test
    void switchingToDailyClearsHourlyRate() {
        Employee employee = new Employee();
        EmployeeRateService.apply(employee, "HOURLY", new BigDecimal("40"));
        EmployeeRateService.apply(employee, "DAILY", new BigDecimal("320"));
        assertEquals("DAILY", employee.getRateType());
        assertEquals(new BigDecimal("0.00"), employee.getHourlyRate());
        assertEquals(new BigDecimal("320.00"), employee.getDailyRate());
    }

    @Test
    void blankRateDefaultsToZeroAndNegativeRatesAreRejected() {
        Employee employee = new Employee();
        EmployeeRateService.apply(employee, null, null);
        assertEquals(new BigDecimal("0.00"), employee.getHourlyRate());
        assertThrows(IllegalArgumentException.class,
                () -> EmployeeRateService.apply(employee, "HOURLY", new BigDecimal("-1")));
    }
}