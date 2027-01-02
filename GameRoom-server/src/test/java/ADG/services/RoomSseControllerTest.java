package ADG.services;

import ADG.Lobby.GameStatus;
import ADG.Lobby.Room;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.skyscreamer.jsonassert.JSONAssert;
import org.skyscreamer.jsonassert.JSONCompareMode;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class RoomSseControllerTest {

    @LocalServerPort
    private int port;

    @Autowired
    private RoomStore roomStore;

    @Autowired
    private RoomSseRegistry sseRegistry;

    @BeforeEach
    void clearRooms() {
        roomStore.rooms.removeIf(r -> !"Test Room".equals(r.getName()));
    }

    // ── endpoint contract ────────────────────────────────────────────────────

    @Test
    void setsXAccelBufferingNoHeader() throws Exception {
        Room room = seedRoom("Alpha");
        HttpURLConnection conn = openSse("/rooms/" + room.getId() + "/stream");
        assertThat(conn.getResponseCode()).isEqualTo(200);
        assertThat(conn.getHeaderField("X-Accel-Buffering")).isEqualTo("no");
        conn.disconnect();
    }

    @Test
    void contentTypeIsTextEventStream() throws Exception {
        Room room = seedRoom("Beta");
        HttpURLConnection conn = openSse("/rooms/" + room.getId() + "/stream");
        assertThat(conn.getResponseCode()).isEqualTo(200);
        assertThat(conn.getHeaderField("Content-Type")).contains("text/event-stream");
        conn.disconnect();
    }

    @Test
    void returns404ForUnknownRoom() throws Exception {
        HttpURLConnection conn = openSse("/rooms/does-not-exist/stream");
        assertThat(conn.getResponseCode()).isEqualTo(404);
        conn.disconnect();
    }

    // ── initial event ────────────────────────────────────────────────────────

    @Test
    void sendsInitialRoomStateOnSubscribe() throws Exception {
        Room room = seedRoom("Gamma");
        HttpURLConnection conn = openSse("/rooms/" + room.getId() + "/stream");
        assertThat(conn.getResponseCode()).isEqualTo(200);

        try (BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream()))) {
            String dataLine = reader.readLine();
            assertThat(dataLine).startsWith("data:");
            assertThat(dataLine).contains("Gamma");
        }
        conn.disconnect();
    }

    // ── push update ──────────────────────────────────────────────────────────

    @Test
    void emitSendsUpdatesToSubscribers() throws Exception {
        Room room = seedRoom("Delta");
        HttpURLConnection conn = openSse("/rooms/" + room.getId() + "/stream");

        try (BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream()))) {
            nextRoomEvent(reader); // the last of the two initial events
            reader.readLine(); // empty line

            room.addPlayer("player-1");
            room.addPlayerName("player-1", "Alice");
            sseRegistry.emit(room.getId(), room);

            String dataLine = reader.readLine();
            assertThat(dataLine).contains("Alice");
        }
        conn.disconnect();
    }

    // ── presence ─────────────────────────────────────────────────────────────

    @Test
    void reportsPlayersWithTheRoomPageOpen() throws Exception {
        Room room = seedRoom("Epsilon");
        HttpURLConnection conn = openSse("/rooms/" + room.getId() + "/stream", "playerid=player-1");

        try (BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream()))) {
            String dataLine = reader.readLine();
            assertThat(dataLine).contains("\"presentPlayerIds\":[\"player-1\"]");
            // Room fields sit at the top level, next to presentPlayerIds.
            assertThat(dataLine).contains("\"name\":\"Epsilon\"").doesNotContain("\"room\":");
        }
        conn.disconnect();
    }

    // ── room event: what the API spec promises ───────────────────────────────

    @Test
    void roomEventCarriesTheRoomWithoutThePasswordForAGuest() throws Exception {
        Room room = protectedRoom("Zeta");

        // Strict: an extra field, such as the password, fails too.
        JSONAssert.assertEquals("""
                {"room": {"id": "%s", "name": "Zeta", "hostId": "creator-1", "status": "WAITING",
                          "players": [{"id": "creator-1", "name": "Ann", "profileId": "7"}],
                          "gameId": "tock", "minPlayers": 2, "maxPlayers": 4,
                          "uniqueProfilePics": true, "gameOptions": {}, "hasPassword": true,
                          "embeddedSettings": false,
                          "settings": {"anyPlayerCanSelectGame": false, "anyPlayerCanSetOptions": false}},
                 "presentPlayerIds": ["guest"]}
                """.formatted(room.getId()), firstRoomEvent(room, "guest"), JSONCompareMode.STRICT);
    }

    @Test
    void roomEventTellsTheHostThePassword() throws Exception {
        Room room = protectedRoom("Eta");

        JSONAssert.assertEquals("""
                {"room": {"password": "SECRET"}}
                """, firstRoomEvent(room, "creator-1"), JSONCompareMode.LENIENT);
    }

    /** The spec has no word for such a room; its GWT host follows the unnamed events. */
    @Test
    void aRoomItsGwtHostIsStillSettingUpHasNoRoomEvent() throws Exception {
        Room room = seedRoom("Theta");
        room.setStatus(GameStatus.PENDING);
        HttpURLConnection conn = openSse("/rooms/" + room.getId() + "/stream", "playerid=creator-1");

        try (BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream()))) {
            assertThat(reader.readLine()).startsWith("data:");
            reader.readLine(); // empty line
            sseRegistry.emit(room.getId(), room);
            assertThat(reader.readLine()).startsWith("data:"); // still connected, and nothing in between
        }
        conn.disconnect();
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    private HttpURLConnection openSse(String path) throws Exception {
        return openSse(path, null);
    }

    private HttpURLConnection openSse(String path, String cookie) throws Exception {
        URL url = new URL("http://localhost:" + port + path);
        HttpURLConnection conn = (HttpURLConnection) url.openConnection();
        conn.setRequestProperty("Accept", "text/event-stream");
        if (cookie != null) conn.setRequestProperty("Cookie", cookie);
        conn.setConnectTimeout(5000);
        conn.setReadTimeout(5000);
        conn.connect();
        return conn;
    }

    /** The data of the first {@code room} event this player gets. */
    private String firstRoomEvent(Room room, String playerId) throws Exception {
        HttpURLConnection conn = openSse("/rooms/" + room.getId() + "/stream", "playerid=" + playerId);
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream()))) {
            return nextRoomEvent(reader);
        } finally {
            conn.disconnect();
        }
    }

    /** The data of the next {@code room} event; skips the unnamed ones meant for GWT. */
    private String nextRoomEvent(BufferedReader reader) throws Exception {
        String line = reader.readLine();
        while (!"event:room".equals(line)) {
            assertThat(line).as("the stream ended without a room event").isNotNull();
            line = reader.readLine();
        }
        return reader.readLine().substring("data:".length());
    }

    /** A room with a password, whose host Ann has picture 7. */
    private Room protectedRoom(String name) {
        Room room = seedRoom(name);
        room.setMinPlayers(2);
        room.setMaxPlayers(4);
        room.setRoomPassword("SECRET");
        room.addPlayer("creator-1");
        room.addPlayerName("creator-1", "Ann");
        room.addPlayerProfile("creator-1", "7");
        return room;
    }

    private Room seedRoom(String name) {
        Room r = new Room();
        r.setId(UUID.randomUUID().toString());
        r.setName(name);
        r.setCreatedByUserId("creator-1");
        r.setStatus(GameStatus.WAITING);
        r.setGameId("tock");
        roomStore.rooms.add(r);
        return r;
    }
}