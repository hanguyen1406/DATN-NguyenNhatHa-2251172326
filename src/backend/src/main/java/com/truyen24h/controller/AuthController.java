package com.truyen24h.controller;

import com.truyen24h.dto.AuthRequest;
import com.truyen24h.dto.AuthResponse;
import com.truyen24h.dto.UserDto;
import com.truyen24h.model.User;
import com.truyen24h.repository.UserRepository;
import com.truyen24h.service.JwtService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private static final Pattern USERNAME_PATTERN = Pattern.compile("^[A-Za-z0-9_.-]{3,50}$");

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody AuthRequest request) {
        if (request.getUsername() == null || request.getPassword() == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "Vui lòng nhập tên đăng nhập và mật khẩu"));
        }
        Optional<User> userOpt = userRepository.findByUsername(request.getUsername().trim());
        if (userOpt.isEmpty() || !passwordEncoder.matches(request.getPassword(), userOpt.get().getPassword())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(AuthResponse.builder().message("Tên đăng nhập hoặc mật khẩu không đúng").build());
        }
        User user = userOpt.get();
        if (!"ACTIVE".equalsIgnoreCase(user.getStatus())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(AuthResponse.builder().message("Tài khoản đã bị khóa").build());
        }
        return ResponseEntity.ok(buildAuthResponse(user, "Đăng nhập thành công"));
    }

    @PostMapping("/register")
    public ResponseEntity<?> register(@RequestBody AuthRequest request) {
        String username = request.getUsername() == null ? "" : request.getUsername().trim();
        String password = request.getPassword() == null ? "" : request.getPassword();
        if (!USERNAME_PATTERN.matcher(username).matches()) {
            return ResponseEntity.badRequest().body(AuthResponse.builder()
                    .message("Tên đăng nhập phải có 3–50 ký tự và chỉ gồm chữ, số, _, . hoặc -").build());
        }
        if (password.length() < 8 || password.length() > 100) {
            return ResponseEntity.badRequest().body(AuthResponse.builder()
                    .message("Mật khẩu phải có từ 8 đến 100 ký tự").build());
        }
        if (request.getEmail() != null && !request.getEmail().isBlank()
                && !request.getEmail().matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) {
            return ResponseEntity.badRequest().body(AuthResponse.builder().message("Email không hợp lệ").build());
        }
        if (userRepository.existsByUsername(username)) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(AuthResponse.builder()
                    .message("Tên đăng nhập đã tồn tại").build());
        }

        User user = User.builder()
                .username(username)
                .displayName(request.getDisplayName() == null || request.getDisplayName().isBlank()
                        ? username : request.getDisplayName().trim())
                .password(passwordEncoder.encode(password))
                .email(request.getEmail() == null || request.getEmail().isBlank()
                        ? null : request.getEmail().trim())
                .role("ROLE_READER")
                .status("ACTIVE")
                .build();
        userRepository.save(user);
        return ResponseEntity.status(HttpStatus.CREATED).body(buildAuthResponse(user, "Đăng ký thành công"));
    }

    @PostMapping("/logout")
    @Transactional
    public ResponseEntity<?> logout(Authentication authentication) {
        if (authentication == null || !(authentication.getPrincipal() instanceof User user)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Phiên đăng nhập không hợp lệ"));
        }
        user.setAuthVersion(user.getAuthVersion() + 1);
        userRepository.save(user);
        return ResponseEntity.ok(Map.of("success", true, "message", "Đã đăng xuất"));
    }

    private AuthResponse buildAuthResponse(User user, String message) {
        return AuthResponse.builder()
                .token(jwtService.generateToken(user.getUsername(), user.getId(), user.getRole(), user.getAuthVersion()))
                .username(user.getUsername())
                .role(user.getRole())
                .message(message)
                .user(toDto(user))
                .build();
    }

    private UserDto toDto(User user) {
        return UserDto.builder()
                .id(user.getId())
                .username(user.getUsername())
                .email(user.getEmail())
                .displayName(user.getDisplayName())
                .avatarUrl(user.getAvatarUrl())
                .role(user.getRole())
                .status(user.getStatus())
                .createdAt(user.getCreatedAt())
                .build();
    }
}
