#!/usr/bin/env node
/* Browser tests for the Radio Fisher player: direct audio, YouTube, Spotify and SoundCloud.
 *
 *   node tests/player.test.js
 *
 * Needs Node 18+ and the `playwright` package with Chromium (npm i -D playwright && npx playwright install chromium).
 * Nothing here is used by the site: GitHub Pages serves index.html, styles.css, app.js, archive.json, assets/.
 *
 * Third-party providers are replaced by local test doubles (tests/fakes.js) so the tests are
 * repeatable offline. They check the archive's integration logic, not SoundCloud's or YouTube's
 * real servers; see README.md for the manual check against the live services.
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');
const { chromium } = require('playwright');
const fakes = require('./fakes');

const root = path.resolve(__dirname, '..');
const fixture = fs.readFileSync(path.join(__dirname, 'fixture-catalogue.json'), 'utf8');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wav': 'audio/wav', '.png': 'image/png' };

function serve() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const file = path.join(root, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

let browser, base;
const results = [];

async function openPage({ catalogue = fixture, soundcloud = 'fake', requests } = {}) {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on('pageerror', error => { page.__errors = (page.__errors || []).concat(String(error)); });
  await page.addInitScript(fakes.audioProbe);
  // Registered first, so matched last: nothing else may leave the machine.
  await page.route(url => !url.href.startsWith(base), route => route.abort());
  await page.route('https://open.spotify.com/**', route => route.fulfill({ contentType: 'text/html', body: '<p>Spotify embed</p>' }));
  await page.route('https://www.youtube.com/iframe_api', route => route.fulfill({ contentType: 'text/javascript', body: fakes.youtubeAPI }));
  await page.route('https://w.soundcloud.com/player/?**', route => route.fulfill({ contentType: 'text/html', body: '<p>SoundCloud widget</p>' }));
  await page.route('https://w.soundcloud.com/player/api.js', route => soundcloud === 'fake'
    ? route.fulfill({ contentType: 'text/javascript', body: fakes.soundcloudAPI })
    : route.abort('blockedbyclient'));
  if (catalogue !== null) await page.route(base + '/archive.json', route => route.fulfill({ contentType: 'application/json', body: catalogue }));
  if (requests) page.on('request', request => requests.push(request.url()));
  await page.goto(base + '/#index');
  await page.waitForSelector('#view-content table, #view-content .record-grid');
  return page;
}

async function test(name, body) {
  let page;
  try {
    await body(p => (page = p));
    if (page && page.__errors) throw new Error('Page errors: ' + page.__errors.join('; '));
    results.push([name, true]); console.log('  ✓ ' + name);
  } catch (error) {
    results.push([name, false]); console.log('  ✗ ' + name + '\n    ' + String(error.stack || error).split('\n').slice(0, 6).join('\n    '));
  } finally {
    if (page) await page.context().close();
  }
}

const playRow = (page, title) => page.click(`tr:has(button[data-action="single"]:text-is("${title}")) [data-action="play-track"]`);
const nowTitle = page => page.textContent('#now-title');
const waitTitle = (page, title) => page.waitForFunction(t => document.getElementById('now-title').textContent === t, title, { timeout: 10000 });
const waitPlaying = page => page.waitForFunction(() => document.getElementById('player-toggle').getAttribute('aria-label') === 'Παύση', null, { timeout: 10000 });
const waitPaused = page => page.waitForFunction(() => document.getElementById('player-toggle').getAttribute('aria-label') === 'Αναπαραγωγή', null, { timeout: 10000 });

/* What is actually producing sound (or would be) right now, across every provider. */
function activeMedia(page) {
  return page.evaluate(() => ({
    audio: (window.__audios || []).filter(a => !a.paused).length,
    soundcloud: (window.__sc ? window.__sc.widgets : []).filter(w => w.playing).length,
    youtube: (window.__yt ? window.__yt.players : []).filter(p => p.playing).length,
    soundcloudFrames: document.querySelectorAll('iframe[src*="soundcloud.com"]').length,
    iframes: document.querySelectorAll('iframe').length,
    embeds: document.getElementById('media-container').children.length,
    dockHidden: document.getElementById('embed-dock').hidden
  }));
}

