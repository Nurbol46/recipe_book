export function mediaUrlPath(url) {
  return url ? new URL(url, window.location.origin).pathname : null;
}
