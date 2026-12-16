package ADG.config;

import ADG.Lobby.GameDefinition;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/**
 * The games the game room knows: those in games.yaml, and those that installed themselves in the
 * drop-in folder ({@link GameDropIns}). A drop-in replaces the games.yaml entry with its id, so a
 * game can move from one to the other without being listed twice.
 */
@Component
@ConfigurationProperties(prefix = "games")
public class GamesConfig {

    /** The games.yaml entries, as Spring binds them. */
    private List<GameDefinition> available = new ArrayList<>();

    /** Null when nothing is wired in, as in a plain unit test: then only games.yaml counts. */
    private GameDropIns dropIns;

    public List<GameDefinition> getAvailable() { return available; }
    public void setAvailable(List<GameDefinition> available) { this.available = available; }

    // Not a setter: the binder would take a "dropIns" property for configuration.
    @Autowired(required = false)
    void readDropInsFrom(GameDropIns dropIns) { this.dropIns = dropIns; }

    /**
     * Every game, games.yaml's first in their order, then the other drop-ins by file name. Of two
     * entries with the same id in one source, the first counts.
     */
    public List<GameDefinition> all() {
        Map<String, GameDefinition> dropInsById = new LinkedHashMap<>();
        if (dropIns != null) {
            dropIns.games().forEach(game -> dropInsById.putIfAbsent(game.getId(), game));
        }
        Map<String, GameDefinition> byId = new LinkedHashMap<>();
        available.forEach(game -> byId.putIfAbsent(game.getId(), dropInsById.getOrDefault(game.getId(), game)));
        dropInsById.forEach(byId::putIfAbsent);
        return new ArrayList<>(byId.values());
    }

    public Optional<GameDefinition> findById(String id) {
        return all().stream().filter(g -> g.getId().equals(id)).findFirst();
    }
}
