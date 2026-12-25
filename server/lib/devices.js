/*
 * devices.js - phones and computers paired with the TV, each with a token of
 * its own that can be taken away without touching the others.
 *
 * Pairing starts on the TV's screen and ends there. The TV shows a QR code
 * holding a code that works once; the phone that opens it is given a number,
 * the TV shows the same number, and OK on the remote lets it in. So a photo of
 * the screen is not enough, and nothing on the network can start or allow one.
 * The TV app asks for the state every second, and a pairing it stopped asking
 * about, because the app was closed, is over.
 *
 * Only the SHA-256 of each token is kept, in devices.json beside config.json.
 * The tokens are 192 random bits, so they need no salt or slow hash.
 *
 * Strict ES5 for node 0.12 on webOS 4.
 */
var crypto = require('crypto');
var fs = require('fs');
var path = require('path');
var util = require('./util');
var msg = require('./say').msg;

var CODE_MS = 2 * 60 * 1000;    // to scan the code, and again to answer on the TV
var SCREEN_MS = 10 * 1000;      // without the TV app asking, it is not on screen
var COLLECT_MS = 60 * 1000;     // for the phone to fetch its token once allowed
var SEEN_MS = 24 * 3600 * 1000; // last use is written once a day, for the TV's flash
var MAX_DEVICES = 30;
var TOKEN = /^[0-9a-f]{48}$/;

var file = '';
var now = Date.now;             // when a device was paired and last used
var tick = util.monotonicMs;    // the pairing's own time, which setting the TV's clock leaves alone
/** @type {any[]} */
var devices = [];
/** @type {any} */
var pairing = null;
var onRemoved = function () {};

function random(bytes) { return crypto.randomBytes(bytes).toString('hex'); }

// 1000 to 9999, each as likely: 14 random bits, drawn again where they are past the range.
function fourDigits() {
  var n;
  do { n = crypto.randomBytes(2).readUInt16BE(0) & 16383; } while (n >= 9000);
  return String(1000 + n);
}

function hashOf(token) { return crypto.createHash('sha256').update(token).digest('hex'); }

function valid(d) {
  return !!d && typeof d.id === 'string' && typeof d.name === 'string' && /^[0-9a-f]{64}$/.test(d.hash);
}

function save(list) { util.writeJsonAtomic(file, { devices: list }, parseInt('600', 8)); }

/** @param {{ dir: string, now?: () => number, tick?: () => number, onRemoved?: () => void }} opts */
function init(opts) {
  file = path.join(opts.dir, 'devices.json');
  now = opts.now || Date.now;
  tick = opts.tick || util.monotonicMs;
  onRemoved = opts.onRemoved || function () {};
  pairing = null;
  devices = [];
  if (!fs.existsSync(file)) return;
  var kept = util.readJson(file, null);
  if (!kept || !Array.isArray(kept.devices)) {
    console.error('devices: ' + file + ' could not be read, so no paired device is let in');
    return;
  }
  devices = kept.devices.filter(valid);
}

/** The device a token belongs to, or null. */
function find(token) {
  if (typeof token !== 'string' || !TOKEN.test(token) || !devices.length) return null;
  var hash = hashOf(token);
  for (var i = 0; i < devices.length; i++) {
    if (devices[i].hash === hash) return used(devices[i]);
  }
  return null;
}

function used(d) {
  if (now() - (d.seen || 0) > SEEN_MS) {
    d.seen = now();
    try { save(devices); } catch (e) { console.warn('devices: could not keep the last use: ' + e.message); }
  }
  return d;
}

/** For the dashboards: never the hash. */
function list(currentId) {
  return devices.map(function (d) {
    return { id: d.id, name: d.name, paired: d.paired || 0, seen: d.seen || 0, current: d.id === currentId };
  });
}

function remove(id) {
  var left = devices.filter(function (d) { return d.id !== id; });
  if (left.length === devices.length) return { ok: false, error: msg('srv.pair.noSuchDevice', 'That device is not paired.') };
  try { save(left); } catch (e) { return { ok: false, error: saveError(e) }; }
  devices = left;
  console.log('devices: one removed, ' + devices.length + ' left');
  onRemoved();
  return { ok: true };
}

