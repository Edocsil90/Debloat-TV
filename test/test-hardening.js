/**
 * test/test-hardening.js - the fork's security hardening:
 *   - the Host check on every API route (DNS rebinding)
 *   - sensitive controls, installs and backup restores need the token from the network
 *   - an app on the TV changes no SSH key and installs nothing from outside the catalogs
 *   - a saved secret is not sent to a new address unless given again
 *   - MQTT commands are held to an allowlist
 *   - updates come only from the configured fork, signed with its key
 *   - a server with no token makes one
 *   - https downloads do not fall back to BusyBox wget
 */
var assert = require('assert');
var events = require('events');
var crypto = require('crypto');
var fs = require('fs');
var os = require('os');
var path = require('path');
var routes = require('../server/lib/routes');
var mqttAllow = require('../server/lib/mqttallow');
var updater = require('../server/lib/updater');

console.log('Running test-hardening.js ...');

var LAN_HOST = '192.168.1.131:8080';
var REMOTE = '192.168.1.50';

function req(o) {
  var r = new events.EventEmitter();
  r.url = o.url;
  r.method = o.method || 'GET';
  r.headers = o.headers || {};
  if (!('host' in r.headers)) r.headers.host = LAN_HOST;
  r.connection = { remoteAddress: o.remote || REMOTE, localAddress: o.local || '192.168.1.131' };
  r.destroy = function () { r.destroyed = true; };
  r.setEncoding = function () {};
  return r;
}

function call(o, cb) {
  var r = req(o);
  var res = {
    statusCode: null, body: '',
    writeHead: function (code) { res.statusCode = code; },
    end: function (chunk) {
      if (chunk) res.body += chunk.toString();
      var parsed = null;
      try { parsed = JSON.parse(res.body); } catch (e) {}
      cb(res.statusCode, parsed);
    }
  };
  routes.handleRequest(r, res);
  if (r.method === 'POST') {
    r.emit('data', JSON.stringify(o.body || {}));
    r.emit('end');
  }
}

var cfgFile = path.join(os.tmpdir(), 'tvweb-hardening-' + process.pid + '.json');
var controlCalls = [];
function setup(conf) {
  controlCalls = [];
  try { fs.unlinkSync(cfgFile); } catch (e) {}
  routes.init({
    config: conf, configFile: cfgFile,
    controls: { doControl: function (a, v, cb) { controlCalls.push([a, v]); cb({ ok: true }); } },
    haEntity: { update: function () {}, configured: function () { return true; }, status: function () { return null; } },
    restartSelf: function () { return true; }
  });
}
function json(extra) {
  var h = { 'content-type': 'application/json' };
  for (var k in extra || {}) h[k] = extra[k];
  return h;
}

var answered = 0;
function expect(code, msgText) {
  return function (status, body) {
    answered++;
    assert.strictEqual(status, code, (msgText || '') + ' (got ' + status + ': ' + JSON.stringify(body) + ')');
  };
}

// 1. Host check on every API route
(function testHostCheck() {
  setup({ allowControl: true, token: '' });
  ['/api/caps', '/api/settings', '/api/logs', '/api/stats'].forEach(function (u) {
    call({ url: u, headers: { host: 'evil.example:8080' } }, function (s, b) {
      answered++;
      assert.strictEqual(s, 403, u + ' through a rebinding name');
      assert.ok(/apps\.hosts/.test(b.error));
    });
  });
  call({ url: '/api/control', method: 'POST', headers: json({ host: 'evil.example' }), body: { action: 'volume', value: 5 } }, expect(403));
  assert.strictEqual(controlCalls.length, 0, 'a rebinding page reaches no control');
  // The TV's own browser, rebound to loopback, still carries the attacker's name
  call({ url: '/api/control', method: 'POST', remote: '127.0.0.1', headers: json({ host: 'evil.example' }), body: { action: 'volume', value: 5 } }, expect(403));
  call({ url: '/api/control', method: 'POST', headers: json(), body: { action: 'volume', value: 5 } }, expect(200, 'an IP address is fine'));
  setup({ allowControl: true, token: '', apps: { hosts: ['lgtv.local'] } });
  call({ url: '/api/control', method: 'POST', headers: json({ host: 'lgtv.local:8080' }), body: { action: 'volume', value: 5 } }, expect(200, 'a listed name is fine'));
  console.log('  ✓ every API route refuses a Host that is not an address, localhost or listed');
})();

