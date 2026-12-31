package com.truyen24h.controller;

import com.truyen24h.dto.VerifySignatureRequest;
import com.truyen24h.model.User;
import com.truyen24h.service.AntiBotSecurityService;
import com.truyen24h.service.ChapterAccessService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.core.Authentication;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ReaderSecurityControllerTest {

    @Mock
    private ChapterAccessService chapterAccessService;

    @Mock
    private AntiBotSecurityService antiBotSecurityService;

    @Mock
    private Authentication authentication;

    private ReaderSecurityController controller;

    @BeforeEach
    void setUp() {
        controller = new ReaderSecurityController(chapterAccessService, antiBotSecurityService);
    }

    @Test
    void rejectsMissingOrMalformedChapterBeforeDelegating() {
        MockHttpServletRequest request = new MockHttpServletRequest();

        assertEquals(400, controller.verifyReaderSession(null, request, authentication).getStatusCode().value());
        assertEquals(400, controller.verifyReaderSession(
                VerifySignatureRequest.builder().build(), request, authentication).getStatusCode().value());
        assertEquals(400, controller.verifyReaderSession(
                VerifySignatureRequest.builder().chapterId("not-a-number").build(),
                request, authentication).getStatusCode().value());
        verifyNoInteractions(chapterAccessService);
    }

    @Test
    void delegatesValidRequestToGuardedChapterAccess() {
        VerifySignatureRequest body = VerifySignatureRequest.builder().chapterId("42").build();
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr("127.0.0.1");
        request.addHeader("User-Agent", "JUnit");
        User user = User.builder().id(1L).username("reader").role("ROLE_READER").status("ACTIVE").build();
        when(authentication.getPrincipal()).thenReturn(user);
        Map<String, Object> expected = Map.of("verified", true);
        when(chapterAccessService.requestChapterAccess(eq(42L), eq(body), eq("127.0.0.1"), eq("JUnit"), eq(user)))
                .thenReturn(expected);

        ResponseEntity<?> actual = controller.verifyReaderSession(body, request, authentication);

        assertEquals(200, actual.getStatusCode().value());
        assertEquals(expected, actual.getBody());
        verify(chapterAccessService).requestChapterAccess(42L, body, "127.0.0.1", "JUnit", user);
    }
}
