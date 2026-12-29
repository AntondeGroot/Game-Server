import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { LobbyGamesService } from './lobby-games.service';
import { LobbyRoomsService } from './lobby-rooms.service';
import { RoomStatus } from '../../generated/model/models';

@Component({
  imports: [],
  selector: 'app-lobby',
  templateUrl: './lobby.html',
})
export class Lobby {
  private readonly roomsService = inject(LobbyRoomsService);
  private readonly gamesService = inject(LobbyGamesService);
  readonly rooms = toSignal(this.roomsService.rooms());
  private readonly games = toSignal(this.gamesService.games(), { initialValue: [] });
  readonly statusTexts: Record<RoomStatus, string> = {
    WAITING: 'Waiting...',
    FULL: 'Full',
    PLAYING: 'Playing',
  };

  /** The game's name, or its id when the game isn't listed (offline, or not fetched). */
  gameName(gameId: string | undefined): string | undefined {
    return this.games().find((game) => game.id === gameId)?.name ?? gameId;
  }
}