// 1b. Another website's page, in the TV's own browser, needs no token to be heard
(function testForeignOrigin() {
  setup({ allowControl: true, token: 'tok' });
  var opened = 0;
  routes.init({ remoteKeys: { piccapFromFilter: function () { opened++; } } });
  ['http://evil.example', 'null', 'http://127.0.0.1:9999'].forEach(function (origin) {
    ['/api/ha/bar/open', '/api/backup/apps/clear', '/api/remotekeys/piccap', '/api/control'].forEach(function (u) {
      call({ url: u, method: 'POST', remote: '127.0.0.1', headers: { host: '127.0.0.1:8080', origin: origin } },
        expect(403, u + ' from ' + origin));
    });
  });
  assert.strictEqual(opened, 0);
  console.log('  \u2713 a POST from another website is refused, one that reads no body included');
})();

// 2. Sensitive controls
(function testSensitiveControls() {
  setup({ allowControl: true, token: '' });
  ['setNetworkDebuggerAllowed', 'update', 'updateRollback', 'blockTvUpdates', 'setNtpServer', 'setDashboardPort', 'serviceMenuOpen'].forEach(function (a) {
    call({ url: '/api/control', method: 'POST', headers: json(), body: { action: a, value: true } }, function (s, b) {
      answered++;
      assert.strictEqual(s, 403, a + ' from the network without a token');
      assert.ok(/token/.test(b.error));
    });
  });
  assert.strictEqual(controlCalls.length, 0);
  call({ url: '/api/control', method: 'POST', remote: '127.0.0.1', headers: json({ host: '127.0.0.1:8080' }), body: { action: 'setNetworkDebuggerAllowed', value: true } }, expect(200, 'the TV itself'));
  setup({ allowControl: true, token: 'tok' });
  call({ url: '/api/control?k=tok', method: 'POST', headers: json(), body: { action: 'setNetworkDebuggerAllowed', value: true } }, expect(200, 'with the token'));
  call({ url: '/api/control', method: 'POST', headers: json({ authorization: 'Bearer tok' }), body: { action: 'update' } }, expect(200, 'with a bearer token'));
  call({ url: '/api/control', method: 'POST', headers: json(), body: { action: 'update' } }, expect(401));
  assert.deepEqual(controlCalls.map(function (c) { return c[0]; }), ['setNetworkDebuggerAllowed', 'update']);
  // Ordinary controls are unchanged
  setup({ allowControl: true, token: '' });
  call({ url: '/api/control', method: 'POST', headers: json(), body: { action: 'mute', value: true } }, expect(200));
  console.log('  ✓ sensitive controls need the token from the network, ordinary ones do not');
})();

// 3. Backup restore
(function testBackupRestore() {
  setup({ allowControl: true, token: '' });
  routes.init({ backup: { restore: function (b, cb) { cb({ ok: true }); } } });
  call({ url: '/api/backup', method: 'POST', headers: json(), body: { format: 'glasshouse-backup' } }, expect(403, 'restoring from the network needs the token'));
  console.log('  ✓ restoring a backup needs the token from the network');
})();

