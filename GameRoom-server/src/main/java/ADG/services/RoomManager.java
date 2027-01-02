package ADG.services;

import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.FORBIDDEN;
import static org.springframework.http.HttpStatus.NOT_FOUND;

import ADG.Lobby.GameStatus;
import ADG.Lobby.Room;
import ADG.config.GamesConfig;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

/**
 * The room rules shared by the REST controllers and the GWT-RPC {@link RoomServiceImpl}, which
 * delegates here until the switch to Angular deletes it. A broken rule is thrown as a
 * {@link ResponseStatusException}: {@link ApiErrorHandler} turns it into a problem response, and
 * RoomServiceImpl into the RoomServiceException the GWT client shows.
 */
@Service
public class RoomManager {

    private static final int MIN_NAME_LENGTH = 3;

    @Autowired
    private GamesConfig gamesConfig;

    @Autowired
    private RoomStore roomStore;

    @Autowired
    private RoomSseRegistry sseRegistry;

    @Autowired
    private LobbySseRegistry lobbySseRegistry;

    /** The rooms in the lobby: all but those a GWT host is still setting up. */
    public synchronized List<Room> lobbyRooms() {
        return roomStore.rooms.stream()
                .filter(r -> r.getStatus() != GameStatus.PENDING)
                .toList();
    }

    public synchronized Optional<Room> findRoom(String roomId) {
        return roomStore.rooms.stream()
                .filter(r -> r.getId().equals(roomId))
                .findFirst();
    }

    /** The lobby room with this id; a room its GWT host is still setting up does not count. */
    public synchronized Room lobbyRoom(String roomId) {
        return findRoom(roomId)
                .filter(r -> r.getStatus() != GameStatus.PENDING)
                .orElseThrow(() -> roomNotFound(roomId));
    }

    /**
     * Opens a room with the caller as its host and first player, and shows it in the lobby. The
     * host chooses a name and picture afterwards, with {@link #joinRoom}.
     */
    public synchronized Room openRoom(String name, String gameId, String hostId) {
        // Not Room(name, creator): it gets its id from GWT JavaScript, which only runs in a browser.
        Room room = new Room();
        room.setId(UUID.randomUUID().toString());
        room.setName(name);
        room.setCreatedByUserId(hostId);
        room.setGameId(gameId);
        room.addPlayer(hostId);
        checkName(name);
        waitingRoomOf(hostId).ifPresent(other -> leaveRoom(other.getId(), hostId));
        addRoom(room, GameStatus.WAITING);
        if (room.getNrOfPlayers() >= room.getMaxPlayers()) {
            room.setStatus(GameStatus.FULL);
        }
        emitLobbyUpdate();
        return room;
    }

    /** A player as they appear in a room. */
    public record Seat(String playerId, String name, String profileId) {}

    /**
     * Seats the player in the lobby room, or changes their name or picture there. A newcomer
     * must pass {@link RoomEntryRules#checkCanEnter} and leaves any other room.
     */
    public synchronized Room joinRoom(String roomId, Seat seat, String password, boolean callerIsAdmin) {
        Room room = lobbyRoom(roomId);
        RoomEntryRules.checkPlayerName(seat.name());
        RoomEntryRules.checkPictureFree(room, seat.playerId(), seat.profileId());
        if (!room.getPlayerIds().contains(seat.playerId())) {
            RoomEntryRules.checkCanEnter(room, password, callerIsAdmin);
            waitingRoomOf(seat.playerId()).ifPresent(other -> leaveRoom(other.getId(), seat.playerId()));
            room.addPlayer(seat.playerId());
            if (room.getNrOfPlayers() >= room.getMaxPlayers()) {
                room.setStatus(GameStatus.FULL);
            }
        }
        room.addPlayerName(seat.playerId(), seat.name());
        room.addPlayerProfile(seat.playerId(), seat.profileId());
        emitRoomUpdate(roomId);
        emitLobbyUpdate();
        return room;
    }

