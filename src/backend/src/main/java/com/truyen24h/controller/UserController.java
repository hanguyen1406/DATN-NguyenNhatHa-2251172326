package com.truyen24h.controller;

import com.truyen24h.model.User;
import com.truyen24h.service.UserService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.Map;

@RestController
@RequestMapping("/api/user")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('READER', 'AUTHOR', 'ADMIN')")
public class UserController {

    private final UserService userService;

    @GetMapping
    public ResponseEntity<?> getCurrentUser(Authentication authentication) {
        return ResponseEntity.ok(userService.getCurrentUserProfile(currentUserId(authentication)));
    }

    @GetMapping("/read-list")
    public ResponseEntity<?> getReadList(@RequestParam(value = "page", defaultValue = "1") int page,
                                         Authentication authentication) {
        return ResponseEntity.ok(userService.getReadList(currentUserId(authentication), page));
    }

    @PostMapping("/read-list/sync")
    public ResponseEntity<?> syncReadList(@RequestBody Map<String, Object> body, Authentication authentication) {
        return ResponseEntity.ok(userService.syncReadList(currentUserId(authentication), body));
    }

    @DeleteMapping("/read-list/{mangaSlug}")
    public ResponseEntity<?> deleteReadListItem(@PathVariable("mangaSlug") String mangaSlug,
                                                Authentication authentication) {
        return ResponseEntity.ok(userService.deleteReadListItem(currentUserId(authentication), mangaSlug));
    }

    @GetMapping("/reading-progress/{chapterId}")
    public ResponseEntity<?> getReadingProgress(@PathVariable("chapterId") Long chapterId,
                                                Authentication authentication) {
        return ResponseEntity.ok(userService.getReadingProgress(currentUserId(authentication), chapterId));
    }

    @PutMapping("/reading-progress")
    public ResponseEntity<?> updateReadingProgress(@RequestBody Map<String, Object> body,
                                                   Authentication authentication) {
        return ResponseEntity.ok(userService.updateReadingProgress(currentUserId(authentication), body));
    }

    @GetMapping("/follows")
    public ResponseEntity<?> getFollows(Authentication authentication) {
        return ResponseEntity.ok(userService.getFollows(currentUserId(authentication)));
    }

    @PostMapping("/change-password")
    public ResponseEntity<?> changePassword(@RequestBody Map<String, Object> body, Authentication authentication) {
        return ResponseEntity.ok(userService.changePassword(currentUserId(authentication), body));
    }

    @PostMapping("/change-name")
    public ResponseEntity<?> changeName(@RequestBody Map<String, Object> body, Authentication authentication) {
        return ResponseEntity.ok(userService.changeName(currentUserId(authentication), body));
    }

    @PutMapping("/profile")
    public ResponseEntity<?> updateProfile(@RequestBody Map<String, Object> body, Authentication authentication) {
        return ResponseEntity.ok(userService.updateProfile(currentUserId(authentication), body));
    }

    @PostMapping("/change-avatar")
    public ResponseEntity<?> changeAvatar(@RequestParam("avatar") MultipartFile file,
                                          Authentication authentication) throws IOException {
        return ResponseEntity.ok(userService.changeAvatar(currentUserId(authentication), file));
    }

    private Long currentUserId(Authentication authentication) {
        return ((User) authentication.getPrincipal()).getId();
    }
}