async function main() {
  const server = await serve();
  base = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
  console.log('Radio Fisher player tests');

  await test('URL detection for SoundCloud, YouTube, Spotify and direct audio', async use => {
    const page = use(await openPage());
    const detect = links => page.evaluate(list => list.map(link => {
      const s = ArchivePlayer.sourceFor({ link });
      return [s.type, s.url || null, s.start || 0];
    }), links);
    const out = await detect([
      'https://soundcloud.com/thestooges/down-on-the-street',
      'https://www.soundcloud.com/Artist_1/track-name?si=123&utm_medium=text#t=1:05',
      'https://m.soundcloud.com/artist/track',
      'https://soundcloud.com/artist/private-track/s-AbC123',
      'https://w.soundcloud.com/player/?url=https%3A//api.soundcloud.com/tracks/123456&color=%23ff5500',
      'https://w.soundcloud.com/player/?url=https%3A%2F%2Fsoundcloud.com%2Fartist%2Ftrack',
      'https://api.soundcloud.com/tracks/987',
      'https://soundcloud.com/artist/sets/album',
      'https://soundcloud.com/artist',
      'https://soundcloud.com/discover/sets/charts',
      'https://soundcloud.com/artist/likes',
      'https://on.soundcloud.com/AbCdE',
      'https://www.youtube.com/watch?v=_gjHmEUiaxo&t=35s',
      'https://open.spotify.com/embed/track/77cNhikwSwGJdls6slQy7k?utm_source=generator',
      'https://open.spotify.com/artist/4BFMTELQyWJU1SwqcXMBm3',
      'assets/demo-1.wav'
    ]);
    assert.deepEqual(out.slice(0, 7), [
      ['soundcloud', 'https://soundcloud.com/thestooges/down-on-the-street', 0],
      ['soundcloud', 'https://soundcloud.com/Artist_1/track-name', 65],
      ['soundcloud', 'https://soundcloud.com/artist/track', 0],
      ['soundcloud', 'https://soundcloud.com/artist/private-track/s-AbC123', 0],
      ['soundcloud', 'https://api.soundcloud.com/tracks/123456', 0],
      ['soundcloud', 'https://soundcloud.com/artist/track', 0],
      ['soundcloud', 'https://api.soundcloud.com/tracks/987', 0]
    ]);
    assert.deepEqual(out.slice(7, 12).map(x => x[0]), ['external', 'external', 'external', 'external', 'external']);
    assert.deepEqual(out.slice(12).map(x => x[0]), ['youtube', 'spotify', 'external', 'audio']);
    assert.equal(out[12][2], 35);
  });

  await test('Published archive.json loads; five views, Now Playing header, no catalogue import/export', async use => {
    const requests = [];
    const page = use(await openPage({ catalogue: null, requests }));
    assert.ok(await page.isVisible('.listening-strip .now-label'));
    assert.match(await page.textContent('.listening-strip .now-label'), /NOW PLAYING/);
    const titles = {};
    for (const view of ['store', 'index', 'timeline', 'essays', 'radio']) {
      await page.click(`.main-nav [data-view="${view}"]`);
      titles[view] = (await page.textContent('#view-title')).trim();
      assert.ok((await page.innerHTML('#view-content')).length > 50, view + ' rendered');
    }
    assert.deepEqual(titles, { store: 'The record collection.', index: 'The music index.', timeline: 'A history of lost futures.', essays: 'Read. Listen. Return.', radio: 'Radio Fisher.' });
    assert.equal(await page.locator('input[type=file], [data-action*="import"], [data-action*="export"], [data-action*="upload"]').count(), 0);
    assert.deepEqual(requests.filter(u => /\.json(\?|$)/.test(u)).map(u => new URL(u).pathname), ['/archive.json']);
    assert.equal(await page.evaluate(() => Object.keys(localStorage).filter(k => !/favorites/.test(k)).length), 0);
  });

  await test('SoundCloud: one visible embed, play/pause/seek/volume through the archive controls', async use => {
    const page = use(await openPage());
    await playRow(page, 'Cloud Long');
    await waitPlaying(page);
    assert.equal(await nowTitle(page), 'Cloud Long');
    const media = await activeMedia(page);
    assert.equal(media.dockHidden, false);
    assert.equal(media.soundcloudFrames, 1);
    assert.equal(media.embeds, 1);
    assert.equal(media.soundcloud, 1);
    assert.equal(await page.textContent('#embed-provider'), 'SOUNDCLOUD / LIVE PLAYER');
    const src = await page.getAttribute('#media-container iframe', 'src');
    const params = new URL(src).searchParams;
    assert.equal(params.get('url'), 'https://soundcloud.com/test-artist/long-track');
    assert.equal(params.get('auto_play'), 'false');
    assert.equal(await page.getAttribute('#media-container iframe', 'allow'), 'autoplay; encrypted-media');
    assert.equal(await page.getAttribute('#embed-source', 'href'), 'https://soundcloud.com/test-artist/long-track');
    assert.ok(await page.isVisible('#embed-source'));
    // #t=0:05 in the catalogue link is honoured once playback starts.
    await page.waitForFunction(() => window.__sc.calls.some(c => c[0] === 'seekTo' && c[2] === 5000));

    await page.click('#player-toggle');
    await waitPaused(page);
    assert.equal((await activeMedia(page)).soundcloud, 0);
    await page.click('#player-toggle');
    await waitPlaying(page);

    await page.waitForFunction(() => !document.getElementById('seek').disabled);
    await page.$eval('#seek', el => { el.value = '50'; el.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.waitForFunction(() => window.__sc.calls.some(c => c[0] === 'seekTo' && c[2] === 120000));
    await page.$eval('#volume', el => { el.value = '0.3'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.waitForFunction(() => window.__sc.calls.some(c => c[0] === 'setVolume' && c[2] === 30));
    assert.match(await page.textContent('#duration'), /^4:00$/);
  });

  await test('SoundCloud FINISH advances the queue and unloads the widget', async use => {
    const page = use(await openPage());
    await playRow(page, 'Cloud Short');
    await waitPlaying(page);
    await page.evaluate(() => window.__sc.widgets.find(w => w.playing).finish());
    // Next in book order is "Cloud Missing" (unavailable): it must fail and be skipped automatically.
    await waitTitle(page, 'Audio Two');
    await waitPlaying(page);
    const media = await activeMedia(page);
    assert.deepEqual([media.audio, media.soundcloud, media.youtube, media.soundcloudFrames, media.dockHidden], [1, 0, 0, 0, true]);
  });

  await test('Switching providers never leaves two sources playing', async use => {
    const page = use(await openPage());
    const steps = [
      ['Audio One', { audio: 1, soundcloud: 0, youtube: 0, soundcloudFrames: 0 }],
      ['Cloud Long', { audio: 0, soundcloud: 1, youtube: 0, soundcloudFrames: 1 }],
      ['Tube Track', { audio: 0, soundcloud: 0, youtube: 1, soundcloudFrames: 0 }],
      ['Spot Track', { audio: 0, soundcloud: 0, youtube: 0, soundcloudFrames: 0 }],
      ['Cloud Short', { audio: 0, soundcloud: 1, youtube: 0, soundcloudFrames: 1 }],
      ['Audio Two', { audio: 1, soundcloud: 0, youtube: 0, soundcloudFrames: 0 }],
      ['Cloud Long', { audio: 0, soundcloud: 1, youtube: 0, soundcloudFrames: 1 }]
    ];
    for (const [title, expected] of steps) {
      await playRow(page, title);
      await waitTitle(page, title);
      if (title !== 'Spot Track') await waitPlaying(page);
      else await page.waitForSelector('#media-container iframe[src*="open.spotify.com/embed/track/"]');
      await page.waitForTimeout(150);
      const media = await activeMedia(page);
      for (const key of Object.keys(expected)) assert.equal(media[key], expected[key], title + ': ' + key);
      assert.ok(media.embeds <= 1 && media.iframes <= 1, title + ': at most one embedded player');
    }
  });

  await test('Rapid switching while SoundCloud is still loading', async use => {
    const page = use(await openPage());
    await playRow(page, 'Cloud Long');
    await playRow(page, 'Tube Track');
    await playRow(page, 'Cloud Short');
    await waitPlaying(page);
    await page.waitForTimeout(400);
    const media = await activeMedia(page);
    assert.deepEqual([media.soundcloud, media.youtube, media.audio, media.soundcloudFrames], [1, 0, 0, 1]);
    assert.equal(await page.evaluate(() => window.__sc.widgets.find(w => w.playing).url), 'https://soundcloud.com/test-artist/short-track');
  });

  await test('Radio Fisher controls drive every provider (next, previous, toggle, ended)', async use => {
    const page = use(await openPage());
    await page.click('.main-nav [data-view="radio"]');
    await page.click('[data-action="radio-mode"][data-value="book"]');
    await waitTitle(page, 'Audio One');
    await waitPlaying(page);
    await page.click('.radio-controls [data-action="next"]');
    await waitTitle(page, 'Cloud Long'); await waitPlaying(page);
    assert.equal(await page.textContent('#radio-status'), 'ON AIR');
    await page.click('.radio-controls [data-action="toggle"]');
    await waitPaused(page);
    assert.equal((await activeMedia(page)).soundcloud, 0);
    await page.click('.radio-controls [data-action="toggle"]');
    await waitPlaying(page);
    await page.click('.radio-controls [data-action="next"]');
    await waitTitle(page, 'Tube Track'); await waitPlaying(page);
    await page.evaluate(() => window.__yt.players.find(p => p.playing).end());
    await waitTitle(page, 'Spot Track');
    assert.match(await page.textContent('#embed-provider'), /SPOTIFY/);
    assert.equal(await page.isDisabled('#player-toggle'), true);
    await page.click('.radio-controls [data-action="next"]');
    await waitTitle(page, 'Cloud Short');
    // After Spotify (no API), next keeps the paused state; Play then starts SoundCloud.
    await page.click('#player-toggle');
    await waitPlaying(page);
    await page.click('.radio-controls [data-action="previous"]');
    await waitTitle(page, 'Spot Track');
    await page.click('.radio-controls [data-action="previous"]');
    await waitTitle(page, 'Tube Track');
    const media = await activeMedia(page);
    assert.equal(media.soundcloud + media.audio, 0);
  });

  await test('SoundCloud errors: unavailable, player error, embedding disabled', async use => {
    const page = use(await openPage());
    for (const [title, message] of [['Cloud Missing', /δεν είναι διαθέσιμο στο SoundCloud/], ['Cloud Error', /SoundCloud δεν είναι διαθέσιμη/], ['Cloud Private', /δεν επιτρέπει την αναπαραγωγή/]]) {
      await playRow(page, title);
      await page.waitForFunction(() => /playback unavailable/.test(document.getElementById('now-artist').textContent), null, { timeout: 10000 });
      assert.equal(await nowTitle(page), title, 'manual selection is not skipped');
      assert.match(await page.textContent('#toast'), message);
      assert.equal((await activeMedia(page)).soundcloud, 0);
    }
    // A SoundCloud set is not a track: it stays visible as a link and is not offered for inline play.
    assert.equal(await page.locator('tr:has(button[data-action="single"]:text-is("Cloud Set")) [data-action="play-track"]').isDisabled(), true);
  });

  await test('Blocked SoundCloud API falls back to the visible embed with its own controls', async use => {
    const page = use(await openPage({ soundcloud: 'blocked' }));
    await playRow(page, 'Cloud Long');
    await page.waitForFunction(() => /SoundCloud controls/.test(document.getElementById('now-artist').textContent));
    assert.equal(await page.textContent('#embed-provider'), 'SOUNDCLOUD / USE THE PLAYER CONTROLS');
    assert.equal(await page.isDisabled('#player-toggle'), true);
    assert.equal((await activeMedia(page)).soundcloudFrames, 1);
    assert.match(await page.textContent('#toast'), /Widget API|τρίτων/);
    // Moving on removes the fallback embed before the next source starts.
    await playRow(page, 'Audio Two');
    await waitPlaying(page);
    const media = await activeMedia(page);
    assert.deepEqual([media.soundcloudFrames, media.audio], [0, 1]);
  });

  await test('Autoplay refused inside the SoundCloud frame asks for a click there', async use => {
    const catalogue = fixture.replace('https://soundcloud.com/test-artist/long-track?si=abc&utm_source=clipboard#t=0:05', 'https://soundcloud.com/test-artist/autoplay-blocked');
    const page = use(await openPage({ catalogue }));
    await playRow(page, 'Cloud Long');
    await page.waitForFunction(() => /Πάτησε Play στον ορατό player του SoundCloud/.test(document.getElementById('toast').textContent), null, { timeout: 12000 });
    assert.equal(await page.getAttribute('#player-toggle', 'aria-label'), 'Αναπαραγωγή');
    assert.match(await page.textContent('#now-artist'), /SoundCloud$/);
  });

  await test('The YouTube/SoundCloud player never covers page content or buttons', async use => {
    const page = use(await openPage());
    for (const [width, height] of [[1600, 900], [1280, 800], [1024, 768], [390, 800]]) {
      await page.setViewportSize({ width, height });
      for (const title of ['Tube Track', 'Cloud Long']) {
        await page.click('.main-nav [data-view="index"]');
        await playRow(page, title);
        await waitPlaying(page);
        for (const view of ['store', 'index', 'timeline', 'essays', 'radio']) {
          await page.click(`.main-nav [data-view="${view}"]`);
          const covered = await page.evaluate(async () => {
            const dock = document.getElementById('embed-dock');
            const hits = [];
            const max = document.documentElement.scrollHeight;
            for (let y = 0; y <= max; y += Math.floor(innerHeight / 2)) {
              window.scrollTo({ top: y, behavior: 'instant' });
              await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
              for (const el of document.querySelectorAll('button, a, input, select, h1, h2, h3, h4, p, strong, small, time, td, label')) {
                if (dock.contains(el) || el.closest('dialog, .queue-panel, .toast, [hidden]')) continue;
                const r = el.getBoundingClientRect();
                if (!r.width || !r.height) continue;
                const x = r.left + r.width / 2, cy = r.top + r.height / 2;
                if (x < 0 || x >= innerWidth || cy < 0 || cy >= innerHeight) continue;
                const top = document.elementFromPoint(x, cy);
                if (top && dock.contains(top)) hits.push(el.tagName + ':' + (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30));
              }
            }
            window.scrollTo({ top: 0, behavior: 'instant' });
            return [...new Set(hits)];
          });
          assert.deepEqual(covered, [], `${width}px, ${title}, ${view}: covered by the player`);
          assert.equal(await page.isHidden('#embed-dock'), false);
        }
      }
    }
  });

  await test('A widget that never becomes ready times out with a message', async use => {
    const catalogue = fixture.replace('https://soundcloud.com/test-artist/long-track?si=abc&utm_source=clipboard#t=0:05', 'https://soundcloud.com/test-artist/never-ready');
    const page = use(await openPage({ catalogue }));
    await playRow(page, 'Cloud Long');
    await page.waitForFunction(() => /δεν αποκρίθηκε/.test(document.getElementById('toast').textContent), null, { timeout: 20000 });
    assert.match(await page.textContent('#now-artist'), /playback unavailable/);
  });

  await browser.close();
  server.close();
  const failed = results.filter(([, ok]) => !ok).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch(error => { console.error(error); process.exit(1); });