    /** Whether a newcomer could join with this password; throws the reason when they can't. */
    public synchronized void checkCanEnter(String roomId, String password, boolean callerIsAdmin) {
        RoomEntryRules.checkCanEnter(lobbyRoom(roomId), password, callerIsAdmin);
    }

    /** The GWT flow: the room stays out of the lobby until its host joins and publishes it. */
    public synchronized Room addPendingRoom(Room room) {
        checkName(room.getName());
        String hostId = room.getCreatedByUserId();
        waitingRoomOf(hostId).ifPresent(other -> removePlayer(hostId, other.getId()));
        addRoom(room, GameStatus.PENDING);
        return room;
    }

    /** Deletes the room; only its host or an admin may. */
    public synchronized void deleteRoom(String roomId, String callerId, boolean callerIsAdmin) {
        if (callerIsAdmin) findRoom(roomId).orElseThrow(() -> roomNotFound(roomId));
        else hostedRoom(roomId, callerId);
        closeRoom(roomId);
    }

    /** Changes what the other players may do; only the host may. */
    public synchronized Room changeSettings(String roomId, String callerId,
            boolean anyPlayerCanSelectGame, boolean anyPlayerCanSetOptions) {
        Room room = hostedRoom(roomId, callerId);
        room.setAnyPlayerCanSelectGame(anyPlayerCanSelectGame);
        room.setAnyPlayerCanSetOptions(anyPlayerCanSetOptions);
        emitRoomUpdate(roomId);
        return room;
    }

    /**
     * Chooses the game the room will play and clears the previous game's options. The host may,
     * and so may anyone when the room's settings allow it.
     */
    public synchronized Room selectGame(String roomId, String callerId, String gameId) {
        Room room = findRoom(roomId).orElseThrow(() -> roomNotFound(roomId));
        if (!room.getCreatedByUserId().equals(callerId) && !room.isAnyPlayerCanSelectGame()) {
            throw new ResponseStatusException(FORBIDDEN, "Only the host can choose the game.");
        }
        room.setGameId(gameId);
        room.setGameOptions(new HashMap<>());
        gamesConfig.findById(gameId).ifPresent(game -> {
            room.setMinPlayers(game.getMinPlayers());
            room.setMaxPlayers(game.getMaxPlayers());
            room.setGameBaseUrl(game.getBaseUrl());
            room.setEmbeddedSettings(game.isEmbeddedSettings());
        });
        emitRoomUpdate(roomId);
        emitLobbyUpdate();
        return room;
    }

    /**
     * Replaces the options for the room's game. The host may, and so may anyone when the room's
     * settings allow it.
     */
    public synchronized Room setGameOptions(String roomId, String callerId, Map<String, String> options) {
        Room room = findRoom(roomId).orElseThrow(() -> roomNotFound(roomId));
        if (!room.getCreatedByUserId().equals(callerId) && !room.isAnyPlayerCanSetOptions()) {
            throw new ResponseStatusException(FORBIDDEN, "Only the host can change the game options.");
        }
        room.setGameOptions(new HashMap<>(options));
        emitRoomUpdate(roomId);
        emitLobbyUpdate();
        return room;
    }

    /** Protects the room with a password the server picks; only the host may. */
    public synchronized String protectWithGeneratedPassword(String roomId, String callerId) {
        return protect(hostedRoom(roomId, callerId), RoomPasswords.generate());
    }

    /** Protects the room with the host's own password, normalized as {@link RoomPasswords} says. */
    public synchronized String protectWithPassword(String roomId, String callerId, String password) {
        return protect(hostedRoom(roomId, callerId), RoomPasswords.normalize(password));
    }

    /** Lets anyone join again; only the host may. */
    public synchronized void removePassword(String roomId, String callerId) {
        protect(hostedRoom(roomId, callerId), null);
    }

