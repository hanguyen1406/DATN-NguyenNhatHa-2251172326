package com.truyen24h.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import jakarta.annotation.PostConstruct;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.Arrays;
import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthenticationFilter;

    @Value("${app.cors.allowed-origins:http://localhost:3000,http://127.0.0.1:3000}")
    private String allowedOrigins;

    @Value("${app.security.h2-console-enabled:false}")
    private boolean h2ConsoleEnabled;

    @Value("${app.jwt.secret:}")
    private String jwtSecret;

    @Value("${app.content.master-key:}")
    private String contentMasterKey;

    @Value("${app.security.secret-salt:}")
    private String signatureSalt;

    @Value("${minio.enabled:true}")
    private boolean minioEnabled;

    @Value("${minio.accessKey:}")
    private String minioAccessKey;

    @Value("${minio.secretKey:}")
    private String minioSecretKey;

    public SecurityConfig(JwtAuthenticationFilter jwtAuthenticationFilter) {
        this.jwtAuthenticationFilter = jwtAuthenticationFilter;
    }

    @PostConstruct
    void validateSecrets() {
        validateConfiguredSecret("JWT_SECRET", jwtSecret, 32);
        validateConfiguredSecret("CONTENT_MASTER_KEY", contentMasterKey, 32);
        validateConfiguredSecret("VM_SIGNATURE_SALT", signatureSalt, 16);
        if (minioEnabled) {
            validateConfiguredSecret("MINIO_ACCESS_KEY", minioAccessKey, 8);
            validateConfiguredSecret("MINIO_SECRET_KEY", minioSecretKey, 16);
        }
    }

    private void validateConfiguredSecret(String name, String value, int minimumBytes) {
        if (value == null || value.getBytes(java.nio.charset.StandardCharsets.UTF_8).length < minimumBytes) {
            throw new IllegalStateException(name + " phải được cấu hình với ít nhất " + minimumBytes + " byte");
        }
        String lower = value.toLowerCase(java.util.Locale.ROOT);
        if (lower.contains("replace-with")
                || lower.contains("change-in-production")
                || lower.equals("minioadmin")
                || value.equals("truyen24h-jwt-super-secret-key-graduation-project-2026-very-secure-key")) {
            throw new IllegalStateException(name + " đang dùng giá trị mẫu không an toàn");
        }
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .csrf(AbstractHttpConfigurer::disable)
                .headers(headers -> {
                    headers.contentTypeOptions(options -> {});
                    headers.referrerPolicy(referrer -> referrer
                            .policy(org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy.NO_REFERRER));
                    if (h2ConsoleEnabled) {
                        headers.frameOptions(frame -> frame.sameOrigin());
                    } else {
                        headers.frameOptions(frame -> frame.deny());
                    }
                })
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class)
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint((request, response, authException) -> {
                            response.setStatus(401);
                            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                            response.setCharacterEncoding("UTF-8");
                            response.getWriter().write("{\"message\":\"Bạn cần đăng nhập để thực hiện thao tác này\"}");
                        })
                        .accessDeniedHandler((request, response, deniedException) -> {
                            response.setStatus(403);
                            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                            response.setCharacterEncoding("UTF-8");
                            response.getWriter().write("{\"message\":\"Bạn không có quyền thực hiện thao tác này\"}");
                        }))
                .authorizeHttpRequests(auth -> {
                    auth.requestMatchers("/api/auth/logout").authenticated()
                            .requestMatchers("/api/auth/**").permitAll()
                            .requestMatchers(HttpMethod.GET, "/api/manga/**", "/api/chapter/*").permitAll()
                            .requestMatchers(HttpMethod.GET, "/api/chapters/*/pages").authenticated()
                            .requestMatchers("/api/chapters/*/content").permitAll()
                            .requestMatchers(HttpMethod.GET, "/api/chapters/*").permitAll()
                            .requestMatchers(HttpMethod.GET, "/api/comment", "/api/comment/list", "/api/comment/recent",
                                    "/api/comments", "/api/comments/list", "/api/comments/recent").permitAll()
                            .requestMatchers(HttpMethod.POST, "/api/comment/fetch-reply", "/api/comments/fetch-reply").permitAll()
                            .requestMatchers(HttpMethod.GET, "/api/categories/**", "/api/series/homepage").permitAll()
                            .requestMatchers(HttpMethod.GET, "/api/images/cover/**", "/api/images/avatar/**").permitAll()
                            .requestMatchers("/api/admin/**").hasRole("ADMIN")
                            .requestMatchers("/api/author/**").hasAnyRole("AUTHOR", "ADMIN");
                    if (h2ConsoleEnabled) {
                        auth.requestMatchers("/h2-console/**").permitAll();
                    }
                    auth.anyRequest().authenticated();
                });

        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        List<String> origins = Arrays.stream(allowedOrigins.split(","))
                .map(String::trim)
                .filter(origin -> !origin.isEmpty())
                .toList();
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOriginPatterns(origins);
        configuration.setAllowedMethods(Arrays.asList("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"));
        configuration.setAllowedHeaders(Arrays.asList("Authorization", "Content-Type", "X-Requested-With", "X-Device-Fingerprint", "Accept", "Origin", "Access-Control-Request-Method", "Access-Control-Request-Headers"));
        configuration.setExposedHeaders(List.of("X-Encrypted-Format", "Content-Disposition"));
        configuration.setAllowCredentials(!origins.contains("*"));
        configuration.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }
}
