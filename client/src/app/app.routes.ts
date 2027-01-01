import { Routes } from '@angular/router';
import { CharacterSelection } from './character-selection/character-selection';
import { Lobby } from './lobby/lobby';

export const routes: Routes = [
  { path: '', component: Lobby },
  { path: 'join/:roomId', component: CharacterSelection },
];
