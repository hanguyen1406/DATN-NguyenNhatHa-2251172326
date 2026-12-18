package com.truyen24h.controller;

import com.truyen24h.dto.AuthRequest;
import com.truyen24h.model.User;
import com.truyen24h.service.AuthService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;

    @PostMapping("/login")
    @PreAuthorize("permitAll()")
    public ResponseEntity<?> login(@RequestBody AuthRequest request) {
        return ResponseEntity.ok(authService.login(request));
    }

    @PostMapping("/register")
    @PreAuthorize("permitAll()")
    public ResponseEntity<?> register(@RequestBody AuthRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(authService.register(request));
    }

    @PostMapping("/logout")
    @PreAuthorize("hasAnyRole('READER', 'AUTHOR', 'ADMIN')")
    public ResponseEntity<?> logout(Authentication authentication) {
        User user = (authentication != null && authentication.getPrincipal() instanceof User u) ? u : null;
        return ResponseEntity.ok(authService.logout(user));
    }
}
