package ADG.config;

import static org.junit.jupiter.api.Assertions.assertEquals;

import ADG.Lobby.GameDefinition;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.env.MockEnvironment;

class GameDropInsTest {

    @TempDir
    Path folder;

    @Test
    void listsTheGameAGameInstalledInTheFolder() throws IOException {
        Files.writeString(folder.resolve("tock.yaml"), """
                id: tock
                name: Tock
                baseUrl: http://localhost:8090/tock
                healthUrl: http://localhost:80/tock/
                minPlayers: 1
                maxPlayers: 8
                """);

        List<GameDefinition> games = new GameDropIns(folder, new MockEnvironment()).games();

        assertEquals(1, games.size());
        GameDefinition tock = games.get(0);
        assertEquals("tock", tock.getId());
        assertEquals("http://localhost:8090/tock", tock.getBaseUrl());
        assertEquals(8, tock.getMaxPlayers());
    }

    @Test
    void picksUpARewrittenFileWithoutARestart() throws IOException {
        Path file = folder.resolve("tock.yaml");
        Files.writeString(file, "id: tock\nbaseUrl: http://localhost:8090/keezen\n");
        GameDropIns dropIns = new GameDropIns(folder, new MockEnvironment());
        dropIns.games();

        // The game's next deploy writes the file again, a moment later.
        Files.writeString(file, "id: tock\nbaseUrl: http://localhost:8090/tock\n");
        Files.setLastModifiedTime(file, FileTime.from(Instant.now().plusSeconds(1)));

        assertEquals("http://localhost:8090/tock", dropIns.games().get(0).getBaseUrl());
    }

    @Test
    void skipsAFileWithoutAnIdAndStillListsTheOtherGames() throws IOException {
        Files.writeString(folder.resolve("broken.yaml"), "name: Broken\nbaseUrl: http://localhost:8090/broken\n");
        Files.writeString(folder.resolve("tock.yaml"), "id: tock\nbaseUrl: http://localhost:8090/tock\n");

        List<GameDefinition> games = new GameDropIns(folder, new MockEnvironment()).games();

        assertEquals(List.of("tock"), games.stream().map(GameDefinition::getId).toList());
    }

    @Test
    void listsNoGamesWhenTheFolderDoesNotExist() {
        Path missing = folder.resolve("games.d");

        List<GameDefinition> games = new GameDropIns(missing, new MockEnvironment()).games();

        assertEquals(List.of(), games);
    }
}
