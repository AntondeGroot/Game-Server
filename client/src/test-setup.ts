/** jsdom has no modal dialogs yet, so this only opens the dialog. */
HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
  this.open = true;
};
