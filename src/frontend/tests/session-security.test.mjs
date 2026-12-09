import test from "node:test";
import assert from "node:assert/strict";

import {
  isCredentialEndpoint,
  shouldClearAccessToken,
} from "../src/lib/auth-session.mjs";
import {
  getHistoryScope,
  getHistoryStorageKey,
  LEGACY_HISTORY_STORAGE_KEY,
} from "../src/lib/reading-history-storage.mjs";

test("current token is cleared only for a matching unauthorized request", () => {
  assert.equal(
    shouldClearAccessToken(401, "/api/user", "Bearer current", "current"),
    true,
  );
  assert.equal(
    shouldClearAccessToken(401, "/api/user", "Bearer stale", "current"),
    false,
  );
  assert.equal(
    shouldClearAccessToken(401, "/api/user", undefined, "current"),
    false,
  );
  assert.equal(
    shouldClearAccessToken(403, "/api/user", "Bearer current", "current"),
    false,
  );
});

test("credential failures never clear an established session", () => {
  for (const url of [
    "/api/auth/login",
    "http://127.0.0.1:8080/api/auth/login?next=/reader",
    "/auth/register/",
  ]) {
    assert.equal(isCredentialEndpoint(url), true);
    assert.equal(
      shouldClearAccessToken(401, url, "Bearer current", "current"),
      false,
    );
  }
});

test("reading history storage is isolated by account and guest scope", () => {
  assert.equal(getHistoryScope(), "guest");
  assert.equal(getHistoryStorageKey(), "truyendex-history:guest");
  assert.equal(getHistoryStorageKey(7), "truyendex-history:user:7");
  assert.equal(getHistoryStorageKey(8), "truyendex-history:user:8");
  assert.notEqual(getHistoryStorageKey(7), getHistoryStorageKey(8));
  assert.notEqual(getHistoryStorageKey(), LEGACY_HISTORY_STORAGE_KEY);
  assert.equal(getHistoryStorageKey(7), getHistoryStorageKey(7));
});
