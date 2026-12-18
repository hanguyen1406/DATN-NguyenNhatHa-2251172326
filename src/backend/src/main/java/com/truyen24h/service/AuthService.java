package com.truyen24h.service;

import com.truyen24h.dto.AuthRequest;
import com.truyen24h.dto.AuthResponse;
import com.truyen24h.dto.UserDto;
import com.truyen24h.exception.ApiException;
import com.truyen24h.model.User;
import com.truyen24h.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AuthService {

    private static final Pattern USERNAME_PATTERN = Pattern.compile("^[A-Za-z0-9_.-]{3,50}$");
    private static final long LOGIN_WINDOW_MS = 60_000L;
    private static final int MAX_FAILED_LOGINS_PER_WINDOW = 20;

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final Map<String, FailedLoginWindow> failedLogins = new ConcurrentHashMap<>();

    public AuthResponse login(AuthRequest request) {
        if (request == null || request.getUsername() == null || request.getPassword() == null) {
            throw ApiException.badRequest("Vui lòng nhập tên đăng nhập và mật khẩu");
        }
        String normalizedUsername = request.getUsername().trim();
        String rateKey = normalizedUsername.toLowerCase(Locale.ROOT);
        if (isLoginRateLimited(rateKey)) {
            throw ApiException.tooManyRequests("Đăng nhập sai quá nhiều lần, vui lòng thử lại sau 1 phút");
        }
        Optional<User> userOpt = userRepository.findByUsername(normalizedUsername);
        if (userOpt.isEmpty() || !passwordEncoder.matches(request.getPassword(), userOpt.get().getPassword())) {
            recordFailedLogin(rateKey);
            throw ApiException.unauthorized(
                    "Tên đăng nhập hoặc mật khẩu không đúng",
                    AuthResponse.builder().message("Tên đăng nhập hoặc mật khẩu không đúng").build());
        }
        User user = userOpt.get();
        if (!"ACTIVE".equalsIgnoreCase(user.getStatus())) {
            throw ApiException.forbidden(
                    "Tài khoản đã bị khóa",
                    AuthResponse.builder().message("Tài khoản đã bị khóa").build());
        }
        failedLogins.remove(rateKey);
        return buildAuthResponse(user, "Đăng nhập thành công");
    }

    private boolean isLoginRateLimited(String key) {
        FailedLoginWindow window = failedLogins.get(key);
        if (window == null) return false;
        if (System.currentTimeMillis() - window.windowStart > LOGIN_WINDOW_MS) {
            failedLogins.remove(key);
            return false;
        }
        return window.attempts >= MAX_FAILED_LOGINS_PER_WINDOW;
    }

    private void recordFailedLogin(String key) {
        long now = System.currentTimeMillis();
        failedLogins.compute(key, (ignored, current) -> {
            if (current == null || now - current.windowStart > LOGIN_WINDOW_MS) {
                return new FailedLoginWindow(now, 1);
            }
            current.attempts++;
            return current;
        });
        if (failedLogins.size() > 10_000) {
            failedLogins.entrySet().removeIf(entry -> now - entry.getValue().windowStart > LOGIN_WINDOW_MS * 2);
        }
    }

    private static final class FailedLoginWindow {
        private final long windowStart;
        private int attempts;

        private FailedLoginWindow(long windowStart, int attempts) {
            this.windowStart = windowStart;
            this.attempts = attempts;
        }
    }

    @Transactional
    public AuthResponse register(AuthRequest request) {
        String username = request == null || request.getUsername() == null ? "" : request.getUsername().trim();
        String password = request == null || request.getPassword() == null ? "" : request.getPassword();
        if (!USERNAME_PATTERN.matcher(username).matches()) {
            String message = "Tên đăng nhập phải có 3–50 ký tự và chỉ gồm chữ, số, _, . hoặc -";
            throw ApiException.badRequest(message, AuthResponse.builder().message(message).build());
        }
        if (password.length() < 8 || password.length() > 100) {
            String message = "Mật khẩu phải có từ 8 đến 100 ký tự";
            throw ApiException.badRequest(message, AuthResponse.builder().message(message).build());
        }
        if (request.getEmail() != null && !request.getEmail().isBlank()
                && !request.getEmail().matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) {
            String message = "Email không hợp lệ";
            throw ApiException.badRequest(message, AuthResponse.builder().message(message).build());
        }
        if (userRepository.existsByUsername(username)) {
            String message = "Tên đăng nhập đã tồn tại";
            throw ApiException.conflict(message, AuthResponse.builder().message(message).build());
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
        return buildAuthResponse(user, "Đăng ký thành công");
    }

    @Transactional
    public Map<String, Object> logout(User principal) {
        if (principal == null) {
            throw ApiException.unauthorized("Phiên đăng nhập không hợp lệ");
        }
        User user = userRepository.findById(principal.getId()).orElse(principal);
        user.setAuthVersion(user.getAuthVersion() + 1);
        userRepository.save(user);
        return Map.of("success", true, "message", "Đã đăng xuất");
    }

    private AuthResponse buildAuthResponse(User user, String message) {
        return AuthResponse.builder()
                .token(jwtService.generateToken(user.getUsername(), user.getId(), user.getRole(), user.getAuthVersion()))
                .username(user.getUsername())
                .role(user.getRole())
                .message(message)
                .user(toUserDto(user))
                .build();
    }

    public UserDto toUserDto(User user) {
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
