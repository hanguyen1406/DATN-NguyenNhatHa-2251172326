# Truyen24h MVP function inventory — 2026-12-04

Source reviewed: local repository `D:\Code\DATN\truyen24h`, at the current
worktree snapshot on 2026-12-04. This inventory confirms code/API and screen
presence only; it is not a full browser-based acceptance test.

| Area | Present in source |
|---|---|
| Reader discovery | MangaController supports list, featured, latest, latest chapters, catalog filters/sorting, search, details, and published chapter lists. |
| Account/profile | AuthController provides register/login/logout. UserController provides profile, avatar, username/password updates, reading history, and reading progress. |
| Reader interaction | CommentController provides comment/reply/like operations; BookmarkController and user follow/read-list APIs cover bookmarks, follows, and history synchronization. |
| Chapter reader | ChapterController serves published chapter metadata and encrypted content after access/session checks; ReaderSecurityController exposes reader-session verification. |
| Author | AuthorController provides owned story and chapter create/update/delete, cover upload, and chapter preview. |
| Admin | AdminController and AdminCategoryController expose story/chapter, user role/status, category, comment moderation, audit-log, and anti-bot administration APIs. |
| Content protection/storage | Backend contains ContentProtectionService/MatrixCipherService and MinioStorageService; the frontend contains a secure reader and the `vm-engine` project. |
| Runtime configuration | README documents local H2/local file storage and Docker PostgreSQL/MinIO profiles. |

Important scope note: README identifies the current frontend as Next.js 14
(not the Vite option in the architecture proposal) and notes that MangaDex
screens/integrations remain in the repository. Presence in source does not
prove that every feature is complete, correctly permissioned, or accepted
end-to-end.

Relevant source history in the week-10 window includes `bc8ba91` (2026-12-03,
`feat: test`) and `bbe5537` (2026-12-04, `fix: update call api`). The baseline
repository commit is `9356396` (2026-09-30).
