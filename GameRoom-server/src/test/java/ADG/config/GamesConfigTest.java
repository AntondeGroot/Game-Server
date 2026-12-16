package ADG.config;

import ADG.Lobby.GameDefinition;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.env.MockEnvironment;

import static org.junit.jupiter.api.Assertions.*;

class GamesConfigTest {

    private GamesConfig config;

    @BeforeEach
    void setUp() {
        config = new GamesConfig();
    }

    private GameDefinition buildGameDef(String id) {
        GameDefinition g = new GameDefinition();
        g.setId(id);
        g.setName("Game: " + id);
        g.setBaseUrl("http://localhost:" + (4200 + id.length()));
        g.setHealthUrl("http://localhost:" + (4200 + id.length()) + "/health");
        g.setMinPlayers(2);
        g.setMaxPlayers(8);
        return g;
    }

    // ── getAvailable ─────────────────────────────────────────────────────

    @Test
    void getAvailableReturnsEmptyListByDefault() {
        List<GameDefinition> games = config.getAvailable();
        assertNotNull(games);
        assertTrue(games.isEmpty());
    }

    @Test
    void getAvailableReturnsConfiguredGames() {
        List<GameDefinition> games = new ArrayList<>();
        games.add(buildGameDef("tock"));
        games.add(buildGameDef("qwixx"));
        config.setAvailable(games);

        List<GameDefinition> result = config.getAvailable();
        assertEquals(2, result.size());
    }

    // ── setAvailable ─────────────────────────────────────────────────────

    @Test
    void setAvailableUpdatesGames() {
        List<GameDefinition> games = new ArrayList<>();
        games.add(buildGameDef("game1"));
        config.setAvailable(games);

        assertEquals(1, config.getAvailable().size());
        assertEquals("game1", config.getAvailable().get(0).getId());
    }

    @Test
    void setAvailableReplacesExistingGames() {
        List<GameDefinition> games1 = new ArrayList<>();
        games1.add(buildGameDef("game1"));
        config.setAvailable(games1);

        List<GameDefinition> games2 = new ArrayList<>();
        games2.add(buildGameDef("game2"));
        games2.add(buildGameDef("game3"));
        config.setAvailable(games2);

        assertEquals(2, config.getAvailable().size());
        assertFalse(config.getAvailable().stream().anyMatch(g -> g.getId().equals("game1")));
    }

    // ── findById ─────────────────────────────────────────────────────────

    @Test
    void findByIdReturnsGameWhenFound() {
        List<GameDefinition> games = new ArrayList<>();
        games.add(buildGameDef("tock"));
        games.add(buildGameDef("qwixx"));
        config.setAvailable(games);

        Optional<GameDefinition> result = config.findById("tock");

        assertTrue(result.isPresent());
        assertEquals("tock", result.get().getId());
    }

    @Test
    void findByIdReturnsEmptyWhenNotFound() {
        List<GameDefinition> games = new ArrayList<>();
        games.add(buildGameDef("tock"));
        config.setAvailable(games);

        Optional<GameDefinition> result = config.findById("nonexistent");

        assertFalse(result.isPresent());
    }

    @Test
    void findByIdReturnsEmptyWhenListEmpty() {
        config.setAvailable(new ArrayList<>());

        Optional<GameDefinition> result = config.findById("anything");

        assertFalse(result.isPresent());
    }

    @Test
    void findByIdIsCaseSensitive() {
        List<GameDefinition> games = new ArrayList<>();
        games.add(buildGameDef("Tock"));
        config.setAvailable(games);

        Optional<GameDefinition> result = config.findById("tock");

        assertFalse(result.isPresent());
    }

    @Test
    void findByIdWithNullReturnsEmpty() {
        List<GameDefinition> games = new ArrayList<>();
        games.add(buildGameDef("tock"));
        config.setAvailable(games);

        Optional<GameDefinition> result = config.findById(null);

        assertFalse(result.isPresent());
    }

    @Test
    void findByIdReturnsFirsMatchWhenDuplicates() {
        List<GameDefinition> games = new ArrayList<>();
        GameDefinition g1 = buildGameDef("tock");
        GameDefinition g2 = buildGameDef("tock");
        g2.setName("Duplicate");
        games.add(g1);
        games.add(g2);
        config.setAvailable(games);

        Optional<GameDefinition> result = config.findById("tock");

        assertTrue(result.isPresent());
        assertEquals("Game: tock", result.get().getName());
    }

    @Test
    void findByIdReturnsCorrectGameProperties() {
        List<GameDefinition> games = new ArrayList<>();
        GameDefinition g = buildGameDef("testgame");
        g.setMinPlayers(4);
        g.setMaxPlayers(6);
        games.add(g);
        config.setAvailable(games);

        Optional<GameDefinition> result = config.findById("testgame");

        assertTrue(result.isPresent());
        assertEquals(4, result.get().getMinPlayers());
        assertEquals(6, result.get().getMaxPlayers());
    }

    @Test
    void availableGamesPreserveInsertionOrder() {
        List<GameDefinition> games = new ArrayList<>();
        games.add(buildGameDef("alpha"));
        games.add(buildGameDef("beta"));
        games.add(buildGameDef("gamma"));
        config.setAvailable(games);

        List<GameDefinition> result = config.getAvailable();
        assertEquals("alpha", result.get(0).getId());
        assertEquals("beta", result.get(1).getId());
        assertEquals("gamma", result.get(2).getId());
    }

    // ── drop-ins ─────────────────────────────────────────────────────────

    @Test
    void aDropInReplacesTheGamesYamlEntryWithItsIdInTheSamePlace(@TempDir Path dropInFolder) throws IOException {
        config.setAvailable(new ArrayList<>(List.of(buildGameDef("keezen"), buildGameDef("qwixx"))));
        Files.writeString(dropInFolder.resolve("keezen.yaml"), """
                id: keezen
                name: Tock
                baseUrl: http://localhost:8090/tock
                """);
        config.readDropInsFrom(new GameDropIns(dropInFolder, new MockEnvironment()));

        List<GameDefinition> games = config.all();

        assertEquals(List.of("keezen", "qwixx"), games.stream().map(GameDefinition::getId).toList());
        assertEquals("http://localhost:8090/tock", games.get(0).getBaseUrl());
        assertEquals("http://localhost:8090/tock", config.findById("keezen").orElseThrow().getBaseUrl());
    }
}
