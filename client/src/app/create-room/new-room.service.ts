import { inject, Service } from '@angular/core';
import { map, Observable } from 'rxjs';
import { RoomsService } from '../../generated/api/api';
import { Room } from '../../generated/model/models';
import { withoutTaken } from './room-name.util';

@Service()
export class NewRoomService {
  private readonly api = inject(RoomsService);

  /** Creates a room that is in everyone's lobby at once, with the player as its host. */
  create(name: string): Observable<Room> {
    return this.api.createRoom({ name });
  }

  /** A random name other than these, or undefined when there is none left. */
  randomName(except: string[]): Observable<string | undefined> {
    return this.api.getRoomNames().pipe(
      map((names) => withoutTaken(names, except)),
      map((left) => left[Math.floor(Math.random() * left.length)]),
    );
  }
}
