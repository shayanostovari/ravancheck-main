export function applyRouteSecurityHeaders(headers: Headers, pathname: string): Headers {
  const privateRoute = /^\/(dashboard|clinic)(\/|$)/.test(pathname);
  const tokenRoute = /^\/assessment\/[^/]+\/?$/.test(pathname);
  const sensitiveRoute =
    privateRoute ||
    tokenRoute ||
    /^\/(login|register|forgot-password|reset-password)(\/|$)/.test(pathname);

  if (sensitiveRoute) {
    headers.set("Cache-Control", "private, no-store");
    headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    headers.set("Referrer-Policy", "no-referrer");
  }
  return headers;
}
