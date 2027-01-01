import { inject, Service } from '@angular/core';
import { catchError, Observable, of } from 'rxjs';
import { PlayersService } from '../../generated/api/api';
import { PlayerService } from '../player/player.service';

@Service()
export class LeaveRoomService {
  private readonly api = inject(PlayersService);
  private readonly player = inject(PlayerService);

  /**
   * Takes the player out of the room; the server deletes the room when nobody is left. A failed
   * request counts as left: the room may be gone already, and the player must not get stuck.
   */
  leave(roomId: string): Observable<unknown> {
    return this.api.leaveRoom(roomId, this.player.id()).pipe(catchError(() => of(null)));
  }
}
