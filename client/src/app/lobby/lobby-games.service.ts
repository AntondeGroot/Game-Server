import { inject, Service } from '@angular/core';
import { catchError, Observable, of } from 'rxjs';
import { GamesService } from '../../generated/api/api';
import { Game } from '../../generated/model/models';

@Service()
export class LobbyGamesService {
  private readonly api = inject(GamesService);

  /** The available games, or none when they can't be fetched: the lobby works without them. */
  games(): Observable<Game[]> {
    return this.api.getGames().pipe(catchError(() => of([])));
  }
}
