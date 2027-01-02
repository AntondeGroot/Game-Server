package ADG.services;

import ADG.Lobby.GameStatus;
import ADG.Lobby.Room;
import jakarta.servlet.http.Cookie;
import java.util.Base64;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Checks the rooms endpoints against gameroom_openapi.yaml: status codes and body shapes. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@AutoConfigureMockMvc
class RoomsControllerTest {

    @Autowired MockMvc mockMvc;
    @Autowired RoomStore roomStore;

    @BeforeEach
    void clearRooms() {
        roomStore.rooms.clear();
    }

    @Test
    void createRoomNeedsOnlyARoomNameAndShowsItInTheLobbyWithTheCallerAsHost() throws Exception {
        mockMvc.perform(post("/rooms")
                        .cookie(new Cookie("playerid", "host-1"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name": "Dragon's Den"}"""))
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", matchesPattern("/rooms/[0-9a-f-]{36}")))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.name", is("Dragon's Den")))
                .andExpect(jsonPath("$.hostId", is("host-1")))
                .andExpect(jsonPath("$.status", is("WAITING")))
                .andExpect(jsonPath("$.players", hasSize(1)))
                .andExpect(jsonPath("$.players[0].id", is("host-1")))
                .andExpect(jsonPath("$.players[0].name").doesNotExist())
                .andExpect(jsonPath("$.players[0].profileId").doesNotExist())
                .andExpect(jsonPath("$.hasPassword", is(false)));

        mockMvc.perform(get("/rooms"))
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].name", is("Dragon's Den")))
                .andExpect(jsonPath("$[0].playerCount", is(1)));
    }

    @Test
    void theCreatorStaysHostWhenSomeoneElseJoinsAndChoosesANameFirst() throws Exception {
        createRoom("host-1", "Dragon's Den").andExpect(status().isCreated());
        String roomId = roomStore.rooms.get(0).getId();

        chooseNameAndPicture(roomId, "guest-1", "Bob", "5")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hostId", is("host-1")));

        chooseNameAndPicture(roomId, "host-1", "Ann", "3")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hostId", is("host-1")))
                .andExpect(jsonPath("$.players[*].name", contains("Ann", "Bob")));
    }

    @Test
    void creatingAnotherRoomDeletesTheEmptyRoomTheHostLeavesBehind() throws Exception {
        createRoom("host-1", "Dragon's Den").andExpect(status().isCreated());

        createRoom("host-1", "Goblin Cave").andExpect(status().isCreated());

        mockMvc.perform(get("/rooms"))
                .andExpect(jsonPath("$[*].name", contains("Goblin Cave")));
    }

    @Test
    void theHostKeepsTheirRoomWhenTheNameOfANewOneIsTaken() throws Exception {
        createRoom("host-1", "Dragon's Den").andExpect(status().isCreated());
        createRoom("host-2", "Goblin Cave").andExpect(status().isCreated());

        createRoom("host-1", "Goblin Cave").andExpect(status().isConflict());

        mockMvc.perform(get("/rooms"))
                .andExpect(jsonPath("$[*].name", contains("Dragon's Den", "Goblin Cave")));
    }

    @Test
    void createRoomRejectsANameThatIsTakenIgnoringCase() throws Exception {
        createRoom("host-1", "Dragon's Den").andExpect(status().isCreated());

        createRoom("host-2", "DRAGON'S DEN")
                .andExpect(status().isConflict())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status", is(409)))
                .andExpect(jsonPath("$.detail", not(emptyOrNullString())))
                .andExpect(jsonPath("$.code", is("ROOM_NAME_TAKEN")));

        mockMvc.perform(get("/rooms"))
                .andExpect(jsonPath("$", hasSize(1)));
    }

    @Test
    void createRoomRejectsANameShorterThanThreeCharactersAfterTrimming() throws Exception {
        // Five characters, so it passes the spec's minLength: 3 and reaches the server's own check.
        createRoom("host-1", " ab  ")
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.detail", containsString("at least 3 characters")))
                .andExpect(jsonPath("$.code", is("ROOM_NAME_TOO_SHORT")));

        mockMvc.perform(get("/rooms"))
                .andExpect(jsonPath("$", empty()));
    }