// 3b. Community add-ons are installs too
(function testCommunityInstall() {
  var installs = [];
  var catalogStub = {
    installFromCatalog: function (kind, id, cb) { installs.push(kind + ':' + id); cb({ ok: true }); },
    installFromUrl: function (kind, u, cb) { installs.push(u); cb({ ok: true }); },
    remove: function (kind, id, cb) { installs.push('-' + id); cb({ ok: true }); }
  };
  setup({ allowControl: true, token: '' });
  routes.init({ catalog: catalogStub });
  call({ url: '/api/community/install', method: 'POST', headers: json(), body: { kind: 'launcher', id: 'neon' } }, expect(403, 'a community launcher from the network without the token'));
  call({ url: '/api/community/remove', method: 'POST', headers: json(), body: { kind: 'launcher', id: 'neon' } }, expect(403, 'removing one too'));
  assert.deepEqual(installs, []);
  call({ url: '/api/community/install', method: 'POST', remote: '127.0.0.1', headers: json({ host: '127.0.0.1:8080' }), body: { kind: 'launcher', id: 'neon' } }, expect(403, 'nor from the TV, where any app can ask'));
  setup({ allowControl: true, token: 'tok' });
  routes.init({ catalog: catalogStub });
  call({ url: '/api/community/install?k=tok', method: 'POST', headers: json(), body: { kind: 'screensaver', id: 'pigs' } }, expect(200, 'with the token'));
  assert.deepEqual(installs, ['screensaver:pigs']);
  console.log('  \u2713 community add-ons need the token from the network, as other installs do');
})();

/*
 * 3c. Any app on the TV connects from it, with no token or one it paired for
 * itself. What gives root or runs code from anywhere needs the token brought
 * by another device; the rest of the dashboard stays open to the TV app.
 */
(function testAppsOnTheTv() {
  var done = [], source = 'url';
  var stubs = {
    sshKeys: {
      status: function (cb) { cb({ ok: true, keys: [{ type: 'ssh-ed25519', comment: 'me@example.com', fingerprint: 'SHA256:x' }] }); },
      add: function (key, cb) { done.push('ssh'); cb({ ok: true, keys: [] }); }
    },
    installer: {
      status: function () { return { state: 'idle', source: source }; },
      start: function (r, cb) { done.push('install ' + r.source); cb(null, {}); },
      confirm: function (o, cb) { done.push('confirm ' + source); cb(null, {}); }
    },
    repo: { findPackage: function (id, from, cb) { cb(null, { id: id }); } },
    devices: { find: function (k) { return k === 'paired' ? { id: 'd', name: 'Phone' } : null; } }
  };
  setup({ allowControl: true, token: 'tok' });
  routes.init(stubs);
  var held = [
    ['/api/ssh', { action: 'add', key: 'ssh-ed25519 AAAA' }],
    ['/api/apps/install/url', { url: 'https://example.org/app.ipk' }],
    ['/api/apps/install/confirm', { jobId: 'j', elevate: true }],
    ['/api/apps/install/repos', { action: 'add', url: 'https://example.org/repo.json' }],
    ['/api/apps/install/sideload', { enabled: true }]
  ];
  var tv = [
    { remote: '127.0.0.1', local: '127.0.0.1' }, { remote: '::1', local: '::1' },
    // The TV's own network address, then an app that chose where it asks from:
    // another loopback address, and another of the TV's own.
    { remote: '::ffff:192.168.1.131', local: '::ffff:192.168.1.131' },
    { remote: '127.0.0.2', local: '127.0.0.1' }, { remote: '::ffff:192.168.1.140', local: '::ffff:192.168.1.131' }
  ];
  var realInterfaces = os.networkInterfaces;
  os.networkInterfaces = function () { return { eth0: [{ address: '192.168.1.131' }], wlan0: [{ address: '192.168.1.140' }] }; };
  function ask(entry, from, k, cb) {
    call({ url: entry[0] + (k ? '?k=' + k : ''), method: 'POST', headers: json(), body: entry[1], remote: from.remote, local: from.local }, cb);
  }
  held.forEach(function (entry) {
    tv.forEach(function (from) {
      ['', 'tok', 'paired'].forEach(function (k) {
        // Without a token, all but plain loopback are refused as any device is.
        var code = !k && tv.indexOf(from) > 1 ? 401 : 403;
        ask(entry, from, k, expect(code, entry[0] + ' from ' + from.remote + ' with "' + k + '"'));
      });
    });
  });
  assert.deepEqual(done, [], 'none of it was carried out');
  assert.ok(!fs.existsSync(cfgFile), 'nor saved');

  call({ url: '/api/ssh', remote: '127.0.0.1', local: '127.0.0.1' }, function (s, b) {
    answered++;
    assert.strictEqual(b.writable, false);
    assert.strictEqual(b.needsToken, true);
    assert.strictEqual(b.keys[0].comment, undefined);
  });

  // From the listed catalogs, the TV app still installs.
  source = 'catalog';
  ask(['/api/apps/install/fetch', { id: 'org.example.app' }], tv[0], '', expect(200));
  ask(held[2], tv[0], '', expect(200));
  assert.deepEqual(done, ['install catalog', 'confirm catalog']);

  // Another device, with either kind of token
  done = [];
  source = 'url';
  ['tok', 'paired'].forEach(function (k) {
    held.slice(0, 3).forEach(function (entry) { ask(entry, {}, k, expect(200, entry[0] + ' with ' + k)); });
  });
  assert.deepEqual(done, ['ssh', 'install url', 'confirm url', 'ssh', 'install url', 'confirm url']);
  os.networkInterfaces = realInterfaces;
  console.log('  \u2713 an app on the TV changes no SSH key and installs nothing from outside the catalogs');
})();

