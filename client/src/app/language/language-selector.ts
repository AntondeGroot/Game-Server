import { Component, inject } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { LanguageService } from './language.service';

@Component({
  imports: [TranslatePipe],
  selector: 'app-language-selector',
  styleUrl: './language-selector.scss',
  templateUrl: './language-selector.html',
})
export class LanguageSelector {
  private readonly languageService = inject(LanguageService);
  readonly languages = this.languageService.languages;
  readonly current = this.languageService.current;

  choose(event: Event): void {
    this.languageService.choose((event.target as HTMLSelectElement).value);
  }
}
