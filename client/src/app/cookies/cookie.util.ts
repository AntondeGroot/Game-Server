const COOKIE_SECONDS = 400 * 24 * 60 * 60; // as long as browsers allow

/** The cookie's value, or undefined when it is missing or broken. GWT encodes values too. */
export function readCookie(name: string): string | undefined {
  const cookie = document.cookie.split('; ').find((entry) => entry.startsWith(`${name}=`));
  return cookie && decode(cookie.slice(name.length + 1));
}

function decode(value: string): string | undefined {
  try {
    return decodeURIComponent(value);
  } catch {
    return undefined; // not valid encoding, such as a lone %
  }
}

/** Saves a cookie for the whole site, so GWT, the server and the games see it too. */
export function saveCookie(name: string, value: string): void {
  const secure = location.protocol === 'https:' ? '; secure' : '';
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${COOKIE_SECONDS}${secure}`;
}