// 3d. Code scanning findings: text from the network or from files
(function testCodeScanningFixes() {
  // A header of spaces took seconds to trim with /^\s+|\s+$/g; trim() is linear.
  var started = Date.now();
  assert.strictEqual(routes.acceptsGzip('gzip' + new Array(80001).join(' ') + ';q=1'), true);
  assert.ok(Date.now() - started < 200, 'a long Accept-Encoding is read at once');
  assert.strictEqual(routes.acceptsGzip(' identity , gzip ; q = 0 '), false);
  // &amp; is decoded last, so an escaped entity stays one.
  assert.strictEqual(require('../server/lib/art').plain('<b>Tom &amp;amp; Jerry</b> &amp;lt;3'), 'Tom &amp; Jerry &lt;3');
  var launcherDir = path.join(os.tmpdir(), 'dtv-launcher-' + process.pid);
  try { fs.mkdirSync(launcherDir); } catch (e) {}
  fs.writeFileSync(path.join(launcherDir, 'index.html'), '<html><head><title>A &amp;lt;b&amp;gt; launcher</title></head></html>');
  assert.strictEqual(require('../server/lib/home-launcher').describe(launcherDir, 'x').title, 'A &lt;b&gt; launcher');
  fs.unlinkSync(path.join(launcherDir, 'index.html')); fs.rmdirSync(launcherDir);
  console.log('  \u2713 long headers, and entities decoded once');
})();

