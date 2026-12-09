package com.truyen24h.controller;

import com.truyen24h.dto.VerifySignatureRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.core.Authentication;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ReaderSecurityControllerTest {

    @Mock
    private ChapterController chapterController;

    @Mock
    private Authentication authentication;

    private ReaderSecurityController controller;

    @BeforeEach
    void setUp() {
        controller = new ReaderSecurityController(chapterController);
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
        verifyNoInteractions(chapterController);
    }

    @Test
    void delegatesValidRequestToGuardedChapterAccess() {
        VerifySignatureRequest body = VerifySignatureRequest.builder().chapterId("42").build();
        MockHttpServletRequest request = new MockHttpServletRequest();
        ResponseEntity<?> expected = ResponseEntity.ok().build();
        when(chapterController.requestChapterAccess(eq(42L), any(), any(), any()))
                .thenAnswer(invocation -> expected);

        ResponseEntity<?> actual = controller.verifyReaderSession(body, request, authentication);

        assertEquals(expected, actual);
        verify(chapterController).requestChapterAccess(42L, body, request, authentication);
    }
}
