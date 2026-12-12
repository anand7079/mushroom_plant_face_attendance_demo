package com.mashcod.attendance.persistence.repository;

import com.mashcod.attendance.persistence.entity.PayrollRecord;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface PayrollRecordRepository extends JpaRepository<PayrollRecord, UUID> {
    List<PayrollRecord> findTop50ByCompanyIdOrderByCreatedAtDesc(UUID companyId);
}
