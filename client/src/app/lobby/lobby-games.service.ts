import { inject, Service } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, Observable, switchMap } from 'rxjs';
import { GamesService } from '../../generated/api/api';
import { Game } from '../../generated/model/models';
import { LanguageService } from '../language/language.service';

@Service()
export class LobbyGamesService {
  private readonly api = inject(GamesService);
  private readonly language = toObservable(inject(LanguageService).current);

  /**
   * The available games, fetched again when the language changes, since the server translates
   * their names. A failed request sends nothing: the lobby works without the names.
   */
  games(): Observable<Game[]> {
    return this.language.pipe(switchMap(() => this.api.getGames().pipe(catchError(() => EMPTY))));
  }
}
