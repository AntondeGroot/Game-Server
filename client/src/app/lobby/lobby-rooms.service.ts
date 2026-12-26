import { RoomSummary } from '../../generated/model/models';
import { Observable, retry } from 'rxjs';
import { Service } from '@angular/core';

@Service()
export class LobbyRoomsService {
  rooms(): Observable<RoomSummary[]> {
    return new Observable<RoomSummary[]>((subscriber) => {
      const source = new EventSource('/lobby/stream');

      source.addEventListener('rooms', (event) => {
        subscriber.next(JSON.parse(event.data) as RoomSummary[]);
      });

      source.addEventListener('error', () => {
        if (source.readyState === EventSource.CLOSED) {
          subscriber.error(new Error('The lobby stream was closed'));
        }
      });
      return () => source.close(); // runs on unsubscribe
    }).pipe(retry({ delay: 3000 }));
  }
}
