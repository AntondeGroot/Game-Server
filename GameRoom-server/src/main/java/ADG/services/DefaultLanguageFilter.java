package ADG.services;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Set;
import java.util.TreeSet;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Gives a visitor without a language cookie this server's default language when a page opens. The
 * clients, the game names and the games all follow that cookie, so none of them needs the setting.
 */
@Component
public class DefaultLanguageFilter extends OncePerRequestFilter {

  /** The pages of the GWT client and of the Angular client. */
  private static final Set<String> PAGES =
      Set.of("/", "/index.html", "/next", "/next/", "/next/index.html");

  /** The languages the clients have texts for. */
  private static final Set<String> LANGUAGES = Set.of("de", "en", "fr", "it", "nb", "nl");

  private final String defaultLanguage;

  public DefaultLanguageFilter(
      @Value("${gameroom.default-language:" + ClientCookies.DEFAULT_LANGUAGE + "}")
          String defaultLanguage) {
    if (!LANGUAGES.contains(defaultLanguage)) {
      throw new IllegalArgumentException(
          "gameroom.default-language is '%s', but must be one of %s"
              .formatted(defaultLanguage, new TreeSet<>(LANGUAGES)));
    }
    this.defaultLanguage = defaultLanguage;
  }

  @Override
  protected boolean shouldNotFilter(HttpServletRequest request) {
    return !PAGES.contains(request.getRequestURI()) || ClientCookies.hasLanguage(request);
  }

  @Override
  protected void doFilterInternal(
      HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    response.addCookie(ClientCookies.longLived(ClientCookies.LANGUAGE, defaultLanguage, request));
    chain.doFilter(request, response);
  }
}
