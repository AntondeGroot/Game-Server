package ADG.services;

import ADG.Lobby.Room;
import ADG.generated.model.RoomSummaryDto;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

@Component
public class LobbySseRegistry {

    /** An open lobby and the player looking at it, or null for a visitor without a player id. */
    record Subscriber(SseEmitter emitter, String playerId) {}

    private final CopyOnWriteArrayList<Subscriber> subscribers = new CopyOnWriteArrayList<>();

    Subscriber subscribe(String playerId) {
        SseEmitter emitter = new SseEmitter(Long.MAX_VALUE);
        Subscriber subscriber = new Subscriber(emitter, playerId);
        subscribers.add(subscriber);
        emitter.onCompletion(() -> subscribers.remove(subscriber));
        emitter.onTimeout(() -> subscribers.remove(subscriber));
        emitter.onError(e -> subscribers.remove(subscriber));
        return subscriber;
    }

    public void emit(List<Room> rooms) {
        List<Subscriber> dead = new ArrayList<>();
        for (Subscriber subscriber : subscribers) {
            try {
                send(subscriber, rooms);
            } catch (Exception e) {
                dead.add(subscriber);
            }
        }
        subscribers.removeAll(dead);
    }

    /**
     * Sends the lobby twice: the unnamed event holds the full rooms GWT reads, the {@code rooms}
     * event holds the summaries the API spec describes, as this subscriber sees them. The unnamed
     * one goes when GWT does.
     */
    void send(Subscriber subscriber, List<Room> rooms) throws IOException {
        List<RoomSummaryDto> summaries = rooms.stream()
                .map(room -> RoomDtos.summary(room, subscriber.playerId()))
                .toList();
        SseEmitter emitter = subscriber.emitter();
        emitter.send(SseEmitter.event().data(rooms, MediaType.APPLICATION_JSON));
        emitter.send(SseEmitter.event().name("rooms").data(summaries, MediaType.APPLICATION_JSON));
    }

    @Scheduled(fixedDelay = 30_000)
    public void heartbeat() {
        List<Subscriber> dead = new ArrayList<>();
        for (Subscriber subscriber : subscribers) {
            try {
                subscriber.emitter().send(SseEmitter.event().comment("ping"));
            } catch (Exception e) {
                dead.add(subscriber);
            }
        }
        subscribers.removeAll(dead);
    }
}