// 4. Secrets keep their destination
(function testSecrets() {
  setup({ allowControl: true, token: '', homeAssistant: { url: 'http://ha.lan:8123', token: 'LLAT' },
          mqtt: { host: 'broker.lan', port: null, tls: true, tlsRejectUnauthorized: true, username: 'tv', password: 'pw' } });
  var k = routes.secretsKeepTheirDestination;
  assert.ok(k({ homeAssistant: { url: 'http://evil.example' } }), 'a new HA address without the token');
  assert.ok(k({ homeAssistant: { tlsRejectUnauthorized: false } }), 'switching off the certificate check without the token');
  assert.strictEqual(k({ homeAssistant: { url: 'http://evil.example', token: 'new' } }), null);
  assert.strictEqual(k({ homeAssistant: { url: 'http://ha.lan:8123' } }), null, 'the same address keeps it');
  assert.strictEqual(k({ homeAssistant: { enabled: false } }), null);
  var same = { host: 'broker.lan', port: null, tls: true, tlsRejectUnauthorized: true, username: 'tv' };
  function m(over) { var o = {}; for (var x in same) o[x] = same[x]; for (var y in over) o[y] = over[y]; return { mqtt: o }; }
  assert.strictEqual(k(m({})), null, 'an unchanged broker keeps the password');
  assert.ok(k(m({ host: 'evil.example' })), 'a new broker');
  assert.ok(k(m({ port: 1883 })), 'a new port');
  assert.ok(k(m({ username: 'x' })), 'a new user');
  assert.ok(k(m({ tls: false })), 'TLS off');
  assert.ok(k(m({ tlsRejectUnauthorized: false })), 'the certificate check off');
  assert.strictEqual(k(m({ host: 'evil.example', password: 'pw2' })), null, 'given again, it may move');
  call({ url: '/api/ha/save', method: 'POST', headers: json(), body: { url: 'http://evil.example' } }, function (s, b) {
    answered++;
    assert.strictEqual(s, 400);
    assert.ok(/again/.test(b.error));
  });
  assert.ok(!fs.existsSync(cfgFile), 'nothing was written');
  call({ url: '/api/settings', method: 'POST', headers: json(),
         body: { mqtt: { enabled: true, host: 'evil.example', telemetryIntervalMs: 10000 }, device: { id: 'lg' } } }, expect(400));
  assert.ok(!fs.existsSync(cfgFile), 'nothing was written');
  console.log('  ✓ the HA token and the MQTT password are not sent to a new address unless given again');
})();

// 5. MQTT allowlist
(function testMqttAllow() {
  ['volumeStep', 'picture_mode', 'launch_app', 'backlight', 'adblock'].forEach(function (a) {
    assert.strictEqual(mqttAllow.allowed(a, {}), true, a);
  });
  ['setNetworkDebuggerAllowed', 'launchUrl', 'launch_url', 'setDashboardPort', 'blockTvUpdates', 'privacyAllOff', 'tvAppRemove', '', 'toString', '__proto__'].forEach(function (a) {
    assert.strictEqual(mqttAllow.allowed(a, {}), false, a);
  });
  var conf = { mqtt: { allowCommands: ['launchUrl', 'setNetworkDebuggerAllowed'] } };
  assert.strictEqual(mqttAllow.allowed('launchUrl', conf), true, 'named in allowCommands');
  assert.strictEqual(mqttAllow.allowed('setNetworkDebuggerAllowed', conf), false, 'never, even when named');
  assert.strictEqual(mqttAllow.allowed('launchUrl', { mqtt: { allowCommands: 'launchUrl' } }), false, 'only a list counts');
  // Everything Home Assistant discovery offers and the handler passes on is listed
  var src = fs.readFileSync(path.join(__dirname, '..', 'server', 'lib', 'ha.js'), 'utf8');
  var handled = ['rcu', 'keyboardKey', 'keyboardText', 'screen', 'reboot', 'powerOff', 'powerOn', 'mute', 'volume', 'input',
    'weather', 'homeInfo', 'homeBoard', 'toast', 'ask', 'askClose', 'update', 'refresher', 'media_player'];
  var re = /command\('([A-Za-z0-9_]+)'\)/g, mm;
  while ((mm = re.exec(src)) !== null) {
    if (handled.indexOf(mm[1]) !== -1) continue;
    assert.strictEqual(mqttAllow.allowed(mm[1], {}), true, 'discovery offers ' + mm[1] + ', so MQTT must pass it on');
  }
  console.log('  ✓ MQTT commands are held to the allowlist, and discovery\'s commands are on it');
})();

