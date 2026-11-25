/*
 * updatekey.js - the public key that signs this fork's releases.
 *
 * Updates install only releases whose SHA256SUMS is signed by the private half
 * of this key (lib/updater.js). Empty, nothing is ever installed by the
 * updater. To make one (docs/FORK-UPDATES.md):
 *
 *   openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out update-signing.pem
 *   openssl pkey -in update-signing.pem -pubout
 *
 * Paste the second command's output below, keep update-signing.pem out of git
 * (store it as the repository secret UPDATE_SIGNING_KEY), and back it up: a
 * lost private key means TVs can only be updated by hand.
 *
 * Strict ES5 for node 0.12 on webOS 4.
 */
var PUBLIC_KEY = [
  // '-----BEGIN PUBLIC KEY-----',
  // '...',
  // '-----END PUBLIC KEY-----'
].join('\n');

module.exports = { PUBLIC_KEY: PUBLIC_KEY };
