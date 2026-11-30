/*
 * updatekey.js - the public key that signs this fork's releases.
 *
 * Updates install only releases whose SHA256SUMS is signed by the private half
 * of this key (lib/updater.js). Empty, nothing is ever installed by the
 * updater. To replace it (docs/FORK-UPDATES.md):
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
  '-----BEGIN PUBLIC KEY-----',
  'MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEAyezqL/38JJvIgx54nXr2',
  '2Z8o7SQAzIOvlPNpeG31aGq5AcxanTSM2yyGivN3uoaJQ5MCZQ6ja6Fc3G8GZ5pq',
  'wcajyj+BTDXh0H3eUBtF+pfe1hfZ6uUOW9TZY2ZgSBA3xTVbvoI802UJc2AlO84m',
  'P7h0fFpRE2VkPs86UGqu03Rv3sBKTkgR7oCGdL64csgiEtmu5Qb6byoPLevDqbbS',
  'JOsoxf5bfj0FBIpfUOSb9cq4ViW83KSNEthPjpyjaC+oTNQFB3jVYci1LPmDqm8Q',
  'qVsWvGi1In37U7lTCQ51UmpM83oya0zC5Qp3hXVaoPMjr/2mD6UkksesFR1L8qdF',
  'iDfoF+Gm0eeCCr0rwu4tYhlrqk6kcEZI1a9sX3bZHLggP6KQzYFGCbempudDaGRj',
  '+bgJ1YM126RvKdXN/LAeXlBPlXysTw0jvMCCmHV5zhJCm6Rg45esZ2d4tZcMMb8U',
  'F0GqXSfRsQHfmA8dW72t7CEvo9z3v/GQ7ISt0C02OXF1AgMBAAE=',
  '-----END PUBLIC KEY-----'
].join('\n');

module.exports = { PUBLIC_KEY: PUBLIC_KEY };
