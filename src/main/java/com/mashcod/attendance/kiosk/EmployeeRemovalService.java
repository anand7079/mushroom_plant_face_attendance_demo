package com.mashcod.attendance.kiosk;

import com.mashcod.attendance.employee.EmployeeNotFoundException;
import com.mashcod.attendance.persistence.entity.AttendanceEvent;
import com.mashcod.attendance.persistence.entity.Employee;
import com.mashcod.attendance.persistence.entity.Office;
import com.mashcod.attendance.persistence.repository.AttendanceEventRepository;
import com.mashcod.attendance.persistence.repository.EmployeeRepository;
import com.mashcod.attendance.persistence.repository.OfficeRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.time.Duration;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class EmployeeRemovalService {
    private static final BigDecimal HOURLY_RATE = new BigDecimal("40.00");
    private final EmployeeRepository employees;
    private final AttendanceEventRepository events;
    private final OfficeRepository offices;
    private final JdbcTemplate jdbc;

    public EmployeeRemovalService(EmployeeRepository employees, AttendanceEventRepository events,
                                  OfficeRepository offices, JdbcTemplate jdbc) {
        this.employees = employees;
        this.events = events;
        this.offices = offices;
        this.jdbc = jdbc;
    }

    @Transactional
    public RemovalReport remove(UUID employeeId, UUID companyId, String actorEmail) {
        Employee employee = employees.findByIdAndCompanyIdForUpdate(employeeId, companyId)
                .orElseThrow(() -> new EmployeeNotFoundException("Employee not found: " + employeeId));
        ZoneId zone = offices.findFirstByCompanyId(companyId).map(Office::getTimezone)
                .map(this::safeZone).orElse(ZoneId.of("Asia/Kolkata"));
        LocalDate dateTo = LocalDate.now(zone);
        LocalDate dateFrom = dateTo.minusDays(29);
        OffsetDateTime start = dateFrom.atStartOfDay(zone).toOffsetDateTime();
        OffsetDateTime end = dateTo.plusDays(1).atStartOfDay(zone).toOffsetDateTime();
        List<AttendanceEvent> range = events
                .findByCompanyIdAndEmployeeIdAndEventTimeGreaterThanEqualAndEventTimeLessThanOrderByEventTimeAsc(
                        companyId, employeeId, start, end);
        byte[] pdf = payrollPdf(employee, range, dateFrom, dateTo, zone);

        UUID linkedUserId = employee.getUserId();
        jdbc.update("DELETE FROM attendance_attempts WHERE company_id=? AND employee_id=?", companyId, employeeId);
        jdbc.update("DELETE FROM attendance_events WHERE company_id=? AND employee_id=?", companyId, employeeId);
        jdbc.update("DELETE FROM face_profiles WHERE company_id=? AND employee_id=?", companyId, employeeId);
        jdbc.update("DELETE FROM employees WHERE company_id=? AND id=?", companyId, employeeId);

        if (linkedUserId != null && Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT EXISTS(SELECT 1 FROM app_users WHERE id=? AND company_id=? AND role='EMPLOYEE')",
                Boolean.class, linkedUserId, companyId))) {
            jdbc.update("DELETE FROM auth_sessions WHERE user_id=?", linkedUserId);
            jdbc.update("UPDATE audit_logs SET actor_user_id=NULL WHERE actor_user_id=?", linkedUserId);
            jdbc.update("UPDATE attendance_attempts SET reviewed_by_user_id=NULL WHERE reviewed_by_user_id=?", linkedUserId);
            jdbc.update("UPDATE payroll_records SET generated_by_user_id=NULL WHERE generated_by_user_id=?", linkedUserId);
            jdbc.update("DELETE FROM app_users WHERE id=? AND company_id=? AND role='EMPLOYEE'", linkedUserId, companyId);
        }

        jdbc.update("INSERT INTO audit_logs (id, company_id, actor_user_id, action, entity_type, entity_id, reason, metadata) " +
                        "VALUES (gen_random_uuid(), ?, (SELECT id FROM app_users WHERE email=? AND company_id=?), " +
                        "'EMPLOYEE_REMOVED', 'EMPLOYEE', ?, ?, '{}'::jsonb)",
                companyId, actorEmail.toLowerCase().trim(), companyId, employeeId,
                employee.getEmployeeCode() + " " + employee.getFullName());
        String safeCode = employee.getEmployeeCode().replaceAll("[^A-Za-z0-9_-]", "_");
        return new RemovalReport(safeCode + "_last_30_days_payroll.pdf", pdf);
    }

    private byte[] payrollPdf(Employee employee, List<AttendanceEvent> events, LocalDate from, LocalDate to, ZoneId zone) {
        Map<LocalDate, List<AttendanceEvent>> days = new HashMap<>();
        for (AttendanceEvent event : events) {
            LocalDate day = event.getEventTime().atZoneSameInstant(zone).toLocalDate();
            days.computeIfAbsent(day, ignored -> new ArrayList<>()).add(event);
        }
        List<String> lines = new ArrayList<>();
        lines.add("Employee payroll details");
        lines.add("Employee: " + employee.getFullName());
        lines.add("Employee number: " + employee.getEmployeeCode());
        lines.add("Period: " + from + " through " + to + " (30 days)");
        lines.add("Rate: 40.00 per hour");
        lines.add("");
        lines.add("Date         Check in    Check out   Hours    Amount");
        lines.add("-----------------------------------------------------");
        long totalSeconds = 0;
        for (LocalDate date = from; !date.isAfter(to); date = date.plusDays(1)) {
            List<AttendanceEvent> dayEvents = days.getOrDefault(date, List.of());
            OffsetDateTime in = dayEvents.stream().filter(e -> "CHECK_IN".equals(e.getEventType()))
                    .map(AttendanceEvent::getEventTime).min(OffsetDateTime::compareTo).orElse(null);
            OffsetDateTime out = dayEvents.stream().filter(e -> "CHECK_OUT".equals(e.getEventType()))
                    .map(AttendanceEvent::getEventTime).max(OffsetDateTime::compareTo).orElse(null);
            long seconds = in != null && out != null && out.isAfter(in) ? Duration.between(in, out).getSeconds() : 0;
            totalSeconds += seconds;
            BigDecimal hours = BigDecimal.valueOf(seconds).divide(BigDecimal.valueOf(3600), 2, RoundingMode.HALF_UP);
            BigDecimal amount = hours.multiply(HOURLY_RATE).setScale(2, RoundingMode.HALF_UP);
            lines.add(String.format("%-12s %-11s %-11s %6s %9s", date,
                    in == null ? "--" : in.atZoneSameInstant(zone).toLocalTime().withNano(0),
                    out == null ? "--" : out.atZoneSameInstant(zone).toLocalTime().withNano(0), hours, amount));
        }
        BigDecimal totalHours = BigDecimal.valueOf(totalSeconds).divide(BigDecimal.valueOf(3600), 2, RoundingMode.HALF_UP);
        lines.add("");
        lines.add("Total hours: " + totalHours);
        lines.add("Total payroll: " + totalHours.multiply(HOURLY_RATE).setScale(2, RoundingMode.HALF_UP));
        lines.add("");
        lines.add("Only complete check-in/check-out pairs are included in payroll.");
        return createPdf(lines);
    }

    private byte[] createPdf(List<String> sourceLines) {
        List<List<String>> pages = new ArrayList<>();
        for (int i = 0; i < sourceLines.size(); i += 50)
            pages.add(sourceLines.subList(i, Math.min(i + 50, sourceLines.size())));
        if (pages.isEmpty()) pages.add(List.of("No payroll details available."));
        int count = 2 + pages.size() * 2;
        List<byte[]> objects = new ArrayList<>(count + 1);
        for (int i = 0; i <= count; i++) objects.add(null);
        objects.set(1, ascii("<< /Type /Catalog /Pages 2 0 R >>"));
        StringBuilder kids = new StringBuilder();
        for (int i = 0; i < pages.size(); i++) kids.append(3 + i * 2).append(" 0 R ");
        objects.set(2, ascii("<< /Type /Pages /Kids [" + kids + "] /Count " + pages.size() + " >>"));
        for (int i = 0; i < pages.size(); i++) {
            int pageObject = 3 + i * 2;
            int contentObject = pageObject + 1;
            StringBuilder stream = new StringBuilder("BT /F1 9 Tf 45 795 Td 14 TL\n");
            for (String line : pages.get(i)) stream.append('(').append(pdfEscape(line)).append(") Tj T*\n");
            stream.append("ET");
            byte[] streamBytes = ascii(stream.toString());
            objects.set(pageObject, ascii("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] " +
                    "/Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> " +
                    "/Contents " + contentObject + " 0 R >>"));
            ByteArrayOutputStream content = new ByteArrayOutputStream();
            content.writeBytes(ascii("<< /Length " + streamBytes.length + " >>\nstream\n"));
            content.writeBytes(streamBytes);
            content.writeBytes(ascii("\nendstream"));
            objects.set(contentObject, content.toByteArray());
        }
        ByteArrayOutputStream pdf = new ByteArrayOutputStream();
        pdf.writeBytes(ascii("%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n"));
        long[] offsets = new long[count + 1];
        for (int i = 1; i <= count; i++) {
            offsets[i] = pdf.size();
            pdf.writeBytes(ascii(i + " 0 obj\n"));
            pdf.writeBytes(objects.get(i));
            pdf.writeBytes(ascii("\nendobj\n"));
        }
        long xref = pdf.size();
        pdf.writeBytes(ascii("xref\n0 " + (count + 1) + "\n0000000000 65535 f \n"));
        for (int i = 1; i <= count; i++) pdf.writeBytes(ascii(String.format("%010d 00000 n \n", offsets[i])));
        pdf.writeBytes(ascii("trailer\n<< /Size " + (count + 1) + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF"));
        return pdf.toByteArray();
    }

    private String pdfEscape(String value) {
        String ascii = Normalizer.normalize(value, Normalizer.Form.NFKD).replaceAll("\\p{M}+", "")
                .replaceAll("[^\\x20-\\x7E]", "?");
        return ascii.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)");
    }

    private byte[] ascii(String value) { return value.getBytes(StandardCharsets.ISO_8859_1); }
    private ZoneId safeZone(String value) {
        try { return ZoneId.of(value); } catch (Exception ignored) { return ZoneId.of("Asia/Kolkata"); }
    }

    public record RemovalReport(String filename, byte[] pdf) {}
}
