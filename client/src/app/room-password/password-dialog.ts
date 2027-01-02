import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { RoomSummary } from '../../generated/model/models';
import { problemDetail } from '../api/problem.util';
import { Modal } from '../modal/modal';
import { RoomPasswordService } from './room-password.service';

/** Asks for the password of a locked room, until it is right or the player gives up. */
@Component({
  imports: [Modal, TranslatePipe],
  selector: 'app-password-dialog',
  styleUrl: './password-dialog.scss',
  templateUrl: './password-dialog.html',
})
export class PasswordDialog {
  private readonly passwords = inject(RoomPasswordService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('passwordField');
  readonly room = input.required<RoomSummary>();
  /** The password is right, and remembered for when the player joins. */
  readonly accepted = output();
  readonly cancelled = output();
  readonly saved = computed(() => this.passwords.saved(this.room().id) ?? '');

  /** What is wrong: a translation key, or the server's own text. */
  readonly problem = signal<string | undefined>(undefined);

  submit(event: Event): void {
    event.preventDefault(); // the browser would reload the page
    this.problem.set(undefined);
    // Like the server, which ignores spaces: people read passwords out in groups.
    const password = this.field().nativeElement.value.replace(/\s+/g, '');
    if (!password) return this.askAgain('wrongPassword');
    this.passwords
      .check(this.room().id, password)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.accepted.emit(),
        error: (error: unknown) => this.askAgain(refusal(error)),
      });
  }

  private askAgain(problem: string): void {
    this.problem.set(problem);
    const field = this.field().nativeElement;
    field.focus();
    field.select();
  }
}

function refusal(error: unknown): string {
  const wrong = error instanceof HttpErrorResponse && error.status === 403;
  return wrong ? 'wrongPassword' : (problemDetail(error) ?? 'errTryAgain');
}
