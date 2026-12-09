package com.truyen24h.repository;

import com.truyen24h.model.AuditLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface AuditLogRepository extends JpaRepository<AuditLog, Long> {
    List<AuditLog> findTop100ByOrderByCreatedAtDesc();
    List<AuditLog> findByUserIdOrderByCreatedAtDesc(Long userId);
    List<AuditLog> findByEventTypeOrderByCreatedAtDesc(String eventType);
    List<AuditLog> findByActionOrderByCreatedAtDesc(String action);
}
