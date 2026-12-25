/**
 * test/test-server-auth.js - However config.json is found at start, the
 * network never reaches the API without the token
 *
 * Runs server/tvweb.js as its own process on the mock TV, as
 * test-server-boot.js does, once for each state of config.json, side by side,
 * and asks from this computer's own network address: a request over loopback
 * counts as the TV's and needs no token. Skipped where there is no such
 * address.
 *
 * Strict ES5: runs on node 0.10.
 */
var assert = require('assert');
var child = require('child_process');
var fs = require('fs');
var http = require('http');
var os = require('os');
var path = require('path');
var freePort = require('./ports').freePort;
var waitFor = require('./wait-for').waitFor;

console.log('Running test-server-auth.js ...');

var FAKE_LUNA = path.join(__dirname, 'mocks', 'fake-luna-send.js');
fs.chmodSync(FAKE_LUNA, 493); // 0755
var BASE = path.join(os.tmpdir(), 'tvweb-auth-' + process.pid);

function lanAddress() {
  var nets = os.networkInterfaces();
  for (var name in nets) {
    for (var i = 0; i < nets[name].length; i++) {
      var a = nets[name][i];
      if (!a.internal && (a.family === 'IPv4' || a.family === 4)) return a.address;
    }
  }
  return null;
}

function mkdirp(d) {
  if (fs.existsSync(d)) return;
  mkdirp(path.dirname(d));
  fs.mkdirSync(d);
}

function rmrf(p) {
  var st;
  try { st = fs.lstatSync(p); } catch (e) { return; }
  if (!st.isDirectory()) return fs.unlinkSync(p);
  fs.readdirSync(p).forEach(function (f) { rmrf(path.join(p, f)); });
  fs.rmdirSync(p);
}

// cb(status), 0 where nothing answers there.
function ask(host, port, query, cb) {
  var done = false;
  function finish(code) { if (!done) { done = true; cb(code); } }
  var req = http.get({ host: host, port: port, path: '/api/settings' + query, agent: false }, function (res) {
    res.resume();
    finish(res.statusCode);
  });
  req.setTimeout(10000, function () { req.abort(); });
  req.on('error', function () { finish(0); });
}

// From the TV itself, as its app asks. cb(answer).
function post(port, url, body, cb) {
  var req = http.request({ host: '127.0.0.1', port: port, path: url, method: 'POST', agent: false,
                           headers: { 'Content-Type': 'application/json' } }, function (res) {
    var text = '';
    res.on('data', function (d) { text += d; });
    res.on('end', function () { cb(JSON.parse(text)); });
  });
  req.end(JSON.stringify(body));
}

function askAll(host, port, queries, cb) {
  var codes = [];
  (function next() {
    if (codes.length === queries.length) return cb(codes);
    ask(host, port, queries[codes.length], function (code) { codes.push(code); next(); });
  })();
}

/*
 * Starts the server on config.json holding text, or on one whose folder does
 * not exist, so nothing can be saved there, for null. port is one config.json
 * sets, in place of one from the command line. check(ctx, done) runs once it
 * answers.
 */
function start(name, text, check, next, configPort) {
  var root = path.join(BASE, name);
  ['var/run', 'var/luna/preferences', 'var/lib/tvweb'].forEach(function (d) { mkdirp(path.join(root, d)); });
  var cfg = path.join(root, text === null ? 'missing/config.json' : 'var/lib/tvweb/config.json');
  if (text !== null) fs.writeFileSync(cfg, text);
  function run(port) {
    var env = {};
    for (var k in process.env) env[k] = process.env[k];
    env.FAKE_ROOT = root;
    env.TVWEB_LUNA_SEND = FAKE_LUNA;
    env.FAKE_LUNA_LOG = path.join(root, 'luna-calls.jsonl');
    env.FAKE_LAUNCH_GAP_MS = '0';
    var out = '', exited = false;
    var srv = child.spawn(process.execPath, [path.join(__dirname, 'mocks', 'boot-server.js'), '--config', cfg].concat(configPort ? [] : ['--port', String(port)]), { env: env });
    srv.stdout.on('data', function (d) { out += d; });
    srv.stderr.on('data', function (d) { out += d; });
    srv.on('exit', function () { exited = true; });
    // Never leave a server behind, however the test ends.
    process.on('exit', function () { if (!exited) try { srv.kill('SIGKILL'); } catch (e) {} });
    waitFor(function () {
      if (exited) throw new Error(name + ': the server exited\n' + out);
      return out.indexOf('server: listening on') !== -1;
    }, function () {
      check({ port: port, cfg: cfg, log: out }, function () {
        srv.kill('SIGKILL');
        waitFor(function () { return exited; }, next, name + ' to stop');
      });
    }, name + ' to listen', 30000);
  }
  if (configPort) run(configPort); else freePort(run);
}

