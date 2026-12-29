package ADG.services;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie;

import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

/** A server can choose the language its new visitors start in. */
@SpringBootTest(
    webEnvironment = SpringBootTest.WebEnvironment.MOCK,
    properties = "gameroom.default-language=nl")
@AutoConfigureMockMvc
class DefaultLanguageTest {

  private static final int DAYS_400 = 400 * 24 * 60 * 60;

  @Autowired MockMvc mockMvc;

  @ParameterizedTest
  @ValueSource(strings = {"/", "/next/"})
  void aNewVisitorStartsInTheDefaultLanguage(String page) throws Exception {
    mockMvc.perform(get(page))
        .andExpect(cookie().value("language", "nl"))
        .andExpect(cookie().path("language", "/"))
        .andExpect(cookie().maxAge("language", DAYS_400));
  }

  @Test
  void aVisitorWhoAlreadyHasALanguageKeepsIt() throws Exception {
    mockMvc.perform(get("/").cookie(new Cookie("language", "fr")))
        .andExpect(cookie().doesNotExist("language"));
  }

  @Test
  void anUnknownDefaultLanguageStopsTheServerFromStarting() {
    assertThatThrownBy(() -> new DefaultLanguageFilter("dutch"))
        .hasMessageContaining("gameroom.default-language")
        .hasMessageContaining("dutch");
  }
}
