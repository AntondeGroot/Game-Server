import { Service } from '@angular/core';
import { readCookie, saveCookie } from '../cookies/cookie.util';
import { isUuid, randomUuid } from './uuid.util';

const PLAYER_ID = 'playerid';
const PLAYER_NAME = 'username';

@Service()
export class PlayerService {
  /** Gives a new player an id. The server recognises the player by this cookie. */
  ensureId(): void {
    this.id();
  }

  /** The player's id; a player without a valid one gets a new one. */
  id(): string {
    const saved = readCookie(PLAYER_ID);
    if (saved && isUuid(saved)) return saved;
    const id = randomUuid();
    saveCookie(PLAYER_ID, id);
    return id;
  }

  /** The name the player used last time, here or in GWT; empty for a new player. */
  savedName(): string {
    return readCookie(PLAYER_NAME) ?? '';
  }

  /** Remembers the name for next time, here and in GWT. */
  saveName(name: string): void {
    saveCookie(PLAYER_NAME, name);
  }
}
