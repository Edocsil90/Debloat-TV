'use strict';

var msg = require('./say').msg;
var fs = require('fs');
var path = require('path');
var readJson = require('./util').readJson;
var execFile = require('child_process').execFile;

var CATALOG = [
  {
    id: 'mycar',
    bin: 'com.webos.service.mycar',
    title: msg('srv.service.mycar', 'Car-to-Home Telematics'),
    unit: 'com.webos.service.mycar.service',
    upstart: null,
    badge: msg('srv.service.badge.ram', '{mb} MB RAM', { mb: '2.1' }),
    desc: msg('srv.service.mycar.desc', 'Hyundai/Kia Bluelink vehicle status listener in Home Dashboard. Unnecessary unless linking a connected vehicle.')
  },
  {
    id: 'camera',
    bin: 'com.webos.service.camera2',
    title: msg('srv.service.camera', 'USB Camera Listener'),
    unit: 'com.webos.service.camera.service',
    upstart: null,
    badge: msg('srv.service.badge.ram', '{mb} MB RAM', { mb: '2.5' }),
    desc: msg('srv.service.camera.desc', 'Background USB webcam detection daemon. Unnecessary unless a USB webcam is physically attached.')
  },
  {
    id: 'uploadd',
    bin: 'uploadd',
    title: msg('srv.service.uploadd', 'Telemetry & Diagnostics Uploader'),
    unit: 'uploadd.service',
    upstart: 'uploadd',
    badge: msg('srv.service.badge.telemetry', 'Telemetry'),
    desc: msg('srv.service.uploadd.desc', 'Uploads crash logs, diagnostic traces, and usage telemetry to LG servers.')
  },
  {
    id: 'rdxd',
    bin: 'rdxd',
    title: msg('srv.service.rdxd', 'Remote Diagnostics Daemon'),
    unit: 'rdxd.service',
    upstart: 'rdxd',
    badge: msg('srv.service.badge.flashWrites', 'Flash writes'),
    desc: msg('srv.service.rdxd.desc', 'Continuously logs diagnostic traces, core dumps, and event data to internal flash memory.')
  },
  {
    id: 'crashreportd',
    bin: 'crashreportd',
    title: msg('srv.service.crashreportd', 'Jira Crash Reporter'),
    unit: null,
    upstart: 'crashreportd',
    badge: msg('srv.service.badge.telemetry', 'Telemetry'),
    desc: msg('srv.service.crashreportd.desc', 'Background daemon on older webOS versions that generates automated crash reports.')
  },
  {
    id: 'contentminer',
    bin: 'contentminer',
    title: msg('srv.service.contentminer', 'ACR Content Miner'),
    unit: 'contentminer.service',
    upstart: null,
    badge: msg('srv.service.badge.ram', '{mb} MB RAM', { mb: '4.2' }),
    desc: msg('srv.service.contentminer.desc', 'Scans and indexes on-screen audio/video content for advertising and viewing habit telemetry.')
  },
  {
    id: 'nudge',
    bin: 'nudge',
    title: msg('srv.service.nudge', 'LG Promotions & Tips Popups'),
    unit: 'nudge.service',
    upstart: null,
    badge: msg('srv.service.badge.ram', '{mb} MB RAM', { mb: '3.1' }),
    desc: msg('srv.service.nudge.desc', 'Pushes marketing notifications, promotional popups, and feature tips to the TV interface.')
  },
  /*
   * Both are started by the service hub at an activity's call (Type=dynamic),
   * with no unit, so the stub holds them down (see iconnectivity below). Held
   * down on an OLED42C24LA (webOS 9.2.2), nothing called them again. That call
   * is not repeated until the TV restarts, so startCall makes it once they are
   * back. admanager starts the same way, but a call to it waited 20 s while
   * held down (an OLED65B8SLC, webOS 4.4.3), so it is not offered (#2604).
   */
  {
    id: 'livepick',
    bin: 'livepick',
    title: msg('srv.service.livepick', 'Live Pick'),
    unit: null,
    upstart: null,
    stub: '/usr/sbin/livepick',
    startCall: 'com.webos.service.livepick/wakeup',
    badge: msg('srv.service.badge.ram', '{mb} MB RAM', { mb: '6.8' }),
    desc: msg('srv.service.livepick.desc', 'Finds the people, places and products on screen for LG\'s Who.Where.What? Off, that stops working.')
  },
  {
    id: 'sportsalarm',
    bin: 'sportsalarm',
    title: msg('srv.service.sportsalarm', 'Sports Alerts'),
    unit: null,
    upstart: null,
    stub: '/usr/sbin/sportsalarm',
    startCall: 'com.webos.service.sportsalarm/start',
    badge: msg('srv.service.badge.ram', '{mb} MB RAM', { mb: '2.1' }),
    desc: msg('srv.service.sportsalarm.desc', 'Shows alerts for the teams chosen in LG\'s Sports app. Off, no alerts are shown.')
  },
  {
    id: 'remotelogger',
    bin: 'remotelogger',
    title: msg('srv.service.remotelogger', 'Remote Logging Daemon'),
    unit: 'remotelogger.service',
    upstart: 'remotelogger',
    badge: msg('srv.service.badge.ram', '{mb} MB RAM', { mb: '1.7' }),
    desc: msg('srv.service.remotelogger.desc', 'Ships system log messages to remote servers.')
  },
  /*
   * LG's account client. Settings waits for its getLoginUserData before it
   * shows, which took 6.8 to over 30 s with LG's servers blocked and an
   * account signed in (an OLED77B46LA, webOS 10.3.2): off, Settings showed
   * after 1.6 s rather than 8.1 s (#1456). It is held down by LG's own block
   * list, which run-service reads at each start on webOS 10, so a call to it
   * fails at once. A stub over its program instead left the call waiting
   * past 90 s on a C2 (webOS 9.2.2), which has no such list, so it is not
   * offered there. Held down, signing in to an LG account fails with LG's
   * L/AM.007/999/AM.007.-1, "Please try again later", which names nothing on
   * the TV: AM.007 is the sign-in page's getLoginUserData, and -1 the hub's
   * "not running" (an OLED65C64LA, webOS 11.2.0), so the description says it.
   */
  {
    id: 'accountmanager',
    bin: 'accountmanager',
    title: msg('srv.service.accountmanager', 'LG Account'),
    unit: null,
    upstart: null,
    blocked: 'com.webos.service.accountmanager',
    badge: msg('srv.service.badge.ram', '{mb} MB RAM', { mb: '2.3' }),
    desc: msg('srv.service.accountmanager.desc', 'Keeps the TV signed in to an LG account. Settings waits for it before it opens, for up to 30 s where LG\'s servers are blocked. Off, anything that needs the LG account, such as signing in, ThinQ and the LG Content Store, stops working, and signing in shows LG\'s error AM.007.')
  },
  /*
   * Started by the service hub whenever something calls it (Type=dynamic in
   * /usr/share/dbus-1/system-services), with no unit to stop or mask, so it is
   * held down by mounting a program that exits at once over its own: the hub
   * then starts that instead. A reboot or an unmount puts it back.
   * iconnectivity (com.webos.service.ics, UEI QuickSet) is what reverse-looks
   * up every address on the TV's network (#244). It is switched from the
   * Devices section, as Network device scans, beside LG's Auto device
   * detection, which on webOS 11 does not stop it (#1260), so it is not listed
   * with the others.
   */
  // QuickSet is also universal control's IR blaster (com.webos.service.ics/blaster):
  // held down, a set-top box set up for it stops answering the Magic Remote a few
  // seconds after start, and LG's set-up hangs (#1266).
  {
    id: 'iconnectivity',
    bin: 'iconnectivity',
    title: msg('srv.service.iconnectivity', 'Network Device Scans'),
    unit: null,
    upstart: null,
    stub: '/usr/sbin/iconnectivity',
    badge: msg('srv.service.badge.network', 'Network'),
    desc: msg('srv.service.iconnectivity.desc', 'Looks up every address on the home network to find devices for the Home Hub and LG\'s device setup. Off, they find no new devices.'),
    hidden: true
  },
  /*
   * iotframework asks iconnectivity for a scan every 300 s on webOS 11 (an
   * OLED65C2PUA, firmware 43.21.74). Held down, an hourly sweep was left (an
   * OLED65C34LA), and it serves the Home Hub's smart home devices, so it is no
   * longer offered: held down by an earlier release, it is put back at start.
   */
  {
    id: 'iotframework',
    bin: 'com.webos.iotframework',
    unit: null,
    upstart: null,
    stub: '/usr/palm/services/com.webos.iotframework/com.webos.iotframework',
    hidden: true,
    retired: true
  },
  /*
   * LG's voice assistant: the AI button, voice search and the microphone. Not
   * listed with the others: Remote keys switches it off while the AI button is
   * set, as with it running LG's voice screen opens over the app chosen (a C5,
   * webOS 11.2.0), and back on once the button is LG's again.
   */
  {
    id: 'voiceconductor',
    bin: 'voiceconductor',
    title: msg('srv.service.voiceconductor', 'LG Voice Assistant'),
    unit: 'voiceconductor.service',
    upstart: null,
    badge: '',
    desc: msg('srv.service.voiceconductor.desc', 'LG\'s voice assistant: the AI button, voice search and the microphone.'),
    hidden: true
  }
];

