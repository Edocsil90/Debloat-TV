/**
 * test/test-devices.js - pairing a phone from the TV's screen, its own token,
 * and taking it away
 *
 * lib/devices.js on its own with a clock moved by hand, then through the
 * routes: what a device with no token may ask, what only the TV may, and that
 * a paired one is never handed the configured token.
 *
 * Strict ES5: runs on node 0.10.
 */
var assert = require('assert');
var events = require('events');
var fs = require('fs');
var os = require('os');
var path = require('path');
var devices = require('../server/lib/devices');
var routes = require('../server/lib/routes');

console.log('Running test-devices.js ...');

var DIR = path.join(os.tmpdir(), 'tvweb-devices-' + process.pid);
var FILE = path.join(DIR, 'devices.json');
fs.mkdirSync(DIR);
process.on('exit', function () {
  fs.readdirSync(DIR).forEach(function (f) { fs.unlinkSync(path.join(DIR, f)); });
  fs.rmdirSync(DIR);
});

var IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';
var clock = { wall: 1790000000000, tick: 1000 };
var removals = 0;
function init() {
  devices.init({ dir: DIR, now: function () { return clock.wall; }, tick: function () { return clock.tick; },
                 onRemoved: function () { removals++; } });
}
// The TV app asks every second while its code is on screen.
function pass(ms) { for (var left = ms; left > 0; left -= 1000) { clock.tick += Math.min(left, 1000); devices.status(); } }
function pairOne(agent, replaces) {
  var got = devices.claim(devices.start().code, agent || IPHONE, replaces);
  devices.answer(true, got.number);
  return devices.collect(got.claim).token;
}

(function testPairing() {
  init();
  assert.strictEqual(devices.status().state, 'idle');
  var shown = devices.start();
  assert.ok(/^[0-9a-f]{32}$/.test(shown.code));
  assert.strictEqual(devices.claim('wrong', IPHONE).ok, false, 'a wrong code');
  var got = devices.claim(shown.code, IPHONE);
  assert.ok(got.ok && /^[1-9]\d{3}$/.test(got.number));
  assert.strictEqual(devices.claim(shown.code, IPHONE).ok, false, 'the code works once');
  var asked = devices.status();
  assert.deepEqual([asked.state, asked.name, asked.number, asked.code], ['claimed', 'iPhone', got.number, undefined]);
  assert.strictEqual(devices.collect(got.claim).token, undefined, 'nothing before the TV has answered');
  assert.strictEqual(devices.answer(true, '0000').ok, false, 'an answer to another number');
  assert.strictEqual(devices.answer(true, got.number).state, 'allowed');
  assert.strictEqual(devices.collect('wrong').ok, false);
  var token = devices.collect(got.claim).token;
  assert.ok(/^[0-9a-f]{48}$/.test(token));
  assert.strictEqual(devices.find(token).name, 'iPhone');
  assert.strictEqual(devices.collect(got.claim).token, token, 'asked again when an answer was lost');
  clock.tick += 61000;
  assert.strictEqual(devices.collect(got.claim).ok, false, 'not for longer than a minute');
  var kept = fs.readFileSync(FILE, 'utf8');
  assert.strictEqual(kept.indexOf(token), -1, 'the token itself is never written');
  assert.strictEqual((fs.statSync(FILE).mode & 511).toString(8), '600');
  init();
  assert.ok(devices.find(token), 'still paired after a restart');
  ['', null, undefined, 5, {}, token.slice(1), token.toUpperCase() + 'x', kept.match(/"hash": "([^"]+)/)[1]].forEach(function (bad) {
    assert.strictEqual(devices.find(bad), null, String(bad));
  });
  console.log('  \u2713 a code works once, needs OK on the TV for the number shown, and only a hash is kept');
})();

