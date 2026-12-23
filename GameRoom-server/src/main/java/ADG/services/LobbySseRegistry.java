package ADG.services;

import ADG.Lobby.Room;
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

    private final CopyOnWriteArrayList<SseEmitter> emitters = new CopyOnWriteArrayList<>();

    SseEmitter subscribe() {
        SseEmitter emitter = new SseEmitter(Long.MAX_VALUE);
        emitters.add(emitter);
        emitter.onCompletion(() -> emitters.remove(emitter));
        emitter.onTimeout(() -> emitters.remove(emitter));
        emitter.onError(e -> emitters.remove(emitter));
        return emitter;
    }

    public void emit(List<Room> rooms) {
        List<SseEmitter> dead = new ArrayList<>();
        for (SseEmitter emitter : emitters) {
            try {
                send(emitter, rooms);
            } catch (Exception e) {
                dead.add(emitter);
            }
        }
        emitters.removeAll(dead);
    }

    /**
     * Sends the lobby twice: the unnamed event holds the full rooms GWT reads, the {@code rooms}
     * event holds the summaries the API spec describes. The unnamed one goes when GWT does.
     */
    void send(SseEmitter emitter, List<Room> rooms) throws IOException {
        emitter.send(SseEmitter.event().data(rooms, MediaType.APPLICATION_JSON));
        emitter.send(SseEmitter.event().name("rooms")
                .data(rooms.stream().map(RoomDtos::summary).toList(), MediaType.APPLICATION_JSON));
    }

    @Scheduled(fixedDelay = 30_000)
    public void heartbeat() {
        List<SseEmitter> dead = new ArrayList<>();
        for (SseEmitter emitter : emitters) {
            try {
                emitter.send(SseEmitter.event().comment("ping"));
            } catch (Exception e) {
                dead.add(emitter);
            }
        }
        emitters.removeAll(dead);
    }
}