/*
 * Once on the list, now never to be switched off; init() switches them back on
 * for anyone who had. tvdataexchanger left the video plane muted after power
 * on (docs/IMPLEMENTATION.md). Without alwaysready, Plex showed video stretched
 * vertically on an OLED65C4PUA (webOS 10.3.1, firmware 33.31.68) until the
 * service was back and the TV rebooted; Always Ready itself is switched off
 * under Advanced.
 */
var RETIRED = ['tvdataexchanger', 'alwaysready'];

var stateDir = '/var/lib/tvweb';
var disabledFilePath = null;
// run-parts skips any name containing a character outside a-zA-Z0-9-_, so the
// hook must not end in .sh. It once did, and never ran.
var initScriptPath = '/var/lib/webosbrew/init.d/20-tvweb-services';
var oldInitScriptPath = '/var/lib/webosbrew/init.d/20-services.sh';
var transientDir = '/run/systemd/transient';
// Prefixed to a stub's path, and the mount table read, for the tests.
var stubRoot = '';
// Calls a service, to start again one the hub starts at a call.
/** @type {((uri: string, params: Object, cb: (r: any) => void) => void) | null} */
var lunaFn = null;
var mountsPath = '/proc/mounts';
var run = execFile;
/*
 * LG's lsm-ready.service (a C2 on webOS 9.2.2, a 55QNED82B on webOS 11)
 * restarts WebAppMgr, which closes every web app. lsm-ready.path starts it
 * again at each daemon-reload while /tmp/lsm-ready exists, and it runs once
 * /tmp/boot-done does unless it already ran this boot: it is a oneshot that
 * stays active. On a remote power-on of the 55QNED82B it had been skipped at
 * boot, so every reload after boot-done closed the dashboard (#2080). A
 * runtime drop-in skips it while the flag below exists, and the flag is held
 * from just before each reload Debloat-TV makes to some seconds after it: on
 * the C2 the start ran 20 ms after daemon-reload returned. Its other use, after
 * the compositor restarts, finds no flag.
 */