    @Test
    void createRoomWithoutPlayerCookieIsABadRequest() throws Exception {
        mockMvc.perform(post("/rooms")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name": "Dragon's Den"}"""))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.detail", containsString("playerid")));

        mockMvc.perform(get("/rooms"))
                .andExpect(jsonPath("$", empty()));
    }

    @Test
    void getRoomShowsThePasswordToTheHostOnly() throws Exception {
        createRoom("host-1", "Dragon's Den").andExpect(status().isCreated());
        // The password endpoints are not built yet, so set it on the stored room.
        Room room = roomStore.rooms.get(0);
        room.setRoomPassword("CAD47");

        mockMvc.perform(get("/rooms/" + room.getId()).cookie(new Cookie("playerid", "host-1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hasPassword", is(true)))
                .andExpect(jsonPath("$.password", is("CAD47")));

        mockMvc.perform(get("/rooms/" + room.getId()).cookie(new Cookie("playerid", "guest-1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hasPassword", is(true)))
                .andExpect(jsonPath("$.password").doesNotExist());
    }

    @Test
    void getRoomLeavesOutAPendingGwtRoom() throws Exception {
        addPendingGwtRoom("pending-1", "host-1");

        mockMvc.perform(get("/rooms/pending-1").cookie(new Cookie("playerid", "host-1")))
                .andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
    }

    @Test
    void getRoomsListsLobbyRoomsWithoutPendingOnes() throws Exception {
        createRoom("host-1", "Dragon's Den").andExpect(status().isCreated());
        addPendingGwtRoom("pending-1", "host-2");

        mockMvc.perform(get("/rooms"))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].name", is("Dragon's Den")))
                .andExpect(jsonPath("$[0].status", is("WAITING")))
                .andExpect(jsonPath("$[0].playerCount", is(1)))
                .andExpect(jsonPath("$[0].maxPlayers", greaterThanOrEqualTo(1)))
                .andExpect(jsonPath("$[0].hasPassword", is(false)));
    }

    @Test
    void roomListTellsWhichRoomIsYours() throws Exception {
        createRoom("ann", "Kitchen").andExpect(status().isCreated());
        createRoom("bob", "Attic").andExpect(status().isCreated());

        mockMvc.perform(get("/rooms").cookie(new Cookie("playerid", "ann")))
                .andExpect(jsonPath("$[?(@.name == 'Kitchen')].joined", contains(true)))
                .andExpect(jsonPath("$[?(@.name == 'Attic')].joined", contains(false)));

        mockMvc.perform(get("/rooms")) // a visitor without a cookie
                .andExpect(jsonPath("$[*].joined", contains(false, false)));
    }

    @Test
    void getRoomLeavesOutUnsetOptionalFields() throws Exception {
        // No gameId: no game is chosen, so there is no base URL or session either.
        createRoom("host-1", "Dragon's Den").andExpect(status().isCreated());
        String roomId = roomStore.rooms.get(0).getId();

        mockMvc.perform(get("/rooms/" + roomId).cookie(new Cookie("playerid", "host-1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.gameId").doesNotExist())
                .andExpect(jsonPath("$.gameBaseUrl").doesNotExist())
                .andExpect(jsonPath("$.gameSessionId").doesNotExist())
                .andExpect(jsonPath("$.password").doesNotExist())
                .andExpect(content().string(not(containsString("null"))));
    }

    @Test
    void deleteRoomByAnotherPlayerIsForbiddenAndKeepsTheRoom() throws Exception {
        createRoom("host-1", "Dragon's Den").andExpect(status().isCreated());
        String roomId = roomStore.rooms.get(0).getId();

        mockMvc.perform(delete("/rooms/" + roomId).cookie(new Cookie("playerid", "guest-1")))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        mockMvc.perform(get("/rooms/" + roomId))
                .andExpect(status().isOk());
    }

    @Test
    void deleteRoomByTheHostRemovesIt() throws Exception {
        createRoom("host-1", "Dragon's Den").andExpect(status().isCreated());
        String roomId = roomStore.rooms.get(0).getId();

        mockMvc.perform(delete("/rooms/" + roomId).cookie(new Cookie("playerid", "host-1")))
                .andExpect(status().isNoContent())
                .andExpect(content().string(""));

        mockMvc.perform(get("/rooms/" + roomId))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/rooms"))
                .andExpect(jsonPath("$", empty()));
    }

    @Test
    void deleteRoomByALoggedInAdminRemovesARoomTheyDoNotHost() throws Exception {
        createRoom("host-1", "Dragon's Den").andExpect(status().isCreated());
        String roomId = roomStore.rooms.get(0).getId();
        // admin:test matches the BCrypt hash in test/resources/application.yaml.
        String adminAuth = "Basic " + Base64.getEncoder().encodeToString("admin:test".getBytes());

        mockMvc.perform(delete("/rooms/" + roomId)
                        .cookie(new Cookie("playerid", "admin-player"))
                        .header("Authorization", adminAuth))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/rooms/" + roomId))
                .andExpect(status().isNotFound());
    }

    @Test
    void deleteUnknownRoomIsNotFound() throws Exception {
        mockMvc.perform(delete("/rooms/no-such-room").cookie(new Cookie("playerid", "host-1")))
                .andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.detail", containsString("no-such-room")));
    }

    /** How a GWT host's room looks between RPC createRoom and publishRoom. */
    private void addPendingGwtRoom(String roomId, String hostId) {
        Room pending = new Room();
        pending.setId(roomId);
        pending.setName("Not Yet Published");
        pending.setCreatedByUserId(hostId);
        pending.setStatus(GameStatus.PENDING);
        roomStore.rooms.add(pending);
    }

    private ResultActions chooseNameAndPicture(String roomId, String playerId, String name, String profileId)
            throws Exception {
        return mockMvc.perform(put("/rooms/" + roomId + "/players/" + playerId)
                .cookie(new Cookie("playerid", playerId))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"name": "%s", "profileId": "%s"}""".formatted(name, profileId)));
    }

    private ResultActions createRoom(String playerId, String name) throws Exception {
        return mockMvc.perform(post("/rooms")
                .cookie(new Cookie("playerid", playerId))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"name": "%s"}""".formatted(name)));
    }
}
