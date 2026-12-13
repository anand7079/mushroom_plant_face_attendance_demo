package com.mashcod.attendance.health;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.beans.factory.annotation.Value;
import java.net.HttpURLConnection;
import java.net.URL;

@Service
public class HealthService {

    private final JdbcTemplate jdbcTemplate;
    private final String faceServiceUrl;

    public HealthService(JdbcTemplate jdbcTemplate, @Value("${face.service.base-url}") String faceServiceUrl) {
        this.jdbcTemplate = jdbcTemplate;
        this.faceServiceUrl = faceServiceUrl;
    }

    public boolean isDatabaseUp() {
        try {
            jdbcTemplate.queryForObject("SELECT 1", Integer.class);
            return true;
        } catch (Exception ex) {
            return false;
        }
    }

    public boolean isPythonServiceUp() {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(faceServiceUrl.replaceAll("/+$", "") + "/health").openConnection();
            connection.setRequestMethod("GET");
            connection.setConnectTimeout(2000);
            connection.setReadTimeout(2000);
            return connection.getResponseCode() >= 200 && connection.getResponseCode() < 300;
        } catch (Exception ex) {
            return false;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }
}
