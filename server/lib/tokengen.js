/*
 * tokengen.js - a dashboard that answers the network always has a token.
 *
 * Hardening (fork): with no token, anyone on the network could uninstall apps,
 * switch LG's services off, upload a launcher that runs as the Home app, or
 * point an app's DNS elsewhere. So on start, a server with no token makes one
 * and writes it into config.json. The TV app's QR code carries it, and
 * deploy.sh prints the link with it. "allowNoToken": true in config.json
 * (file-only) keeps the old open dashboard.
 *
 * Strict ES5 for node 0.12 on webOS 4.
 */
var crypto = require('crypto');

/**
 * @param {any} config the live config, given a token when one is made
 * @param {string} file config.json's path
 * @param {(file: string, fallback: any) => any} readJson
 * @param {(file: string, value: any, mode: number) => void} writeJsonAtomic
 * @returns {string} 'kept', 'optedOut', 'made' or 'unsaved'
 */
function ensureToken(config, file, readJson, writeJsonAtomic) {
  if (config.token) return 'kept';
  if (config.allowNoToken === true) return 'optedOut';
  var token = crypto.randomBytes(24).toString('hex');
  var raw = readJson(file, null) || {};
  raw.token = token;
  try {
    writeJsonAtomic(file, raw, parseInt('600', 8));
  } catch (e) {
    // A token only in memory would change at every restart and lock the
    // owner's saved links out, so without a place to keep it, none is made.
    return 'unsaved';
  }
  config.token = token;
  return 'made';
}

module.exports = { ensureToken: ensureToken };
