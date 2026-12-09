// Minimal local stand-in for the Poki SDK.
// The game build only uses these hooks for ads/analytics; keeping them as
// no-ops means no ad network requests and no forced ad breaks.
(function () {
  var noop = function () {};
  var resolve = function () {
    return Promise.resolve();
  };

  window.PokiSDK = {
    init: resolve,
    gameLoadingStart: noop,
    gameLoadingProgress: noop,
    gameLoadingFinished: noop,
    gameInteractive: noop,
    gameplayStart: noop,
    gameplayStop: noop,
    roundStart: noop,
    roundEnd: noop,
    commercialBreak: resolve,
    rewardedBreak: function () {
      return Promise.resolve(false);
    },
    displayAd: noop,
    destroyAd: noop,
    muteAd: noop,
    disableProgrammatic: noop,
    happyTime: noop,
    setDebug: noop,
    logError: noop,
    sendHighscore: noop,
    setPlayerAge: noop,
    togglePlayerAdvertisingConsent: noop,
    toggleNonPersonalized: noop,
    setConsentString: noop,
    setDebugTouchOverlayController: noop,
    customEvent: noop,
    getLeaderboard: function () {
      return Promise.resolve(null);
    },
  };
})();
