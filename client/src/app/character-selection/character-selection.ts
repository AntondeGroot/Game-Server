import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { tap } from 'rxjs';
import { Room } from '../../generated/model/models';
import { problemDetail } from '../api/problem.util';
import { PlayerService } from '../player/player.service';
import { RoomStreamService } from '../room-stream/room-stream.service';
import { PicturesService } from './pictures.service';
import { Picture, takenPictures } from './pictures.util';
import { RoomSeatService } from './room-seat.service';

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
  private readonly seat = inject(RoomSeatService);
  private readonly player = inject(PlayerService);
  private readonly translate = inject(TranslateService);
  readonly pictures = toSignal(inject(PicturesService).pictures(), { initialValue: [] });
  readonly name = signal(this.player.savedName());
  /** Nothing chosen means a random picture. */
  readonly chosenPicture = signal<Picture | undefined>(undefined);

  /** The numbers of the pictures that other players have. */
  readonly taken = signal<ReadonlySet<number>>(new Set());

  /** What the player has to know before they go on, such as why confirming failed. */
  readonly problem = signal<string | undefined>(undefined);

  constructor() {
    inject(RoomStreamService)
      .follow(this.roomId())
      .pipe(
        // Before takeUntilDestroyed, which also completes when the player leaves this page.
        tap({ complete: () => this.openLobby() }),
        takeUntilDestroyed(),
      )
      .subscribe(({ room }) => this.updateTaken(room));
  }

  /** Chooses the picture, or goes back to a random one when it was chosen already. */
  toggle(picture: Picture): void {
    this.problem.set(undefined);
    this.chosenPicture.update((chosen) => (chosen === picture ? undefined : picture));
  }

  /** Space does nothing on a radio button that is on, so switching it off happens here. */
  toggleOffWithSpace(picture: Picture, event: Event): void {
    if (this.chosenPicture() !== picture) return;
    event.preventDefault();
    this.toggle(picture);
  }

  /** Saves the name and picture. Until there is a room page (step 3), this opens the lobby. */
  confirm(): void {
    const name = this.name().trim();
    if (!name) return this.showProblem('errPleaseEnterUsername');
    const picture = this.chosenPicture() ?? this.randomPicture();
    if (!picture) return this.showProblem('errTryAgain');
    this.problem.set(undefined);
    this.player.saveName(name);
    this.seat.take(this.roomId(), name, picture.number).subscribe({
      next: () => this.openLobby(),
      error: (error: unknown) => this.showRefusal(error),
    });
  }

  /**
   * Leaves the room, unless the player came back to one they were in already. Waits for the
   * server, so the lobby no longer shows the player in this room.
   */
  backToLobby(): void {
    if (this.route.snapshot.queryParamMap.has('rejoin')) return this.openLobby();
    this.seat.leave(this.roomId()).subscribe(() => this.openLobby());
  }

  /** Crosses out the pictures of the others, and takes back the player's choice if it is one. */
  private updateTaken(room: Room): void {
    const taken = takenPictures(room, this.player.id());
    this.taken.set(taken);
    const chosen = this.chosenPicture();
    if (!chosen || !taken.has(chosen.number)) return;
    this.chosenPicture.set(undefined);
    this.showProblem('errProfileTaken');
  }

  private showProblem(key: string): void {
    this.problem.set(this.translate.instant(key));
  }

  /** The server explains itself in English only, until it sends codes to translate. */
  private showRefusal(error: unknown): void {
    const reason = problemDetail(error);
    if (reason) this.problem.set(reason);
    else this.showProblem('errTryAgain');
  }

  private randomPicture(): Picture | undefined {
    const pictures = this.pictures().filter((picture) => !this.taken().has(picture.number));
    return pictures[Math.floor(Math.random() * pictures.length)];
  }

  private roomId(): string {
    return this.route.snapshot.paramMap.get('roomId') ?? '';
  }

  private openLobby(): void {
    void this.router.navigateByUrl('/');
  }
}
