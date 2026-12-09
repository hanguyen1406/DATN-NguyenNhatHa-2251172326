package com.truyen24h.repository;

import com.truyen24h.model.DeviceFingerprintLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface DeviceFingerprintLogRepository extends JpaRepository<DeviceFingerprintLog, Long> {

    List<DeviceFingerprintLog> findTop50ByOrderByCreatedAtDesc();

    long countByAllowedFalse();
}
