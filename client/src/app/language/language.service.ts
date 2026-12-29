import { inject, Service } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { Observable } from 'rxjs';

const LANGUAGES = ['de', 'en', 'fr', 'nl', 'nb', 'it'];
const DEFAULT_LANGUAGE = 'en';

@Service()
export class LanguageService {
  private readonly translate = inject(TranslateService);

  /** Loads the texts in the language of the `language` cookie, which GWT and the server share. */
  load(): Observable<unknown> {
    return this.translate.use(this.cookieLanguage());
  }

  private cookieLanguage(): string {
    const cookie = document.cookie.split('; ').find((entry) => entry.startsWith('language='));
    const language = cookie?.slice('language='.length);
    return LANGUAGES.find((known) => known === language) ?? DEFAULT_LANGUAGE;
  }
}
