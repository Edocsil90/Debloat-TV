/*
 * tokengen.js - a dashboard that answers the network always has a token.
 *
 * Hardening (fork): with no token, anyone on the network could uninstall apps,
 * switch LG's services off, upload a launcher that runs as the Home app, or
 * point an app's DNS elsewhere. So on start, a server with no token makes one
 * and writes it into config.json. deploy.sh --show-token prints the link
 * with it, and phones paired from the TV app get tokens of their own
 * (lib/devices.js). "allowNoToken": true in config.json (file-only) keeps the
 * old open dashboard.
 *
 * Strict ES5 for node 0.12 on webOS 4.
 */
var crypto = require('crypto');

var MAX_SAFE_INTEGER = 9007199254740991; // Number.MAX_SAFE_INTEGER is ES6

/*
 * The token config.json holds, as text. One written without quotes, such as
 * 12345678, arrives as a number: it has no length, so comparing against it
 * refused the token itself and accepted an empty one. Digits JSON cannot carry
 * exactly are no token, since what the owner typed is already lost.
 */
function tokenText(value) {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && value > 0 && value <= MAX_SAFE_INTEGER && Math.floor(value) === value) return String(value);
  return '';
}

/**
 * @param {any} config the live config, given a token when one is made
 * @param {string} file config.json's path
 * @param {(file: string, fallback: any) => any} readJson
 * @param {(file: string, value: any, mode: number) => void} writeJsonAtomic
 * @param {boolean} [unreadable] config.json is there but could not be read, so it is not written
 * @returns {string} 'kept', 'optedOut', 'made' or 'temporary'
 */
function ensureToken(config, file, readJson, writeJsonAtomic, unreadable) {
  var given = config.token;
  config.token = tokenText(given);
  if (config.token) return 'kept';
  // A token that cannot be used still says the owner wanted one.
  if (config.allowNoToken === true && !given) return 'optedOut';
  config.token = crypto.randomBytes(24).toString('hex');
  if (unreadable) return 'temporary';
  var raw = readJson(file, null) || {};
  raw.token = config.token;
  try {
    writeJsonAtomic(file, raw, parseInt('600', 8));
  } catch (e) {
    // Kept in memory: saved links stop working at each restart until it can be
    // written, but the dashboard is never open for want of a place to save it.
    return 'temporary';
  }
  return 'made';
}

module.exports = { ensureToken: ensureToken };
