import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { PlayerService } from '../player/player.service';
import { LeaveRoomService } from './leave-room.service';
import { PicturesService } from './pictures.service';

/** Where the host and everyone who joins choose their name and picture for a room. */
@Component({
  imports: [TranslatePipe],
  selector: 'app-character-selection',
  styleUrl: './character-selection.scss',
  templateUrl: './character-selection.html',
})
export class CharacterSelection {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly leaveRoom = inject(LeaveRoomService);
  readonly savedName = inject(PlayerService).savedName();
  readonly pictures = toSignal(inject(PicturesService).pictures(), { initialValue: [] });

  /** Waits for the server, so the lobby no longer shows the player in this room. */
  backToLobby(): void {
    const roomId = this.route.snapshot.paramMap.get('roomId') ?? '';
    this.leaveRoom.leave(roomId).subscribe(() => void this.router.navigateByUrl('/'));
  }
}