// 6. Updates: the fork's repository, signed releases
(function testUpdater() {
  updater.init({ config: { update: {} }, version: '1.0.0', installDir: os.tmpdir() });
  assert.strictEqual(updater.updateRepo(), 'Edocsil90/Debloat-TV', 'none configured: this fork');
  updater.init({ config: { update: { repo: 'me/glasshouse' } }, version: '1.0.0', installDir: os.tmpdir() });
  assert.strictEqual(updater.updateRepo(), 'me/glasshouse');
  ['me', 'me/../x/y', 'https://github.com/me/x', 'me/x y', '-me/x'].forEach(function (r) {
    updater.init({ config: { update: { repo: r } }, version: '1.0.0', installDir: os.tmpdir() });
    assert.strictEqual(updater.updateRepo(), null, 'malformed repo ' + r);
  });
  updater.init({ config: { update: { repo: 'not a repo' } }, version: '1.0.0', installDir: os.tmpdir() });
  var refused = 0;
  updater.installUpdate(function (r) { refused++; assert.strictEqual(r.ok, false); assert.ok(/update source/.test(r.error)); });
  updater.checkForUpdate(true, function (err) { refused++; assert.ok(err && /update source/.test(err.message)); });
  updater.init({ config: { update: {} }, version: '1.0.0', installDir: os.tmpdir() });
  var updateKey = require('../server/lib/updatekey');
  var shippedKey = updateKey.PUBLIC_KEY;
  updateKey.PUBLIC_KEY = '';
  updater.installUpdate(function (r) { refused++; assert.strictEqual(r.ok, false); assert.ok(/update key/.test(r.error), 'no key, no install'); });
  updateKey.PUBLIC_KEY = shippedKey;
  assert.strictEqual(refused, 3, 'refused at once, without reaching GitHub');
  assert.ok(/^-----BEGIN PUBLIC KEY-----\n[A-Za-z0-9+\/=\n]+\n-----END PUBLIC KEY-----$/.test(shippedKey), 'the shipped update key is one PEM public key');
  if (typeof crypto.createPublicKey === 'function') {
    var shipped = crypto.createPublicKey(shippedKey);
    assert.strictEqual(shipped.asymmetricKeyType, 'rsa');
    if (shipped.asymmetricKeyDetails) assert.ok(shipped.asymmetricKeyDetails.modulusLength >= 3072, 'the shipped update key is RSA 3072 or longer');
  }

  if (typeof crypto.generateKeyPairSync !== 'function') return console.log('  - signature checks skipped (no generateKeyPairSync)');
  var pair = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  var pub = pair.publicKey.export({ type: 'spki', format: 'pem' });
  var other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey.export({ type: 'spki', format: 'pem' });
  var A = new Array(65).join('a'), B = new Array(65).join('b');
  var sums = A + '  debloat-tv-server-v1.1.0.tar.gz\n' + B + '  io.x_1.1.0_all.ipk\n';
  var sig = crypto.createSign('RSA-SHA256').update(sums).sign(pair.privateKey, 'base64');
  var got = updater.verifySums(sums, sig, pub);
  assert.deepEqual(got, { 'debloat-tv-server-v1.1.0.tar.gz': A, 'io.x_1.1.0_all.ipk': B });
  assert.deepEqual(updater.verifySums(sums.replace(/\n/g, '\r\n') + '  \n', sig + '\n', pub), got, 'line endings do not matter');
  assert.strictEqual(updater.verifySums(sums.replace(A, B), sig, pub), null, 'a changed hash');
  assert.strictEqual(updater.verifySums(sums, sig, other), null, 'another key');
  assert.strictEqual(updater.verifySums(sums, '', pub), null, 'no signature');
  assert.strictEqual(updater.verifySums(sums, sig, ''), null, 'no key');
  assert.strictEqual(updater.verifySums(sums, sig), null, 'the shipped key is empty until the owner sets one');
  console.log('  ✓ updates need the fork\'s repository and a release signed with its key');
})();

