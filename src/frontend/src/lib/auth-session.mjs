/** @param {string} [url] @returns {boolean} */
export function isCredentialEndpoint(url) {
  if (!url) return false;

  const path = url.split(/[?#]/, 1)[0].replace(/\/+$/, "");
  return /\/(?:api\/)?auth\/(?:login|register)$/.test(path);
}

/**
 * @param {number | undefined} status
 * @param {string | undefined} url
 * @param {unknown} authorization
 * @param {string | null} currentToken
 * @returns {boolean}
 */
export function shouldClearAccessToken(
  status,
  url,
  authorization,
  currentToken,
) {
  if (status !== 401 || isCredentialEndpoint(url)) return false;

  const requestToken =
    typeof authorization === "string" && authorization.startsWith("Bearer ")
      ? authorization.slice("Bearer ".length)
      : null;

  return Boolean(requestToken && requestToken === currentToken);
}
