package com.truyen24h.config;

import com.truyen24h.model.User;
import com.truyen24h.repository.UserRepository;
import com.truyen24h.service.JwtService;
import io.jsonwebtoken.Claims;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.lang.NonNull;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

@Component
@RequiredArgsConstructor
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private final JwtService jwtService;
    private final UserRepository userRepository;

    @Override
    protected void doFilterInternal(@NonNull HttpServletRequest request,
                                    @NonNull HttpServletResponse response,
                                    @NonNull FilterChain filterChain) throws ServletException, IOException {
        String header = request.getHeader("Authorization");
        if (header != null && header.startsWith("Bearer ")) {
            try {
                Claims claims = jwtService.extractClaims(header.substring(7));
                if (!"ACCESS".equals(claims.get("type", String.class))) {
                    throw new IllegalArgumentException("Loại token không hợp lệ");
                }
                User user = userRepository.findByUsername(claims.getSubject())
                        .filter(candidate -> "ACTIVE".equalsIgnoreCase(candidate.getStatus()))
                        .orElseThrow(() -> new IllegalArgumentException("Tài khoản không hoạt động"));
                Object userId = claims.get("userId");
                if (!(userId instanceof Number tokenUserId) || tokenUserId.longValue() != user.getId()) {
                    throw new IllegalArgumentException("Phiên đăng nhập không thuộc tài khoản này");
                }
                Object authVersion = claims.get("authVersion");
                if (!(authVersion instanceof Number version) || version.intValue() != user.getAuthVersion()) {
                    throw new IllegalArgumentException("Phiên đăng nhập đã hết hiệu lực");
                }

                UsernamePasswordAuthenticationToken authentication = new UsernamePasswordAuthenticationToken(
                        user, null, List.of(new SimpleGrantedAuthority(user.getRole())));
                authentication.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
                SecurityContextHolder.getContext().setAuthentication(authentication);
            } catch (Exception ignored) {
                SecurityContextHolder.clearContext();
            }
        }
        filterChain.doFilter(request, response);
    }
}
