import { inject, Service } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { Observable } from 'rxjs';

const LANGUAGES = [
  { code: 'de', name: 'Deutsch' },
  { code: 'en', name: 'English' },
  { code: 'fr', name: 'Français' },
  { code: 'nl', name: 'Nederlands' },
  { code: 'nb', name: 'Norsk' },
  { code: 'it', name: 'Italiano' },
];
const DEFAULT_LANGUAGE = 'en';
const COOKIE_SECONDS = 400 * 24 * 60 * 60; // as long as browsers allow

@Service()
export class LanguageService {
  private readonly translate = inject(TranslateService);
  readonly languages = LANGUAGES;
  /** The code of the language the texts are in now. */
  readonly current = this.translate.currentLang;

  /** Loads the texts in the language of the `language` cookie, which GWT and the server share. */
  load(): Observable<unknown> {
    return this.translate.use(this.cookieLanguage());
  }

  /**
   * Remembers the language and switches the texts, without reloading the page. The cookie goes
   * first: whoever reacts to the switch may ask the server for texts in that language.
   */
  choose(code: string): void {
    const secure = location.protocol === 'https:' ? '; secure' : '';
    document.cookie = `language=${code}; path=/; max-age=${COOKIE_SECONDS}${secure}`;
    this.translate.use(code);
  }

  private cookieLanguage(): string {
    const cookie = document.cookie.split('; ').find((entry) => entry.startsWith('language='));
    const language = cookie?.slice('language='.length);
    return LANGUAGES.find((known) => known.code === language)?.code ?? DEFAULT_LANGUAGE;
  }
}
