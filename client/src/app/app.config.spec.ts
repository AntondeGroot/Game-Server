import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import en from '../../public/i18n/en.json';
import nl from '../../public/i18n/nl.json';
import { appConfig } from './app.config';

/** Starts the app's own providers, with a fake server for its requests. */
function startApp(): { translate: TranslateService; server: HttpTestingController } {
  TestBed.configureTestingModule({
    providers: [...appConfig.providers, provideHttpClientTesting()],
  });
  return {
    translate: TestBed.inject(TranslateService),
    server: TestBed.inject(HttpTestingController),
  };
}

describe('appConfig', () => {
  afterEach(() => {
    document.cookie = 'language=; path=/; max-age=0';
    document.cookie = 'playerid=; path=/; max-age=0';
  });

  it('uses the language in the language cookie', () => {
    document.cookie = 'language=nl; path=/';

    const { translate, server } = startApp();
    server.expectOne('./i18n/nl.json').flush(nl);

    expect(translate.instant('gameLobby')).toBe('Spellobby');
  });

  it.each([
    { cookie: 'is missing', value: undefined },
    { cookie: 'has an unknown language', value: 'xx' },
  ])('uses English when the language cookie $cookie', ({ value }) => {
    if (value) document.cookie = `language=${value}; path=/`;

    const { translate, server } = startApp();
    server.expectOne('./i18n/en.json').flush(en);

    expect(translate.instant('gameLobby')).toBe('Game Lobby');
    server.verify(); // no other language was requested
  });

  it('waits for the texts before it shows the page', async () => {
    document.cookie = 'language=nl; path=/';
    const { server } = startApp();
    const startup = TestBed.inject(ApplicationInitStatus);
    expect(startup.done).toBe(false);

    server.expectOne('./i18n/nl.json').flush(nl);
    await startup.donePromise;

    expect(startup.done).toBe(true);
  });

  it('gives a new player an id', () => {
    expect(document.cookie).not.toContain('playerid=');

    startApp();

    // A random UUID, such as 3f2b8c1e-9d4a-4e6b-a1c7-5d0e9f8b2a64
    expect(document.cookie).toMatch(
      /playerid=[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it('lets a returning player keep their id', () => {
    const id = '3f2b8c1e-9d4a-4e6b-a1c7-5d0e9f8b2a64';
    document.cookie = `playerid=${id}; path=/`;

    startApp();

    expect(document.cookie).toBe(`playerid=${id}`);
  });

  it('replaces a player id that is not a UUID', () => {
    document.cookie = 'playerid=broken; path=/';

    startApp();

    expect(document.cookie).toMatch(/^playerid=[0-9a-f-]{36}$/);
  });
});
