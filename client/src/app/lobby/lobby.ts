import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { CreateRoom } from '../create-room/create-room';
import { LanguageSelector } from '../language/language-selector';
import { roomToLeave } from '../leave-room/current-room.util';
import { LeaveRoomDialog } from '../leave-room/leave-room-dialog';
import { PasswordDialog } from '../room-password/password-dialog';
import { LobbyGamesService } from './lobby-games.service';
import { LobbyRoomsService } from './lobby-rooms.service';
import { RoomStatus, RoomSummary } from '../../generated/model/models';

@Component({
  imports: [CreateRoom, LanguageSelector, LeaveRoomDialog, PasswordDialog, TranslatePipe],
  selector: 'app-lobby',
  templateUrl: './lobby.html',
})
export class Lobby {
  private readonly router = inject(Router);
  private readonly roomsService = inject(LobbyRoomsService);
  private readonly gamesService = inject(LobbyGamesService);
  readonly rooms = toSignal(this.roomsService.rooms());
  private readonly games = toSignal(this.gamesService.games(), { initialValue: [] });
  /** The switch to another room that the player has to confirm first. */
  readonly roomSwitch = signal<{ from: RoomSummary; to: RoomSummary } | undefined>(undefined);

  /** The room whose password the player has to enter first. */
  readonly lockedRoom = signal<RoomSummary | undefined>(undefined);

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

  /** Goes to character selection, after a question when the player is in another room. */
  enter(room: RoomSummary): void {
    const current = room.joined ? undefined : roomToLeave(this.rooms() ?? []);
    if (current) this.roomSwitch.set({ from: current, to: room });
    else this.enterUnlocked(room);
  }

  confirmSwitch(room: RoomSummary): void {
    this.roomSwitch.set(undefined);
    this.enterUnlocked(room);
  }

  /**
   * Opens character selection. Someone who is in the room already can change their choices there;
   * `rejoin` tells that page to keep their place when they go back.
   */
  chooseCharacter(room: RoomSummary): void {
    const queryParams = room.joined ? { rejoin: true } : {};
    void this.router.navigate(['/join', room.id], { queryParams });
  }

  /** Goes to character selection, after the password if the room has one. */
  private enterUnlocked(room: RoomSummary): void {
    if (room.hasPassword && !room.joined) this.lockedRoom.set(room);
    else this.chooseCharacter(room);
  }
}
