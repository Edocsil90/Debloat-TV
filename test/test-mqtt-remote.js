/**
 * test/test-mqtt-remote.js - remote keys arriving over MQTT are each sent to
 * the TV without scheduling a full telemetry read, which other commands keep
 *
 * Strict ES5: runs on node 0.10.
 */
var assert = require('assert');
var fs = require('fs');
var path = require('path');
var vm = require('vm');

console.log('Running test-mqtt-remote.js ...');

var source = fs.readFileSync(path.join(__dirname, '../server/tvweb.js'), 'utf8');
var start = source.indexOf("  mqttClient.on('message', function(topic, payload, kept)");
var end = source.indexOf('\n  /*\n   * A connection attempt', start);
assert.ok(start > 0 && end > start, 'the MQTT command handler is found in tvweb.js');

var handler, player = [], keys = [], timers = [], uses = 0, lines = [];
vm.runInNewContext(source.slice(start, end), {
  mqttClient: { on: function (name, callback) { handler = callback; } },
  mqttTopics: { commands: 'test/command/' },
  piccap: { handleMqttCommand: function () { return false; } },
  huesync: { handleMqttCommand: function () { return false; } },
  console: { log: function (line) { lines.push(line); }, warn: function () {} },
  mqttAllow: require('../server/lib/mqttallow'),
  CONFIG: { mqtt: { universalMediaPlayer: true } },
  handleMediaPlayerCommand: function (key, value) { player.push(key + ':' + value); },
  doControl: function (action, value, callback) { keys.push(action + ':' + value); callback({ ok: true }); },
  setTimeout: function (fn, delay) { timers.push(delay); },
  publishTelemetry: function () {},
  idlePowerOff: { used: function () { uses++; } }
});

for (var i = 0; i < 20; i++) handler('test/command/rcu', i % 2 ? 'right' : 'left');
assert.strictEqual(keys.length, 20, 'every key is sent');
assert.strictEqual(timers.length, 0, 'no key schedules a telemetry read');
assert.strictEqual(uses, 20, 'each command counts as someone using the TV');
console.log('  ✓ twenty remote keys schedule no telemetry read');

keys = [];
handler('test/command/keyboardText', ' two words ');
handler('test/command/keyboardKey', 'enter');
assert.deepEqual(keys, ['keyboardText: two words ', 'keyboardKey:enter'], 'typed text keeps its spaces');
assert.strictEqual(timers.length, 0, 'typing schedules no telemetry read');
console.log('  ✓ typed text keeps its spaces and schedules no telemetry read');

handler('test/command/volumeStep', 'up');
assert.strictEqual(timers.length, 1, 'other commands keep their telemetry refresh');
console.log('  ✓ another command still schedules one');

// Hardening: commands off the allowlist never reach doControl
keys = [];
['setNetworkDebuggerAllowed', 'launchUrl', 'setDashboardPort', 'launch'].forEach(function (a) {
  handler('test/command/' + a, 'on');
});
assert.deepEqual(keys, [], 'refused commands reach no control');
assert.strictEqual(timers.length, 1, 'and schedule nothing');
console.log('  ✓ commands off the allowlist are refused');

lines = [];
handler('test/command/toast', 'code 123456');
assert.strictEqual(lines.join().indexOf('123456'), -1, 'the text of a notification is not logged');
console.log('  ✓ the text of a notification stays out of the log');

// A command the broker kept comes again at every connection.
keys = [];
handler('test/command/reboot', '', true);
handler('test/command/powerOff', '', true);
handler('test/command/media_player', '{"power":false}', true);
assert.deepEqual([keys, player], [[], []], 'a retained restart or switch off does nothing');
handler('test/command/mute', 'ON', true);
handler('test/command/powerOff', '', false);
handler('test/command/media_player', '{"power":false}', false);
assert.deepEqual(keys, ['mute:true', 'powerOff:null'], 'others and one sent just now go on as before');
assert.deepEqual(player, ['power:false']);
console.log('  ✓ a retained restart or switch off is ignored');

console.log('ALL test-mqtt-remote.js assertions passed!\n');
