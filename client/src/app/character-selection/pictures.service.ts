import { inject, Service } from '@angular/core';
import { catchError, EMPTY, map, Observable } from 'rxjs';
import { PlayersService } from '../../generated/api/api';
import { offeredPictures, Picture } from './pictures.util';

@Service()
export class PicturesService {
  private readonly api = inject(PlayersService);

  /**
   * The profile pictures a player can choose from. A failed request sends nothing, so the page
   * still opens, without pictures.
   */
  pictures(): Observable<Picture[]> {
    return this.api.getSpriteSheets().pipe(
      map(offeredPictures),
      catchError(() => EMPTY),
    );
  }
}
