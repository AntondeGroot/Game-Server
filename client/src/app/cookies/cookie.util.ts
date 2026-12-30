const COOKIE_SECONDS = 400 * 24 * 60 * 60; // as long as browsers allow

/** The cookie's value, or undefined when there is no such cookie. */
export function readCookie(name: string): string | undefined {
  const cookie = document.cookie.split('; ').find((entry) => entry.startsWith(`${name}=`));
  return cookie?.slice(name.length + 1);
}

/** Saves a cookie for the whole site, so GWT, the server and the games see it too. */
export function saveCookie(name: string, value: string): void {
  const secure = location.protocol === 'https:' ? '; secure' : '';
  document.cookie = `${name}=${value}; path=/; max-age=${COOKIE_SECONDS}${secure}`;
}