var lsmUnitPaths = ['/etc/systemd/system/lsm-ready.service', '/lib/systemd/system/lsm-ready.service'];
var lsmDropInDir = '/run/systemd/system/lsm-ready.service.d';
var reloadFlag = '/run/tvweb-daemon-reload';
var reloadHoldMs = 15000;
var reloadHoldTimer = null;
var systemctlOverride = undefined;
var runningFn = null;
var killFn = null;
var stopWaitMs = 500;

// LG's list of services run-service refuses to start (webOS 10).
var BLOCK_FILE = '/var/preferences/servicemanager/blocked-services.json';
var RUN_SERVICE = '/usr/bin/run-service';
var SERVICE_FILES = '/usr/share/luna-service2/services.d/';

function blockFile() { return stubRoot + BLOCK_FILE; }

function readBlockList() {
  var data = null;
  try { data = JSON.parse(fs.readFileSync(blockFile(), 'utf8')); } catch (e) { data = null; }
  if (!data || typeof data !== 'object') data = {};
  if (!Array.isArray(data.blockedServices)) data.blockedServices = [];
  return data;
}

// Adds or removes a name, keeping LG's own entries and anything else in the file.
function setBlocked(names, on) {
  var data = readBlockList();
  var list = data.blockedServices.filter(function (n) { return names.indexOf(n) === -1; });
  if (on) list = list.concat(names);
  // Nothing to take off: the file is left as LG wrote it.
  if (!on && list.length === data.blockedServices.length) return true;
  data.blockedServices = list;
  try {
    var dir = path.dirname(blockFile());
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, 493);
    fs.writeFileSync(blockFile(), JSON.stringify(data), 'utf8');
    return true;
  } catch (e) {
    console.error('services: could not write LG\'s service block list: ' + e.message);
    return false;
  }
}

function isBlocked(item) { return readBlockList().blockedServices.indexOf(item.blocked) !== -1; }

// For the uninstall: every name this server may have put on LG's block list taken off it.
function releaseBlocked() {
  var names = CATALOG.filter(function (item) { return item.blocked; }).map(function (item) { return item.blocked; });
  if (fs.existsSync(blockFile())) setBlocked(names, false);
}

function stubFile() { return path.join(stateDir, 'service-stub'); }
function stubTarget(item) { return stubRoot + item.stub; }

