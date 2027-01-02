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
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class LobbySseControllerTest {

    @LocalServerPort
    private int port;

    @Autowired
    private RoomStore roomStore;

    @Autowired
    private LobbySseRegistry lobbySseRegistry;

    @BeforeEach
    void clearRooms() {
        roomStore.rooms.clear();
    }

    // ── endpoint contract ────────────────────────────────────────────────────

    @Test
    void setsXAccelBufferingNoHeader() throws Exception {
        HttpURLConnection conn = openSse("/lobby/stream");
        assertThat(conn.getResponseCode()).isEqualTo(200);
        assertThat(conn.getHeaderField("X-Accel-Buffering")).isEqualTo("no");
        conn.disconnect();
    }

    @Test
    void contentTypeIsTextEventStream() throws Exception {
        HttpURLConnection conn = openSse("/lobby/stream");
        assertThat(conn.getResponseCode()).isEqualTo(200);
        assertThat(conn.getHeaderField("Content-Type")).contains("text/event-stream");
        conn.disconnect();
    }

    // ── initial event ────────────────────────────────────────────────────────

    @Test
    void sendsEmptyArrayWhenNoRooms() throws Exception {
        HttpURLConnection conn = openSse("/lobby/stream");
        String dataLine = firstDataLine(conn);
        assertThat(dataLine).startsWith("data:");
        assertThat(dataLine).contains("[]");
        conn.disconnect();
    }

    @Test
    void sendsWaitingRoomsInInitialEvent() throws Exception {
        roomStore.rooms.add(buildRoom("Visible Room", GameStatus.WAITING));
        HttpURLConnection conn = openSse("/lobby/stream");
        String dataLine = firstDataLine(conn);
        assertThat(dataLine).contains("Visible Room");
        conn.disconnect();
    }

    @Test
    void filtersPendingRoomsFromInitialEvent() throws Exception {
        roomStore.rooms.add(buildRoom("Hidden Room", GameStatus.PENDING));
        HttpURLConnection conn = openSse("/lobby/stream");
        String dataLine = firstDataLine(conn);
        assertThat(dataLine).doesNotContain("Hidden Room");
        conn.disconnect();
    }

    // ── rooms event: what the API spec promises ──────────────────────────────

    @Test
    void initialRoomsEventCarriesSummariesWithoutThePassword() throws Exception {
        Room room = buildRoom("Kitchen", GameStatus.WAITING);
        room.setId("room-1");
        room.setMaxPlayers(4);
        room.addPlayer("creator-1");
        room.setRoomPassword("SECRET");
        roomStore.rooms.add(room);

        HttpURLConnection conn = openSse("/lobby/stream");
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream()))) {
            // Strict: an extra field, such as the password or the player ids, fails too.
            JSONAssert.assertEquals("""
                    [{"id": "room-1", "name": "Kitchen", "status": "WAITING", "playerCount": 1,
                      "maxPlayers": 4, "hasPassword": true, "gameId": "tock", "joined": false}]
                    """, nextRoomsEvent(reader), JSONCompareMode.STRICT);
        }
        conn.disconnect();
    }

    @Test
    void initialRoomsEventTellsWhichRoomIsYours() throws Exception {
        Room annsRoom = buildRoom("Kitchen", GameStatus.WAITING);
        annsRoom.addPlayer("ann");
        Room bobsRoom = buildRoom("Attic", GameStatus.WAITING);
        bobsRoom.addPlayer("bob");
        roomStore.rooms.addAll(List.of(annsRoom, bobsRoom));

        HttpURLConnection conn = openSse("/lobby/stream", "ann");
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream()))) {
            JSONAssert.assertEquals("""
                    [{"name": "Kitchen", "joined": true}, {"name": "Attic", "joined": false}]
                    """, nextRoomsEvent(reader), JSONCompareMode.LENIENT);
        }
        conn.disconnect();
    }

    // ── push update ──────────────────────────────────────────────────────────

    @Test
    void emitSendsUpdatesToSubscribers() throws Exception {
        HttpURLConnection conn = openSse("/lobby/stream");
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream()))) {
            nextRoomsEvent(reader); // the last of the two initial events
            reader.readLine(); // empty line

            Room newRoom = buildRoom("New Room", GameStatus.WAITING);
            lobbySseRegistry.emit(List.of(newRoom));

            String dataLine = reader.readLine();
            assertThat(dataLine).contains("New Room");
        }
        conn.disconnect();
    }

    @Test
    void emitSendsSummariesToSubscribers() throws Exception {
        HttpURLConnection conn = openSse("/lobby/stream");
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream()))) {
            assertThat(nextRoomsEvent(reader)).isEqualTo("[]");

            Room newRoom = buildRoom("New Room", GameStatus.WAITING);
            newRoom.setId("room-2");
            newRoom.setMaxPlayers(4);
            lobbySseRegistry.emit(List.of(newRoom));

            JSONAssert.assertEquals("""
                    [{"id": "room-2", "name": "New Room", "status": "WAITING", "playerCount": 0,
                      "maxPlayers": 4, "hasPassword": false, "gameId": "tock", "joined": false}]
                    """, nextRoomsEvent(reader), JSONCompareMode.STRICT);
        }
        conn.disconnect();
    }

    @Test
    void emitTellsEachSubscriberWhichRoomIsTheirs() throws Exception {
        HttpURLConnection ann = openSse("/lobby/stream", "ann");
        HttpURLConnection bob = openSse("/lobby/stream", "bob");
        try (BufferedReader annReader = new BufferedReader(new InputStreamReader(ann.getInputStream()));
                BufferedReader bobReader = new BufferedReader(new InputStreamReader(bob.getInputStream()))) {
            nextRoomsEvent(annReader);
            nextRoomsEvent(bobReader);

            Room annsRoom = buildRoom("Ann's room", GameStatus.WAITING);
            annsRoom.addPlayer("ann");
            lobbySseRegistry.emit(List.of(annsRoom));

            JSONAssert.assertEquals("[{\"joined\": true}]", nextRoomsEvent(annReader), JSONCompareMode.LENIENT);
            JSONAssert.assertEquals("[{\"joined\": false}]", nextRoomsEvent(bobReader), JSONCompareMode.LENIENT);
        }
        ann.disconnect();
        bob.disconnect();
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    /** Opens the stream as a visitor without a playerid cookie. */
    private HttpURLConnection openSse(String path) throws Exception {
        return openSse(path, null);
    }

    private HttpURLConnection openSse(String path, String playerId) throws Exception {
        URL url = new URL("http://localhost:" + port + path);
        HttpURLConnection conn = (HttpURLConnection) url.openConnection();
        conn.setRequestProperty("Accept", "text/event-stream");
        if (playerId != null) conn.setRequestProperty("Cookie", "playerid=" + playerId);
        conn.setConnectTimeout(5000);
        conn.setReadTimeout(5000);
        conn.connect();
        return conn;
    }

    private String firstDataLine(HttpURLConnection conn) throws Exception {
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream()))) {
            return reader.readLine();
        }
    }

    /** Skips to the next {@code rooms} event and returns its JSON. */
    private String nextRoomsEvent(BufferedReader reader) throws Exception {
        String line = reader.readLine();
        while (!"event:rooms".equals(line)) {
            assertThat(line).as("the stream ended without a rooms event").isNotNull();
            line = reader.readLine();
        }
        return reader.readLine().substring("data:".length());
    }

    private Room buildRoom(String name, GameStatus status) {
        Room r = new Room();
        r.setId(UUID.randomUUID().toString());
        r.setName(name);
        r.setCreatedByUserId("creator-1");
        r.setStatus(status);
        r.setGameId("tock");
        return r;
    }
}