import { Component, input, output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { RoomSummary } from '../../generated/model/models';
import { Modal } from '../modal/modal';

/** Asks whether the player wants to leave the room they are in, before they enter another. */
@Component({
  imports: [Modal, TranslatePipe],
  selector: 'app-leave-room-dialog',
  styleUrl: './leave-room-dialog.scss',
  templateUrl: './leave-room-dialog.html',
})
export class LeaveRoomDialog {
  /** The room the player is in. */
  readonly room = input.required<RoomSummary>();
  readonly confirmed = output();
  readonly cancelled = output();
}