    /**
     * Takes the player out of the room, unless it is playing. The next player becomes host when
     * the host leaves.
     */
    public synchronized void removePlayer(String playerId, String roomId) {
        for (Room room : roomStore.rooms) {
            if (room.getId().equals(roomId)) {
                if (room.getStatus() == GameStatus.PLAYING) return;
                room.removePlayer(playerId);
                if (room.getStatus() == GameStatus.FULL && room.getNrOfPlayers() < room.getMaxPlayers()) {
                    room.setStatus(GameStatus.WAITING);
                }
                if (playerId.equals(room.getCreatedByUserId()) && !room.getPlayerIds().isEmpty()) {
                    room.setCreatedByUserId(room.getPlayerIds().get(0));
                }
            }
        }
        emitRoomUpdate(roomId);
        emitLobbyUpdate();
    }

    /**
     * The player leaves the room, also while it is playing. When it is not playing, the next
     * player becomes host if the host leaves, and the last player to leave deletes the room.
     */
    public synchronized void leaveRoom(String roomId, String playerId) {
        Room room = findRoom(roomId).orElseThrow(() -> roomNotFound(roomId));
        // A room its GWT host is still setting up has no players yet; a stranger must not delete it.
        if (!room.getPlayerIds().contains(playerId)) return;
        if (room.getStatus() == GameStatus.PLAYING) {
            room.removePlayer(playerId);
            emitRoomUpdate(roomId);
        } else if (room.getNrOfPlayers() == 1) {
            closeRoom(roomId);
        } else {
            removePlayer(playerId, roomId);
        }
    }

    public void emitLobbyUpdate() {
        lobbySseRegistry.emit(lobbyRooms());
    }

    public void emitRoomUpdate(String roomId) {
        findRoom(roomId).ifPresent(r -> sseRegistry.emit(roomId, r));
    }

    private void closeRoom(String roomId) {
        roomStore.deleteRoom(roomId);
        sseRegistry.emitClosed(roomId);
        emitLobbyUpdate();
    }

    /** The room, when the caller is its host. */
    private Room hostedRoom(String roomId, String callerId) {
        Room room = findRoom(roomId).orElseThrow(() -> roomNotFound(roomId));
        if (!room.getCreatedByUserId().equals(callerId)) {
            throw new ResponseStatusException(FORBIDDEN, "Only the host can do this.");
        }
        return room;
    }

    /** Sets or, with null, removes the password; the lobby shows which rooms have one. */
    private String protect(Room room, String password) {
        room.setRoomPassword(password);
        emitRoomUpdate(room.getId());
        emitLobbyUpdate();
        return password;
    }

    private void addRoom(Room room, GameStatus status) {
        gamesConfig.findById(room.getGameId()).ifPresent(game -> {
            room.setMinPlayers(game.getMinPlayers());
            room.setMaxPlayers(game.getMaxPlayers());
            room.setGameBaseUrl(game.getBaseUrl());
        });
        room.setStatus(status);
        roomStore.rooms.add(room);
    }

    private void checkName(String name) {
        if (name.isBlank() || name.trim().length() < MIN_NAME_LENGTH) {
            throw new ResponseStatusException(BAD_REQUEST, "Room name must be at least 3 characters.");
        }
        boolean nameAlreadyExists = roomStore.rooms.stream()
                .anyMatch(r -> r.getName().equalsIgnoreCase(name.trim()));
        if (nameAlreadyExists) {
            throw new ResponseStatusException(CONFLICT, "A room with this name already exists.");
        }
    }

    /**
     * The room to leave when the player enters another: a player is in one room at a time, but a
     * game in progress keeps its players.
     */
    private Optional<Room> waitingRoomOf(String playerId) {
        return roomStore.rooms.stream()
                .filter(r -> r.getPlayerIds().contains(playerId) && r.getStatus() != GameStatus.PLAYING)
                .findFirst();
    }

    private static ResponseStatusException roomNotFound(String roomId) {
        return new ResponseStatusException(NOT_FOUND, "There is no room " + roomId + ".");
    }
}
