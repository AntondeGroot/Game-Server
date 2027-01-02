import { Component, computed, inject, signal } from '@angular/core';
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
import { RoomList } from './room-list';
import { RoomSummary } from '../../generated/model/models';

/** The server's demo room. Only admins get to see it, and they have GWT's lobby until step 5. */
const DEMO_ROOM = 'Test Room';

@Component({
  imports: [CreateRoom, LanguageSelector, LeaveRoomDialog, PasswordDialog, RoomList, TranslatePipe],
  selector: 'app-lobby',
  styleUrl: './lobby.scss',
  templateUrl: './lobby.html',
})
export class Lobby {
  private readonly router = inject(Router);
  private readonly roomsService = inject(LobbyRoomsService);
  private readonly gamesService = inject(LobbyGamesService);
  readonly rooms = toSignal(this.roomsService.rooms());
  readonly listedRooms = computed(() => this.rooms()?.filter((room) => room.name !== DEMO_ROOM));
  readonly games = toSignal(this.gamesService.games(), { initialValue: [] });
  /** The switch to another room that the player has to confirm first. */
  readonly roomSwitch = signal<{ from: RoomSummary; to: RoomSummary } | undefined>(undefined);

  /** The room whose password the player has to enter first. */
  readonly lockedRoom = signal<RoomSummary | undefined>(undefined);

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