function isStubbed(item) {
  var text = '';
  try { text = fs.readFileSync(mountsPath, 'utf8'); } catch (e) { return false; }
  var target = stubTarget(item);
  return text.split('\n').some(function (line) { return line.split(' ')[1] === target; });
}

function writeStubFile() {
  try {
    if (!fs.existsSync(stateDir)) fs.mkdirSync(stateDir, 493);
    fs.writeFileSync(stubFile(), '#!/bin/sh\nexit 0\n', { mode: 493 });
    fs.chmodSync(stubFile(), 493);
    return true;
  } catch (e) { return false; }
}

function listRunning() {
  return runningFn ? runningFn() : runningPrograms();
}

function sendSignal(pid, sig) {
  if (killFn) return killFn(pid, sig);
  process.kill(pid, sig);
}

// Answers once they have gone, so the list read straight after the switch shows it stopped.
function stopPrograms(item, cb) {
  var tries = 0;
  (function signal() {
    var pids = listRunning()[item.bin] || [];
    if (!pids.length || tries > 6) return cb();
    pids.forEach(function (pid) {
      try { sendSignal(pid, tries === 6 ? 'SIGKILL' : 'SIGTERM'); } catch (e) {}
    });
    tries++;
    setTimeout(signal, stopWaitMs);
  })();
}

// The program found running is stopped after the mount, so the hub's next start is the stub.
function stub(item, cb) {
  if (isStubbed(item)) return stopPrograms(item, function () { cb(true); });
  if (!writeStubFile()) return cb(false);
  run('mount', ['--bind', stubFile(), stubTarget(item)], function (err) {
    if (err) console.error('services: could not hold ' + item.id + ' down: ' + err.message);
    stopPrograms(item, function () { cb(!err); });
  });
}

// Each mount is undone; the hub starts the real program at the next call.
function unstub(item, cb) {
  if (!isStubbed(item)) return cb(true);
  run('umount', [stubTarget(item)], function (err) {
    if (err) console.error('services: could not put ' + item.id + ' back: ' + err.message);
    cb(!err);
  });
}

// For the uninstall: the paths a stub may be mounted on.
function stubTargets() {
  return CATALOG.filter(function (item) { return item.stub; }).map(stubTarget);
}

// The processes running, by program name, from each one's executable.
function runningPrograms() {
  var out = {}, pids = [];
  try { pids = fs.readdirSync('/proc'); } catch (e) { return out; }
  for (var i = 0; i < pids.length; i++) {
    if (!/^\d+$/.test(pids[i])) continue;
    try {
      var name = path.basename(fs.readlinkSync('/proc/' + pids[i] + '/exe'));
      (out[name] = out[name] || []).push(parseInt(pids[i], 10));
    } catch (e2) {}
  }
  return out;
}

/*
 * Stops any switched-off service found running. The boot hook stops them
 * once, but on webOS 9 the service hub launches some on demand whenever
 * something asks for them, outside the unit: uploadd was seen running 22s into
 * a C2's boot, before the hook got to it. The unit or job is stopped first, so
 * nothing supervising it starts it again; anything left is then signalled
 * directly, which is how one the hub launched ends.
 */
function enforce() {
  if (!reloadHoldTimer) clearStaleReloadFlag();
  var disabled = readDisabledList();
  if (!disabled.length) return;
  var procs = runningPrograms(), systemctl = getSystemctl(), initctl = getInitctl();
  CATALOG.forEach(function (item) {
    if (item.stub && disabled.indexOf(item.id) !== -1 && fs.existsSync(stubTarget(item)) && !isStubbed(item)) {
      console.log('services: ' + item.id + ' was not held down while switched off, holding it');
      return stub(item, function () {});
    }
    var pids = item.bin && procs[item.bin];
    if (!pids || disabled.indexOf(item.id) === -1) return;
    console.log('services: ' + item.id + ' was running while switched off, stopping it');
    if (systemctl && item.unit) execFile(systemctl, ['stop', '--no-block', item.unit], function () {});
    if (initctl && item.upstart) execFile(initctl, ['stop', item.upstart], function () {});
    setTimeout(function () {
      var left = runningPrograms()[item.bin] || [];
      left.forEach(function (pid) { try { process.kill(pid, 'SIGTERM'); } catch (e) {} });
    }, 3000);
  });
}

function startEnforcing() {
  setTimeout(enforce, 30000);
  setInterval(enforce, 5 * 60000);
}

function getSystemctl() {
  if (systemctlOverride !== undefined) return systemctlOverride;
  if (fs.existsSync('/bin/systemctl')) return '/bin/systemctl';
  if (fs.existsSync('/usr/bin/systemctl')) return '/usr/bin/systemctl';
  return null;
}

