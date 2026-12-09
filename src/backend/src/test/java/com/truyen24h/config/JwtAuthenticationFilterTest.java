package com.truyen24h.config;

import com.truyen24h.model.User;
import com.truyen24h.repository.UserRepository;
import com.truyen24h.service.JwtService;
import io.jsonwebtoken.Claims;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class JwtAuthenticationFilterTest {

    @Mock
    private JwtService jwtService;

    @Mock
    private UserRepository userRepository;

    @Mock
    private Claims claims;

    private JwtAuthenticationFilter filter;

    @BeforeEach
    void setUp() {
        SecurityContextHolder.clearContext();
        filter = new JwtAuthenticationFilter(jwtService, userRepository);
    }

    @Test
    void authenticatesActiveUserWithMatchingTokenVersion() throws Exception {
        User user = activeUser();
        when(jwtService.extractClaims("token")).thenReturn(claims);
        when(claims.getSubject()).thenReturn("reader");
        when(claims.get("type", String.class)).thenReturn("ACCESS");
        when(claims.get("userId")).thenReturn(7L);
        when(claims.get("authVersion")).thenReturn(1);
        when(userRepository.findByUsername("reader")).thenReturn(Optional.of(user));
        MockHttpServletRequest request = request();
        MockFilterChain chain = new MockFilterChain();

        filter.doFilter(request, new MockHttpServletResponse(), chain);

        assertNotNull(SecurityContextHolder.getContext().getAuthentication());
        assertNotNull(chain.getRequest());
    }

    @Test
    void rejectsTokenIssuedBeforePasswordOrRoleChange() throws Exception {
        when(jwtService.extractClaims("token")).thenReturn(claims);
        when(claims.getSubject()).thenReturn("reader");
        when(claims.get("type", String.class)).thenReturn("ACCESS");
        when(claims.get("userId")).thenReturn(7L);
        when(claims.get("authVersion")).thenReturn(0);
        when(userRepository.findByUsername("reader")).thenReturn(Optional.of(activeUser()));
        MockFilterChain chain = new MockFilterChain();

        filter.doFilter(request(), new MockHttpServletResponse(), chain);

        assertNull(SecurityContextHolder.getContext().getAuthentication());
        assertNotNull(chain.getRequest());
    }

    @Test
    void rejectsLockedUserEvenWithMatchingTokenVersion() throws Exception {
        User user = activeUser();
        user.setStatus("LOCKED");
        when(jwtService.extractClaims("token")).thenReturn(claims);
        when(claims.getSubject()).thenReturn("reader");
        when(claims.get("type", String.class)).thenReturn("ACCESS");
        when(userRepository.findByUsername("reader")).thenReturn(Optional.of(user));
        MockFilterChain chain = new MockFilterChain();

        filter.doFilter(request(), new MockHttpServletResponse(), chain);

        assertNull(SecurityContextHolder.getContext().getAuthentication());
        assertNotNull(chain.getRequest());
    }

    @Test
    void rejectsOldTokenWhenUsernameIsReusedByAnotherAccount() throws Exception {
        User replacement = activeUser();
        replacement.setId(99L);
        when(jwtService.extractClaims("token")).thenReturn(claims);
        when(claims.getSubject()).thenReturn("reader");
        when(claims.get("type", String.class)).thenReturn("ACCESS");
        when(claims.get("userId")).thenReturn(7L);
        when(userRepository.findByUsername("reader")).thenReturn(Optional.of(replacement));
        MockFilterChain chain = new MockFilterChain();

        filter.doFilter(request(), new MockHttpServletResponse(), chain);

        assertNull(SecurityContextHolder.getContext().getAuthentication());
        assertNotNull(chain.getRequest());
    }

    private User activeUser() {
        return User.builder()
                .id(7L)
                .username("reader")
                .password("encoded")
                .role("ROLE_READER")
                .status("ACTIVE")
                .authVersion(1)
                .build();
    }

    private MockHttpServletRequest request() {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("Authorization", "Bearer token");
        return request;
    }
}
