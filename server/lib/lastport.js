/*
 * lastport.js - the port the dashboard was last on, kept beside config.json.
 *
 * The TV app, Debloat-TV Home and the bars each carry the port in their page.
 * Where config.json cannot be read, a server falling back to 8080 leaves them
 * asking the old port: on a G2 (webOS 9.2.1) set to 8090 the app would not
 * open and Debloat-TV Home gave way to LG's. So the port of the last
 * config.json that could be read is used until it can be again.
 *
 * Strict ES5 for node 0.12 on webOS 4.
 */
var fs = require('fs');
var path = require('path');
var util = require('./util');

function fileFor(configFile) { return path.join(path.dirname(configFile), 'last-port'); }

function valid(port) { return Math.floor(port) === port && port >= 1 && port <= 65535; }

/** @returns {number} the port, or 0 where none is known */
function read(configFile) {
  var port = Number(util.readTrimmed(fileFor(configFile)));
  return valid(port) ? port : 0;
}

/** Written only when it changed, as it is kept on the TV's flash. */
function save(configFile, port) {
  port = Number(port);
  if (!valid(port) || read(configFile) === port) return;
  try { fs.writeFileSync(fileFor(configFile), port + '\n'); }
  catch (e) { console.warn('config: could not keep the port for later: ' + e.message); }
}

module.exports = { read: read, save: save };
