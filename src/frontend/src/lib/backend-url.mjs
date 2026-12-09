export function resolveBackendBaseUrl({
  isBrowser,
  publicUrl,
  internalUrl,
  serverUrl,
}) {
  const configuredUrl = isBrowser
    ? publicUrl
    : internalUrl || serverUrl || publicUrl || "http://localhost:8080";

  if (!configuredUrl) {
    throw new Error(
      "NEXT_PUBLIC_BACKEND_URL must be set for browser API requests",
    );
  }

  let url;
  try {
    url = new URL(configuredUrl);
  } catch {
    throw new Error("Backend URL must be an absolute HTTP(S) URL");
  }

  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error("Backend URL must be an HTTP(S) origin without a path");
  }

  return configuredUrl.replace(/\/+$/, "");
}

export function getBackendBaseUrl() {
  return resolveBackendBaseUrl({
    isBrowser: typeof window !== "undefined",
    publicUrl: process.env.NEXT_PUBLIC_BACKEND_URL,
    internalUrl: process.env.BACKEND_INTERNAL_URL,
    serverUrl: process.env.BACKEND_URL,
  });
}
