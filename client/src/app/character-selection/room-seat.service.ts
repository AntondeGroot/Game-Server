import { inject, Service } from '@angular/core';
import { catchError, Observable, of } from 'rxjs';
import { PlayersService } from '../../generated/api/api';
import { PlayerService } from '../player/player.service';

/** The player's seat in a room. */
@Service()
export class RoomSeatService {
  private readonly api = inject(PlayersService);
  private readonly player = inject(PlayerService);

  /** Seats the player with this name and picture; the host, who has a seat already, gets them. */
  take(roomId: string, name: string, picture: number): Observable<unknown> {
    return this.api.joinRoom(roomId, this.player.id(), { name, profileId: String(picture) });
  }

  /**
   * Takes the player out of the room; the server deletes the room when nobody is left. A failed
   * request counts as left: the room may be gone already, and the player must not get stuck.
   */
  leave(roomId: string): Observable<unknown> {
    return this.api.leaveRoom(roomId, this.player.id()).pipe(catchError(() => of(null)));
  }
}
