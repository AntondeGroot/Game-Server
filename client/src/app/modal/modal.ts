import { afterNextRender, Component, ElementRef, output, viewChild } from '@angular/core';

/** A dialog over the page, which can't be used until the dialog is gone. */
@Component({
  selector: 'app-modal',
  styleUrl: './modal.scss',
  template: `<dialog #dialog (cancel)="dismissed.emit()"><ng-content /></dialog>`,
})
export class Modal {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  /** The player pressed Escape. */
  readonly dismissed = output();

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }
}