(function testEnds() {
  init();
  var code = devices.start().code;
  pass(119000);
  assert.strictEqual(devices.status().state, 'waiting');
  pass(2000);
  assert.strictEqual(devices.claim(code, IPHONE).ok, false, 'over after two minutes');
  code = devices.start().code;
  clock.tick += 11000;
  assert.strictEqual(devices.claim(code, IPHONE).ok, false, 'over once the TV app stops asking');
  code = devices.start().code;
  devices.cancel();
  assert.strictEqual(devices.claim(code, IPHONE).ok, false, 'over once cancelled');
  var before = devices.list().length;
  var got = devices.claim(devices.start().code, IPHONE);
  devices.answer(false, got.number);
  assert.deepEqual(devices.collect(got.claim), { ok: true, state: 'refused' });
  assert.strictEqual(devices.answer(true, got.number).ok, false, 'refused is final');
  assert.strictEqual(devices.list().length, before);
  code = devices.start().code;
  clock.wall += 365 * 24 * 3600 * 1000;
  assert.ok(devices.claim(code, IPHONE).ok, 'setting the TV\'s clock does not end one');
  console.log('  \u2713 a pairing ends when refused, cancelled, out of time or off the screen');
})();

(function testList() {
  init();
  devices.list().forEach(function (d) { devices.remove(d.id); });
  var phone = pairOne(), pc = pairOne('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36');
  var list = devices.list(devices.find(pc).id);
  assert.deepEqual(list.map(function (d) { return [d.name, d.current]; }), [['iPhone', false], ['Windows \u00b7 Chrome', true]]);
  assert.strictEqual(JSON.stringify(list).indexOf('hash'), -1);
  var again = pairOne(IPHONE, devices.find(phone));
  assert.strictEqual(devices.find(phone), null, 'paired again, its old token is given up');
  assert.strictEqual(devices.list().length, 2);
  removals = 0;
  assert.strictEqual(devices.remove(devices.find(again).id).ok, true);
  assert.strictEqual(devices.find(again), null, 'removed at once');
  assert.ok(devices.find(pc), 'the other one is left alone');
  assert.strictEqual(removals, 1, 'open connections are closed');
  assert.strictEqual(devices.remove('nothing').ok, false);
  init();
  assert.strictEqual(devices.list().length, 1, 'and gone after a restart');
  var seen = devices.list()[0].seen;
  clock.wall += 3600 * 1000;
  devices.find(pc);
  assert.strictEqual(devices.list()[0].seen, seen, 'the last use is not written every time');
  clock.wall += 24 * 3600 * 1000;
  devices.find(pc);
  assert.strictEqual(devices.list()[0].seen, clock.wall, 'but once a day');
  while (devices.list().length < devices.MAX_DEVICES) pairOne();
  assert.strictEqual(devices.start().ok, false, 'no more than the limit');
  assert.strictEqual(devices.nameFor('<script>alert(1)</script>'), 'Browser', 'a name is never the other side\'s text');
  fs.writeFileSync(FILE, '{ "devices": ');
  init();
  assert.strictEqual(devices.find(pc), null, 'a file that cannot be read lets nobody in');
  fs.unlinkSync(FILE);
  console.log('  \u2713 each device has a token of its own, removed without touching the others');
})();

// ---- through the routes ----
var LAN = '192.168.1.50', TV = '127.0.0.1', MAIN = 'the-main-token';
function call(o) {
  var r = /** @type {any} */ (new events.EventEmitter());
  r.url = o.url;
  r.method = o.body ? 'POST' : 'GET';
  r.headers = { host: o.host || '192.168.1.131:8080', 'user-agent': IPHONE };
  if (o.body) r.headers['content-type'] = o.type || 'application/json';
  if (o.origin) r.headers.origin = o.origin;
  r.connection = { remoteAddress: o.from || LAN };
  r.setEncoding = function () {};
  r.destroy = function () {};
  var out = { code: 0, text: '', json: /** @type {any} */ (null) };
  routes.handleRequest(r, { writeHead: function (c) { out.code = c; }, end: function (d) { if (d) out.text += d; } });
  if (o.body) { r.emit('data', JSON.stringify(o.body)); r.emit('end'); }
  try { out.json = JSON.parse(out.text); } catch (e) {}
  return out;
}

