package ADG.config;

import ADG.Lobby.GameDefinition;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.properties.bind.Bindable;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.bind.PropertySourcesPlaceholdersResolver;
import org.springframework.boot.context.properties.source.ConfigurationPropertyName;
import org.springframework.boot.context.properties.source.ConfigurationPropertySources;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.core.env.Environment;
import org.springframework.core.env.PropertySource;
import org.springframework.core.io.FileSystemResource;
import org.springframework.stereotype.Component;

/**
 * The games that installed themselves: one {@code <id>.yaml} per game in the drop-in folder
 * (/opt/gameroom/games.d on the Pi), written by that game's own deploy. A file holds the fields of
 * one games.yaml entry, so adding, moving or renaming a game needs no change to the game room and
 * no restart: the folder is read again whenever a file in it changed.
 */
@Component
public class GameDropIns {

    private static final Logger logger = LoggerFactory.getLogger(GameDropIns.class);
    private static final String SUFFIX = ".yaml";

    private final Path folder;
    private final Environment environment;

    /** What the folder looked like when it was last read, and the games read from it then. */
    private List<String> lastFingerprint = List.of();
    private List<GameDefinition> lastGames = List.of();

    public GameDropIns(@Value("${games.drop-in-dir:/opt/gameroom/games.d}") Path folder,
                       Environment environment) {
        this.folder = folder;
        this.environment = environment;
    }

    /** The games in the folder, by file name; none when the folder doesn't exist. */
    public synchronized List<GameDefinition> games() {
        List<Path> files = yamlFiles();
        List<String> fingerprint = fingerprint(files);
        if (!fingerprint.equals(lastFingerprint)) {
            lastGames = read(files);
            lastFingerprint = fingerprint;
        }
        return lastGames;
    }

    private List<Path> yamlFiles() {
        if (!Files.isDirectory(folder)) {
            return List.of();
        }
        try (Stream<Path> entries = Files.list(folder)) {
            return entries.filter(file -> file.getFileName().toString().endsWith(SUFFIX))
                    .filter(Files::isRegularFile)
                    .sorted()
                    .toList();
        } catch (IOException e) {
            logger.warn("Could not list the game drop-ins in {}: {}", folder, e.getMessage());
            return List.of();
        }
    }

    /** Name, size and time of each file: a deploy that rewrites one changes at least its time. */
    private static List<String> fingerprint(List<Path> files) {
        List<String> fingerprint = new ArrayList<>();
        for (Path file : files) {
            try {
                fingerprint.add(file + "|" + Files.size(file) + "|" + Files.getLastModifiedTime(file));
            } catch (IOException e) {
                fingerprint.add(file + "|unreadable");
            }
        }
        return fingerprint;
    }

    private List<GameDefinition> read(List<Path> files) {
        List<GameDefinition> games = new ArrayList<>();
        for (Path file : files) {
            try {
                GameDefinition game = bind(file);
                if (isComplete(game)) {
                    games.add(game);
                } else {
                    logger.warn("Skipping game drop-in {}: it needs at least an id and a baseUrl", file);
                }
            } catch (Exception e) {
                logger.warn("Skipping game drop-in {}: {}", file, e.getMessage());
            }
        }
        return games;
    }

    /** Bound the way games.yaml is: relaxed names, and ${...} placeholders from the app's config. */
    private GameDefinition bind(Path file) throws IOException {
        List<PropertySource<?>> sources =
                new YamlPropertySourceLoader().load(file.toString(), new FileSystemResource(file));
        Binder binder = new Binder(ConfigurationPropertySources.from(sources),
                new PropertySourcesPlaceholdersResolver(environment));
        return binder.bind(ConfigurationPropertyName.EMPTY, Bindable.of(GameDefinition.class))
                .orElse(null);
    }

    private static boolean isComplete(GameDefinition game) {
        return game != null && hasText(game.getId()) && hasText(game.getBaseUrl());
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }
}
