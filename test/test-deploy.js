/**
 * test/test-deploy.js - deploy.sh installs over SSH, never turns to telnet by
 * itself, and shows the token only when asked for
 *
 * Runs server/deploy.sh against stand-ins for ssh, nc and curl. The one for
 * ssh runs what the TV would run, with /var/lib/tvweb moved into a temporary
 * folder and a restart that only makes the token, as the server does.
 *
 * Skipped without bash. Strict ES5: runs on node 0.10.
 */
var assert = require('assert');
var child = require('child_process');
var fs = require('fs');
var os = require('os');
var path = require('path');

console.log('Running test-deploy.js ...');

var SERVER = path.join(__dirname, '..', 'server');
var BASE = path.join(os.tmpdir(), 'tvweb-deploy-' + process.pid);
var BIN = path.join(BASE, 'bin');
var FROM = path.join(BASE, 'server');
var ADDRESS = '192.0.2.1'; // TEST-NET-1: never a real device
var SECRET = 'broker-password';

function rmrf(p) {
  var st;
  try { st = fs.lstatSync(p); } catch (e) { return; }
  if (!st.isDirectory()) return fs.unlinkSync(p);
  fs.readdirSync(p).forEach(function (f) { rmrf(path.join(p, f)); });
  fs.rmdirSync(p);
}
process.on('exit', function () { rmrf(BASE); });

function script(name, lines) {
  fs.writeFileSync(path.join(BIN, name), lines.join('\n') + '\n');
  fs.chmodSync(path.join(BIN, name), 493); // 0755
}

fs.mkdirSync(BASE);
fs.mkdirSync(BIN);
// deploy.sh reads its files beside itself: the real ones, and a config.json with a password.
fs.mkdirSync(FROM);
fs.readdirSync(SERVER).forEach(function (f) {
  if (!/^config.*\.json$/.test(f)) fs.symlinkSync(path.join(SERVER, f), path.join(FROM, f));
});
fs.writeFileSync(path.join(FROM, 'config.json'), JSON.stringify({ mqtt: { host: '192.0.2.9', password: SECRET } }));

script('ssh', [
  '#!/bin/sh',
  'if [ -n "$FAKE_SSH_ERROR" ]; then echo "$FAKE_SSH_ERROR" >&2; exit 255; fi',
  'for last; do :; done',
  'here() { sed -e "s#/var/lib/tvweb#$FAKE_TV/tvweb#g" -e "s#/usr/bin/node#$FAKE_NODE#g"; }',
  'if [ "$last" = "sh -s" ]; then',
  '  here | sed -e "s#^\\"\\$D/tvwebctl\\" restart#\\"$FAKE_NODE\\" \\"$FAKE_BOOT\\" \\"\\$D/config.json\\"#" -e "/tvwebctl\\" status/d" -e "s/^sleep 4$/:/" | sh',
  'else',
  '  sh -c "$(printf %s "$last" | here)"',
  'fi'
]);
fs.writeFileSync(path.join(BIN, 'boot.js'), [
  'var u = require(' + JSON.stringify(path.join(SERVER, 'lib', 'util.js')) + ');',
  'var config = u.readJson(process.argv[2], {});',
  'require(' + JSON.stringify(path.join(SERVER, 'lib', 'tokengen.js')) + ').ensureToken(config, process.argv[2], u.readJson, u.writeJsonAtomic);'
].join('\n'));
script('curl', ['#!/bin/sh', 'printf 401']);
// A TV's telnet: keeps what is sent, and answers once the install has been asked for.
fs.writeFileSync(path.join(BIN, 'nc.js'), [
  'var fs = require("fs"), out = fs.openSync(process.env.FAKE_NC_LOG, "a"), tail = "";',
  'if (process.argv[2] === "-z") process.exit(0);',
  'process.stdin.on("data", function (d) {',
  '  fs.writeSync(out, d, 0, d.length, null);',
  '  tail = (tail + d).slice(-200);',
  '  if (tail.indexOf("echo __TVWEB_DONE__; exit") === -1) return;',
  '  process.stdout.write("__TVWEB_START__\\nTVWEB_INSTALLED 100\\nTVWEB_PORT 8080\\n__TVWEB_DONE__\\n");',
  '});'
].join('\n'));
script('nc', ['#!/bin/sh', 'exec "$FAKE_NODE" "' + path.join(BIN, 'nc.js') + '" "$@"']);

