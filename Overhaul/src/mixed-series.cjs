'use strict';

function installMixedSeries(engine) {
  const simulate = engine?.simulateNextGame;
  if (typeof simulate !== 'function' || simulate.rlcMixedSeries || typeof engine.sideLineup !== 'function') return;

  function allowLiveGame(state, fixture) {
    if (!fixture?.simmingGames || fixture.played || fixture.rlcRanked) return;
    if (fixture.spectating == null)
      fixture.spectating = !engine.sideLineup(state, fixture).includes(state.userPlayerId);
    delete fixture.simmingGames;
  }

  engine.simulateNextGame = Object.assign(function (state, fixture, ...args) {
    const game = simulate.call(this, state, fixture, ...args);
    allowLiveGame(state, fixture);
    return game;
  }, simulate, { rlcMixedSeries:true });
  const migrate = engine.migrateState;
  if (typeof migrate === 'function') {
    engine.migrateState = Object.assign(function (state, ...args) {
      const result = migrate.call(this, state, ...args);
      for (const fixture of (result?.fixtures || state?.fixtures || [])) allowLiveGame(result?.fixtures ? result : state, fixture);
      return result;
    }, migrate);
  }
}

function installMixedSeriesUi() {
  if (typeof seriesSimHtml !== 'function' || seriesSimHtml.rlcMixedSeries) return;
  const prior = seriesSimHtml;
  const label = (en, fr) => /^fr\b/i.test(document.documentElement.lang) ? fr : en;
  seriesSimHtml = Object.assign(function (...args) {
    const html = prior.apply(this, args);
    const fixture = seriesSimFixture();
    if (!fixture || fixture.played || fixture.rlcRanked ||
        seriesSim.busy || ssRunLive() || C()?.pendingMatch != null || !Number.isSafeInteger(fixture.id)) return html;
    const template = document.createElement('template');
    template.innerHTML = html;
    const bar = template.content.querySelector('.ss .ft-actions');
    const simulator = bar?.querySelector('[data-action="ss-sim"]');
    if (!simulator) return html;
    const text = fixture.spectating ? label('Watch next game', 'Regarder la prochaine manche')
      : label('Play next game', 'Jouer la prochaine manche');
    simulator.insertAdjacentHTML('beforebegin', mpTileHtml({
      label:text, icon:HEX_PLAY, action:'play-match', data:' data-id="' + fixture.id + '"'
    }));
    bar.querySelector('[data-action="ss-play"]')?.remove();
    return template.innerHTML;
  }, prior, { rlcMixedSeries:true });
}

module.exports = { installMixedSeries, installMixedSeriesUi };