function getInitctl() {
  if (fs.existsSync('/sbin/initctl')) return '/sbin/initctl';
  if (fs.existsSync('/usr/sbin/initctl')) return '/usr/sbin/initctl';
  return null;
}

function getDisabledFile() {
  if (!disabledFilePath) {
    disabledFilePath = path.join(stateDir, 'disabled_services.json');
  }
  return disabledFilePath;
}

function readDisabledList() {
  var list = readJson(getDisabledFile(), null);
  return Array.isArray(list) ? list : [];
}

function writeDisabledList(list) {
  try {
    if (!fs.existsSync(stateDir)) {
      fs.mkdirSync(stateDir, 493); // 0755
    }
    fs.writeFileSync(getDisabledFile(), JSON.stringify(list, null, 2), 'utf8');
  } catch (e) {}

  syncBootScript(list);
}

function lsmDropInText() {
  return '[Unit]\n# Debloat-TV: not while its own daemon-reload settles (#2080)\nConditionPathExists=!' + reloadFlag + '\n';
}

function hasLsmReady() {
  return lsmUnitPaths.some(function (p) { return fs.existsSync(p); });
}

/*
 * Before a daemon-reload: the drop-in in place and the flag up. Both live in
 * /run, so a restart takes them away.
 */
function holdLsmReady() {
  if (!hasLsmReady()) return;
  try {
    // Node 0.12 has no recursive mkdir. /run/systemd/system may not exist yet.
    var missing = [];
    for (var d = lsmDropInDir; !fs.existsSync(d) && path.dirname(d) !== d; d = path.dirname(d)) missing.unshift(d);
    missing.forEach(function (m) { fs.mkdirSync(m, 493); });
    var file = path.join(lsmDropInDir, 'tvweb.conf');
    var text = lsmDropInText();
    var old = null;
    try { old = fs.readFileSync(file, 'utf8'); } catch (e) {}
    if (old !== text) fs.writeFileSync(file, text, 'utf8');
    fs.writeFileSync(reloadFlag, '');
  } catch (e) {}
  if (reloadHoldTimer) { clearTimeout(reloadHoldTimer); reloadHoldTimer = null; }
}

// After it: the flag down once the start the reload queued has been decided.
function releaseLsmReady() {
  if (reloadHoldTimer) clearTimeout(reloadHoldTimer);
  reloadHoldTimer = setTimeout(function () {
    reloadHoldTimer = null;
    try { fs.unlinkSync(reloadFlag); } catch (e) {}
  }, reloadHoldMs);
  if (reloadHoldTimer.unref) reloadHoldTimer.unref();
}

/*
 * A flag left by a server stopped while it was held, or by a boot hook whose
 * shell was killed, would leave lsm-ready skipped after a compositor restart.
 * One older than a minute is no reload's.
 */
function clearStaleReloadFlag() {
  try {
    if (Date.now() - fs.statSync(reloadFlag).mtime.getTime() > 60000) fs.unlinkSync(reloadFlag);
  } catch (e) {}
}

function daemonReload(systemctl, cb) {
  holdLsmReady();
  run(systemctl, ['daemon-reload'], function () {
    releaseLsmReady();
    if (cb) cb.apply(null, arguments);
  });
}

