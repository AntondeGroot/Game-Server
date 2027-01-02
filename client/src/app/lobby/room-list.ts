import { Component, input, output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { Game, RoomStatus, RoomSummary } from '../../generated/model/models';

/** The rooms in the lobby, with a button for each one the player can enter. */
@Component({
  imports: [TranslatePipe],
  selector: 'app-room-list',
  styleUrl: './room-list.scss',
  templateUrl: './room-list.html',
})
export class RoomList {
  /** Undefined while the first rooms are on their way. */
  readonly rooms = input.required<RoomSummary[] | undefined>();
  readonly games = input.required<Game[]>();
  /** The player clicked the button of this room. */
  readonly entered = output<RoomSummary>();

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

  /** The translation key of the room's button, or undefined when the player can't enter it. */
  actionKey(room: RoomSummary): string | undefined {
    // Until there is a room page (step 3), a game in progress has nowhere to go back to.
    if (room.status === 'PLAYING') return undefined;
    if (room.joined) return 'rejoin';
    return room.status === 'WAITING' ? 'join' : undefined;
  }
}
