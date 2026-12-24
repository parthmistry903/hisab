/** What a browser may do with a page of Hisab: talk to its own address, and nothing else. The version without a server has the same rules, as a file. */
export const headers = ({ framed = false } = {}): Record<string, string> => ({
  'content-security-policy': `default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self'; img-src 'self' blob: data:; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'self'; ${
    framed ? "frame-src 'self'; frame-ancestors 'self'" : "frame-ancestors 'none'"
  }`,
  'strict-transport-security': 'max-age=31536000',
  'referrer-policy': 'same-origin',
  'x-content-type-options': 'nosniff',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
});