function syncBootScript(disabledList) {
  var initDir = path.dirname(initScriptPath);
  if (!fs.existsSync(initDir)) return;

  if (!disabledList || !disabledList.length) {
    try {
      if (fs.existsSync(initScriptPath)) fs.unlinkSync(initScriptPath);
    } catch (e) {}
    return;
  }

  /*
   * In the background: run-parts runs the hooks one at a time, and
   * daemon-reload alone took 7 s on a 50QNED87T6B (webOS 10.2.2), all of it
   * before 50-tvweb could put Debloat-TV Home in place.
   */
  var lines = [
    '#!/bin/sh',
    '# tvweb managed disabled services',
    '('
  ];
  CATALOG.forEach(function (item) {
    if (!item.stub || disabledList.indexOf(item.id) === -1) return;
    var target = stubTarget(item);
    lines.push('[ -e "' + target + '" ] && [ -x "' + stubFile() + '" ] && ! grep -q " ' + target + ' " /proc/mounts && mount --bind "' + stubFile() + '" "' + target + '"');
  });
  lines.push('if which systemctl >/dev/null 2>&1; then');
  lines.push('  mkdir -p /run/systemd/transient');

  var upstartJobs = [];
  for (var i = 0; i < CATALOG.length; i++) {
    var item = CATALOG[i];
    if (disabledList.indexOf(item.id) !== -1) {
      if (item.unit) {
        lines.push('  ln -sf /dev/null "/run/systemd/transient/' + item.unit + '"');
        // Not waited for: one that ignores SIGTERM held the rest back for systemd's 90 s.
        lines.push('  systemctl stop --no-block "' + item.unit + '" 2>/dev/null');
      }
      if (item.upstart) {
        upstartJobs.push(item.upstart);
      }
    }
  }
  // As daemonReload: LG's lsm-ready skipped while this reload settles (#2080).
  var lsmTest = lsmUnitPaths.map(function (p) { return '[ -e "' + p + '" ]'; }).join(' || ');
  lines.push('  if ' + lsmTest + '; then');
  lines.push('    mkdir -p "' + lsmDropInDir + '"');
  lines.push('    printf \'%s\\n\' ' + lsmDropInText().replace(/\n$/, '').split('\n').map(function (l) { return "'" + l + "'"; }).join(' ') + ' > "' + lsmDropInDir + '/tvweb.conf"');
  lines.push('    touch "' + reloadFlag + '"');
  lines.push('  fi');
  lines.push('  systemctl daemon-reload 2>/dev/null');
  lines.push('  ( sleep ' + Math.ceil(reloadHoldMs / 1000) + '; rm -f "' + reloadFlag + '" ) &');

  if (upstartJobs.length) {
    lines.push('elif which initctl >/dev/null 2>&1; then');
    for (var j = 0; j < upstartJobs.length; j++) {
      lines.push('  initctl stop "' + upstartJobs[j] + '" 2>/dev/null');
    }
  }
  lines.push('fi');
  lines.push(') </dev/null >/dev/null 2>&1 &');
  lines.push('');

  var text = lines.join('\n');
  try {
    // Written only where it differs: this runs at every server start.
    if (fs.existsSync(initScriptPath) && fs.readFileSync(initScriptPath, 'utf8') === text) return;
    fs.writeFileSync(initScriptPath, text, { mode: 493 }); // 0755
  } catch (e) {}
}

function serviceExists(item, systemctl, initctl) {
  if (item.stub) return fs.existsSync(stubTarget(item));
  if (item.blocked) {
    return fs.existsSync(stubRoot + RUN_SERVICE) && fs.existsSync(stubRoot + SERVICE_FILES + item.blocked + '.service');
  }
  if (systemctl && item.unit) {
    if (fs.existsSync('/etc/systemd/system/' + item.unit) ||
        fs.existsSync('/lib/systemd/system/' + item.unit) ||
        fs.existsSync('/usr/lib/systemd/system/' + item.unit)) {
      return true;
    }
  }
  if (initctl && item.upstart) {
    if (fs.existsSync('/etc/init/' + item.upstart + '.conf')) {
      return true;
    }
  }
  return false;
}

