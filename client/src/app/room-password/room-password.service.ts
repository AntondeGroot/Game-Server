import { inject, Service } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { RoomsService } from '../../generated/api/api';

const KEY_PREFIX = 'gr_roompw_'; // shared with GWT

/** The passwords of locked rooms; this browser remembers the ones that worked. */
@Service()
export class RoomPasswordService {
  private readonly api = inject(RoomsService);

  /** The password that opened this room before, here or in GWT. */
  saved(roomId: string): string | undefined {
    return localStorage.getItem(KEY_PREFIX + roomId) ?? undefined;
  }

  /** Asks the server whether the player could join with this password; fails when they can't. */
  check(roomId: string, password: string): Observable<unknown> {
    return this.api
      .checkRoomPassword(roomId, { password })
      .pipe(tap(() => localStorage.setItem(KEY_PREFIX + roomId, password)));
  }
}
