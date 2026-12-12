/* Test doubles for the provider scripts. They follow the documented public API surface of
   https://w.soundcloud.com/player/api.js and https://www.youtube.com/iframe_api closely enough
   to exercise the archive player's integration; they are never served by the site itself. */
exports.soundcloudAPI = `
(function () {
  var Events = { LOAD_PROGRESS:'loadProgress', PLAY_PROGRESS:'playProgress', PLAY:'play', PAUSE:'pause',
    FINISH:'finish', SEEK:'seek', READY:'ready', OPEN_SHARE_PANEL:'sharePanelOpened', CLICK_DOWNLOAD:'downloadClicked',
    CLICK_BUY:'buyClicked', ERROR:'error' };
  window.__sc = { widgets: [], calls: [] };
  function Widget(iframe) {
    var url = new URL(iframe.src).searchParams.get('url') || '';
    var handlers = {}, position = 0, timer = null, playing = false, volume = 100;
    var duration = /long/.test(url) ? 240000 : 30000;
    var w = {
      iframe: iframe, url: url,
      bind: function (e, f) { handlers[e] = f; },
      unbind: function (e) { delete handlers[e]; },
      fire: function (e, data) { if (handlers[e]) handlers[e](data); },
      play: function () {
        window.__sc.calls.push(['play', url]);
        if (/autoplay-blocked/.test(url)) return;
        if (playing) return; playing = true;
        setTimeout(function () { w.fire(Events.PLAY, { currentPosition: position }); }, 20);
        timer = setInterval(function () {
          position += 250; w.fire(Events.PLAY_PROGRESS, { currentPosition: position, relativePosition: position / duration });
          if (position >= duration) w.finish();
        }, 250);
      },
      pause: function () {
        window.__sc.calls.push(['pause', url]);
        if (!playing) return; playing = false; clearInterval(timer);
        w.fire(Events.PAUSE, { currentPosition: position });
      },
      finish: function () { playing = false; clearInterval(timer); w.fire(Events.PAUSE, {}); w.fire(Events.FINISH, {}); },
      seekTo: function (ms) { window.__sc.calls.push(['seekTo', url, ms]); position = ms; w.fire(Events.SEEK, { currentPosition: ms }); },
      setVolume: function (v) { window.__sc.calls.push(['setVolume', url, v]); volume = v; },
      getVolume: function (cb) { cb(volume); },
      getDuration: function (cb) { cb(duration); },
      getPosition: function (cb) { cb(position); },
      isPaused: function (cb) { cb(!playing); },
      getCurrentSound: function (cb) {
        setTimeout(function () {
          if (/unavailable/.test(url)) cb(null);
          else if (/not-embeddable/.test(url)) cb({ title: 'x', streamable: false });
          else cb({ title: 'Fake', streamable: true, duration: duration, full_duration: duration, policy: 'ALLOW' });
        }, 10);
      },
      get playing() { return playing && document.contains(iframe); }
    };
    window.__sc.widgets.push(w);
    if (!/never-ready/.test(url)) setTimeout(function () {
      if (/player-error/.test(url)) w.fire(Events.ERROR, {}); else w.fire(Events.READY, {});
    }, 60);
    return w;
  }
  Widget.Events = Events;
  window.SC = { Widget: Widget };
})();`;

exports.youtubeAPI = `
(function () {
  window.__yt = { players: [] };
  function Player(mount, options) {
    var iframe = document.createElement('iframe');
    iframe.src = 'about:blank#youtube-' + options.videoId;
    iframe.className = 'fake-youtube';
    mount.replaceWith(iframe);
    var t = 0, timer = null, state = -1, ev = options.events || {};
    var p = {
      videoId: options.videoId,
      getIframe: function () { return iframe; },
      setVolume: function () {}, seekTo: function (s) { t = s; },
      getCurrentTime: function () { return t; }, getDuration: function () { return 60; },
      loadVideoById: function () { p.playVideo(); },
      cueVideoById: function () { state = 5; ev.onStateChange && ev.onStateChange({ data: 5 }); },
      playVideo: function () {
        state = 1; clearInterval(timer);
        timer = setInterval(function () { t += 0.4; }, 400);
        setTimeout(function () { ev.onStateChange && ev.onStateChange({ data: 1 }); }, 20);
      },
      pauseVideo: function () { state = 2; clearInterval(timer); ev.onStateChange && ev.onStateChange({ data: 2 }); },
      end: function () { state = 0; clearInterval(timer); ev.onStateChange && ev.onStateChange({ data: 0 }); },
      destroy: function () { clearInterval(timer); state = -9; iframe.remove(); },
      get playing() { return state === 1 && document.contains(iframe); }
    };
    window.__yt.players.push(p);
    setTimeout(function () { ev.onReady && ev.onReady({ target: p }); }, 30);
    return p;
  }
  window.YT = { Player: Player };
  setTimeout(function () { window.onYouTubeIframeAPIReady && window.onYouTubeIframeAPIReady(); }, 0);
})();`;

/* Records every HTMLAudioElement the player creates so tests can assert none keeps playing. */
exports.audioProbe = `
(function () {
  window.__audios = [];
  var NativeAudio = window.Audio;
  window.Audio = function () { var a = new NativeAudio(); window.__audios.push(a); return a; };
  window.Audio.prototype = NativeAudio.prototype;
})();`;