function init(options) {
  if (options && options.stateDir) {
    stateDir = options.stateDir;
    disabledFilePath = path.join(stateDir, 'disabled_services.json');
  }
  if (options && options.stubRoot !== undefined) stubRoot = options.stubRoot;
  if (options && options.luna) lunaFn = options.luna;
  if (options && options.mounts) mountsPath = options.mounts;
  if (options && options.run) run = options.run;
  systemctlOverride = options && options.systemctl !== undefined ? options.systemctl : undefined;
  if (options && options.transientDir) transientDir = options.transientDir;
  runningFn = options && typeof options.running === 'function' ? options.running : null;
  killFn = options && typeof options.kill === 'function' ? options.kill : null;
  stopWaitMs = options && typeof options.stopWaitMs === 'number' ? options.stopWaitMs : 500;
  if (options && options.lsmUnitPaths) lsmUnitPaths = options.lsmUnitPaths;
  if (options && options.lsmDropInDir) lsmDropInDir = options.lsmDropInDir;
  if (options && options.reloadFlag) reloadFlag = options.reloadFlag;
  if (options && typeof options.reloadHoldMs === 'number') reloadHoldMs = options.reloadHoldMs;
  if (options && options.initDir) {
    initScriptPath = path.join(options.initDir, path.basename(initScriptPath));
    oldInitScriptPath = path.join(options.initDir, path.basename(oldInitScriptPath));
  }

  var disabled = readDisabledList();
  // A stubbed entry no longer offered is put back, as a retired unit is unmasked below.
  CATALOG.forEach(function (item) {
    if (item.retired && item.stub && (disabled.indexOf(item.id) !== -1 || isStubbed(item))) {
      unstub(item, function (ok) { if (ok) console.log('services: ' + item.id + ' put back, as it is no longer offered'); });
    }
  });
  var kept = disabled.filter(function (id) {
    return RETIRED.indexOf(id) === -1 && !CATALOG.some(function (item) { return item.id === id && item.retired; });
  });
  if (kept.length !== disabled.length) {
    disabled = kept;
    writeDisabledList(disabled);
  }
  try {
    if (fs.existsSync(oldInitScriptPath)) fs.unlinkSync(oldInitScriptPath);
  } catch (e) {}
  // Written again at each start, so a hook from an earlier release takes this one's form.
  syncBootScript(disabled);
  CATALOG.forEach(function (item) {
    if (item.stub && disabled.indexOf(item.id) !== -1 && fs.existsSync(stubTarget(item))) stub(item, function () {});
    // Kept on LG's list, should anything have taken it off.
    if (item.blocked && disabled.indexOf(item.id) !== -1 && serviceExists(item) && !isBlocked(item)) {
      if (setBlocked([item.blocked], true)) stopPrograms(item, function () {});
    }
  });

  var systemctl = getSystemctl();

  if (systemctl) {
    try {
      if (!fs.existsSync(transientDir)) {
        fs.mkdirSync(transientDir, 493);
      }
      var reloaded = false, unmasked = [];

      // Unmask the retired units, which an earlier version may have masked
      for (var d = 0; d < RETIRED.length; d++) {
        var depMask = path.join(transientDir, RETIRED[d] + '.service');
        if (fs.existsSync(depMask)) {
          try {
            fs.unlinkSync(depMask);
            unmasked.push(RETIRED[d] + '.service');
            reloaded = true;
          } catch (e) {}
        }
      }

      for (var i = 0; i < CATALOG.length; i++) {
        var item = CATALOG[i];
        if (item.unit && disabled.indexOf(item.id) !== -1) {
          var maskFile = path.join(transientDir, item.unit);
          if (!fs.existsSync(maskFile)) {
            try {
              fs.symlinkSync('/dev/null', maskFile);
              reloaded = true;
            } catch (e) {}
          }
        }
      }
      if (reloaded) {
        daemonReload(systemctl, function () {
          if (unmasked.length) execFile(systemctl, ['start'].concat(unmasked), function () {});
        });
      }
    } catch (e) {}
  }
}

function getServices(cb) {
  var systemctl = getSystemctl();
  var initctl = getInitctl();

  var stubbable = CATALOG.some(function (item) { return (item.stub || item.blocked) && !item.hidden && serviceExists(item); });
  if (!systemctl && !initctl && !stubbable) {
    return cb({ ok: true, supported: false, services: [] });
  }

  var disabledList = readDisabledList();
  var available = [];

  for (var i = 0; i < CATALOG.length; i++) {
    var item = CATALOG[i];
    if (!item.hidden && serviceExists(item, systemctl, initctl)) {
      available.push({
        id: item.id,
        title: item.title,
        badge: item.badge,
        desc: item.desc,
        unit: item.unit || item.upstart || item.bin,
        disabled: disabledList.indexOf(item.id) !== -1,
        running: false
      });
    }
  }

  if (!available.length) {
    return cb({ ok: true, supported: true, services: [] });
  }

  // Probe running state for available services
  var procs = runningPrograms();
  var pending = available.length;
  function doneOne() {
    pending--;
    if (pending <= 0) {
      cb({ ok: true, supported: true, services: available });
    }
  }

  for (var j = 0; j < available.length; j++) {
    (function (svc) {
      // Probed even when switched off: the setting says what was asked for,
      // not what the TV did, and the two differed while the boot hook was
      // never run.
      var catItem = null;
      for (var k = 0; k < CATALOG.length; k++) {
        if (CATALOG[k].id === svc.id) { catItem = CATALOG[k]; break; }
      }
      // The program itself counts as well as the unit or job: on webOS 9 the
      // service hub launches some of these on demand, outside the unit that
      // systemd reports on (uploadd, observed 22s into a boot on a C2).
      var seen = !!(catItem && catItem.bin && procs[catItem.bin]);
      if (systemctl && catItem && catItem.unit) {
        execFile(systemctl, ['is-active', catItem.unit], function (err, stdout) {
          svc.running = seen || (!err && String(stdout).trim() === 'active');
          doneOne();
        });
      } else if (initctl && catItem && catItem.upstart) {
        execFile(initctl, ['status', catItem.upstart], function (err, stdout) {
          svc.running = seen || (!err && String(stdout).indexOf('start/running') !== -1);
          doneOne();
        });
      } else {
        svc.running = seen;
        doneOne();
      }
    })(available[j]);
  }
}

