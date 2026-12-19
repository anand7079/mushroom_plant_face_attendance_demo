package com.mashcod.attendance.kiosk;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;

final class SimplePdf {
    private SimplePdf() {}
    static byte[] create(List<String> sourceLines) {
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

    private static String pdfEscape(String value) {
        String ascii = Normalizer.normalize(value, Normalizer.Form.NFKD).replaceAll("\\p{M}+", "")
                .replaceAll("[^\\x20-\\x7E]", "?");
        return ascii.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)");
    }

    private static byte[] ascii(String value) { return value.getBytes(StandardCharsets.ISO_8859_1); }
}
