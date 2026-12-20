/* FISHER / LOST FUTURES — public edition. Catalogue source: ./archive.json. */

/* Catalogue validation */
(function (global) {
  'use strict';

  const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const text = value => typeof value === 'string' ? value.trim() : '';
  const keyText = value => text(value).normalize('NFKC').toLowerCase().replace(/\s+/g, ' ');
  const unique = values => {
    const seen = new Set();
    return values.filter(value => {
      const key = typeof value === 'string' ? keyText(value) : value;
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };
  const add = (array, value) => { if (value && !array.includes(value)) array.push(value); };

  function hash(value) {
    let a = 0x811c9dc5;
    let b = 0x9e3779b9;
    for (let i = 0; i < value.length; i++) {
      const c = value.charCodeAt(i);
      a = Math.imul(a ^ c, 0x01000193);
      b = Math.imul(b ^ c, 0x85ebca6b);
    }
    return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
  }

  function labels(...values) {
    const flattened = [];
    for (const value of values) {
      if (Array.isArray(value)) {
        value.forEach(item => { if (text(item)) flattened.push(text(item)); });
      } else if (text(value)) {
        flattened.push(text(value));
      }
    }
    return unique(flattened);
  }

  function normalize(input) {
    let parsed = input;
    if (typeof input === 'string') {
      try { parsed = JSON.parse(input); }
      catch (_) { throw new Error('Το αρχείο δεν είναι έγκυρο JSON. Έλεγξε τα εισαγωγικά, τα κόμματα και τις αγκύλες.'); }
    }
    let root;
    if (Array.isArray(parsed)) root = { essays: parsed };
    else if (isObject(parsed) && Array.isArray(parsed.essays)) root = parsed;
    else if (isObject(parsed) && (typeof parsed.essay === 'string' || typeof parsed.title === 'string')) root = { essays: [parsed] };
    else throw new Error('Το JSON πρέπει να περιέχει μια λίστα «essays», μια λίστα κειμένων ή ένα αντικείμενο με «essay» και «music».');
    if (!root.essays.length) throw new Error('Η λίστα «essays» είναι κενή. Πρόσθεσε τουλάχιστον ένα κείμενο.');

    let raw;
    try { raw = JSON.parse(JSON.stringify(root)); }
    catch (_) { throw new Error('Τα δεδομένα πρέπει να μπορούν να αποθηκευτούν ως απλό JSON, χωρίς κυκλικές συνδέσεις.'); }

    const topDemo = root.demo === true || root.isDemo === true || root.meta?.demo === true || root.meta?.is_demo === true;
    const warnings = [];
    const warningsSeen = new Set();
    const warn = message => {
      if (!warningsSeen.has(message)) {
        warningsSeen.add(message);
        warnings.push(message);
      }
    };
    const essayMap = new Map();
    const artistMap = new Map();
    const albumMap = new Map();
    const trackMap = new Map();

    function safeURL(value, { path, demo = false, image = false, localAudio = false } = {}) {
      if (value == null || value === '') return null;
      const candidate = text(isObject(value) ? value.url || value.image_url : value);
      if (!candidate) {
        warn(`${path}: ο σύνδεσμος πρέπει να είναι κείμενο ή null.`);
        return null;
      }
      if (demo && image && /^atlas:[0-8]$/.test(candidate)) return candidate;
      if (demo && localAudio && /^assets\/demo-[a-zA-Z0-9_-]+\.(wav|mp3|ogg|m4a)$/i.test(candidate)) return candidate;
      try {
        const url = new URL(candidate);
        if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error('unsafe');
        return url.href;
      } catch (_) {
        warn(`${path}: παραλείφθηκε μη έγκυρος σύνδεσμος. Χρησιμοποίησε πλήρες URL https:// ή http://.`);
        return null;
      }
    }

    function year(value, path) {
      if (value == null || value === '') return null;
      let n = value;
      if (typeof value === 'string' && /^\d{4}$/.test(value.trim())) n = Number(value);
      if (Number.isInteger(n) && n >= 1000 && n <= 9999) return n;
      warn(`${path}: το έτος πρέπει να είναι τετραψήφιος αριθμός ή null.`);
      return null;
    }

    root.essays.forEach((sourceEssay, essayIndex) => {
      if (!isObject(sourceEssay)) throw new Error(`Το κείμενο ${essayIndex + 1} πρέπει να είναι αντικείμενο JSON.`);
      const title = text(sourceEssay.essay || sourceEssay.title || sourceEssay.title_el);
      if (!title) throw new Error(`Λείπει ο τίτλος «essay» από το κείμενο ${essayIndex + 1}.`);
      const essayDemo = topDemo || sourceEssay.demo === true;
      const source = safeURL(sourceEssay.source || sourceEssay.source_url || sourceEssay.reading_url, { path: `«${title}» / πηγή` });
      const section = text(sourceEssay.section) || '';
      const essayKey = `${keyText(title)}|${source || ''}|${keyText(section)}`;
      const bookOrder = Number.isInteger(sourceEssay.book_order) && sourceEssay.book_order > 0 ? sourceEssay.book_order : essayIndex + 1;
      let essay = essayMap.get(essayKey);
      if (!essay) {
        essay = {
          id: 'essay-' + hash(essayKey), title, source, order: bookOrder, section,
          trackIds: [], albumIds: [], artistNames: [],
          note: text(sourceEssay.note || sourceEssay.description || sourceEssay.note_el),
          tags: labels(sourceEssay.themes, sourceEssay.tags),
          isDemo: essayDemo
        };
        essayMap.set(essayKey, essay);
      } else {
        warn(`Το κείμενο «${title}» υπήρχε περισσότερες από μία φορές· οι μουσικές αναφορές του ενώθηκαν.`);
      }

      let music = sourceEssay.music;
      if (music == null) music = [];
      else if (isObject(music)) music = [music];
      else if (!Array.isArray(music)) throw new Error(`Στο «${title}», το «music» πρέπει να είναι λίστα ή αντικείμενο.`);
      let position = essay.trackIds.length;

      music.forEach((sourceMusic, musicIndex) => {
        if (typeof sourceMusic === 'string') sourceMusic = { artist: sourceMusic };
        if (!isObject(sourceMusic)) throw new Error(`Η μουσική αναφορά ${musicIndex + 1} στο «${title}» πρέπει να είναι αντικείμενο.`);
        const place = `«${title}», αναφορά ${musicIndex + 1}`;
        const musicDemo = essayDemo || sourceMusic.demo === true;
        const artistName = text(sourceMusic.artist) || (Array.isArray(sourceMusic.artists) ? sourceMusic.artists.map(text).filter(Boolean).join(' & ') : '');
        const artistLabel = artistName || 'Unknown artist';
        const artistKey = keyText(artistName);
        let artist = artistName ? artistMap.get(artistKey) : null;
        if (artistName && !artist) {
          artist = { id: 'artist-' + hash(artistKey), name: artistName, albumIds: [], trackIds: [], essayIds: [], genres: [] };
          artistMap.set(artistKey, artist);
        }
        if (artist) {
          add(artist.essayIds, essay.id);
          add(essay.artistNames, artist.name);
        }

        let albumSource = sourceMusic.album;
        if (typeof albumSource === 'string') albumSource = { title: albumSource };
        if (albumSource != null && !isObject(albumSource)) throw new Error(`${place}: το «album» πρέπει να είναι αντικείμενο ή null.`);
        const albumTitle = text(albumSource?.title);
        const musicGenres = labels(sourceMusic.genre, sourceMusic.genres, albumSource?.genre, albumSource?.genres, sourceEssay.genre, sourceEssay.genres);
        const musicTags = labels(sourceEssay.themes, sourceEssay.tags, sourceMusic.themes, sourceMusic.tags, albumSource?.themes, albumSource?.tags);
        let album = null;
        if (albumTitle) {
          const albumYear = year(albumSource.year, `${place} / έτος άλμπουμ`);
          const albumKey = `${artistKey || essay.id + ':' + musicIndex}|${keyText(albumTitle)}|${albumYear || ''}|${keyText(albumSource.edition || albumSource.version)}`;
          album = albumMap.get(albumKey);
          if (!album) {
            album = {
              id: 'album-' + hash(albumKey), title: albumTitle, artist: artistLabel,
              year: albumYear,
              image: safeURL(albumSource.image || albumSource.cover, { path: `${place} / εξώφυλλο`, demo: musicDemo, image: true }),
              genre: musicGenres[0] || '', genres: [...musicGenres], tags: [...musicTags],
              trackIds: [], essayIds: [],
              note: text(albumSource.note || sourceMusic.note),
              edition: text(albumSource.edition || albumSource.version),
              isDemo: musicDemo
            };
            albumMap.set(albumKey, album);
          } else {
            album.genres = labels(album.genres, musicGenres);
            album.tags = labels(album.tags, musicTags);
            if (!album.genre) album.genre = musicGenres[0] || '';
            if (!album.image) album.image = safeURL(albumSource.image || albumSource.cover, { path: `${place} / εξώφυλλο`, demo: musicDemo, image: true });
            if (!album.note) album.note = text(albumSource.note || sourceMusic.note);
          }
          add(album.essayIds, essay.id);
          add(essay.albumIds, album.id);
          if (artist) add(artist.albumIds, album.id);
        } else if (albumSource) {
          warn(`${place}: το άλμπουμ δεν έχει τίτλο και δεν προστέθηκε στις κυκλοφορίες.`);
        }

        let songs = sourceMusic.songs ?? sourceMusic.song;
        if (songs == null) songs = [];
        else if (isObject(songs) || typeof songs === 'string') songs = [songs];
        else if (!Array.isArray(songs)) throw new Error(`${place}: το «songs» πρέπει να είναι λίστα τραγουδιών.`);
        songs.forEach((sourceSong, songIndex) => {
          if (typeof sourceSong === 'string') sourceSong = { title: sourceSong };
          if (!isObject(sourceSong)) throw new Error(`${place}, τραγούδι ${songIndex + 1}: αναμένεται αντικείμενο με τίτλο και σύνδεσμο.`);
          const songTitle = text(sourceSong.title);
          if (!songTitle) {
            warn(`${place}: παραλείφθηκε ένα τραγούδι χωρίς τίτλο.`);
            return;
          }
          position += 1;
          const songDemo = musicDemo || sourceSong.demo === true;
          const link = safeURL(sourceSong.link || sourceSong.url, { path: `${artistLabel} / ${songTitle}`, demo: songDemo, localAudio: true });
          const songVersion = text(sourceSong.version);
          const songKey = `${artistKey || essay.id + ':' + musicIndex}|${keyText(songTitle)}|${keyText(songVersion)}|${link || ''}`;
          const songGenres = labels(sourceSong.genre, sourceSong.genres, musicGenres);
          const songTags = labels(sourceSong.themes, sourceSong.tags, musicTags);
          let track = trackMap.get(songKey);
          const songYear = year(sourceSong.year, `${artistLabel} / ${songTitle} / έτος`);
          const songNote = unique([text(sourceSong.note || sourceSong.context), text(sourceMusic.note)]).join('\n\n');
          const songLyrics = text(typeof sourceSong.lyrics === 'string' ? sourceSong.lyrics : isObject(sourceSong.lyrics) ? sourceSong.lyrics.text : null) || null;
          if (!track) {
            track = {
              id: 'track-' + hash(songKey), title: songTitle, artist: artistLabel,
              album: album?.title || '', albumId: album?.id || null, albumIds: album ? [album.id] : [],
              year: songYear ?? album?.year ?? null,
              yearSource: songYear != null ? 'track' : album?.year != null ? 'album' : null,
              image: safeURL(sourceSong.image || sourceSong.artwork, { path: `${artistLabel} / ${songTitle} / εικόνα`, demo: songDemo, image: true }) || album?.image || null,
              genre: songGenres[0] || '', genres: songGenres, tags: songTags,
              essayIds: [], essayTitles: [],
              firstOrder: essay.order * 1000000 + position,
              link,
              lyricsLink: safeURL(sourceSong.lyrics_link || sourceSong.lyrics_url || (isObject(sourceSong.lyrics) ? sourceSong.lyrics.url : null), { path: `${artistLabel} / ${songTitle} / στίχοι` }),
              lyrics: songLyrics,
              note: songNote, version: songVersion, isDemo: songDemo,
              duration: Number.isFinite(sourceSong.duration_seconds) && sourceSong.duration_seconds > 0 ? sourceSong.duration_seconds : null,
              mentions: []
            };
            trackMap.set(songKey, track);
          } else {
            track.genres = labels(track.genres, songGenres);
            track.tags = labels(track.tags, songTags);
            track.firstOrder = Math.min(track.firstOrder, essay.order * 1000000 + position);
            if (track.year == null) {
              track.year = songYear ?? album?.year ?? null;
              track.yearSource = songYear != null ? 'track' : album?.year != null ? 'album' : null;
            }
            if (!track.image) track.image = safeURL(sourceSong.image || sourceSong.artwork, { path: `${artistLabel} / ${songTitle} / εικόνα`, demo: songDemo, image: true }) || album?.image || null;
            if (!track.note) track.note = songNote;
            if (!track.genre) track.genre = songGenres[0] || '';
            if (!track.lyricsLink) track.lyricsLink = safeURL(sourceSong.lyrics_link || sourceSong.lyrics_url, { path: `${artistLabel} / ${songTitle} / στίχοι` });
            if (!track.lyrics) track.lyrics = songLyrics;
            if (!track.albumId && album) {
              track.albumId = album.id;
              track.album = album.title;
            }
          }
          add(track.essayIds, essay.id);
          add(track.essayTitles, essay.title);
          add(essay.trackIds, track.id);
          if (album) { add(album.trackIds, track.id); add(track.albumIds, album.id); }
          if (artist) {
            add(artist.trackIds, track.id);
            artist.genres = labels(artist.genres, songGenres);
          }
          if (!track.mentions.some(mention => mention.essayId === essay.id && mention.order === position)) {
            track.mentions.push({ essayId: essay.id, essayTitle: essay.title, source: essay.source, order: position, note: songNote });
          }
        });
        if (artist) artist.genres = labels(artist.genres, musicGenres);
        if (!artistName && !album && !songs.length) warn(`${place}: η κενή μουσική εγγραφή παραλείφθηκε.`);
      });
    });

    const essays = [...essayMap.values()].sort((a, b) => a.order - b.order);
    const artists = [...artistMap.values()];
    const albums = [...albumMap.values()];
    const tracks = [...trackMap.values()].sort((a, b) => a.firstOrder - b.firstOrder);
    const missingLinks = tracks.filter(track => !track.link).length;
    const missingCovers = albums.filter(album => !album.image).length;
    const missingSources = essays.filter(essay => !essay.source && !essay.isDemo).length;
    if (missingLinks) warn(`${missingLinks} ${missingLinks === 1 ? 'τραγούδι δεν έχει' : 'τραγούδια δεν έχουν'} σύνδεσμο ακρόασης. Παραμένουν στο αρχείο.`);
    if (missingCovers) warn(`${missingCovers} ${missingCovers === 1 ? 'κυκλοφορία δεν έχει' : 'κυκλοφορίες δεν έχουν'} εξώφυλλο. Θα εμφανιστεί εναλλακτικό artwork.`);
    if (missingSources) warn(`${missingSources} ${missingSources === 1 ? 'κείμενο δεν έχει' : 'κείμενα δεν έχουν'} σύνδεσμο πηγής.`);
    return { essays, artists, albums, tracks, warnings, raw, isDemo: topDemo || (tracks.length > 0 && tracks.every(track => track.isDemo)) };
  }

  global.FisherData = Object.freeze({ normalize });
})(typeof window !== 'undefined' ? window : globalThis);


/* Media player */
/* Lost Futures: actual media playback, independent of the current archive view. */
(function () {
  'use strict';

  var youtubePromise = null;
  var nextMountId = 0;
  var clamp = function (n, min, max) { return Math.min(max, Math.max(min, Number(n) || 0)); };
  var finite = function (n) { return Number.isFinite(Number(n)) && Number(n) > 0 ? Number(n) : 0; };

  function youtubeAPI() {
    if (window.YT && typeof window.YT.Player === 'function') return Promise.resolve(window.YT);
    if (youtubePromise) return youtubePromise;
    youtubePromise = new Promise(function (resolve, reject) {
      var previous = window.onYouTubeIframeAPIReady;
      var finished = false;
      var timeout = setTimeout(function () {
        if (finished) return;
        finished = true;
        youtubePromise = null;
        if (script) script.remove();
        reject(new Error('Το YouTube δεν απάντησε. Έλεγξε τη σύνδεση ή δοκίμασε ξανά.'));
      }, 16000);
      window.onYouTubeIframeAPIReady = function () {
        if (typeof previous === 'function') {
          try { previous(); } catch (_) { /* Another embed's callback must not block ours. */ }
        }
        if (finished) return;
        finished = true;
        clearTimeout(timeout);
        resolve(window.YT);
      };
      var script = document.querySelector('script[data-lost-futures-youtube]');
      if (!script) {
        script = document.createElement('script');
        script.src = 'https://www.youtube.com/iframe_api';
        script.setAttribute('data-lost-futures-youtube', 'true');
        script.async = true;
        script.onerror = function () {
          if (finished) return;
          finished = true;
          clearTimeout(timeout);
          youtubePromise = null;
          script.remove();
          reject(new Error('Δεν φορτώθηκε το YouTube. Δοκίμασε ξανά ή άνοιξε τον σύνδεσμο.'));
        };
        document.head.appendChild(script);
      }
    });
    return youtubePromise;
  }

  // Official SoundCloud Widget API (https://developers.soundcloud.com/docs/api/html5-widget).
  var soundcloudPromise = null;
  function soundcloudAPI() {
    if (window.SC && typeof window.SC.Widget === 'function') return Promise.resolve(window.SC);
    if (soundcloudPromise) return soundcloudPromise;
    soundcloudPromise = new Promise(function (resolve, reject) {
      var finished = false;
      var script = document.querySelector('script[data-lost-futures-soundcloud]');
      var fail = function (message) {
        if (finished) return;
        finished = true;
        clearTimeout(timeout);
        soundcloudPromise = null;
        if (script) script.remove();
        reject(new Error(message));
      };
      var timeout = setTimeout(function () {
        fail('Το SoundCloud δεν απάντησε. Ίσως μπλοκάρεται περιεχόμενο τρίτων.');
      }, 12000);
      var done = function () {
        if (finished) return;
        if (window.SC && typeof window.SC.Widget === 'function') {
          finished = true;
          clearTimeout(timeout);
          resolve(window.SC);
        } else fail('Το SoundCloud Widget API δεν είναι διαθέσιμο.');
      };
      if (!script) {
        script = document.createElement('script');
        script.src = 'https://w.soundcloud.com/player/api.js';
        script.setAttribute('data-lost-futures-soundcloud', 'true');
        script.async = true;
        document.head.appendChild(script);
      }
      script.addEventListener('load', done);
      script.addEventListener('error', function () {
        fail('Δεν φορτώθηκε το SoundCloud Widget API. Ίσως μπλοκάρεται περιεχόμενο τρίτων.');
      });
    });
    return soundcloudPromise;
  }

  function secondsFrom(value) {
    if (!value) return 0;
    if (/^\d+(?:\.\d+)?$/.test(value)) return Math.max(0, Number(value));
    var clock = String(value).match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/);
    if (clock) return Number(clock[1] || 0) * 3600 + Number(clock[2]) * 60 + Number(clock[3]);
    var match = String(value).match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i);
    return match ? (Number(match[1] || 0) * 3600 + Number(match[2] || 0) * 60 + Number(match[3] || 0)) : 0;
  }

  // Spotify is switched off for now. Set to true to play open.spotify.com links again.
  var ENABLE_SPOTIFY = false;

  function sourceFor(track) {
    var raw = String(track && track.link || '').trim();
    if (!raw) return { type: 'missing' };
    if (/^data:audio\/[a-zA-Z0-9.+-]+(?:;[^,]*)?,/i.test(raw)) return { type: 'audio', url: raw };
    if (ENABLE_SPOTIFY && /^spotify:(track|album|playlist):([A-Za-z0-9]+)$/.test(raw)) {
      var parts = raw.split(':');
      return { type: 'spotify', kind: parts[1], id: parts[2], url: 'https://open.spotify.com/' + parts[1] + '/' + parts[2] };
    }
    var url;
    try { url = new URL(raw, document.baseURI); } catch (_) { return { type: 'invalid' }; }
    if (!['https:', 'http:', 'file:', 'blob:'].includes(url.protocol)) return { type: 'invalid' };
    var host = url.hostname.toLowerCase();
    var youtubeHosts = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com'];
    var id = null;
    if (host === 'youtu.be' || host === 'www.youtu.be') id = url.pathname.split('/').filter(Boolean)[0];
    else if (youtubeHosts.includes(host)) {
      if (url.pathname === '/watch') id = url.searchParams.get('v');
      else {
        var path = url.pathname.split('/').filter(Boolean);
        if (['embed', 'shorts', 'live', 'v'].includes(path[0])) id = path[1];
      }
    }
    if (id && /^[A-Za-z0-9_-]{11}$/.test(id)) {
      var hash = new URLSearchParams(url.hash.replace(/^#/, ''));
      return { type: 'youtube', id: id, url: 'https://www.youtube.com/watch?v=' + id,
        start: secondsFrom(url.searchParams.get('start') || url.searchParams.get('t') || hash.get('t')) };
    }
    if (ENABLE_SPOTIFY && host === 'open.spotify.com') {
      var pathParts = url.pathname.split('/').filter(Boolean);
      if (pathParts[0] && /^intl-/.test(pathParts[0])) pathParts.shift();
      if (pathParts[0] === 'embed') pathParts.shift();
      if (['track', 'album', 'playlist'].includes(pathParts[0]) && /^[A-Za-z0-9]+$/.test(pathParts[1] || '')) {
        return { type: 'spotify', kind: pathParts[0], id: pathParts[1], url: url.href };
      }
    }
    var soundcloud = soundcloudSource(url);
    if (soundcloud) return soundcloud;
    if (/\.(mp3|wav|ogg|m4a|aac|flac|opus|webm)$/i.test(url.pathname) || url.protocol === 'blob:') {
      return { type: 'audio', url: url.href };
    }
    if (['https:', 'http:'].includes(url.protocol)) return { type: 'external', url: url.href };
    return { type: 'invalid' };
  }

  // Only individual SoundCloud tracks are played inline. Profiles, sets (playlists/albums),
  // short links and other pages fall through to an ordinary external link.
  var soundcloudReservedUsers = ['discover', 'stream', 'search', 'upload', 'you', 'settings', 'charts', 'pages',
    'mobile', 'terms-of-use', 'imprint', 'people', 'tags', 'popular', 'jobs', 'messages', 'notifications',
    'signin', 'logout', 'connect', 'pro', 'creator', 'creators', 'artists', 'explore', 'feed', 'genres', 'premium',
    'go', 'oembed', 'player', 'widget', 'apps', 'help', 'press', 'community-guidelines', 'stations', 'library'];
  var soundcloudReservedPaths = ['sets', 'likes', 'tracks', 'albums', 'reposts', 'followers', 'following',
    'comments', 'popular-tracks', 'playlists', 'spotlight', 'toptracks', 'recommended', 'stations', 'tags'];
  function soundcloudSource(url) {
    var host = url.hostname.toLowerCase();
    if (!['https:', 'http:'].includes(url.protocol)) return null;
    if (host === 'w.soundcloud.com' && /^\/player\/?$/.test(url.pathname)) {
      var inner = url.searchParams.get('url');
      if (!inner) return null;
      try { return soundcloudSource(new URL(inner)); } catch (_) { return null; }
    }
    var hash = new URLSearchParams(url.hash.replace(/^#/, ''));
    var start = secondsFrom(hash.get('t') || url.searchParams.get('t'));
    if (host === 'api.soundcloud.com' || host === 'api-v2.soundcloud.com') {
      var apiMatch = url.pathname.match(/^\/tracks\/(\d+)\/?$/);
      if (!apiMatch) return null;
      var secret = url.searchParams.get('secret_token');
      return { type: 'soundcloud', kind: 'track', id: apiMatch[1], start: start,
        url: 'https://api.soundcloud.com/tracks/' + apiMatch[1] + (secret && /^s-[A-Za-z0-9]+$/.test(secret) ? '?secret_token=' + secret : ''),
        pageUrl: null };
    }
    if (!['soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com'].includes(host)) return null;
    var parts = url.pathname.split('/').filter(Boolean);
    var segment = /^[A-Za-z0-9_-]+$/;
    if (parts.length !== 2 && !(parts.length === 3 && /^s-[A-Za-z0-9]+$/.test(parts[2]))) return null;
    if (!segment.test(parts[0]) || !segment.test(parts[1])) return null;
    if (soundcloudReservedUsers.includes(parts[0].toLowerCase()) || soundcloudReservedPaths.includes(parts[1].toLowerCase())) return null;
    var canonical = 'https://soundcloud.com/' + parts.join('/');
    return { type: 'soundcloud', kind: 'track', start: start, url: canonical, pageUrl: canonical };
  }

  function shuffled(indices) {
    var list = indices.slice();
    for (var i = list.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var swap = list[i]; list[i] = list[j]; list[j] = swap;
    }
    return list;
  }

  class ArchivePlayer {
    constructor(options) {
      options = options || {};
      this.container = options.mediaContainer || null;
      this.onState = typeof options.onState === 'function' ? options.onState : function () {};
      this.onNotice = typeof options.onNotice === 'function' ? options.onNotice : function () {};
      this._state = { track: null, queue: [], queueIndex: -1, isPlaying: false, isLoading: false,
        currentTime: 0, duration: 0, volume: 0.65, shuffle: false, repeat: 'none',
        provider: null, error: null, needsEmbed: false, canControl: false, canSeek: false, embedOnly: false, sourceUrl: null };
      this._audio = null;
      this._youtube = null;
      this._youtubeReady = false;
      this._spotifyFrame = null;
      this._soundcloud = null;
      this._soundcloudFrame = null;
      this._soundcloudReady = false;
      this._playTimeout = null;
      this._poll = null;
      this._retry = null;
      this._loadTimeout = null;
      this._token = 0;
      this._destroyed = false;
      this._wantedPlay = false;
      this._endedHandled = false;
      this._past = [];
      this._future = [];
      this._bag = [];
      this._failedIndices = new Set();
      this._automaticSelection = false;
      this._source = null;
      this._emit();
    }

    get state() { return Object.assign({}, this._state, { queue: this._state.queue.slice() }); }

    _emit() {
      if (this._destroyed) return;
      try { this.onState(this.state); } catch (error) { console.error('Archive player UI update:', error); }
    }

    _notice(message) {
      try { this.onNotice(message); } catch (error) { console.error('Archive player notice:', error); }
    }

    _resetBag() {
      var current = this._state.queueIndex;
      this._bag = shuffled(this._state.queue.map(function (_, i) { return i; }).filter(function (i) { return i !== current; }));
    }

    _disposeMedia() {
      clearInterval(this._poll); this._poll = null;
      clearTimeout(this._retry); this._retry = null;
      clearTimeout(this._loadTimeout); this._loadTimeout = null;
      if (this._audio) {
        var audio = this._audio; this._audio = null;
        audio.pause();
        audio.removeAttribute('src');
        try { audio.load(); } catch (_) { /* Removing a source can abort a pending play request. */ }
      }
      if (this._youtube) {
        try { this._youtube.destroy(); } catch (_) { /* A not-yet-ready player can already be disposed. */ }
        this._youtube = null;
      }
      this._youtubeReady = false;
      this._spotifyFrame = null;
      clearTimeout(this._playTimeout); this._playTimeout = null;
      if (this._soundcloud) {
        var widget = this._soundcloud; this._soundcloud = null;
        var Events = window.SC && window.SC.Widget && window.SC.Widget.Events;
        try { widget.pause(); } catch (_) { /* The iframe may already be gone. */ }
        if (Events) Object.keys(Events).forEach(function (key) { try { widget.unbind(Events[key]); } catch (_) {} });
      }
      if (this._soundcloudFrame) {
        // Removing the iframe ends any SoundCloud playback before the next provider starts.
        this._soundcloudFrame.src = 'about:blank';
        this._soundcloudFrame.remove();
        this._soundcloudFrame = null;
      }
      this._soundcloudReady = false;
      if (this.container) this.container.replaceChildren();
    }

    setQueue(tracks, options) {
      options = options || {};
      var queue = Array.isArray(tracks) ? tracks.filter(function (t) { return t && typeof t === 'object'; }) : [];
      this._state.queue = queue.slice();
      this._past = []; this._future = [];
      this._failedIndices.clear();
      if (!queue.length) {
        ++this._token;
        this._disposeMedia(); this._wantedPlay = false;
        Object.assign(this._state, { track: null, queueIndex: -1, isPlaying: false, isLoading: false,
          currentTime: 0, duration: 0, provider: null, error: null, needsEmbed: false, canControl: false, canSeek: false,
          embedOnly: false, sourceUrl: null });
        this._bag = []; this._emit(); return;
      }
      var index = Math.floor(clamp(options.startIndex || 0, 0, queue.length - 1));
      this._state.queueIndex = index;
      this._resetBag();
      this._select(index, !!options.autoplay, false);
    }

    playTrack(track, queue) {
      if (!track || typeof track !== 'object') return;
      var list = Array.isArray(queue) && queue.length ? queue.filter(function (item) { return item && typeof item === 'object'; }) : this._state.queue.slice();
      var index = list.findIndex(function (item) { return item === track || (item.id && item.id === track.id); });
      if (index < 0) { list.push(track); index = list.length - 1; }
      var same = this._state.track && this._state.track.id === track.id && this._state.track.link === track.link;
      this._state.queue = list;
      this._state.queueIndex = index;
      this._past = []; this._future = [];
      this._failedIndices.clear();
      this._resetBag();
      if (same && !this._state.error && this._source) { this._emit(); this.play(); return; }
      this._select(index, true, false);
    }

    _select(index, autoplay, automatic) {
      if (this._destroyed || !this._state.queue[index]) return;
      var token = ++this._token;
      this._disposeMedia();
      this._wantedPlay = autoplay;
      this._automaticSelection = !!automatic;
      this._endedHandled = false;
      var track = this._state.queue[index];
      this._source = sourceFor(track);
      var type = this._source.type;
      Object.assign(this._state, { track: track, queueIndex: index, isPlaying: false,
        isLoading: ['audio', 'youtube', 'soundcloud'].includes(type), currentTime: 0, duration: 0,
        provider: type, error: null, needsEmbed: ['youtube', 'spotify', 'soundcloud'].includes(type),
        canControl: ['audio', 'youtube', 'soundcloud'].includes(type), canSeek: ['audio', 'youtube'].includes(type),
        embedOnly: type === 'spotify', sourceUrl: ['youtube', 'spotify', 'soundcloud'].includes(type) ? (this._source.pageUrl || this._source.url) : null });
      this._emit();
      if (type === 'audio') this._loadAudio(token);
      else if (type === 'youtube') this._loadYouTube(token);
      else if (type === 'spotify') this._loadSpotify(token);
      else if (type === 'soundcloud') this._loadSoundCloud(token);
      else if (type === 'external') {
        this._wantedPlay = false;
        this._state.error = 'Η υπηρεσία ανοίγει από τον σύνδεσμο του κομματιού. Η αυτόματη αναπαραγωγή δεν είναι διαθέσιμη εδώ.';
        this._emit(); if (autoplay) this._notice(this._state.error);
      } else {
        this._fail(type === 'missing' ? 'Δεν έχει προστεθεί σύνδεσμος ακρόασης για αυτό το κομμάτι.' : 'Ο σύνδεσμος ακρόασης δεν είναι έγκυρος.', token);
      }
    }

    _loadAudio(token) {
      var audio = new Audio();
      this._audio = audio;
      audio.preload = 'metadata';
      audio.volume = this._state.volume;
      var active = () => token === this._token && this._audio === audio && !this._destroyed;
      var update = () => {
        if (!active()) return;
        this._state.currentTime = Math.max(0, Number(audio.currentTime) || 0);
        this._state.duration = finite(audio.duration);
        this._emit();
      };
      audio.addEventListener('loadedmetadata', () => {
        if (!active()) return;
        this._state.isLoading = false; update();
      });
      audio.addEventListener('durationchange', update);
      audio.addEventListener('timeupdate', update);
      audio.addEventListener('playing', () => {
        if (!active()) return;
        this._state.isPlaying = true; this._state.isLoading = false; this._state.error = null;
        this._failedIndices.clear(); this._emit();
      });
      audio.addEventListener('waiting', () => {
        if (!active()) return;
        this._state.isLoading = this._wantedPlay; this._emit();
      });
      audio.addEventListener('pause', () => {
        if (!active()) return;
        this._state.isPlaying = false; this._state.isLoading = false; update();
      });
      audio.addEventListener('ended', () => {
        if (!active()) return;
        this._state.isPlaying = false; this._state.isLoading = false; update(); this._onEnded();
      });
      audio.addEventListener('error', () => {
        if (!active()) return;
        this._fail('Δεν φορτώθηκε το ηχητικό αρχείο. Έλεγξε τον σύνδεσμο ή επίλεξε άλλο κομμάτι.', token);
      });
      // Only our build supplies this map; imported track URLs still go through sourceFor.
      var assets = window.FISHER_ASSETS;
      var bundled = assets && Object.prototype.hasOwnProperty.call(assets, this._state.track.link) ? assets[this._state.track.link] : null;
      audio.src = typeof bundled === 'string' && /^data:audio\/[a-zA-Z0-9.+-]+(?:;[^,]*)?,/i.test(bundled) ? bundled : this._source.url;
      audio.load();
      if (this._wantedPlay) this._playAudio(token);
    }

    _playAudio(token) {
      if (!this._audio) return;
      var audio = this._audio;
      this._state.isLoading = true; this._emit();
      var promise = audio.play();
      if (promise && typeof promise.catch === 'function') promise.catch((error) => {
        if (token !== this._token || audio !== this._audio || error.name === 'AbortError') return;
        if (error.name === 'NotAllowedError') {
          this._wantedPlay = false;
          this._state.isPlaying = false; this._state.isLoading = false;
          this._notice('Πάτησε Play για να επιτρέψεις την αναπαραγωγή ήχου.'); this._emit();
        } else this._fail('Η αναπαραγωγή του αρχείου δεν είναι διαθέσιμη σε αυτόν τον browser.', token);
      });
    }

    async _loadYouTube(token) {
      if (!this.container) { this._fail('Δεν υπάρχει ορατός χώρος για τον player του YouTube.', token); return; }
      try {
        var YT = await youtubeAPI();
        if (token !== this._token || this._destroyed) return;
        var mount = document.createElement('div');
        mount.id = 'lf-youtube-' + (++nextMountId);
        this.container.replaceChildren(mount);
        var variables = { playsinline: 1, controls: 1, autoplay: 0, rel: 0 };
        if (/^https?:$/.test(location.protocol)) variables.origin = location.origin;
        this._loadTimeout = setTimeout(() => {
          if (token === this._token && !this._youtubeReady) this._fail('Ο player του YouTube δεν αποκρίθηκε. Άνοιξε τον σύνδεσμο ή δοκίμασε ξανά.', token);
        }, 16000);
        this._youtube = new YT.Player(mount, {
          width: '100%', height: '225', videoId: this._source.id, playerVars: variables,
          events: {
            onReady: (event) => {
              if (token !== this._token || this._destroyed) return;
              clearTimeout(this._loadTimeout); this._loadTimeout = null;
              this._youtubeReady = true;
              var iframe = event.target.getIframe();
              iframe.title = 'YouTube — ' + String(this._state.track.title || 'Music player');
              iframe.style.minHeight = '200px'; iframe.style.minWidth = '200px'; iframe.style.width = '100%';
              iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
              event.target.setVolume(Math.round(this._state.volume * 100));
              var target = { videoId: this._source.id, startSeconds: this._source.start || 0 };
              if (this._wantedPlay) event.target.loadVideoById(target);
              else { event.target.cueVideoById(target); this._state.isLoading = false; this._emit(); }
              this._poll = setInterval(() => {
                if (token !== this._token || !this._youtubeReady) return;
                try {
                  this._state.currentTime = Math.max(0, Number(this._youtube.getCurrentTime()) || 0);
                  this._state.duration = finite(this._youtube.getDuration());
                  this._emit();
                } catch (_) { /* Provider may be between iframe states. */ }
              }, 400);
            },
            onStateChange: (event) => {
              if (token !== this._token || this._destroyed) return;
              if (event.data === 1) {
                this._state.isPlaying = true; this._state.isLoading = false; this._state.error = null;
                this._wantedPlay = true; this._failedIndices.clear();
              } else if (event.data === 2 || event.data === 5) {
                this._state.isPlaying = false; this._state.isLoading = false;
                if (event.data === 2) this._wantedPlay = false;
              } else if (event.data === 3) {
                this._state.isPlaying = false; this._state.isLoading = this._wantedPlay;
              } else if (event.data === 0) {
                this._state.isPlaying = false; this._state.isLoading = false;
                this._emit(); this._onEnded(); return;
              }
              this._emit();
            },
            onAutoplayBlocked: () => {
              if (token !== this._token) return;
              this._wantedPlay = false; this._state.isPlaying = false; this._state.isLoading = false;
              this._notice('Πάτησε Play στον ορατό player του YouTube για να ξεκινήσει η αναπαραγωγή.'); this._emit();
            },
            onError: (event) => {
              if (token !== this._token) return;
              var messages = {
                2: 'Το YouTube video ID δεν είναι έγκυρο.',
                5: 'Το YouTube δεν μπορεί να αναπαράγει αυτό το βίντεο στον browser.',
                100: 'Το βίντεο δεν είναι διαθέσιμο ή είναι ιδιωτικό.',
                101: 'Ο δημιουργός δεν επιτρέπει την ενσωμάτωση αυτού του βίντεο.',
                150: 'Ο δημιουργός δεν επιτρέπει την ενσωμάτωση αυτού του βίντεο.',
                153: 'Το YouTube δεν αναγνώρισε την προέλευση της σελίδας. Δοκίμασε την έκδοση σε HTTP/HTTPS ή άνοιξε τον σύνδεσμο.'
              };
              this._fail(messages[event.data] || 'Η αναπαραγωγή από το YouTube δεν είναι διαθέσιμη.', token);
            }
          }
        });
      } catch (error) {
        if (token === this._token) this._fail(error.message || 'Δεν φορτώθηκε το YouTube.', token);
      }
    }

    _loadSpotify(token) {
      if (!this.container) { this._fail('Δεν υπάρχει χώρος για το Spotify embed.', token); return; }
      var frame = document.createElement('iframe');
      frame.src = 'https://open.spotify.com/embed/' + this._source.kind + '/' + this._source.id + '?theme=0';
      frame.title = 'Spotify — ' + String(this._state.track.title || 'Music player');
      frame.width = '100%'; frame.height = this._source.kind === 'track' ? '152' : '352';
      frame.style.border = '0'; frame.style.minWidth = '280px'; frame.style.borderRadius = '8px';
      frame.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      this._spotifyFrame = frame;
      this.container.replaceChildren(frame);
      this._state.isLoading = false;
      this._state.isPlaying = false;
      this._state.canControl = false; this._state.canSeek = false;
      this._wantedPlay = false;
      this._emit();
      this._notice('Το Spotify ανοίγει στον δικό του player. Η αναπαραγωγή ελέγχεται από τα κουμπιά του embed.');
    }

    _soundcloudFrameFor(token) {
      var params = new URLSearchParams({
        url: this._source.url, auto_play: 'false', visual: 'false', show_artwork: 'true',
        hide_related: 'true', show_comments: 'false', show_reposts: 'false', show_teaser: 'false',
        sharing: 'true', buying: 'true', download: 'false', single_active: 'true', color: '#c2412d'
      });
      var frame = document.createElement('iframe');
      frame.id = 'lf-soundcloud-' + (++nextMountId);
      frame.className = 'soundcloud-embed';
      frame.src = 'https://w.soundcloud.com/player/?' + params.toString();
      frame.title = 'SoundCloud — ' + String(this._state.track.title || 'Music player');
      frame.width = '100%'; frame.height = '166';
      frame.setAttribute('scrolling', 'no');
      frame.setAttribute('frameborder', 'no');
      frame.allow = 'autoplay; encrypted-media';
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      frame.addEventListener('error', () => {
        if (token === this._token && this._soundcloudFrame === frame) this._fail('Το SoundCloud embed δεν φορτώθηκε. Άνοιξε τον σύνδεσμο στο SoundCloud.', token);
      });
      this._soundcloudFrame = frame;
      this.container.replaceChildren(frame);
      return frame;
    }

    async _loadSoundCloud(token) {
      if (!this.container) { this._fail('Δεν υπάρχει ορατός χώρος για τον player του SoundCloud.', token); return; }
      var frame = this._soundcloudFrameFor(token);
      var SC;
      try {
        SC = await soundcloudAPI();
      } catch (error) {
        if (token !== this._token || this._destroyed) return;
        // Without the Widget API the visible embed still works with SoundCloud's own controls.
        Object.assign(this._state, { isLoading: false, isPlaying: false, canControl: false, canSeek: false, embedOnly: true });
        this._wantedPlay = false;
        this._emit();
        this._notice((error && error.message ? error.message + ' ' : '') + 'Χρησιμοποίησε τα χειριστήρια μέσα στο SoundCloud embed ή άνοιξε τον σύνδεσμο.');
        return;
      }
      if (token !== this._token || this._destroyed || this._soundcloudFrame !== frame) return;
      var widget;
      try { widget = SC.Widget(frame); }
      catch (_) { this._fail('Ο player του SoundCloud δεν ξεκίνησε.', token); return; }
      this._soundcloud = widget;
      var Events = SC.Widget.Events;
      var active = () => token === this._token && this._soundcloud === widget && !this._destroyed;
      var startApplied = !(this._source.start > 0);
      this._loadTimeout = setTimeout(() => {
        if (active() && !this._soundcloudReady) this._fail('Ο player του SoundCloud δεν αποκρίθηκε. Το κομμάτι μπορεί να μην επιτρέπει ενσωμάτωση ή να μπλοκάρεται περιεχόμενο τρίτων.', token);
      }, 15000);
      var readDuration = () => {
        widget.getDuration((ms) => {
          if (!active()) return;
          var seconds = finite(ms) / 1000;
          if (seconds) { this._state.duration = seconds; this._state.canSeek = true; this._emit(); }
        });
      };
      var checkSound = (attempt) => {
        widget.getCurrentSound((sound) => {
          if (!active()) return;
          if (!sound) {
            if (attempt < 3) { this._retry = setTimeout(() => { if (active()) checkSound(attempt + 1); }, 700); return; }
            this._fail('Το κομμάτι δεν είναι διαθέσιμο στο SoundCloud (αφαιρέθηκε, είναι ιδιωτικό ή περιορίζεται στην περιοχή σου).', token);
            return;
          }
          if (sound.streamable === false || sound.embeddable_by === 'none') {
            this._fail('Ο δημιουργός δεν επιτρέπει την αναπαραγωγή αυτού του κομματιού εκτός SoundCloud.', token);
            return;
          }
          if (sound.policy === 'SNIP' || (sound.full_duration && sound.duration && sound.full_duration > sound.duration + 1000)) {
            this._notice('Το SoundCloud επιτρέπει εδώ μόνο απόσπασμα αυτού του κομματιού.');
          }
          readDuration();
          this._state.isLoading = this._wantedPlay;
          this._emit();
          if (this._wantedPlay) this._playSoundCloud(token);
        });
      };
      widget.bind(Events.READY, () => {
        if (!active() || this._soundcloudReady) return;
        clearTimeout(this._loadTimeout); this._loadTimeout = null;
        this._soundcloudReady = true;
        try { widget.setVolume(Math.round(this._state.volume * 100)); } catch (_) {}
        checkSound(0);
      });
      widget.bind(Events.PLAY, () => {
        if (!active()) return;
        clearTimeout(this._playTimeout); this._playTimeout = null;
        Object.assign(this._state, { isPlaying: true, isLoading: false, error: null });
        this._wantedPlay = true; this._endedHandled = false; this._failedIndices.clear();
        if (!startApplied) { startApplied = true; try { widget.seekTo(this._source.start * 1000); } catch (_) {} }
        if (!this._state.duration) readDuration();
        this._emit();
      });
      widget.bind(Events.PLAY_PROGRESS, (event) => {
        if (!active() || !event) return;
        this._state.currentTime = Math.max(0, Number(event.currentPosition) || 0) / 1000;
        this._emit();
      });
      widget.bind(Events.SEEK, (event) => {
        if (!active() || !event) return;
        this._state.currentTime = Math.max(0, Number(event.currentPosition) || 0) / 1000;
        this._emit();
      });
      widget.bind(Events.PAUSE, () => {
        if (!active()) return;
        clearTimeout(this._playTimeout); this._playTimeout = null;
        this._state.isPlaying = false; this._state.isLoading = false;
        this._wantedPlay = false;
        this._emit();
      });
      widget.bind(Events.FINISH, () => {
        if (!active()) return;
        clearTimeout(this._playTimeout); this._playTimeout = null;
        this._state.isPlaying = false; this._state.isLoading = false;
        if (this._state.duration) this._state.currentTime = this._state.duration;
        this._emit(); this._onEnded();
      });
      widget.bind(Events.ERROR, () => {
        if (!active()) return;
        this._fail('Η αναπαραγωγή από το SoundCloud δεν είναι διαθέσιμη για αυτό το κομμάτι.', token);
      });
    }

    _playSoundCloud(token) {
      if (!this._soundcloud || !this._soundcloudReady) return;
      this._state.isLoading = true; this._emit();
      try { this._soundcloud.play(); }
      catch (_) { this._fail('Ο player του SoundCloud δεν είναι έτοιμος.', token); return; }
      clearTimeout(this._playTimeout);
      // Browsers may refuse to start audio inside a third-party frame without a click there.
      this._playTimeout = setTimeout(() => {
        if (token !== this._token || this._state.isPlaying) return;
        this._wantedPlay = false; this._state.isLoading = false; this._emit();
        this._notice('Πάτησε Play στον ορατό player του SoundCloud για να ξεκινήσει η αναπαραγωγή.');
      }, 8000);
    }

    _fail(message, token) {
      if (token !== this._token || this._destroyed) return;
      clearTimeout(this._loadTimeout); this._loadTimeout = null;
      clearTimeout(this._playTimeout); this._playTimeout = null;
      this._failedIndices.add(this._state.queueIndex);
      this._state.error = message; this._state.isPlaying = false; this._state.isLoading = false;
      this._wantedPlay = false;
      this._emit(); this._notice(message);
      if (!this._automaticSelection || this._state.queue.length < 2) return;
      var next = this._findNext(true, true);
      if (next < 0) return;
      this._retry = setTimeout(() => {
        if (token !== this._token || this._destroyed) return;
        this._past.push(this._state.queueIndex);
        this._select(next, true, true);
      }, 650);
    }

    play() {
      if (this._destroyed) return;
      if (!this._state.track) {
        if (this._state.queue.length) this._select(0, true, false);
        return;
      }
      if (this._state.error && ['audio', 'youtube', 'soundcloud'].includes(this._state.provider)) {
        this._select(this._state.queueIndex, true, false); return;
      }
      this._wantedPlay = true; this._endedHandled = false;
      if (this._state.provider === 'audio') this._playAudio(this._token);
      else if (this._state.provider === 'youtube') {
        if (this._youtubeReady) {
          try { this._youtube.playVideo(); this._state.isLoading = true; this._emit(); }
          catch (_) { this._fail('Ο player του YouTube δεν είναι έτοιμος.', this._token); }
        }
      } else if (this._state.provider === 'soundcloud' && !this._state.embedOnly) {
        // Before READY the request is remembered and honoured when the widget is ready.
        if (this._soundcloudReady) this._playSoundCloud(this._token);
        else { this._state.isLoading = true; this._emit(); }
      } else if (this._state.provider === 'soundcloud') {
        this._wantedPlay = false;
        if (this._soundcloudFrame) this._soundcloudFrame.focus();
        this._notice('Χρησιμοποίησε το Play μέσα στο SoundCloud embed.');
      } else if (this._state.provider === 'spotify') {
        this._wantedPlay = false;
        if (this._spotifyFrame) this._spotifyFrame.focus();
        this._notice('Χρησιμοποίησε το Play μέσα στο Spotify embed.');
      } else {
        this._wantedPlay = false;
        this._notice(this._state.error || 'Άνοιξε τον σύνδεσμο του κομματιού για ακρόαση.');
      }
    }

    pause() {
      this._wantedPlay = false;
      clearTimeout(this._retry); this._retry = null;
      if (this._audio) this._audio.pause();
      if (this._youtube && this._youtubeReady) { try { this._youtube.pauseVideo(); } catch (_) {} }
      clearTimeout(this._playTimeout); this._playTimeout = null;
      if (this._soundcloud && this._soundcloudReady) { try { this._soundcloud.pause(); } catch (_) {} }
      else if (this._soundcloudFrame && this._state.embedOnly) {
        // Without the Widget API, reloading the visible embed is the only way to stop it.
        this._soundcloudFrame.src = this._soundcloudFrame.src;
      }
      if (this._spotifyFrame) {
        // The basic embed has no observable playback state. Reloading stops its media.
        this._spotifyFrame.src = this._spotifyFrame.src;
      }
      this._state.isPlaying = false; this._state.isLoading = false; this._emit();
    }

    toggle() {
      if (this._state.isPlaying || this._wantedPlay) this.pause();
      else this.play();
    }

    _findNext(automatic, skippingFailure) {
      var length = this._state.queue.length;
      if (!length) return -1;
      var current = this._state.queueIndex;
      if (automatic && !skippingFailure && this._state.repeat === 'one') return current;
      if (this._state.shuffle) {
        while (this._future.length && !skippingFailure) {
          var future = this._future.pop();
          if (future !== current) return future;
        }
        if (!this._bag.length) {
          if (this._state.repeat !== 'all') return -1;
          this._resetBag();
          if (length === 1 && !skippingFailure) return 0;
        }
        while (this._bag.length) {
          var candidate = this._bag.pop();
          if (candidate !== current && (!skippingFailure || !this._failedIndices.has(candidate))) return candidate;
        }
        return -1;
      }
      for (var offset = 1; offset <= length; offset++) {
        var index = current + offset;
        if (index >= length) {
          if (this._state.repeat !== 'all') return -1;
          index %= length;
        }
        if (!skippingFailure || !this._failedIndices.has(index)) return index;
      }
      return -1;
    }

    _onEnded() {
      if (this._endedHandled) return;
      this._endedHandled = true;
      var next = this._findNext(true, false);
      if (next < 0) {
        this._wantedPlay = false; this._state.isPlaying = false; this._state.isLoading = false;
        this._emit(); return;
      }
      if (next !== this._state.queueIndex) this._past.push(this._state.queueIndex);
      this._select(next, true, true);
    }

    next() {
      var next = this._findNext(false, false);
      if (next < 0) { this._notice('Έφτασες στο τέλος της ουράς. Ενεργοποίησε Repeat all για επανάληψη.'); return; }
      var autoplay = this._state.isPlaying || this._wantedPlay;
      this._past.push(this._state.queueIndex);
      this._select(next, autoplay, false);
    }

    previous() {
      if (!this._state.track) return;
      if (this._state.currentTime > 3 && this._state.canSeek) { this.seek(0); return; }
      var current = this._state.queueIndex;
      var previous = this._past.length ? this._past.pop() : current - 1;
      if (previous < 0) previous = this._state.repeat === 'all' ? this._state.queue.length - 1 : 0;
      if (this._state.shuffle) this._future.push(current);
      var autoplay = this._state.isPlaying || this._wantedPlay;
      this._select(previous, autoplay, false);
    }

    seek(seconds) {
      if (!this._state.canSeek) return;
      var target = clamp(seconds, 0, this._state.duration || 86400);
      try {
        if (this._audio) this._audio.currentTime = target;
        else if (this._youtube && this._youtubeReady) this._youtube.seekTo(target, true);
        else if (this._soundcloud && this._soundcloudReady) this._soundcloud.seekTo(Math.round(target * 1000));
        else return;
        this._endedHandled = false; this._state.currentTime = target; this._emit();
      } catch (_) { this._notice('Η μετακίνηση δεν είναι ακόμη διαθέσιμη για αυτό το κομμάτι.'); }
    }

    setVolume(value) {
      this._state.volume = clamp(value, 0, 1);
      if (this._audio) this._audio.volume = this._state.volume;
      if (this._youtube && this._youtubeReady) {
        try { this._youtube.setVolume(Math.round(this._state.volume * 100)); } catch (_) {}
      }
      if (this._soundcloud && this._soundcloudReady) {
        try { this._soundcloud.setVolume(Math.round(this._state.volume * 100)); } catch (_) {}
      }
      this._emit();
    }

    setShuffle(value) {
      this._state.shuffle = !!value;
      this._future = []; this._resetBag(); this._emit();
    }

    setRepeat(value) {
      if (!['none', 'all', 'one'].includes(value)) return;
      this._state.repeat = value; this._emit();
    }

    destroy() {
      ++this._token;
      this._destroyed = true;
      this._wantedPlay = false;
      this._disposeMedia();
      this._state.queue = []; this._state.track = null;
    }
  }

  ArchivePlayer.sourceFor = sourceFor;
  window.ArchivePlayer = ArchivePlayer;
})();


/* Archive interface */
/* FISHER / LOST FUTURES — public, read-only catalogue; browser-local favourites. */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const folded = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const compare = (a, b) => String(a || '').localeCompare(String(b || ''), ['el', 'en'], {numeric:true, sensitivity:'base'});
  const unique = values => [...new Set(values.filter(Boolean))];
  const catalogueURL = './archive.json';
  const favoritesKey = 'lost-futures.favorites.v1';
  const iconPaths = {
    play:'<path d="m9 5 11 7-11 7Z"/>', pause:'<path d="M8 5h3v14H8zM15 5h3v14h-3z"/>',
    previous:'<path d="M6 5v14M19 5 8 12l11 7Z"/>', next:'<path d="M18 5v14M5 5l11 7-11 7Z"/>',
    heart:'<path d="M20.5 4.8a5.1 5.1 0 0 0-7.2 0L12 6.1l-1.3-1.3a5.1 5.1 0 0 0-7.2 7.2L12 20.5l8.5-8.5a5.1 5.1 0 0 0 0-7.2Z"/>',
    shuffle:'<path d="M3 6h3c5 0 7 12 12 12h3M17 14l4 4-4 4M3 18h3c2 0 3-2 4-4M14 8c1-1 2-2 4-2h3M17 2l4 4-4 4"/>',
    repeat:'<path d="m17 2 4 4-4 4M3 11V8a2 2 0 0 1 2-2h16M7 22l-4-4 4-4M21 13v3a2 2 0 0 1-2 2H3"/>',
    volume:'<path d="m11 5-6 4H2v6h3l6 4ZM15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14"/>',
    queue:'<path d="M3 5h18M3 11h18M3 17h10m4-2 4 3-4 3Z"/>',
    grid:'<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>',
    list:'<path d="M8 5h13M8 12h13M8 19h13M3 5h.01M3 12h.01M3 19h.01"/>',
    timeline:'<path d="M4 4v16M4 8h6M4 16h6M10 5h10v6H10zM10 13h7v6h-7z"/>',
    book:'<path d="M12 5C8 2 4 3 2 4v16c4-2 7-1 10 1 3-2 6-3 10-1V4c-4-2-7-1-10 1Zm0 0v16"/>',
    radio:'<path d="m4 8 16-6M3 8h18v13H3zM7 12h.01M11 12h6M11 16h6"/><circle cx="7" cy="16" r="1.5"/>',
    search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    sliders:'<path d="M4 3v18M12 3v18M20 3v18M1 7h6M9 16h6M17 10h6"/>',
    close:'<path d="m6 6 12 12M6 18 18 6"/>', upload:'<path d="M12 16V3m-5 5 5-5 5 5M3 16v5h18v-5"/>',
    download:'<path d="M12 3v13m-5-5 5 5 5-5M3 16v5h18v-5"/>',
    arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>', external:'<path d="M14 3h7v7M21 3 10 14M10 3H3v18h18v-7"/>',
    disc:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M7 9a6 6 0 0 1 2-2m6 10a6 6 0 0 0 2-2"/>',
    lyrics:'<path d="M4 4h16v16H4zM8 8h8M8 12h8M8 16h5"/>'
  };
  const icon = name => '<svg viewBox="0 0 24 24" aria-hidden="true">' + (iconPaths[name] || iconPaths.disc) + '</svg>';
  function hydrateIcons(root = document) {
    root.querySelectorAll('[data-icon]').forEach(node => { node.innerHTML = icon(node.dataset.icon); });
  }
  const state = {
    view: ['store','index','timeline','essays','radio'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'store',
    query:'', genre:'', decade:'', essay:'', theme:'', favorites:false,
    sort:'book', tlPage:{}, indexTab:'tracks', selectedEssay:null, radioMode:'book',
    favoriteTracks:new Set(), favoriteAlbums:new Set()
  };
  let catalog;
  let trackMap;
  let albumMap;
  let essayMap;
  let player = null;
  let toastTimer;
  let lastPlayerSignature = '';
  let lastQueueSignature = '';
  let recordId = null;
  let isSeeking = false;
  let eventsReady = false;

  function notify(message) {
    $('toast').textContent = message;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, 6500);
  }
  async function loadPublishedCatalog() {
    if (location.protocol === 'file:') {
      throw new Error('Αυτή η έκδοση διαβάζει το archive.json από τη διεύθυνση του site. Άνοιξε τη σελίδα μέσω GitHub Pages ή ενός web server.');
    }
    let response;
    try { response = await fetch(catalogueURL, {cache:'no-cache'}); }
    catch (_) { throw new Error('Δεν ήταν δυνατή η σύνδεση για τη φόρτωση του καταλόγου. Έλεγξε τη σύνδεσή σου και δοκίμασε ξανά.'); }
    if (!response.ok) throw new Error('Το archive.json δεν ήταν διαθέσιμο (HTTP '+response.status+'). Το αρχείο πρέπει να βρίσκεται στον ίδιο φάκελο με το index.html.');
    let data;
    try { data = await response.json(); }
    catch (_) { throw new Error('Το archive.json δεν περιέχει έγκυρο JSON. Χρειάζεται διόρθωση του δημοσιευμένου αρχείου.'); }
    catalog = FisherData.normalize(data);
    rebuildMaps();
    return catalog;
  }
  function loadFavorites() {
    try {
      const saved = JSON.parse(localStorage.getItem(favoritesKey) || '{}');
      state.favoriteTracks = new Set(Array.isArray(saved.tracks) ? saved.tracks : []);
      state.favoriteAlbums = new Set(Array.isArray(saved.albums) ? saved.albums : []);
    } catch (_) { /* Browsing remains available without local storage. */ }
  }
  function rebuildMaps() {
    trackMap = new Map(catalog.tracks.map(item => [item.id, item]));
    albumMap = new Map(catalog.albums.map(item => [item.id, item]));
    essayMap = new Map(catalog.essays.map(item => [item.id, item]));
    // chapters with no records (no albums) are hidden from the reading view
    catalog.readable = catalog.essays.filter(item => item.albumIds.length > 0);
    if (!catalog.readable.some(item => item.id === state.selectedEssay)) state.selectedEssay = catalog.readable[0]?.id || null;
  }
  function saveFavorites() {
    try {
      localStorage.setItem(favoritesKey, JSON.stringify({tracks:[...state.favoriteTracks], albums:[...state.favoriteAlbums]}));
    } catch (_) { notify('Τα αγαπημένα λειτουργούν για αυτή την επίσκεψη. Ο browser δεν επέτρεψε την αποθήκευσή τους.'); }
  }
  function likedTrack(track) {
    return state.favoriteTracks.has(track.id) || state.favoriteAlbums.has(track.albumId) || (track.albumIds || []).some(id => state.favoriteAlbums.has(id));
  }
  function favoriteCount() {
    return catalog.tracks.filter(t => state.favoriteTracks.has(t.id)).length + catalog.albums.filter(a => state.favoriteAlbums.has(a.id)).length;
  }
  const trackYear = item => item.year === null || item.year === undefined ? '—' : item.year;
  const belongsToDecade = item => !state.decade || (item.year != null && String(Math.floor(item.year / 10) * 10) === state.decade);
  const hasGenre = item => !state.genre || (item.genres || [item.genre]).includes(state.genre);
  const hasTheme = item => !state.theme || (item.tags || []).includes(state.theme);
  function textMatches(values) { return !state.query || folded(values.join(' ')).includes(folded(state.query)); }
  function matchesTrack(track, options = {}) {
    return hasGenre(track) && hasTheme(track) && belongsToDecade(track)
      && (!state.essay || track.essayIds.includes(state.essay))
      && (!options.essayId || track.essayIds.includes(options.essayId))
      && (!state.favorites || likedTrack(track))
      && textMatches([track.title, track.artist, track.album, track.genre, ...track.tags, ...track.essayTitles]);
  }
  function albumOrder(album) {
    return Math.min(...album.trackIds.map(id => trackMap.get(id)?.firstOrder ?? Infinity), ...album.essayIds.map(id => (essayMap.get(id)?.order || 0) * 1000000));
  }
  function sortItems(items, kind = 'track', forcedSort) {
    return items.slice().sort((a, b) => {
      const mode = forcedSort || state.sort;
      if (mode === 'year-asc' || mode === 'year-desc') {
        if (a.year == null && b.year != null) return 1;
        if (b.year == null && a.year != null) return -1;
        const difference = (a.year || 0) - (b.year || 0);
        if (difference) return mode === 'year-desc' ? -difference : difference;
      }
      if (mode === 'artist') return compare(a.artist || a.name, b.artist || b.name) || compare(a.title, b.title);
      if (mode === 'album') return compare(a.album || a.title, b.album || b.title) || compare(a.title,b.title);
      if (mode === 'title') return compare(a.title || a.name, b.title || b.name) || compare(a.artist, b.artist);
      return (kind === 'album' ? albumOrder(a) - albumOrder(b) : (a.firstOrder || 0) - (b.firstOrder || 0)) || compare(a.title, b.title);
    });
  }
  function filteredTracks(options) { return sortItems(catalog.tracks.filter(track => matchesTrack(track, options))); }
  function filteredAlbums() {
    return sortItems(catalog.albums.filter(album => {
      const children=album.trackIds.map(id=>trackMap.get(id)).filter(Boolean);
      return (hasGenre(album) || children.some(hasGenre)) && (hasTheme(album) || children.some(hasTheme)) && belongsToDecade(album)
      && (!state.essay || album.essayIds.includes(state.essay))
      && (!state.favorites || state.favoriteAlbums.has(album.id) || album.trackIds.some(id => state.favoriteTracks.has(id)))
      && textMatches([album.title, album.artist, album.genre, ...album.tags, ...children.flatMap(track => [track.title,track.genre,...track.tags]), ...album.essayIds.map(id => essayMap.get(id)?.title)]);
    }), 'album');
  }
  function artistOnlyEssayIds(artist) {
    return artist.essayIds.filter(id=>!artist.albumIds.some(albumId=>albumMap.get(albumId)?.essayIds.includes(id)) && !artist.trackIds.some(trackId=>trackMap.get(trackId)?.essayIds.includes(id)));
  }
  function matchesBareArtist(artist, essayId = state.essay) {
    const ids=artistOnlyEssayIds(artist).filter(id=>!essayId || id===essayId);
    return Boolean(ids.length) && !state.theme && !state.decade && !state.favorites
      && (!state.genre || artist.genres.includes(state.genre))
      && textMatches([artist.name,...ids.map(id=>essayMap.get(id)?.title)]);
  }
  function filteredArtists() {
    const albums = new Set(filteredAlbums().map(a => a.id));
    const tracks = new Set(filteredTracks().map(t => t.id));
    return catalog.artists.filter(artist => artist.albumIds.some(id => albums.has(id)) || artist.trackIds.some(id => tracks.has(id)) || matchesBareArtist(artist))
      .sort((a,b) => compare(a.name,b.name));
  }
  function playable(tracks) {
    return tracks.filter(track => ['audio','youtube','spotify','soundcloud'].includes(ArchivePlayer.sourceFor(track).type));
  }
  function cover(item, extra = '') {
    const title = item?.title || item?.album || 'Untitled';
    const art = item?.image;
    if (typeof art === 'string' && /^atlas:[0-8]$/.test(art)) {
      const index = Number(art.slice(6));
      return '<div class="cover-art atlas-art '+esc(extra)+'" role="img" aria-label="'+esc(title)+' — εξώφυλλο demo" style="--cover-x:'+((index%3)*50)+'%;--cover-y:'+Math.floor(index/3)*50+'%"></div>';
    }
    if (art) return '<div class="cover-art '+esc(extra)+'"><img src="'+esc(art)+'" alt="'+esc(title)+' — εξώφυλλο" loading="lazy" decoding="async" referrerpolicy="no-referrer"></div>';
    return '<div class="cover-art cover-placeholder '+esc(extra)+'" role="img" aria-label="Δεν έχει προστεθεί εξώφυλλο"><strong>'+esc(title)+'</strong></div>';
  }
  function tags(item, limit = 2) {
    return (item.tags || []).slice(0,limit).map(tag => '<button class="tag" data-action="theme" data-value="'+esc(tag)+'">'+esc(tag)+'</button>').join('');
  }
  function heartButton(id, type = 'track', extra = '') {
    const selected = (type === 'album' ? state.favoriteAlbums : state.favoriteTracks).has(id);
    return '<button class="icon-button '+extra+(selected?' active':'')+'" data-action="favorite-'+type+'" data-id="'+esc(id)+'" aria-pressed="'+selected+'" aria-label="'+(selected?'Αφαίρεση από':'Προσθήκη στα')+' αγαπημένα">'+icon('heart')+'</button>';
  }
  function trackPlayButton(track, queueContext = 'view', queueIndex = null) {
    const canPlay = playable([track]).length > 0;
    return '<button class="row-play" data-action="play-track" data-id="'+esc(track.id)+'" data-context="'+esc(queueContext)+'"'+(queueIndex === null?'':' data-index="'+queueIndex+'"')+' aria-label="Αναπαραγωγή: '+esc(track.title)+'"'+(!canPlay?' disabled title="Δεν υπάρχει συμβατός σύνδεσμος αναπαραγωγής"':'')+'>'+icon('play')+'</button>';
  }
  function lyricsControl(track) {
    if (track.lyrics || track.lyricsLink) return '<button class="lyrics-link" data-action="lyrics" data-id="'+esc(track.id)+'">LYRICS '+icon('lyrics')+'</button>';
    return track.isDemo ? '<span class="lyrics-unavailable" title="Πρωτότυπο instrumental demo, χωρίς στίχους">INSTR.</span>' : '';
  }
  function trackRow(track, context = 'view', options = {}) {
    return '<div class="track-row" data-track-id="'+esc(track.id)+'">'+trackPlayButton(track, context, options.index ?? null)
      +(options.noArt?'':cover(albumMap.get(track.albumId) || track))
      +'<div class="track-info"><strong>'+esc(track.title)+'</strong><span>'+esc(track.artist)+(options.showAlbum && track.album?' · '+esc(track.album):'')+'</span></div>'
      +(options.lyrics?lyricsControl(track):'<span class="track-year">'+trackYear(track)+'</span>')
      +heartButton(track.id)
      +(options.link && track.link && /^https?:/.test(track.link)?'<a class="icon-button" href="'+esc(track.link)+'" target="_blank" rel="noopener noreferrer" aria-label="Άνοιγμα '+esc(track.title)+' στην πηγή">'+icon('external')+'</a>':'')+'</div>';
  }
  function empty(title = 'Nothing on this frequency.', message = 'Δοκίμασε άλλη αναζήτηση ή καθάρισε τα φίλτρα.', clear = true) {
    return '<div class="empty-state">'+icon('disc')+'<h3>'+esc(title)+'</h3><p>'+esc(message)+'</p>'+(clear?'<button class="button quiet" data-action="clear">Καθαρισμός φίλτρων</button>':'')+'</div>';
  }
  function renderHero() {
    const albums = catalog.albums.slice(0,3);
    $('hero').innerHTML = '<div class="hero-text"><p class="eyebrow">MARK FISHER · SOUND / MEMORY / POSSIBILITY</p><h1><span>LOST</span><span>FUTURES<em>.</em></span></h1><p class="hero-copy">Μια διαδρομή μέσα από τη μουσική, τα κείμενα<br class="desktop-break"> και τα μέλλοντα που δεν ήρθαν ποτέ.</p><div class="hero-actions"><button class="button primary" data-action="play-all">'+icon('play')+'Start listening</button><button class="text-button" data-view="essays">Explore the essays '+icon('arrow')+'</button></div><div class="archive-stats"><span><strong>'+catalog.readable.length+'</strong>ESSAYS</span><span><strong>'+catalog.albums.length+'</strong>RECORDS</span><span><strong>'+catalog.tracks.length+'</strong>TRACKS</span></div></div><div class="hero-art" aria-hidden="true"><div class="record-stack">'+albums.map(album => '<div class="stack-record">'+cover(album)+'</div>').join('')+'<div class="stack-caption"><strong>THE FUTURE WAS HERE.</strong>LISTEN FOR THE TRACES.</div></div><span class="hero-side-label">FISHER / LOST FUTURES — VOL. 001</span></div>';
  }
  function renderStore() {
    const albums = filteredAlbums();
    const orphans = filteredTracks().filter(track => !track.albumId);
    const representedArtists=new Set([...albums.map(album=>album.artist),...orphans.map(track=>track.artist)]);
    const bareArtists = filteredArtists().filter(artist => !representedArtists.has(artist.name) && matchesBareArtist(artist));
    let html = albums.length ? '<div class="record-grid">'+albums.map(album => '<article class="record-card"><div class="record-art-wrap"><button class="record-open" data-action="record" data-id="'+album.id+'" aria-label="Άνοιγμα δίσκου: '+esc(album.title)+'">'+cover(album)+'</button>'+heartButton(album.id,'album','art-heart')+'<button class="art-play" data-action="play-album" data-id="'+album.id+'" aria-label="Αναπαραγωγή δίσκου: '+esc(album.title)+'"'+(!playable(album.trackIds.map(id => trackMap.get(id))).length?' disabled':'')+'>'+icon('play')+'</button></div><div class="record-text"><h3><button class="record-title-button" data-action="record" data-id="'+album.id+'">'+esc(album.title)+'</button></h3><p class="record-artist">'+esc(album.artist)+'</p><div class="record-meta"><span>'+trackYear(album)+(album.genre?' / '+esc(album.genre):'')+'</span><span class="essay-count">'+album.essayIds.length+' ESSAY'+(album.essayIds.length===1?'':'S')+'</span></div><div class="record-tags">'+tags(album)+'</div></div></article>').join('')+'</div>' : '';
    if (orphans.length) html += '<section class="orphan-section"><p class="eyebrow">BEYOND THE ALBUM</p><h3>Singles &amp; other transmissions</h3>'+orphans.map(track => trackRow(track,'view',{showAlbum:true,link:true})).join('')+'</section>';
    if (bareArtists.length) html += '<section class="orphan-section"><h3>Artist references</h3><div class="artist-chips">'+bareArtists.map(artist => '<button class="artist-chip" data-action="artist" data-id="'+artist.id+'">'+esc(artist.name)+'</button>').join('')+'</div></section>';
    if (!html) html = empty();
    else html += '<div class="record-section-foot"><span>'+(catalog.isDemo?'DEMO COLLECTION / Φανταστικές εγγραφές για τη δοκιμή του αρχείου.':'THE COLLECTION / Ένα αρχείο που μεγαλώνει με κάθε ανάγνωση.')+'</span><button class="text-button" data-action="about">About the archive</button></div>';
    $('view-content').innerHTML = html;
    $('result-summary').textContent = albums.length+' records / '+filteredTracks().length+' tracks';
  }
  function sortHeader(title, sort, extra = '') {
    return '<th scope="col" class="'+extra+'"><button data-action="sort" data-value="'+sort+'">'+title+(state.sort === sort?' ↓':'')+'</button></th>';
  }
  function essayLink(ids) {
    const essay = essayMap.get(ids[0]);
    return essay ? '<button class="table-essay" data-action="essay" data-id="'+essay.id+'">'+esc(essay.title)+(ids.length>1?' +'+(ids.length-1):'')+'</button>' : '—';
  }
  function renderIndex() {
    let html = '<div class="index-tabs" aria-label="Προβολή ευρετηρίου">'+[['tracks','Tracks'],['albums','Albums'],['artists','Artists']].map(([value,label]) => '<button data-action="index-tab" data-value="'+value+'" class="'+(state.indexTab===value?'active':'')+'" aria-pressed="'+(state.indexTab===value)+'">'+label+'</button>').join('')+'</div>';
    let count = 0;
    if (state.indexTab === 'tracks') {
      const tracks = filteredTracks(); count = tracks.length;
      html += tracks.length ? '<div class="table-scroll"><table class="music-table"><thead><tr><th scope="col"><span class="sr-only">Play</span></th>'+sortHeader('Track / artist','title')+sortHeader('Album','album','hide-mobile')+sortHeader('Year','year-asc')+'<th scope="col" class="hide-tablet">Genre</th><th scope="col" class="hide-mobile">Essay</th><th scope="col"><span class="sr-only">Αγαπημένο</span></th></tr></thead><tbody>'+tracks.map(track => '<tr data-track-id="'+track.id+'"><td class="play-cell">'+trackPlayButton(track)+'</td><td><div class="table-track">'+cover(albumMap.get(track.albumId)||track)+'<div><strong><button class="record-title-button" data-action="single" data-id="'+track.id+'">'+esc(track.title)+'</button></strong><small>'+esc(track.artist)+'</small></div></div></td><td class="muted hide-mobile">'+(track.albumId?'<button class="record-title-button" data-action="record" data-id="'+track.albumId+'">'+esc(track.album)+'</button>':'—')+'</td><td class="muted">'+trackYear(track)+'</td><td class="muted hide-tablet">'+esc(track.genre || '—')+'</td><td class="hide-mobile">'+essayLink(track.essayIds)+'</td><td>'+heartButton(track.id)+'</td></tr>').join('')+'</tbody></table></div>' : empty();
    } else if (state.indexTab === 'albums') {
      const albums = filteredAlbums(); count = albums.length;
      html += albums.length ? '<div class="table-scroll"><table class="music-table"><thead><tr>'+sortHeader('Album / artist','title')+sortHeader('Year','year-asc')+'<th scope="col" class="hide-mobile">Genre</th><th scope="col">Tracks</th><th scope="col" class="hide-mobile">Essay</th><th scope="col"><span class="sr-only">Αγαπημένο</span></th></tr></thead><tbody>'+albums.map(album => '<tr><td><button class="record-title-button table-track" data-action="record" data-id="'+album.id+'">'+cover(album)+'<span><strong>'+esc(album.title)+'</strong><small>'+esc(album.artist)+'</small></span></button></td><td class="muted">'+trackYear(album)+'</td><td class="muted hide-mobile">'+esc(album.genre||'—')+'</td><td class="muted">'+album.trackIds.length+'</td><td class="hide-mobile">'+essayLink(album.essayIds)+'</td><td>'+heartButton(album.id,'album')+'</td></tr>').join('')+'</tbody></table></div>' : empty();
    } else {
      const artists = filteredArtists(); count = artists.length;
      html += artists.length ? '<div class="table-scroll"><table class="music-table"><thead><tr><th scope="col">Artist A–Z</th><th scope="col">Albums</th><th scope="col">Tracks</th><th scope="col" class="hide-mobile">Essays</th></tr></thead><tbody>'+artists.map(artist => '<tr><td><button class="record-title-button" data-action="artist" data-id="'+artist.id+'">'+esc(artist.name)+'</button></td><td class="muted">'+artist.albumIds.length+'</td><td class="muted">'+artist.trackIds.length+'</td><td class="hide-mobile">'+essayLink(artist.essayIds)+'</td></tr>').join('')+'</tbody></table></div>' : empty();
    }
    $('view-content').innerHTML = html;
    $('result-summary').textContent = count+' '+state.indexTab;
  }
  function renderTimeline() {
    const albums = sortItems(filteredAlbums(),'album','year-asc');
    const singles = sortItems(filteredTracks().filter(track => !track.albumId),'track','year-asc');
    const items = [...albums.map(item=>({item,kind:'album'})),...singles.map(item=>({item,kind:'track'}))].sort((a,b)=>(a.item.year??Infinity)-(b.item.year??Infinity));
    const decades = new Map();
    items.forEach(entry => { const decade=entry.item.year==null?'UNDATED':String(Math.floor(entry.item.year/10)*10); if (!decades.has(decade)) decades.set(decade,[]); decades.get(decade).push(entry); });
    $('view-content').innerHTML = items.length ? [...decades].map(([decade,entries]) => { const PER=state.tlCap||4, pages=Math.ceil(entries.length/PER), page=Math.min(state.tlPage[decade]||0,pages-1), more=page<pages-1; return '<section class="decade-section"><div class="decade-marker"><h3>'+esc(decade)+(decade==='UNDATED'?'':'s')+'</h3><p>'+entries.length+' RELEASE'+(entries.length===1?'':'S')+'</p></div><div class="timeline-row"><div class="timeline-view" style="--cols:'+PER+'">'+(page>0?'<button class="tl-arrow tl-prev" data-action="tl-page" data-decade="'+esc(decade)+'" data-dir="-1" aria-label="Previous '+PER+'">'+icon('arrow')+'</button>':'')+'<div class="timeline-records">'+entries.slice(page*PER,page*PER+PER).map(({item,kind}) => '<article class="timeline-record"><button data-action="'+(kind==='album'?'record':'single')+'" data-id="'+item.id+'">'+cover(item)+'<time>'+trackYear(item)+'</time><h4>'+esc(item.title)+'</h4><p>'+esc(item.artist)+'</p></button></article>').join('')+'</div>'+(more?'<button class="tl-arrow tl-next" data-action="tl-page" data-decade="'+esc(decade)+'" data-dir="1" aria-label="Next '+PER+'">'+icon('arrow')+'</button>':'')+'</div></div>'+(pages>1?'<span class="tl-count">'+(page+1)+' / '+pages+'</span>':'')+'</section>'; }).join('') : empty();
    $('result-summary').textContent = items.length+' releases / '+decades.size+' periods';
    // fit as many squares as the row can hold; re-render once if the capacity differs from the one used
    const probe = document.querySelector('.timeline-view');
    if (probe) {
      const gap = window.matchMedia('(max-width:600px)').matches ? 6 : 12, min = window.matchMedia('(max-width:600px)').matches ? 62 : 112;
      const cap = Math.max(1, Math.floor((probe.clientWidth + gap) / (min + gap)));
      if (cap !== (state.tlCap||4)) { state.tlCap = cap; renderTimeline(); }
    }
  }
  function renderReading() {
    let previousSection = null;
    const toc = catalog.readable.map(essay => {
      let html = '';
      if (essay.section && essay.section !== previousSection) { previousSection = essay.section; html += '<p class="toc-section-label">'+esc(essay.section)+'</p>'; }
      return html+'<button data-action="essay-select" data-id="'+essay.id+'" class="'+(state.selectedEssay===essay.id?'active':'')+'" aria-current="'+(state.selectedEssay===essay.id?'true':'false')+'">'+String(catalog.readable.indexOf(essay)+1).padStart(2,'0')+' / '+esc(essay.title)+'<small>'+essay.trackIds.length+' TRACKS · '+essay.albumIds.length+' RECORDS</small></button>';
    }).join('');
    const essay = essayMap.get(state.selectedEssay);
    if (!essay) { $('view-content').innerHTML = empty('No essays yet.','Δεν έχουν δημοσιευτεί ακόμη κείμενα στο αρχείο.',false); return; }
    const tracks = filteredTracks({essayId:essay.id}).sort((a,b) => {
      const order = track => { const mentions=(track.mentions || []).filter(m => m.essayId===essay.id).map(m => m.order);return mentions.length?Math.min(...mentions):track.firstOrder; };
      return order(a)-order(b);
    });
    const visibleAlbumIds = new Set(filteredAlbums().map(album=>album.id));
    const albums = essay.albumIds.filter(id=>visibleAlbumIds.has(id)).map(id=>albumMap.get(id));
    const bareArtists = catalog.artists.filter(artist => (!state.essay || state.essay===essay.id) && matchesBareArtist(artist,essay.id));
    let content = '<p class="eyebrow">READING '+String(catalog.readable.indexOf(essay)+1).padStart(2,'0')+' / '+String(catalog.readable.length).padStart(2,'0')+(essay.section?' — '+esc(essay.section):'')+'</p><h3>'+esc(essay.title)+'</h3><p class="essay-note">'+esc(essay.note || 'Οι μουσικές αναφορές με τη σειρά που συναντώνται στο κείμενο.')+'</p><div class="essay-actions"><button class="button primary" data-action="play-essay" data-id="'+essay.id+'"'+(!playable(tracks).length?' disabled':'')+'>'+icon('play')+'Listen to this essay</button>'+(essay.source?'<a href="'+esc(essay.source)+'" target="_blank" rel="noopener noreferrer">Διάβασε το πρωτότυπο '+icon('external')+'</a>':'<span class="small-note">'+(catalog.isDemo?'Δεν έχουν προστεθεί πηγές στο demo.':'Δεν έχει προστεθεί σύνδεσμος πρωτοτύπου.')+'</span>')+'</div>';
    if (albums.length) content += '<div class="essay-albums">'+albums.map(album=>'<button class="essay-album" data-action="record" data-id="'+album.id+'">'+cover(album)+'<strong>'+esc(album.title)+'</strong></button>').join('')+'</div>';
    if (tracks.length) content += '<div class="track-list">'+tracks.map(track => trackRow(track,'essay',{lyrics:true,link:true})+((track.mentions||[]).find(m=>m.essayId===essay.id)?.note?'<p class="track-note">'+esc((track.mentions||[]).find(m=>m.essayId===essay.id).note)+'</p>':'')).join('')+'</div>';
    else if (!albums.length && !bareArtists.length) content += empty('A space for listening.',essay.trackIds.length || essay.albumIds.length ? 'Τα φίλτρα κρύβουν τις αναφορές αυτού του κειμένου.' : catalog.isDemo ? 'Δεν έχουν προστεθεί demo αναφορές για αυτό το κείμενο. Αυτό δεν σημαίνει ότι το πραγματικό κείμενο δεν περιέχει μουσική.' : 'Δεν έχουν προστεθεί ακόμη μουσικές αναφορές για αυτό το κείμενο.',Boolean(essay.trackIds.length || essay.albumIds.length));
    if (bareArtists.length) content += '<div class="artist-chips">'+bareArtists.map(artist=>'<span class="artist-chip">'+esc(artist.name)+'</span>').join('')+'</div>';
    $('view-content').innerHTML = '<div class="reading-layout"><nav class="essay-toc" aria-label="Περιεχόμενα κειμένων">'+toc+'</nav><article class="essay-content">'+content+'</article></div>';
    $('result-summary').textContent = catalog.readable.length+' essays / in reading order';
  }
  function renderRadio() {
    const current = player?.state.track;
    const modes = [['book','book','Book order','Στη σειρά του βιβλίου'],['chronological','timeline','Through time','Από το παλιότερο στο νεότερο'],['shuffle','shuffle','Uncertain futures','Μια τυχαία διαδρομή'],['favorites','heart','Your favourites','Η προσωπική σου συλλογή']];
    const queue = player?.state.queue || [];
    const start = Math.max(0,player?.state.queueIndex || 0);
    const upcoming = queue.slice(start,start+6);
    $('view-content').innerHTML = '<div class="radio-layout"><div><div class="radio-art-wrap"><span class="radio-label">TRANSMITTING FROM A LOST FUTURE</span>'+cover(current?(albumMap.get(current.albumId)||current):{title:'Radio Fisher'})+'</div><div class="radio-now"><p class="eyebrow" id="radio-status">'+(player?.state.isPlaying?'ON AIR':'READY WHEN YOU ARE')+'</p><h3>'+esc(current?.title || 'Tune into lost futures')+'</h3><p>'+esc(current?current.artist+' / '+trackYear(current):'Διάλεξε τη δική σου διαδρομή.')+'</p><div class="radio-controls"><button class="transport-icon" data-action="previous" aria-label="Προηγούμενο">'+icon('previous')+'</button><button class="main-play" data-action="toggle" aria-label="Αναπαραγωγή / παύση">'+icon(player?.state.isPlaying?'pause':'play')+'</button><button class="transport-icon" data-action="next" aria-label="Επόμενο">'+icon('next')+'</button><button class="transport-icon" data-action="shuffle-toggle" aria-label="Τυχαία σειρά">'+icon('shuffle')+'</button><button class="transport-icon" data-action="repeat-toggle" aria-label="Επανάληψη">'+icon('repeat')+'</button>'+(current?heartButton(current.id):'')+'</div></div></div><div class="radio-right"><h3>Choose a frequency.</h3><p>Διάλεξε μια διαδρομή. Χρησιμοποίησε τα φίλτρα για ένα μουσικό είδος, ένα κείμενο ή μια ιδέα.</p><div class="radio-modes">'+modes.map(([value,glyph,title,note]) => '<button class="radio-mode '+(state.radioMode===value?'active':'')+'" data-action="radio-mode" data-value="'+value+'" aria-pressed="'+(state.radioMode===value)+'">'+icon(glyph)+'<span><strong>'+title+'</strong><small>'+note+'</small></span></button>').join('')+'</div><div class="queue-section-heading"><h3>On this frequency</h3><span>'+queue.length+' TRACKS</span></div><div class="radio-queue">'+(upcoming.length?upcoming.map((track,index)=>trackRow(track,'queue',{index:start+index})).join(''):empty('No signal yet.','Διάλεξε μια διαδρομή με διαθέσιμα τραγούδια.',false))+'</div>'+(queue.length>6?'<button class="text-button" data-action="queue">View full queue '+icon('arrow')+'</button>':'')+'<p class="radio-demo-note">'+(catalog.isDemo?'DEMO SOUND / Οι 16 φανταστικοί τίτλοι χρησιμοποιούν 4 πρωτότυπα instrumental δείγματα διάρκειας 30–32 δευτερολέπτων. Οι μουσικές συνδέσεις με τα κείμενα είναι υποθετικές.':'Η μουσική συνεχίζεται όσο αλλάζεις όψεις. Οι σύνδεσμοι YouTube και SoundCloud ανοίγουν σε ορατό player που ακολουθεί τα χειριστήρια του Radio Fisher· το Spotify χρησιμοποιεί τα δικά του χειριστήρια.')+'</p></div></div>';
    $('result-summary').textContent = playable(filteredTracks()).length+' tracks available';
  }
  const views = {
    store:['THE LISTENING ARCHIVE','The record collection',renderStore],
    index:['FOLLOW THE CONNECTIONS','The music index',renderIndex],
    timeline:['RELEASES / MEMORIES / ECHOES','A history of lost futures',renderTimeline],
    essays:['THE READING ROOM','Read. Listen. Return',renderReading],
    radio:['A CONTINUOUS TRANSMISSION','Radio Fisher',renderRadio]
  };
  function updateFilterUI() {
    $('search').value = state.query;
    $('genre-filter').value = state.genre;
    $('decade-filter').value = state.decade;
    $('essay-filter').value = state.essay;
    $('theme-filter').value = state.theme;
    $('sort').value = state.sort;
    const filters = [['query',state.query],['genre',state.genre],['decade',state.decade?state.decade+'s':''],['essay',essayMap.get(state.essay)?.title],['theme',state.theme],['favorites',state.favorites?'Favourites':'']].filter(([,label])=>label);
    $('clear-filters').hidden = !filters.length;
    $('active-filters').innerHTML = filters.map(([key,label])=>'<button class="filter-chip" data-action="remove-filter" data-value="'+key+'" aria-label="Αφαίρεση φίλτρου: '+esc(label)+'">'+esc(label)+icon('close')+'</button>').join('');
    $('favorites-toggle').classList.toggle('active',state.favorites);
    $('favorites-toggle').setAttribute('aria-pressed',String(state.favorites));
    $('favorite-count').textContent = favoriteCount();
  }
  function setupFilterOptions() {
    const items = [...catalog.albums,...catalog.tracks];
    const options = (values, placeholder) => '<option value="">'+placeholder+'</option>'+values.map(value=>'<option value="'+esc(value)+'">'+esc(value)+'</option>').join('');
    $('genre-filter').innerHTML = options(unique([...items.flatMap(item=>item.genres||[item.genre]),...catalog.artists.flatMap(artist=>artist.genres)]).sort(compare),'All genres');
    $('theme-filter').innerHTML = options(unique(items.flatMap(item=>item.tags)).sort(compare),'All themes');
    $('decade-filter').innerHTML = '<option value="">All decades</option>'+unique(items.filter(item=>item.year!=null).map(item=>String(Math.floor(item.year/10)*10))).sort().map(decade=>'<option value="'+decade+'">'+decade+'s</option>').join('');
    $('essay-filter').innerHTML = '<option value="">All essays</option>'+catalog.readable.map(essay=>'<option value="'+essay.id+'">'+String(essay.order).padStart(2,'0')+' / '+esc(essay.title)+'</option>').join('');
    $('demo-label').textContent = catalog.isDemo?'DEMO EDITION':'THE COLLECTION';
    $('footer-note').textContent = catalog.isDemo?'Ενδεικτικά δεδομένα και πρωτότυπα demo sounds για τη δοκιμή του αρχείου.':'Μουσικές αναφορές στα κείμενα του Mark Fisher.';
  }
  let tlResizeTimer = null;
  window.addEventListener('resize', () => { clearTimeout(tlResizeTimer); tlResizeTimer = setTimeout(() => { if (state.view === 'timeline') renderTimeline(); }, 150); });
  function render() {
    const config = views[state.view];
    $('hero').hidden = state.view !== 'store';
    $('view-kicker').textContent = config[0];
    $('view-title').innerHTML = config[1]+'<span>.</span>';
    document.querySelectorAll('.main-nav [data-view]').forEach(button=>{
      const active=button.dataset.view===state.view;
      button.classList.toggle('active',active);
      active ? button.setAttribute('aria-current','page') : button.removeAttribute('aria-current');
    });
    $('sort').closest('label').hidden = state.view==='essays' || state.view==='radio' || state.view==='timeline';
    updateFilterUI();
    config[2]();
    if (player) paintPlayer(player.state);
  }
  function navigate(view, scroll = true) {
    if (!views[view]) return;
    state.view = view;
    try { history.replaceState(null,'','#'+view); } catch (_) { /* file:// may restrict history. */ }
    render();
    if (scroll) window.scrollTo({top:0,behavior:'auto'});
  }
  function clearFilters() {
    Object.assign(state,{query:'',genre:'',decade:'',essay:'',theme:'',favorites:false});
    render();
  }
  function formatTime(seconds) {
    const value = Number.isFinite(seconds)?Math.max(0,Math.floor(seconds)):0;
    return Math.floor(value/60)+':'+String(value%60).padStart(2,'0');
  }
  function paintPlayer(current) {
    $('now-title').textContent = current.track?.title || 'Tune into lost futures';
    $('now-artist').textContent = current.track ? current.track.artist+(current.isLoading?' · loading…':current.error?' · playback unavailable':current.provider==='spotify'?' · Spotify controls':current.provider==='soundcloud'&&current.embedOnly?' · SoundCloud controls':current.provider==='soundcloud'?' · SoundCloud':current.track.isDemo?' · demo sound':'') : 'Επίλεξε έναν δίσκο για να ξεκινήσεις';
    $('player-toggle').innerHTML = icon(current.isPlaying?'pause':'play');
    $('player-toggle').setAttribute('aria-label',current.isPlaying?'Παύση':'Αναπαραγωγή');
    $('player-toggle').disabled = Boolean(current.track && !current.canControl && !current.isLoading);
    $('player-prev').disabled = !current.queue.length;
    $('player-next').disabled = !current.queue.length;
    $('live-mark').classList.toggle('playing',current.isPlaying);
    $('current-time').textContent = formatTime(current.currentTime);
    $('duration').textContent = formatTime(current.duration);
    if (!isSeeking) $('seek').value = current.duration ? (current.currentTime/current.duration)*100 : 0;
    $('seek').disabled = !current.canSeek || !current.duration;
    $('seek').setAttribute('aria-valuetext',formatTime(current.currentTime)+' / '+formatTime(current.duration));
    $('volume').disabled = !current.canControl;
    $('player-shuffle').classList.toggle('active',current.shuffle);
    $('player-shuffle').setAttribute('aria-pressed',String(current.shuffle));
    $('player-repeat').classList.toggle('active',current.repeat!=='none');
    const repeatLabel = {none:'ανενεργή',all:'όλη η λίστα',one:'ένα κομμάτι'}[current.repeat];
    $('player-repeat').setAttribute('aria-label','Επανάληψη: '+repeatLabel);
    $('player-repeat').title = 'Repeat: '+repeatLabel;
    $('repeat-one').hidden = current.repeat !== 'one';
    $('embed-dock').hidden = !current.needsEmbed;
    document.body.classList.toggle('has-embed', Boolean(current.needsEmbed));
    $('embed-provider').textContent = {spotify:'SPOTIFY / USE THE PLAYER CONTROLS',soundcloud:current.embedOnly?'SOUNDCLOUD / USE THE PLAYER CONTROLS':'SOUNDCLOUD / LIVE PLAYER',youtube:'YOUTUBE / LIVE PLAYER'}[current.provider] || 'PLAYER';
    const providerName = {youtube:'YouTube',spotify:'Spotify',soundcloud:'SoundCloud'}[current.provider];
    $('embed-source').hidden = !(current.needsEmbed && current.sourceUrl && providerName);
    if (!$('embed-source').hidden) {
      $('embed-source').href = current.sourceUrl;
      $('embed-source-label').textContent = 'Άνοιγμα στο '+providerName;
    }
    document.querySelectorAll('[data-track-id]').forEach(row=>{
      const active = row.dataset.trackId===current.track?.id;
      row.classList.toggle('is-current',active);
      const button=row.querySelector('[data-action="play-track"]');
      if (button) { button.innerHTML=icon(active&&current.isPlaying?'pause':'play'); button.setAttribute('aria-label',(active&&current.isPlaying?'Παύση: ':'Αναπαραγωγή: ')+(trackMap.get(row.dataset.trackId)?.title || '')); }
    });
    document.querySelectorAll('[data-action="toggle"]').forEach(button=>{button.innerHTML=icon(current.isPlaying?'pause':'play');button.disabled=Boolean(current.track&&!current.canControl&&!current.isLoading);});
    document.querySelectorAll('[data-action="shuffle-toggle"]').forEach(button=>{button.classList.toggle('active',current.shuffle);button.setAttribute('aria-pressed',String(current.shuffle));});
    document.querySelectorAll('[data-action="repeat-toggle"]').forEach(button=>{button.classList.toggle('active',current.repeat!=='none');button.title='Repeat: '+repeatLabel;button.setAttribute('aria-label','Επανάληψη: '+repeatLabel);button.innerHTML=icon('repeat')+(current.repeat==='one'?'<small>1</small>':'');});
    if ($('radio-status')) $('radio-status').textContent=current.isPlaying?'ON AIR':current.isLoading?'TUNING IN…':'READY WHEN YOU ARE';
  }
  function onPlayerState(current) {
    paintPlayer(current);
    const signature = (current.track?.id||'')+'|'+current.provider;
    const queueSignature = current.queue.map(t=>t.id).join(',')+'|'+current.queueIndex;
    const trackChanged = signature !== lastPlayerSignature;
    const queueChanged = queueSignature !== lastQueueSignature;
    if(current.needsEmbed && trackChanged) document.querySelectorAll('dialog:modal').forEach(dialog=>dialog.close());
    lastPlayerSignature=signature; lastQueueSignature=queueSignature;
    if (player && state.view==='radio' && (trackChanged || queueChanged)) { renderRadio(); paintPlayer(current); }
    if (queueChanged && !$('queue-panel').hidden) renderQueue();
  }
  function playTracks(tracks, index = 0, mode) {
    const queue=playable(tracks);
    if (!queue.length) { notify('Δεν υπάρχουν διαθέσιμοι σύνδεσμοι αναπαραγωγής σε αυτή την επιλογή.'); return; }
    if (mode) state.radioMode=mode;
    revealExternalPlayer(queue[Math.min(index,queue.length-1)]);
    player.setQueue(queue,{startIndex:Math.min(index,queue.length-1),autoplay:true});
  }
  function revealExternalPlayer(track) {
    if(!['youtube','spotify','soundcloud'].includes(ArchivePlayer.sourceFor(track).type)) return;
    document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());
    // On narrow screens the player sits in the page below the navigation. After a click, scroll to it if it is out of view.
    requestAnimationFrame(()=>{
      const dock=$('embed-dock');
      return; if(dock.hidden) return; // the embed is fixed under the header, nothing to scroll to
      const box=dock.getBoundingClientRect();
      const stickyBottom=$('main').closest('.app-shell').querySelector('.main-nav').getBoundingClientRect().bottom;
      if(box.top < stickyBottom || box.bottom > window.innerHeight) dock.scrollIntoView({block:'start',behavior:'smooth'});
    });
  }
  function queueForContext(context) {
    if (context==='queue') return player.state.queue;
    if (context==='album' && recordId && albumMap.has(recordId)) return albumMap.get(recordId).trackIds.map(id=>trackMap.get(id));
    if (context==='essay') {
      const essay=essayMap.get(state.selectedEssay);
      return (essay?.trackIds || []).map(id=>trackMap.get(id)).filter(track=>matchesTrack(track));
    }
    return filteredTracks();
  }
  function playTrack(id, context, index) {
    const track=trackMap.get(id);
    if (!track) return;
    revealExternalPlayer(track);
    const queue=playable(queueForContext(context));
    const oldQueue=player.state.queue;
    const sameQueue=queue.length===oldQueue.length && queue.every((item,i)=>item.id===oldQueue[i].id);
    if (player.state.track?.id===id && sameQueue) { player.toggle(); return; }
    if (context==='queue' && index!=null) { player.setQueue(oldQueue,{startIndex:Number(index),autoplay:true}); return; }
    player.playTrack(track,queue.length?queue:[track]);
  }
  function radioMode(mode) {
    let tracks=filteredTracks();
    if (mode==='favorites') tracks=tracks.filter(likedTrack);
    if (mode==='chronological') tracks=sortItems(tracks,'track','year-asc');
    if (mode==='book') tracks=sortItems(tracks,'track','book');
    const queue=playable(tracks);
    if (!queue.length) { notify(mode==='favorites'?'Πρόσθεσε πρώτα δίσκους ή τραγούδια στα αγαπημένα σου.':'Δεν βρέθηκαν διαθέσιμα κομμάτια με αυτά τα φίλτρα.'); return; }
    state.radioMode=mode;
    player.setShuffle(mode==='shuffle');
    player.setRepeat('all');
    const startIndex=mode==='shuffle'?Math.floor(Math.random()*queue.length):0;
    revealExternalPlayer(queue[startIndex]);
    player.setQueue(queue,{startIndex,autoplay:true});
    render();
  }
  function renderQueue() {
    const current=player.state;
    $('queue-list').innerHTML = '<p class="small-note" style="margin:0 0 14px">'+current.queue.length+' tracks'+(current.shuffle?' · shuffle':'')+' · '+(current.repeat==='all'?'repeat all':current.repeat==='one'?'repeat one':'play once')+'</p>'+(current.queue.length?current.queue.map((track,index)=>trackRow(track,'queue',{index})).join(''):empty('Your next transmission.','Πάτησε Play σε έναν δίσκο ή μια διαδρομή.',false));
    paintPlayer(current);
  }
  function openQueue() { $('queue-panel').hidden=false; renderQueue(); $('close-queue').focus(); }
  function showDialog(dialog) {
    if(dialog.open)return;
    if(player?.state.needsEmbed) dialog.show();
    else dialog.showModal();
  }
  function openRecord(id) {
    const album=albumMap.get(id);
    if (!album) return;
    recordId=id;
    const tracks=album.trackIds.map(trackId=>trackMap.get(trackId));
    $('record-detail').innerHTML = '<div class="record-detail-layout"><div class="record-detail-art">'+cover(album)+'<div class="detail-meta"><span>'+trackYear(album)+'</span><span>'+esc(album.genre||'UNFILED')+'</span><span>'+tracks.length+' TRACKS</span></div><div class="record-tags">'+tags(album,8)+'</div></div><div class="record-detail-copy"><p class="eyebrow">'+(album.isDemo?'DEMO RECORD / FICTIONAL ENTRY':'FROM THE COLLECTION')+'</p><h2>'+esc(album.title)+'</h2><p class="detail-artist">'+esc(album.artist)+'</p><div class="detail-actions"><button class="button primary" data-action="play-album" data-id="'+album.id+'"'+(!playable(tracks).length?' disabled':'')+'>'+icon('play')+'Play record</button>'+(!playable(tracks).length?'<a class="button quiet" target="_blank" rel="noopener noreferrer" href="https://www.youtube.com/results?search_query='+encodeURIComponent(album.artist+' '+album.title+' full album')+'">'+icon('external')+'Search on YouTube</a>':'')+heartButton(album.id,'album')+'</div><div class="track-list">'+(tracks.length?tracks.map(track=>trackRow(track,'album',{noArt:true,lyrics:true,link:true})).join(''):'<p class="small-note">Δεν έχουν προστεθεί συγκεκριμένα τραγούδια για αυτή την αναφορά.</p>')+'</div><div class="detail-connection"><h3>'+(album.isDemo?'DEMO CONNECTIONS':'IN THE WRITING')+'</h3>'+(album.note?'<p>'+esc(album.note)+'</p>':'')+album.essayIds.map(essayId=>'<button class="essay-pill" data-action="essay" data-id="'+essayId+'">'+icon('book')+' '+esc(essayMap.get(essayId)?.title)+'</button>').join('')+(album.isDemo?'<p class="small-note">Οι συνδέσεις είναι υποθετικές, για τη δοκιμή της εμφάνισης.</p>':'')+'</div></div></div>';
    showDialog($('record-dialog'));
    paintPlayer(player.state);
  }
  function openSingle(id) {
    const track=trackMap.get(id);
    if (!track) return;
    recordId=null;
    $('record-detail').innerHTML='<div class="record-detail-layout"><div class="record-detail-art">'+cover(track)+'</div><div class="record-detail-copy"><p class="eyebrow">SINGLE / TRACK</p><h2>'+esc(track.title)+'</h2><p class="detail-artist">'+esc(track.artist)+'</p>'+trackRow(track,'view',{noArt:true,lyrics:true,link:true})+'<div class="detail-connection"><h3>IN THE WRITING</h3>'+track.essayIds.map(id=>'<button class="essay-pill" data-action="essay" data-id="'+id+'">'+esc(essayMap.get(id)?.title)+'</button>').join('')+'</div></div></div>';
    showDialog($('record-dialog'));
    paintPlayer(player.state);
  }
  function openLyrics(id) {
    const track=trackMap.get(id);
    if (!track) return;
    $('lyrics-title').textContent=track.title;
    $('lyrics-artist').textContent=track.artist;
    $('lyrics-text').textContent=track.lyrics || 'Οι στίχοι είναι διαθέσιμοι στην εξωτερική πηγή.';
    $('lyrics-source').hidden=!track.lyricsLink;
    if (track.lyricsLink) $('lyrics-source').href=track.lyricsLink;
    showDialog($('lyrics-dialog'));
  }
  function openAbout() {
    $('about-status').textContent=(catalog.isDemo?'DEMO EDITION':'THE COLLECTION')+' / '+catalog.essays.length+' essays · '+catalog.albums.length+' records · '+catalog.tracks.length+' tracks';
    $('about-description').textContent=catalog.isDemo
      ? 'Δοκιμαστική έκδοση της εμφάνισης και των λειτουργιών. Οι καλλιτέχνες, οι δίσκοι, τα κομμάτια και οι συνδέσεις με τα κείμενα είναι φανταστικά. Τέσσερα πρωτότυπα instrumental δείγματα επαναχρησιμοποιούνται στις μουσικές εγγραφές.'
      : 'Ένα μουσικό αρχείο γύρω από τα κείμενα του Mark Fisher. Οι δίσκοι, τα τραγούδια και οι καλλιτέχνες συνδέονται με τις αναφορές τους στα κείμενα.';
    showDialog($('about-dialog'));
  }
  function changeFavorite(id, type) {
    const set=type==='album'?state.favoriteAlbums:state.favoriteTracks;
    set.has(id)?set.delete(id):set.add(id);
    saveFavorites(); render();
    if ($('record-dialog').open && recordId) openRecord(recordId);
    if (!$('queue-panel').hidden) renderQueue();
  }
  function handleAction(button) {
    const {action,id,value,context,index}=button.dataset;
    switch(action) {
      case 'record': openRecord(id); break;
      case 'single': openSingle(id); break;
      case 'play-track': playTrack(id,context,index); break;
      case 'play-album': {const album=albumMap.get(id); if(album)playTracks(album.trackIds.map(id=>trackMap.get(id))); break;}
      case 'play-all': playTracks(filteredTracks()); break;
      case 'play-essay': {const essay=essayMap.get(id);if(essay){player.setShuffle(false);playTracks(essay.trackIds.map(id=>trackMap.get(id)).filter(track=>matchesTrack(track)),0,'essay');}break;}
      case 'favorite-track': changeFavorite(id,'track'); break;
      case 'favorite-album': changeFavorite(id,'album'); break;
      case 'essay': if($('record-dialog').open)$('record-dialog').close();state.selectedEssay=id;state.essay='';navigate('essays'); break;
      case 'tl-page': {const dec=button.dataset.decade;state.tlPage[dec]=Math.max(0,(state.tlPage[dec]||0)+Number(button.dataset.dir));render();break;}
      case 'essay-select': state.selectedEssay=id;state.essay='';render();break;
      case 'artist': {const artist=catalog.artists.find(a=>a.id===id);if(artist){state.query=artist.name;state.indexTab=artist.albumIds.length?'albums':'artists';navigate('index');}break;}
      case 'theme': state.theme=value;if($('record-dialog').open)$('record-dialog').close();render();break;
      case 'index-tab': state.indexTab=value;render();break;
      case 'sort': state.sort=state.sort===value&&value==='year-asc'?'year-desc':value;render();break;
      case 'clear': clearFilters();break;
      case 'remove-filter': state[value]=value==='favorites'?false:'';render();break;
      case 'radio-mode': radioMode(value);break;
      case 'toggle': player.toggle();break;
      case 'previous': player.previous();break;
      case 'next': player.next();break;
      case 'shuffle-toggle': player.setShuffle(!player.state.shuffle);break;
      case 'repeat-toggle': cycleRepeat();break;
      case 'queue': openQueue();break;
      case 'lyrics': openLyrics(id);break;
      case 'about': openAbout();break;
    }
  }
  function cycleRepeat() { const modes=['none','all','one'];player.setRepeat(modes[(modes.indexOf(player.state.repeat)+1)%3]); }
  function wireEvents() {
    document.addEventListener('click',event=>{
      const button=event.target.closest('[data-action],[data-view]');
      if (!button || button.disabled) return;
      if (button.dataset.view) { event.preventDefault(); navigate(button.dataset.view); }
      else handleAction(button);
    });
    $('search').addEventListener('input',event=>{state.query=event.target.value;render();});
    [['genre-filter','genre'],['decade-filter','decade'],['essay-filter','essay'],['theme-filter','theme'],['sort','sort']].forEach(([id,key])=>$(id).addEventListener('change',event=>{state[key]=event.target.value;if(key==='essay'&&state.essay)state.selectedEssay=state.essay;render();}));
    $('more-filters').addEventListener('click',()=>{$('extra-filters').hidden=!$('extra-filters').hidden;$('more-filters').setAttribute('aria-expanded',String(!$('extra-filters').hidden));});
    $('clear-filters').addEventListener('click',clearFilters);
    $('favorites-toggle').addEventListener('click',()=>{state.favorites=!state.favorites;render();});
    $('player-toggle').addEventListener('click',()=>{if(!player.state.track)playTracks(filteredTracks());else player.toggle();});
    $('player-prev').addEventListener('click',()=>player.previous());
    $('player-next').addEventListener('click',()=>player.next());
    $('player-shuffle').addEventListener('click',()=>player.setShuffle(!player.state.shuffle));
    $('player-repeat').addEventListener('click',cycleRepeat);
    $('seek').addEventListener('pointerdown',()=>{isSeeking=true;});
    $('seek').addEventListener('input',event=>{isSeeking=true;const time=player.state.duration*Number(event.target.value)/100;$('current-time').textContent=formatTime(time);});
    $('seek').addEventListener('change',event=>{const time=player.state.duration*Number(event.target.value)/100;isSeeking=false;player.seek(time);});
    $('seek').addEventListener('blur',()=>{isSeeking=false;});
    $('seek').addEventListener('pointercancel',()=>{isSeeking=false;});
    $('volume').addEventListener('input',event=>player.setVolume(Number(event.target.value)));
    $('open-queue').addEventListener('click',openQueue);
    $('close-queue').addEventListener('click',()=>{$('queue-panel').hidden=true;$('open-queue').focus();});
    $('footer-about').addEventListener('click',openAbout);
    $('close-record').addEventListener('click',()=>$('record-dialog').close());
    $('close-about').addEventListener('click',()=>$('about-dialog').close());
    $('close-lyrics').addEventListener('click',()=>$('lyrics-dialog').close());
    document.querySelectorAll('dialog').forEach(dialog=>dialog.addEventListener('click',event=>{if(event.target===dialog){const rect=dialog.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dialog.close();}}));
    document.addEventListener('error',event=>{
      if(event.target instanceof HTMLImageElement && event.target.closest('.cover-art')) {const parent=event.target.parentElement;parent.classList.add('cover-placeholder');parent.innerHTML='<strong>NO COVER<br>ON FILE</strong>';}
    },true);
    document.addEventListener('keydown',event=>{
      const isEditing=event.target.closest('input,textarea,select,[contenteditable="true"]');
      if(event.key==='Escape'&&!$('queue-panel').hidden){$('queue-panel').hidden=true;$('open-queue').focus();}
      if(event.key==='Escape')document.querySelectorAll('dialog[open]:not(:modal)').forEach(dialog=>dialog.close());
      if(isEditing || document.querySelector('dialog[open]') || event.metaKey || event.ctrlKey || event.altKey)return;
      if(event.key==='/'){event.preventDefault();$('search').focus();}
      if(event.code==='Space' && (event.target===document.body || event.target===$('main'))){event.preventDefault();player.toggle();}
    });
    window.addEventListener('hashchange',()=>{const view=location.hash.slice(1);if(views[view])navigate(view,false);});
  }
  function setLoading(loading) {
    $('main').setAttribute('aria-busy',String(loading));
    document.querySelectorAll('button,input,select').forEach(element=>{element.disabled=loading;});
  }
  function showLoadError(error) {
    $('main').setAttribute('aria-busy','false');
    $('view-title').textContent='The archive is unavailable.';
    $('view-kicker').textContent='TRANSMISSION INTERRUPTED';
    $('view-content').innerHTML='<div class="empty-state" role="alert">'+icon('disc')+'<h3>Waiting for a signal.</h3><p>'+esc(error.message || 'Ο κατάλογος δεν μπόρεσε να φορτωθεί.')+'</p><button class="button quiet" id="retry-catalogue">Δοκιμή ξανά</button></div>';
    $('retry-catalogue').addEventListener('click',startArchive);
  }
  async function startArchive() {
    setLoading(true);
    $('hero').hidden=true;
    $('filter-bar').hidden=true;
    $('view-title').textContent='Loading the archive.';
    $('view-kicker').textContent='TUNING IN';
    $('view-content').innerHTML='<div class="empty-state" role="status">'+icon('disc')+'<p>Ο κατάλογος φορτώνεται…</p></div>';
    try {
      await loadPublishedCatalog();
      loadFavorites();
      setupFilterOptions();
      renderHero();
      if(!eventsReady){wireEvents();eventsReady=true;}
      if(player)player.destroy();
      player=new ArchivePlayer({mediaContainer:$('media-container'),onState:onPlayerState,onNotice:notify});
      setLoading(false);
      $('filter-bar').hidden=false;
      render();
      const initialQueue=playable(sortItems(catalog.tracks,'track','book'));
      if(initialQueue.length)player.setQueue(initialQueue,{autoplay:false});
      return true;
    } catch(error) {
      showLoadError(error);
      return false;
    }
  }
  hydrateIcons();
  startArchive();
})();
