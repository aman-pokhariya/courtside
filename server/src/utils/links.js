// Link checks used by the validators.
//
// Why not accept any URL? A link like "javascript:alert(1)" is a valid URL,
// and clicking it runs code. Only allowing http(s) links, or paths on this
// site like "/demos/moon.html", closes that hole.

export function isHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafeLink(value) {
  const isSitePath = value.startsWith('/') && !value.startsWith('//');
  return isSitePath || isHttpUrl(value);
}
