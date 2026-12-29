# Updates for a fork

Upstream, the updater had the original author's repository built in: a TV
running a fork updated itself to the author's code, as root, and the only
check was a sha256 published in that same release. In this fork the updater:

- asks only the repository you name, and with none named does nothing;
- installs only a release whose `SHA256SUMS` is signed with **your** key;
- installs the release's own server tarball (`debloat-tv-server-v<version>.tar.gz`),
  so what a TV installs is exactly what was signed, not the archive GitHub
  generates for a tag.

So you keep updates, from your fork only. Someone who takes over your GitHub
account, or the path between the TV and GitHub, still cannot push code to your
TVs without the private key.

## Setting it up (once)

Debloat-TV's own key is in `server/lib/updatekey.js`, and its private half is
the `UPDATE_SIGNING_KEY` secret of `Edocsil90/Debloat-TV`. These steps are
for a fork of it, or for replacing that key.

1. **Make a key pair**, on your own computer, not on the TV (on Windows, in
   Git Bash, which includes `openssl`):

    ```sh
    openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out update-signing.pem
    openssl pkey -in update-signing.pem -pubout
    ```

2. **Put the public key in the code.** Paste the second command's output into
   `server/lib/updatekey.js`, one line per array entry:

    ```js
    var PUBLIC_KEY = [
      '-----BEGIN PUBLIC KEY-----',
      'MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEA...',
      '-----END PUBLIC KEY-----'
    ].join('\n');
    ```

3. **Store the private key as a secret.** In your fork: Settings → Secrets and
   variables → Actions → New repository secret, named `UPDATE_SIGNING_KEY`,
   holding the whole of `update-signing.pem`. Then keep the file somewhere
   safe and offline, **never in git**. If it is lost, make a new pair; TVs
   holding the old public key then have to be updated by hand once, with
   `deploy.sh`.

4. **The repository** is `Edocsil90/Debloat-TV`, set as `DEFAULT_UPDATE_REPO`
   in `server/lib/updater.js`. A TV can be pointed elsewhere in its
   `config.json`, which is file-only:

    ```json
    "update": { "check": true, "repo": "Edocsil90/Debloat-TV" }
    ```

   The TV asks GitHub without signing in, so updates work only once the
   repository is **public**. While it is private, install and update from
   your computer with `server/deploy.sh`.

5. **Install your fork on the TV once by hand** (`server/deploy.sh <tv-ip>`),
   so the TV holds your updater and your key. From then on it can update
   itself.

## Publishing a release

1. Raise `TVWEB_VERSION` in `server/tvweb.js` above the version the TVs run.
2. Commit, tag `v<that version>` and push the tag.
3. Publish a GitHub release for the tag, whose notes open with a short summary
   above a `## Details` heading.

`.github/workflows/homebrew-channel.yml` then builds the package and the server
tarball, writes `SHA256SUMS`, signs it, **checks the signature against
`server/lib/updatekey.js`** (so a key mismatch fails the workflow rather than a
TV), and attaches everything to the release. The key is only on the runner that
signs, where no third-party package has run: LG's packager builds the `.ipk` on
another, which cannot write to the release. TVs with `update.check` on see it
within `intervalHours`; the Server tab's Update button, or Home Assistant's
update entity, installs it.

## What a TV checks

| Step | Refused when |
|---|---|
| Source | no `update.repo` and no `DEFAULT_UPDATE_REPO`, or a malformed one |
| Key | `server/lib/updatekey.js` holds no public key |
| `SHA256SUMS.sig` | it is not an RSA-SHA256 signature of `SHA256SUMS` by that key |
| Download | the tarball's (or package's) sha256 is not the one `SHA256SUMS` lists |

The Homebrew Channel package's manifest is still read for the file name, but
its sha256 must also match the signed list.

## Merging from upstream

Upstream changes to `server/lib/updater.js`, `server/lib/fetch.js` or the
release workflow need care when merged: keep `updateRepo()`, `fetchSignedSums()`
and the signing steps. `test/test-hardening.js` fails if the repository or
signature checks are lost.
