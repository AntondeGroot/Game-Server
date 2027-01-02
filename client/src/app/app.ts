import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

/** The page shell. */
@Component({
  imports: [RouterOutlet],
  selector: 'app-root',
  templateUrl: './app.html',
})
export class App {}