function saveError(e) {
  return msg('srv.pair.saveFailed', 'The paired devices could not be saved: {error}', { error: e.message });
}

/*
 * What a browser calls itself, as "iPhone" or "Windows · Chrome". The TV shows
 * it beside the number, so it is only ever one of these words, never text the
 * other side chose.
 */
function nameFor(agent) {
  var ua = String(agent || '');
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua)) return 'iPad';
  var system = /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' :
    /Macintosh|Mac OS X/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : '';
  var browser = /Edg/.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox/.test(ua) ? 'Firefox' :
    /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
  return [system, browser].filter(Boolean).join(' · ') || 'Browser';
}

// The pairing under way, dropped once its time is up or the TV app has gone.
function current() {
  if (!pairing) return null;
  var shown = pairing.state === 'waiting' || pairing.state === 'claimed';
  if (tick() > pairing.until || (shown && tick() - pairing.asked > SCREEN_MS)) pairing = null;
  return pairing;
}

// ---- the TV's side ----

function start() {
  if (devices.length >= MAX_DEVICES) {
    return { ok: false, error: msg('srv.pair.tooMany', 'There are already {n} paired devices. Remove one on the Server tab first.', { n: MAX_DEVICES }) };
  }
  pairing = { state: 'waiting', code: random(16), claim: '', name: '', number: '', replaces: '', token: '',
              until: tick() + CODE_MS, asked: tick() };
  return status();
}

function status() {
  var p = current();
  if (!p) return { ok: true, state: 'idle' };
  p.asked = tick();
  var r = { ok: true, state: p.state, left: Math.max(0, Math.ceil((p.until - tick()) / 1000)) };
  if (p.state === 'waiting') r.code = p.code;
  else { r.name = p.name; r.number = p.number; }
  return r;
}

/** OK on the remote, for the number on screen, so an answer meant for another is not taken. */
function answer(allow, number) {
  var p = current();
  if (!p || p.state !== 'claimed' || p.number !== String(number)) {
    return { ok: false, error: msg('srv.pair.over', 'That pairing is over. Start again.') };
  }
  p.until = tick() + COLLECT_MS;
  if (!allow) {
    p.state = 'refused';
    return status();
  }
  var token = random(24);
  var kept = devices.filter(function (d) { return d.id !== p.replaces; });
  kept.push({ id: random(8), name: p.name, hash: hashOf(token), paired: now(), seen: now() });
  // Let in all the same where it cannot be written: with a full disk, this is
  // the only way in from the network. It lasts until the next restart.
  try { save(kept); } catch (e) { console.warn('devices: could not be saved, so ' + p.name + ' is paired until the next restart: ' + e.message); }
  devices = kept;
  p.token = token;
  p.state = 'allowed';
  console.log('devices: ' + p.name + ' paired, ' + devices.length + ' in all');
  return status();
}

function cancel() {
  pairing = null;
  return status();
}

// ---- the phone's side ----

/**
 * The first to open the code takes it. A device pairing again gives up its old token.
 * @param {any} code
 * @param {any} agent its User-Agent
 * @param {any} [replaces] the device it is already paired as
 */
function claim(code, agent, replaces) {
  var p = current();
  if (!p || p.state !== 'waiting' || typeof code !== 'string' || code !== p.code) return { ok: false, state: 'over' };
  p.state = 'claimed';
  p.claim = random(16);
  p.name = nameFor(agent);
  p.number = fourDigits();
  p.replaces = replaces ? replaces.id : '';
  p.until = tick() + CODE_MS;
  return { ok: true, claim: p.claim, number: p.number };
}

/** How it went, for the device holding the claim. The token stays for a minute, in case an answer is lost. */
function collect(claimed) {
  var p = current();
  if (!p || !p.claim || typeof claimed !== 'string' || claimed !== p.claim) return { ok: false, state: 'over' };
  var r = { ok: true, state: p.state };
  if (p.state === 'allowed') r.token = p.token;
  return r;
}

module.exports = {
  init: init,
  find: find,
  list: list,
  remove: remove,
  start: start,
  status: status,
  answer: answer,
  cancel: cancel,
  claim: claim,
  collect: collect,
  nameFor: nameFor,
  MAX_DEVICES: MAX_DEVICES
};