// cb({ code, out, telnet }): telnet is what reached port 23, or null when nothing asked for it.
function deploy(tv, args, sshError, cb) {
  var root = path.join(BASE, tv);
  if (!fs.existsSync(root)) fs.mkdirSync(root);
  var ncLog = path.join(root, 'nc.log');
  var env = {};
  for (var k in process.env) env[k] = process.env[k];
  env.PATH = BIN + path.delimiter + env.PATH;
  env.FAKE_TV = root;
  env.FAKE_NODE = process.execPath;
  env.FAKE_BOOT = path.join(BIN, 'boot.js');
  env.FAKE_NC_LOG = ncLog;
  env.FAKE_SSH_ERROR = sshError || '';
  var argv = [path.join(FROM, 'deploy.sh'), ADDRESS, '--no-persist', '--no-app'].concat(args);
  child.execFile('bash', argv, { env: env, maxBuffer: 1024 * 1024 }, function (err, stdout, stderr) {
    cb({ code: err ? /** @type {any} */ (err).code : 0, out: String(stdout) + String(stderr),
         telnet: fs.existsSync(ncLog) ? fs.readFileSync(ncLog, 'utf8') : null });
  });
}

function savedConfig(tv) { return JSON.parse(fs.readFileSync(path.join(BASE, tv, 'tvweb', 'config.json'), 'utf8')); }

function testToken(done) {
  deploy('tv', [], '', function (first) {
    assert.strictEqual(first.code, 0, first.out);
    var token = savedConfig('tv').token;
    assert.ok(/^[0-9a-f]{48}$/.test(token));
    assert.strictEqual(savedConfig('tv').mqtt.password, SECRET, 'this computer\'s config.json is sent over SSH');
    assert.strictEqual(first.out.indexOf(token), -1, 'a first install leaves the token out');
    assert.ok(/--show-token/.test(first.out), 'and says how to get it');
    deploy('tv', [], '', function (update) {
      assert.strictEqual(update.code, 0, update.out);
      assert.strictEqual(update.out.indexOf(token), -1, 'an update leaves the token out');
      assert.ok(/--show-token/.test(update.out), 'and says how to get it');
      deploy('tv', ['--show-token'], '', function (asked) {
        assert.ok(asked.out.indexOf('/?k=' + token) !== -1, asked.out);
        assert.strictEqual(savedConfig('tv').token, token, 'the TV keeps its token');
        assert.strictEqual(asked.telnet, null, 'telnet is never tried');
        console.log('  ✓ the token is shown only with --show-token, not on a first install or an update');
        done();
      });
    });
  });
}

function testNoFallback(done) {
  var errors = [
    ['@ WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED! @', /ssh-keygen -R 192\.0\.2\.1/],
    ['root@192.0.2.1: Permission denied (publickey).', /didn't accept this computer's key/],
    ['ssh: connect to host 192.0.2.1 port 22: Connection refused', /--telnet installs over it/]
  ];
  var i = 0;
  (function next() {
    if (i === errors.length) {
      console.log('  ✓ when SSH fails, deploy.sh says why and stops, without trying telnet');
      return done();
    }
    var e = errors[i++];
    deploy('refused' + i, [], e[0], function (r) {
      assert.strictEqual(r.code, 1, r.out);
      assert.ok(r.out.indexOf(e[0]) !== -1, 'ssh\'s own words are shown: ' + r.out);
      assert.ok(e[1].test(r.out), r.out);
      assert.strictEqual(r.telnet, null, 'nothing was sent to port 23');
      next();
    });
  })();
}

function testTelnet(done) {
  deploy('telnet', ['--telnet'], 'ssh is not to be used', function (r) {
    assert.strictEqual(r.code, 0, r.out);
    var sent = String(r.telnet);
    var b64 = /<<'__TVWEB_B64__'\n([\s\S]*?)\n__TVWEB_B64__\n/.exec(sent);
    assert.ok(b64, 'the bundle went over telnet');
    var bundle = (typeof Buffer.from === 'function' ? Buffer.from(b64[1], 'base64') : new Buffer(b64[1], 'base64')).toString('binary');
    assert.ok(bundle.indexOf('tvweb.js') !== -1);
    assert.strictEqual(bundle.indexOf(SECRET), -1, 'no password is sent');
    assert.strictEqual(bundle.indexOf('config.seed.json'), -1);
    assert.ok(/config\.json is not sent/.test(r.out), r.out);
    assert.ok(/\[ -n "1" \] && SHOW=""/.test(sent), 'the TV is told not to send its token');
    deploy('telnet', ['--telnet', '--show-token'], '', function (both) {
      assert.strictEqual(both.code, 2, both.out);
      console.log('  ✓ --telnet sends no password and asks for no token');
      done();
    });
  });
}

child.execFile('bash', ['-c', 'exit 0'], function (err) {
  if (err) {
    console.log('  - skipped: needs bash');
    console.log('ALL test-deploy.js assertions passed!\n');
    return;
  }
  var left = 3;
  function finished() { if (!--left) console.log('ALL test-deploy.js assertions passed!\n'); }
  testToken(finished);
  testNoFallback(finished);
  testTelnet(finished);
});
