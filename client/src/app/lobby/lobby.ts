import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { CreateRoom } from '../create-room/create-room';
import { LanguageSelector } from '../language/language-selector';
import { LobbyGamesService } from './lobby-games.service';
import { LobbyRoomsService } from './lobby-rooms.service';
import { RoomStatus } from '../../generated/model/models';

@Component({
  imports: [CreateRoom, LanguageSelector, TranslatePipe],
  selector: 'app-lobby',
  templateUrl: './lobby.html',
})
export class Lobby {
  private readonly roomsService = inject(LobbyRoomsService);
  private readonly gamesService = inject(LobbyGamesService);
  readonly rooms = toSignal(this.roomsService.rooms());
  private readonly games = toSignal(this.gamesService.games(), { initialValue: [] });
  /** The translation key of each status. */
  readonly statusKeys: Record<RoomStatus, string> = {
    WAITING: 'statusWaiting',
    FULL: 'statusFull',
    PLAYING: 'statusPlaying',
  };

  /** The game's name, or its id when the game isn't listed (offline, or not fetched). */
  gameName(gameId: string | undefined): string | undefined {
    return this.games().find((game) => game.id === gameId)?.name ?? gameId;
  }
}
