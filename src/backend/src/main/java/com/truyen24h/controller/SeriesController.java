package com.truyen24h.controller;

import com.truyen24h.model.User;
import com.truyen24h.service.SeriesService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/series")
@RequiredArgsConstructor
public class SeriesController {

    private final SeriesService seriesService;

    @GetMapping("/homepage")
    @PreAuthorize("permitAll()")
    public ResponseEntity<?> getHomepageSeries(
            @RequestParam(value = "limit", defaultValue = "28") int limit,
            @RequestParam(value = "page", defaultValue = "1") int page) {
        return ResponseEntity.ok(seriesService.getHomepageSeries(limit, page));
    }

    @PostMapping("/check-info")
    @PreAuthorize("hasAnyRole('READER', 'AUTHOR', 'ADMIN')")
    public ResponseEntity<?> checkInfo(@RequestBody Map<String, Object> body, Authentication authentication) {
        String slug = body.getOrDefault("series_uuid", "").toString();
        return ResponseEntity.ok(seriesService.checkInfo((User) authentication.getPrincipal(), slug));
    }

    @PostMapping("/follow")
    @PreAuthorize("hasAnyRole('READER', 'AUTHOR', 'ADMIN')")
    public ResponseEntity<?> followOrUnfollow(@RequestBody Map<String, Object> body, Authentication authentication) {
        String slug = body.getOrDefault("series_uuid", "").toString();
        return ResponseEntity.ok(seriesService.toggleFollow((User) authentication.getPrincipal(), slug));
    }
}
