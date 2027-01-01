package ADG.services;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * Serves the Angular client (../client) at /next/ until it replaces the GWT client. Its files are
 * static resources under public/next; Spring only serves a folder's index.html at "/", so this
 * forwards the folder itself, and the address of each page in client/src/app/app.routes.ts, so a
 * refresh or a link works. Other addresses stay a 404: a missing script must not get the page.
 */
@Controller
public class NextClientController {

  @GetMapping({"/next", "/next/", "/next/join/{roomId}"})
  public String page() {
    return "forward:/next/index.html";
  }
}
