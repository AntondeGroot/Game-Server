package ADG.services;

import ADG.generated.model.ProblemCodeDto;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/**
 * A request that breaks a rule players can run into. Its code tells the client which rule, so it
 * can explain it in the player's language; the English reason is for everyone else.
 */
final class Refusal extends ResponseStatusException {

  private static final String CODE = "code"; // Problem.code in gameroom_openapi.yaml

  Refusal(HttpStatus status, ProblemCodeDto code, String reason) {
    super(status, reason);
    getBody().setProperty(CODE, code.getValue());
  }

  static Refusal roomNotFound(String roomId) {
    return new Refusal(
        HttpStatus.NOT_FOUND, ProblemCodeDto.ROOM_NOT_FOUND, "There is no room " + roomId + ".");
  }
}
