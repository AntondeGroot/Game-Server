import { Component, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { RoomSummary } from '../../generated/model/models';
import { problemText } from '../api/problem.util';
import { roomToLeave } from '../leave-room/current-room.util';
import { LeaveRoomDialog } from '../leave-room/leave-room-dialog';
import { NewRoomService } from './new-room.service';
import { nameProblem } from './room-name.util';

/** The form in the lobby to create a room. */
@Component({
  imports: [LeaveRoomDialog, TranslatePipe],
  selector: 'app-create-room',
  styleUrl: './create-room.scss',
  templateUrl: './create-room.html',
})
export class CreateRoom {
  private readonly router = inject(Router);
  private readonly newRoom = inject(NewRoomService);
  /** The rooms in the lobby, so a random name can be one that isn't taken. */
  readonly openRooms = input<RoomSummary[]>([]);
  readonly name = signal('');
  /** Whether the form shows on a phone; on wider screens it always does. */
  readonly unfolded = signal(false);

  /**
   * What went wrong: a translation key, so the text follows the chosen language, or the server's
   * own text, which the translate pipe shows as it is.
   */
  readonly problem = signal<string | undefined>(undefined);

  /** The new room that has to wait until the player agrees to leave the one they are in. */
  readonly waitingForLeave = signal<{ name: string; current: RoomSummary } | undefined>(undefined);

  /** Creates the room with the typed name, or with a random one when the field is empty. */
  create(event: Event): void {
    event.preventDefault(); // the browser would reload the page
    const name = this.name().trim();
    if (name) this.createNamed(name);
    else this.withRandomName(this.takenNames(), (random) => this.createNamed(random));
  }

  /** Only fills in the field, so the player can go on until they like the name. */
  suggestName(): void {
    // Without the current name, or a click could seem to do nothing.
    const except = [...this.takenNames(), this.name()];
    this.withRandomName(except, (random) => this.name.set(random));
  }

  /** Creates the room first, so the others see it while the host chooses a character. */
  open(name: string): void {
    this.waitingForLeave.set(undefined);
    this.newRoom.create(name).subscribe({
      next: (room) => void this.router.navigate(['/join', room.id]),
      error: (error: unknown) => this.problem.set(problemText(error)),
    });
  }

  private createNamed(name: string): void {
    this.problem.set(nameProblem(name, this.takenNames()));
    if (this.problem()) return;
    const current = roomToLeave(this.openRooms());
    if (current) this.waitingForLeave.set({ name, current });
    else this.open(name);
  }

  private withRandomName(except: string[], use: (name: string) => void): void {
    this.problem.set(undefined);
    this.newRoom.randomName(except).subscribe({
      next: (name) => (name ? use(name) : this.problem.set('errNoRandomRoomNames')),
      error: () => this.problem.set('errTryAgain'),
    });
  }

  private takenNames(): string[] {
    return this.openRooms().map((room) => room.name);
  }
}