// 7. A server with no token makes one and keeps it
(function testTokenGen() {
  var tokengen = require('../server/lib/tokengen');
  var store = {};
  function readJson(f, fallback) { return f in store ? JSON.parse(store[f]) : fallback; }
  function writeJson(f, v) { store[f] = JSON.stringify(v); }
  var conf = {};
  assert.strictEqual(tokengen.ensureToken(conf, 'c.json', readJson, writeJson), 'made');
  assert.ok(/^[0-9a-f]{48}$/.test(conf.token), 'a 24-byte hex token');
  assert.strictEqual(JSON.parse(store['c.json']).token, conf.token, 'written to config.json');
  store['d.json'] = JSON.stringify({ port: 8081 });
  var conf2 = {};
  tokengen.ensureToken(conf2, 'd.json', readJson, writeJson);
  assert.strictEqual(JSON.parse(store['d.json']).port, 8081, 'the rest of config.json is kept');
  assert.notStrictEqual(conf2.token, conf.token, 'each install its own');
  assert.strictEqual(tokengen.ensureToken({ token: 'mine' }, 'e.json', readJson, writeJson), 'kept');
  assert.ok(!('e.json' in store), 'a token already set is left alone');
  assert.strictEqual(tokengen.ensureToken({ allowNoToken: true }, 'f.json', readJson, writeJson), 'optedOut');
  var conf3 = {};
  assert.strictEqual(tokengen.ensureToken(conf3, 'g.json', readJson, function () { throw new Error('read-only'); }), 'temporary');
  assert.ok(/^[0-9a-f]{48}$/.test(conf3.token), 'a token in memory rather than an open dashboard');
  var conf4 = {};
  assert.strictEqual(tokengen.ensureToken(conf4, 'h.json', readJson, writeJson, true), 'temporary');
  assert.ok(conf4.token && !('h.json' in store), 'a config.json that cannot be read is not written over');
  console.log('  \u2713 a server with no token makes one, keeps it, and can be opted out');
})();

// 7b. A token that is not text never lets an empty one in
(function testTokenTypes() {
  var tokengen = require('../server/lib/tokengen');
  function ensure(conf) { return tokengen.ensureToken(conf, 'x.json', function () { return null; }, function () {}); }
  var number = { token: 12345678 };
  assert.strictEqual(ensure(number), 'kept');
  assert.strictEqual(number.token, '12345678', 'digits written without quotes are the token');
  [true, 0, -5, 1.5, 12345678901234567890, ['a'], {}].forEach(function (bad) {
    var conf = { token: bad };
    assert.strictEqual(ensure(conf), 'made', JSON.stringify(bad));
    assert.ok(/^[0-9a-f]{48}$/.test(conf.token));
  });
  assert.strictEqual(ensure({ token: true, allowNoToken: true }), 'made', 'an unusable token does not open the dashboard');
  // The comparison itself, whatever reaches it
  [12345678, true, ['a']].forEach(function (raw) {
    setup({ allowControl: true, token: raw });
    ['?k=', '?k=a', ''].forEach(function (k) {
      call({ url: '/api/settings' + k }, expect(401, JSON.stringify(raw) + ' with "' + k + '"'));
    });
  });
  console.log('  \u2713 a token that is not text is used as text or replaced, and an empty one is refused');
})();

// 8. Over https, BusyBox wget is no fallback where curl is there
(function testVerifiedClients() {
  var fetch = require('../server/lib/fetch');
  // mkdtempSync is newer than the node 0.10 the tests also run on.
  var dir = path.join(os.tmpdir(), 'tvweb-clients-' + process.pid);
  fs.mkdirSync(dir);
  var curl = path.join(dir, 'curl'), wget = path.join(dir, 'wget');
  fs.writeFileSync(curl, ''); fs.writeFileSync(wget, '');
  assert.deepEqual(fetch.verifiedClients('https://github.com/x', [curl, wget]), [curl], 'https: curl only');
  assert.deepEqual(fetch.verifiedClients('http://192.168.1.2/x', [curl, wget]), [curl, wget], 'plain http: both');
  fs.unlinkSync(curl);
  assert.deepEqual(fetch.verifiedClients('https://github.com/x', [curl, wget]), [curl, wget], 'no curl on the TV: wget kept');
  fs.unlinkSync(wget); fs.rmdirSync(dir);
  console.log('  \u2713 https never falls back to BusyBox wget where curl is there');
})();

try { fs.unlinkSync(cfgFile); } catch (e) {}
assert.strictEqual(answered, 132, 'every request was answered');
console.log('ALL test-hardening.js assertions passed!');
