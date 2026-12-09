import test from "node:test";
import assert from "node:assert/strict";

import { resolveBackendBaseUrl } from "../src/lib/backend-url.mjs";

test("browser requests use the public backend origin directly", () => {
  assert.equal(
    resolveBackendBaseUrl({
      isBrowser: true,
      publicUrl: "http://localhost:8080/",
      internalUrl: "http://backend:8080",
    }),
    "http://localhost:8080",
  );
});

test("server requests prefer the container-internal backend origin", () => {
  assert.equal(
    resolveBackendBaseUrl({
      isBrowser: false,
      publicUrl: "http://localhost:8080",
      internalUrl: "http://backend:8080/",
    }),
    "http://backend:8080",
  );
});

test("browser requests require an absolute HTTP backend URL", () => {
  assert.throws(
    () => resolveBackendBaseUrl({ isBrowser: true }),
    /NEXT_PUBLIC_BACKEND_URL/,
  );
  assert.throws(
    () =>
      resolveBackendBaseUrl({
        isBrowser: true,
        publicUrl: "/api",
      }),
    /absolute HTTP\(S\) URL/,
  );
  assert.throws(
    () =>
      resolveBackendBaseUrl({
        isBrowser: true,
        publicUrl: "https://api.example.com/prefix",
      }),
    /HTTP\(S\) origin/,
  );
});
