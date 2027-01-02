import { Service } from '@angular/core';
import { Observable } from 'rxjs';
import { RoomStreamEvent } from '../../generated/model/models';
import { eventStream } from '../api/event-stream.util';

@Service()
export class RoomStreamService {
  /**
   * The room, now and after every change; completes when the room is deleted. The server counts
   * the player as present in the room for as long as this is subscribed to.
   */
  follow(roomId: string): Observable<RoomStreamEvent> {
    return eventStream(`/rooms/${encodeURIComponent(roomId)}/stream`, {
      data: 'room',
      end: 'stream_closed',
    });
  }
}
