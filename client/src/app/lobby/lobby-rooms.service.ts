import { Service } from '@angular/core';
import { Observable } from 'rxjs';
import { RoomSummary } from '../../generated/model/models';
import { eventStream } from '../api/event-stream.util';

@Service()
export class LobbyRoomsService {
  rooms(): Observable<RoomSummary[]> {
    return eventStream('/lobby/stream', { data: 'rooms' });
  }
}