function toggleService(id, disabled, cb) {
  switchService(id, disabled, cb, false);
}

// For what owns a hidden entry: Remote keys and the voice assistant, and the Devices section's network scans.
function switchHidden(id, disabled, cb) {
  switchService(id, disabled, cb, true);
}

function switchService(id, disabled, cb, hiddenToo) {
  var catItem = null;
  for (var i = 0; i < CATALOG.length; i++) {
    if (CATALOG[i].id === id) { catItem = CATALOG[i]; break; }
  }
  if (!catItem || catItem.retired || (catItem.hidden && !hiddenToo)) {
    return cb({ ok: false, error: 'Unknown service ID: ' + id });
  }

  var systemctl = getSystemctl();
  var initctl = getInitctl();
  if (!systemctl && !initctl && !catItem.stub && !catItem.blocked) {
    return cb({ ok: false, error: msg('srv.service.unsupported', 'Service management is not supported on this platform') });
  }

  var list = readDisabledList();
  var idx = list.indexOf(id);

  if (disabled) {
    if (idx === -1) list.push(id);
  } else {
    if (idx !== -1) list.splice(idx, 1);
  }
  writeDisabledList(list);

  if (catItem.blocked) {
    if (!setBlocked([catItem.blocked], !!disabled)) {
      return cb({ ok: false, error: msg('srv.service.stubFailed', 'The TV did not allow the change') });
    }
    // Back on, the next call starts it.
    if (!disabled) return cb({ ok: true, id: id, disabled: false, running: false });
    return stopPrograms(catItem, function () { cb({ ok: true, id: id, disabled: true, running: false }); });
  }
  if (catItem.stub) {
    return (disabled ? stub : unstub)(catItem, function (ok) {
      if (!ok) return cb({ ok: false, error: msg('srv.service.stubFailed', 'The TV did not allow the change') });
      if (disabled || !catItem.startCall || !lunaFn) return cb({ ok: true, id: id, disabled: !!disabled, running: false });
      lunaFn(catItem.startCall, {}, function () { cb({ ok: true, id: id, disabled: false, running: false }); });
    });
  } else if (systemctl && catItem.unit) {
    var maskFile = path.join(transientDir, catItem.unit);
    if (disabled) {
      try {
        if (!fs.existsSync(transientDir)) fs.mkdirSync(transientDir, 493);
        if (!fs.existsSync(maskFile)) fs.symlinkSync('/dev/null', maskFile);
      } catch (e) {}
      /*
       * Not waited for where the program is known: service-logger ignores
       * SIGTERM, so systemd held the stop for its 90 s timeout before killing
       * it, and the switch showed Updating all that time (a C2, webOS 9.2.2).
       * stopPrograms ends it with SIGKILL after a few seconds instead.
       */
      daemonReload(systemctl, function () {
        run(systemctl, catItem.bin ? ['stop', '--no-block', catItem.unit] : ['stop', catItem.unit], function () {
          if (catItem.bin) {
            return stopPrograms(catItem, function () { cb({ ok: true, id: id, disabled: true, running: false }); });
          }
          cb({ ok: true, id: id, disabled: true, running: false });
        });
      });
    } else {
      try {
        if (fs.existsSync(maskFile)) fs.unlinkSync(maskFile);
      } catch (e) {}
      daemonReload(systemctl, function () {
        run(systemctl, ['start', catItem.unit], function () {
          cb({ ok: true, id: id, disabled: false, running: true });
        });
      });
    }
  } else if (initctl && catItem.upstart) {
    var cmd = disabled ? 'stop' : 'start';
    execFile(initctl, [cmd, catItem.upstart], function () {
      cb({ ok: true, id: id, disabled: !!disabled, running: !disabled });
    });
  } else {
    cb({ ok: true, id: id, disabled: !!disabled });
  }
}

// Whether the TV has this catalog service, so that it can be switched off.
function available(id) {
  var systemctl = getSystemctl(), initctl = getInitctl();
  for (var i = 0; i < CATALOG.length; i++) {
    if (CATALOG[i].id === id) return serviceExists(CATALOG[i], systemctl, initctl);
  }
  return false;
}

function isDisabled(id) {
  return readDisabledList().indexOf(id) !== -1;
}

module.exports = {
  init: init,
  CATALOG: CATALOG,
  getServices: getServices,
  toggleService: toggleService,
  switchHidden: switchHidden,
  isDisabled: isDisabled,
  available: available,
  stubTargets: stubTargets,
  releaseBlocked: releaseBlocked,
  startEnforcing: startEnforcing
};
