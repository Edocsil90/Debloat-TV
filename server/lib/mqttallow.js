/*
 * mqttallow.js - which MQTT commands may reach doControl.
 *
 * Hardening: the dashboard's token does not cover MQTT, and the bridge used to
 * hand any command topic it did not handle itself straight to doControl. So
 * whoever could publish to the broker could use every control the dashboard
 * has, setNetworkDebuggerAllowed included (WebAppMgr's DevTools on 9998, a way
 * to run code in apps the Homebrew Channel's root service trusts).
 *
 * Commands with their own branch in tvweb.js's MQTT handler (rcu, volume,
 * input, notify/..., lgs/..., powerTimer/..., update and so on) are decided
 * there. What falls through to doControl is held to the list below: the
 * commands Home Assistant discovery (lib/ha.js) publishes a command_topic for.
 * More can be named, file-only, as "mqtt": { "allowCommands": ["..."] } in
 * config.json; the settings form never writes that key.
 *
 * Strict ES5 for node 0.12 on webOS 4.
 */

var FALLTHROUGH = {
  adblock: true,
  backlight: true,
  energySaving: true,
  launch_app: true,
  logoDimming: true,
  logoLight: true,
  picture_mode: true,
  playback: true,
  screenShift: true,
  screensaver: true,
  screensaverMode: true,
  sleepTimer: true,
  sound_output: true,
  standbyLight: true,
  volumeStep: true
};

// Never from MQTT, even when named in allowCommands.
var NEVER = {
  setNetworkDebuggerAllowed: true,
  setDashboardPort: true,
  updateRollback: true,
  blockTvUpdates: true,
  setNtpServer: true,
  setNtpEnabled: true,
  serviceMenuOpen: true,
  serviceMenuPin: true,
  serviceMenuLock: true
};

/**
 * @param {string} action
 * @param {any} [config] the server's config, for mqtt.allowCommands
 * @returns {boolean}
 */
function allowed(action, config) {
  action = String(action || '');
  if (!action || NEVER.hasOwnProperty(action)) return false;
  if (FALLTHROUGH.hasOwnProperty(action)) return true;
  var extra = config && config.mqtt && config.mqtt.allowCommands;
  if (Object.prototype.toString.call(extra) !== '[object Array]') return false;
  for (var i = 0; i < extra.length; i++) {
    if (extra[i] === action) return true;
  }
  return false;
}

module.exports = {
  allowed: allowed,
  FALLTHROUGH: FALLTHROUGH,
  NEVER: NEVER
};
