import { Service } from '@angular/core';
import { readCookie, saveCookie } from '../cookies/cookie.util';
import { isUuid, randomUuid } from './uuid.util';

const PLAYER_ID = 'playerid';

@Service()
export class PlayerService {
  /** Gives a new player an id. The server recognises the player by this cookie. */
  ensureId(): void {
    const id = readCookie(PLAYER_ID);
    if (!id || !isUuid(id)) saveCookie(PLAYER_ID, randomUuid());
  }
}