(function testRoutes() {
  init();
  var controls = [];
  // The picture the screen saver asks for next, without fetching one.
  require('../server/lib/art').next = function (cb) { cb({ ok: true, id: 'a1' }); };
  function setup(conf) {
    routes.init({ config: conf, fromHomebrewChannel: function () { return false; }, configFile: path.join(DIR, 'config.json'), devices: devices,
                  controls: { doControl: function (a, v, cb) { controls.push(a); cb({ ok: true }); } } });
  }
  setup({ allowControl: true, token: MAIN });
  ['start', 'allow', 'cancel'].forEach(function (action) {
    assert.strictEqual(call({ url: '/api/pair', body: { action: action } }).code, 401);
    assert.strictEqual(call({ url: '/api/pair?k=' + MAIN, body: { action: action } }).code, 403, action + ' is for the TV, whatever the token');
  });
  assert.strictEqual(call({ url: '/api/pair', from: TV, host: 'evil.example', body: { action: 'start' } }).code, 403, 'a rebinding page');
  assert.strictEqual(call({ url: '/api/pair', from: TV, host: '127.0.0.1:8080', origin: 'http://evil.example', body: { action: 'start' } }).code, 403, 'another site in the TV\'s browser');
  var shown = call({ url: '/api/pair', from: TV, host: '127.0.0.1:8080', body: { action: 'start' } }).json;
  assert.strictEqual(call({ url: '/api/pair/claim', host: 'evil.example', body: { code: shown.code } }).code, 403);
  assert.strictEqual(call({ url: '/api/pair/claim', type: 'text/plain', body: { code: shown.code } }).code, 415);
  assert.strictEqual(call({ url: '/api/pair/claim' }).code, 405);
  assert.strictEqual(call({ url: '/api/pair/claim', body: { code: 'guess' } }).json.ok, false);
  var got = call({ url: '/api/pair/claim', body: { code: shown.code } }).json;
  assert.strictEqual(call({ url: '/api/pair/collect', body: { claim: got.claim } }).json.state, 'claimed');
  call({ url: '/api/pair', from: TV, host: '127.0.0.1:8080', body: { action: 'allow', number: got.number } });
  var token = call({ url: '/api/pair/collect', body: { claim: got.claim } }).json.token;

  assert.strictEqual(call({ url: '/api/caps' }).code, 401);
  assert.strictEqual(call({ url: '/api/caps?k=' + token }).code, 200, 'its token opens the dashboard');
  assert.strictEqual(call({ url: '/api/control?k=' + token, body: { action: 'update' } }).code, 200, 'and does what the main one does');
  assert.strictEqual(call({ url: '/api/caps', from: TV, host: '127.0.0.1:8080' }).text.indexOf(MAIN), -1, 'the TV app no longer needs the main token');
  var next = call({ url: '/api/art/next?k=' + token });
  assert.ok(next.text.indexOf(MAIN) === -1 && next.text.indexOf(token) !== -1, 'a picture\'s address carries the asker\'s own token');
  assert.ok(call({ url: '/api/art/next', from: TV, host: '127.0.0.1:8080' }).text.indexOf(MAIN) === -1, 'the TV is not told the main one, as any app there can ask');

  assert.strictEqual(call({ url: '/api/devices' }).code, 401);
  var list = call({ url: '/api/devices?k=' + token }).json.devices;
  assert.deepEqual(list.map(function (d) { return [d.name, d.current]; }), [['iPhone', true]]);
  assert.strictEqual(call({ url: '/api/devices?k=' + MAIN, body: { remove: list[0].id } }).json.devices.length, 0);
  assert.strictEqual(call({ url: '/api/caps?k=' + token }).code, 401, 'removed, it is let in no more');
  assert.strictEqual(call({ url: '/api/caps?k=' + MAIN }).code, 200);

  setup({ allowControl: true, token: '' });
  assert.strictEqual(call({ url: '/api/pair', from: TV, host: '127.0.0.1:8080', body: { action: 'start' } }).json.ok, false, 'nothing to pair with where no token is set');
  console.log('  \u2713 only the TV starts and allows a pairing, and a paired device is never given the main token');
})();

console.log('ALL test-devices.js assertions passed!\n');