var LAN = lanAddress();
if (!LAN) {
  console.log('  - skipped: this computer has no network address');
  console.log('ALL test-server-auth.js assertions passed!\n');
  process.exit(0);
}

var left = 4;
function finished() {
  if (--left) return;
  // A luna-send the server had running can still be writing its log.
  waitFor(function () {
    try { rmrf(BASE); } catch (e) { return false; }
    return true;
  }, function () {
    console.log('ALL test-server-auth.js assertions passed!\n');
    process.exit(0);
  }, 'the temporary folder to be removed');
}

start('fresh', '{}', function (s, done) {
  var made = JSON.parse(fs.readFileSync(s.cfg, 'utf8')).token;
  askAll(LAN, s.port, ['', '?k=', '?k=' + made], function (codes) {
    assert.deepEqual(codes, [401, 401, 200], 'the token made at start is needed, and works');
    console.log('  ✓ with no token set, one is made, saved and needed');
    done();
  });
}, finished);

start('unwritable', null, function (s, done) {
  askAll(LAN, s.port, ['', '?k=', '?k=undefined'], function (codes) {
    assert.deepEqual(codes, [401, 401, 401]);
    assert.ok(/lasts until the next restart/.test(s.log), s.log);
    // Nothing can be saved, and a phone can still be paired from the TV.
    post(s.port, '/api/pair', { action: 'start' }, function (shown) {
      post(s.port, '/api/pair/claim', { code: shown.code }, function (got) {
        post(s.port, '/api/pair', { action: 'allow', number: got.number }, function () {
          post(s.port, '/api/pair/collect', { claim: got.claim }, function (paired) {
            ask(LAN, s.port, '?k=' + paired.token, function (code) {
              assert.strictEqual(code, 200, 'a phone paired on the TV is let in');
              console.log('  ✓ where no token can be saved, one is kept in memory rather than leaving the dashboard open');
              done();
            });
          });
        });
      });
    });
  });
}, finished);

start('number', '{ "token": 12345678 }', function (s, done) {
  askAll(LAN, s.port, ['', '?k=', '?k=12345678'], function (codes) {
    assert.deepEqual(codes, [401, 401, 200], 'digits without quotes are the token, and an empty one is refused');
    console.log('  ✓ a token written without quotes works, and an empty one does not');
    done();
  });
}, finished);

// Started once with a good config.json, on a port of its own, then with a comma too many.
freePort(function (port) {
  var good = '{ "token": "the-owners-own", "port": ' + port + ', "mqtt": { "host": "192.168.1.5", "port": 1883 } }';
  var corrupt = good + ',';
  start('corrupt', good, function (s, done) {
    ask(LAN, port, '?k=the-owners-own', function (code) {
      assert.strictEqual(code, 200, 'on the network while config.json is good');
      done();
    });
  }, function () {
    start('corrupt', corrupt, function (s, done) {
      ask(LAN, port, '?k=the-owners-own', function (code) {
        assert.strictEqual(code, 0, 'nothing answers on the network');
        ask('127.0.0.1', port, '', function (local) {
          assert.strictEqual(local, 200, 'the TV itself is answered, on the port its apps know');
          assert.strictEqual(fs.readFileSync(s.cfg, 'utf8'), corrupt, 'config.json is left exactly as it was');
          console.log('  ✓ a config.json that cannot be read is left alone, and only the TV is answered, on the same port');
          done();
        });
      });
    }, finished, port);
  }, port);
});
