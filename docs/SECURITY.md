# Security

The dashboard binds dual-stack to `::` (`0.0.0.0` on a kernel without IPv6), so
it is reachable from anywhere on your network, and **every API request from the
network needs an access token**, which the TV makes itself. Whoever has the token
can use every enabled control. There is no HTTPS, so the token crosses the
network unencrypted: use it only on a network you trust.

> **Hardening in this fork.** What Debloat-TV adds to Glasshouse:
>
> - **There is always a token.** A server with none makes one on first start
>   and writes it into `config.json`; `deploy.sh` prints the link with it only
>   when given `--show-token`.
>   Where it cannot be saved, the token lasts until the next restart rather
>   than the dashboard being left open.
>   `"allowNoToken": true` keeps the old open dashboard.
> - **A `config.json` that cannot be read is left as it is,** and the dashboard
>   then answers only on the TV itself, on the port it was last on, since who
>   may reach it is unknown.
>   Correct the file, or remove it to start again, then restart Debloat-TV.
> - **Phones and computers are paired, each with a token of its own.** See
>   [Paired devices](#paired-devices).
> - **The Host check covers every API route**, not only installs: a request
>   whose `Host` is not an IP address, `localhost` or a name listed in
>   `apps.hosts` (file-only) is refused, so a page that rebinds its name to the
>   TV - in any browser on the network, or in the TV's own - cannot drive the
>   dashboard. Reach it by address, or list names such as `lgtv.local`.
> - **Installs need the token from the network.** Every install action (catalog
>   ones included, since they can be given root), the sideload switch, adding a
>   catalog and restoring a backup are refused from the network unless the
>   request carries the token.
>   Community add-ons count as installs, and no community catalog is read
>   until one is listed in `config.json` (`community.catalogs`, file-only).
> - **Apps on the TV cannot give themselves root.** See
>   [Apps on the TV](#apps-on-the-tv).
> - **Sensitive controls need the token from the network:** the web app
>   debugger switch, updates and rollback, the dashboard port, blocking LG's TV
>   updates, the NTP server, and the service menu.
> - **A stored secret stays with its address.** Changing the Home Assistant
>   URL, or the MQTT broker's host, port or user, or switching TLS or its
>   certificate check off, needs the token or password typed again; otherwise
>   the old one would be sent to the new address.
> - **MQTT commands are held to an allowlist** (`server/lib/mqttallow.js`): the
>   commands Home Assistant discovery offers. Others are refused and logged;
>   `"mqtt": {"allowCommands": [...]}` in `config.json` adds more, except a
>   fixed set (debugger, port, rollback, update blocking, NTP, service menu)
>   that MQTT can never use. A retained switch off or restart is ignored, as the
>   broker sends it again at every connection.
> - **Updates come only from this fork, signed.** See
>   [Updates for a fork](FORK-UPDATES.md).

## The basics

- **The token.** The TV makes one on first start and keeps it as `token` in
  `config.json`; one of your own can be written there instead. Every `/api/`
  request from the network must carry it, as `?k=<token>` or an
  `Authorization: Bearer <token>` header. Open the dashboard once with
  the token in the URL; the browser remembers it and the page takes it out of
  the address bar, so it stays out of history and shared links. This gates the HTTP API only: **MQTT and the Home
  Assistant integration are unaffected**, since they use a separate channel.
- **Never port-forward this.** It is designed for a trusted LAN.
- **Bind to `127.0.0.1` to keep the on-TV app but close the port.** With
  `"host": "127.0.0.1"` nothing on the network can connect to port 8080, while
  the on-TV app, which connects over the TV's own loopback, keeps working. The
  app's QR codes are hidden in this mode, since they would point a phone at an
  address the server no longer answers on.
- No CORS headers are sent, so other websites cannot read your telemetry from
  your browser. Cross-origin `POST`s are refused, and `/api/control` requires
  `Content-Type: application/json`.
- Remember the wider context: rooted webOS exposes an **unauthenticated root
  telnet on port 23**. That is a far bigger exposure than this server, and it
  is worth closing off if you have not already.
- **Turn the dashboard off if you do not use it.** `"web": { "enabled": false }`
  removes the HTTP endpoint altogether, which is stronger than gating it with a
  token. An MQTT-only install has no reason to expose one. The on-TV app runs on
  the same server, so it stops working too; a first install in this state does
  not add it.
- **`"allowPower": false`** hides and refuses power off, power on and reboot,
  in the dashboard and in Home Assistant, for a TV that should never be
  switched off over the network. The other controls stay.
- **The web app debugger is closed to the network.** Developer Mode, which a
  rooted TV keeps on, opens WebAppMgr's DevTools on port 9998 to anyone on the
  network, with no login. Every Homebrew app is inspectable, so that is code
  running inside the Homebrew Channel, whose service runs as root, or inside
  the on-TV app, which needs no token. The server drops the port at its firewall
  on every interface but loopback when it starts. The rule is in memory only:
  it goes at a reboot and comes back when the server starts. DevTools remains
  reachable over ssh with `ssh -L 9998:localhost:9998 root@<tv-ip>` and
  `http://localhost:9998`. Where the kernel has no `ip6_tables` (a C1, webOS 6)
  the rule covers IPv4 only, which leaves the port open on any IPv6 address the
  TV has. Some kernels have no firewall at all (a 50QNED80A6A, webOS 10): there
  the port stays open, and the Server tab says so in place of its switch.
  WebAppMgr has no setting to listen only on the TV itself, so on such a TV
  keep it on a network untrusted devices cannot reach, such as its own VLAN or
  a guest network that keeps devices apart. Turning Developer Mode off
  closes it, but on a rooted TV it also stops the Homebrew Channel starting. `{ "allowNetworkDebugger": true }` in `config.json` (or toggled
  from the Server tab) leaves the port open for `ares-inspect`, and the server
  takes out a rule left by an earlier start. Uninstalling from the Homebrew
  Channel removes the rule too.

---

---

## Installing code

Anything that installs code on the TV, from a Debloat-TV update to an app, a launcher or a community add-on, is limited as follows.

- **The upgrade and install endpoints install code.** `allowControl` gates
  them along with everything else, and from the network they need the token.
  Whoever has it can move the TV to the current release, and install any app in
  the Homebrew Channel catalog. The upgrade comes from a fixed repository over
  verified TLS. A catalog install must use https and match the sha256 hash the
  catalog lists, and the package must keep to its own ids: nothing under
  `com.webos.`, `com.palm.` or `com.lge.`, nothing already on the TV's system
  partition, and not the Homebrew Channel or the dashboard's own package.
  `"allowControl": false` closes both.
- **Installing from a URL or an uploaded file is opt-in.** Such a package has
  no catalog behind it, so the routes refuse unless `"apps": {"sideload": true}`
  is set (by the switch on the Apps tab, after a warning, or in `config.json`)
  or the request brings the token from another device. The switch itself needs
  that token. The package is held
  to the same id rules as a catalog one, and an optional sha256 is checked when
  given, but nothing vouches for what it does. An upload must be sent as
  `application/octet-stream` with a `Content-Length`, because a form post is a
  request a page on another site can send without a preflight. With
  `apps.sideload` on, any app on the TV can install a package too, so switch it
  off again after use. With `allowNoToken` as well, so can anyone who reaches
  the port, and the server logs a warning at start.
- **A catalog app can be given root.** Whoever has the token, or uses the TV app,
  can install an app from the Homebrew Channel catalog and run its services as
  root, as the Homebrew Channel itself would. An app from the
  Homebrew Channel's catalog whose services need root gets it on install
  without a separate prompt, as it would through the Homebrew Channel, and
  gets it again after each update, since a reinstall undoes it. Root needs
  the Homebrew Channel. `"allowControl": false` closes this too. A package
  from a URL, a file or an `apps.repos` catalog is never elevated automatically: the request must name
  the services listed in its preview, and a later update asks again. The TV's
  own dashboard offers root only for the Homebrew Channel's catalog, since the
  remote cannot name services.
- **The install routes check the Host header.** A page on an attacker's domain
  that resolves to the TV's address (DNS rebinding) passes the same-origin
  check on `POST`s and looks like a request from the TV itself. The routes
  therefore answer only to an IP address, `localhost` or a name listed in
  `apps.hosts` in `config.json`, which is file-only. A name such as `lgtv.local`
  has to be added there to install from it.
- **A custom launcher runs as the TV's Home app.** An uploaded launcher's page
  runs in the app that holds LG's Home's place, which can call the TV's own
  services, so uploading one is held to the rule for installing a package from
  a file (`apps.sideload`, or the token from another device) and to the Host check
  above, and so is giving one a web address. That one is shown in a sandboxed
  frame of Debloat-TV's page and runs as its own site, without that access. The launcher's files are
  served only to the TV itself or with the token.
- **`apps.repos` adds trust.** Each extra catalog listed there can offer
  packages for installation, with their hashes. Its packages are not treated
  as vetted: root for them is confirmed service by service, as for a URL, and
  is never given back on an update. Every entry must be served over https.
  The Apps tab can add and remove catalogs only where an install from a URL
  is allowed (`apps.sideload`, or the token from another device), since a catalog
  added there is trusted as a URL install is, and the server logs each one
  added.
- **Community catalog add-ons follow the same rules as sideloads and launchers.**
  Catalog packages are downloaded over HTTPS and verified against the SHA-256
  checksum in `glasshouse-catalog` (refusing any item listed in `revoked` and
  surfacing a removal warning if already installed). Installing an unlisted
  add-on from a GitHub or archive URL requires `apps.sideload`, or the token
  from another device, and passes the same `Host` header check. Community screen savers
  cannot declare `stats`, `art`, or `news` in `uses` (since those expose
  dashboard tokens), community No Signal screens run inside
  `com.webos.app.inputcommon` with files served from `/nosignal/<id>/` over
  authenticated routes, and community launchers run inside the Home app with
  the same access as an uploaded custom launcher.
- **An upload disconnected while space is being reserved is cancelled before its staging file opens.** Its reservation is released, as for a connection dropped during streaming.

## Apps on the TV

An app on the TV connects from the TV itself, so it needs no token, and can read
and control what the TV app can. What would give it root, or run code from
anywhere, is refused to every request made on the TV, with a token or without:

- changing SSH keys
- installing a package from a URL or a file, and approving one
- switching `apps.sideload` on, and adding or removing a catalog
- installing or removing a community add-on, uploading a launcher, and giving
  one a web address

These need the token brought by another device, a paired one included. A token is
not enough from the TV, since an app there can pair itself. The dashboard opened
in the TV's own browser, or through an SSH tunnel to the TV, counts as the TV.

Installing from the Homebrew Channel's catalog, or one added to it, is still open
to the TV app, and so to any app there. With `apps.sideload` on, so is
everything in the list but SSH keys.

## What leaves the TV

- **The Tools tab shows the TV's logs** - its system log, Debloat-TV's own and,
  if asked, the kernel's - to whoever can reach the dashboard, as `/api/logs`,
  and LG's power timeout log as `/api/logs/power-timeouts`.
  They name the apps in use, the network and the broker the TV talks to. A
  token gates them with the rest of the API.
- **Syslog forwarding is off by default.** With `syslog.server` set in
  `config.json` the same logs go to that server as plain UDP: unencrypted,
  unauthenticated, and readable by anything on the path. Addresses,
  credentials and postcodes are redacted unless `"redact": false` is set.
- **Setting the clock from NTP is off by default.** With a time server set,
  from the Server tab or as `ntp.server`, the TV takes its time from that
  server over plain UDP, unauthenticated, and anything that can answer in its
  place can set the TV's clock. The Server tab can change it only where
  controls are allowed, and from the network with the token.
- **Music highway listens to what the TV plays.** While that screen saver is
  on screen, the server records the TV's sound output (the mix it plays, not
  a microphone) with `arecord` and turns it into levels and beats as it
  arrives, keeping only the last fraction of a second; nothing is saved or
  sent anywhere, and recording stops 3 seconds after the screen saver
  closes. Whoever can reach the dashboard can read those levels at
  `/api/audio/levels`, which a token gates with the rest of the API.

## Internet TV

An IPTV playlist's link often carries a token, and an Xtream playlist's play
links carry its user name and password in their path. On the TV they are
kept in `/var/lib/tvweb/iptv`, a folder only root can read (mode 700, its
files 600), and they stay there:

- The dashboard and the TV app are given each playlist's name, host, channel
  count and account details, never its link, user name or password. A
  password is write-only: an edit that leaves it blank keeps the one saved.
- The play link is given only to a request from the TV itself, Debloat-TV
  Home's page, which plays it; the same request from the network gets 403.
- Failures are reported as codes (the provider refused the login, answered
  503, could not be reached), never in curl's or the provider's own words,
  which can repeat the link. Nothing about a playlist goes to Home Assistant,
  Prometheus or the logs, and so not to a syslog server either.
- The downloads are read by a separate worker process, not the server, and
  are parsed as they arrive rather than saved: nothing but the list of
  channels it derives is written, and that only inside the folder above.
- Logos and guide links found in a playlist are fetched only over http or
  https and only without a user name in them; a logo is kept only if its
  first bytes are a PNG, JPEG or WebP, and is 256 KB at most.
- A login written into the owner's own guide link (`http://user:pass@host/...`)
  is sent as HTTP Basic, to curl on its standard input and never in a command
  line, and the address is asked for without it.

A satellite tuner's login is kept the same way. It goes to curl on its
standard input, never in a command line, and is sent only to the tuner's own
address: a picon on another host is fetched without it. A tuner whose stream port asks for the login is played through a relay on the TV that only Home's own page may use (the same request from the network gets 403), and that asks only the tuner's host. Home's own player reads a provider's MPEG-TS channels through the same relay, which asks only that channel's play link and the redirects it answers with. The tuner's address
is stored as a bare origin, and an address with a user name in it is refused.

Addresses found in a playlist or a guide, such as logos and guides, are not
fetched where they lead to the TV itself, and neither is a news feed.

Removing a playlist on the Home tab deletes its folder at once.

## Narrowing access

| Setting                        | Browser on the network                                                   | App on the TV | MQTT  |
| :----------------------------- | :----------------------------------------------------------------------- | :------------ | :---- |
| `"token": "your-secret-token"` | with `?k=your-secret-token` or `Authorization: Bearer your-secret-token` | works         | works |
| `"host": "0.0.0.0"`            | over IPv4 only                                                           | works         | works |
| `"host": "127.0.0.1"`          | no: port 8080 is closed to the network                                  | works         | works |
| `"web": { "enabled": false }`  | no                                                                       | does not work | works |

`"host": "127.0.0.1"` is the one to use to keep the on-TV app while closing the port to everything else.

The app runs on the same server, so switching the web server off entirely leaves its tile with nothing to open, so remove it from the **Server** tab first; a first install with the web server off does not add it.

## Paired devices

The TV app's **Pair a phone**, on its Settings tab, shows a QR code holding a
code that works once, for two minutes, and only while it is on screen. The
phone that opens it shows a number, the TV shows the same one, and **OK** on the
remote lets it in, so a photo of the screen is not enough. Pairing can only be
started and allowed on the TV, never over the network.

Each device gets a random token of its own, which does what the one in
`config.json` does. The TV keeps only its SHA-256, in
`/var/lib/tvweb/devices.json`, readable by root alone. **Paired devices**, on the
web dashboard's Server tab under Advanced, removes one at once and leaves the
others alone.

- The QR codes no longer carry the token in `config.json`. A browser that was
  opened with it before still has it, and is not listed. To shut those out, delete
  the `token` line from `config.json`, restart Debloat-TV, which makes a new
  one, and pair them again.
- The dashboard has no HTTPS, so on the network each token can be read by
  whoever can watch the traffic. For use away from home, use a VPN into the home
  network rather than opening a port.

## Moving from telnet to SSH

A rooted webOS TV exposes an **unauthenticated root shell on port 23**. Anyone
on your network gets root with no credentials, which makes every other measure
here mitigation rather than a fix: nothing stored on the TV is secret
while it is open.

The Homebrew Channel ships dropbear, so this needs no extra software. If you
already have your key on the TV and telnet turned off, you are done; there is
nothing here for you.

**The order matters.** The Homebrew Channel sets a placeholder root password
(`alpine`, a publicly known default) *unless* `/home/root/.ssh/authorized_keys`
already exists. Enabling SSH without a key installed therefore gets you
password login as root with a password everybody knows: no safer than
telnet.

1. In the Homebrew Channel, turn **SSH** on. Debloat-TV Channel starts with
   SSH on and telnet off, so there steps 1, 2 and 6 are already done.
2. **Reboot.** The flag is only read at boot.
3. Install your key. Without one, make it on your computer (on Windows, in
   Git Bash):
   ```bash
   ssh-keygen -t ed25519
   ```
   The Server tab's **SSH keys**, under Advanced, takes the pasted public key
   (`~/.ssh/id_ed25519.pub`), with no password involved. Or the placeholder
   password `alpine` gets you in this once:
   ```bash
   ssh-copy-id root@<tv-ip>
   ```
   Where `ssh-copy-id` is missing:
   ```bash
   cat ~/.ssh/id_ed25519.pub | ssh root@<tv-ip> 'mkdir -p /home/root/.ssh && cat >> /home/root/.ssh/authorized_keys && chmod 700 /home/root/.ssh && chmod 600 /home/root/.ssh/authorized_keys'
   ```
   Prefer not to use that password at all? Append your key over telnet instead:
   ```bash
   mkdir -p /home/root/.ssh
   echo 'ssh-ed25519 AAAA...' >> /home/root/.ssh/authorized_keys
   chmod 700 /home/root/.ssh && chmod 600 /home/root/.ssh/authorized_keys
   ```
4. **Reboot again.** With a key present the placeholder password is no longer
   set, and only key auth works.
5. Confirm it: `ssh root@<tv-ip>` logs in without asking for a password, and
   `ssh -o PubkeyAuthentication=no root@<tv-ip>` is refused with
   `Permission denied (publickey)`.
6. Now turn **telnet** off in the Homebrew Channel.

**Do not turn telnet off before step 5.** If SSH does not come up you will have
no root access, and recovery means re-rooting the TV.

A key is a way in that outlasts the dashboard, so the Server tab changes keys
only on a phone or computer that has the token, never on the TV itself, where any
[app](#apps-on-the-tv) could add one. Elsewhere it only lists them, by fingerprint. Its **Delete the key file** puts the `alpine` password back from
the next reboot, for a TV whose keys are lost; add a key again straight after.

`deploy.sh` uses SSH and stops, saying why, when it can't log in. It never
turns to telnet by itself: a TV answering with a different key may be another
device at its address. Until SSH is set up, `--telnet` installs over telnet. It
then leaves out this computer's `config.json`, which can hold passwords, and
does not show the access token.

---

## Hardening the MQTT bridge

Worth doing properly, because this is the part that reaches beyond the TV. The
broker credentials live in `config.json` **on the TV**, and a rooted webOS set
has an unauthenticated root shell on port 23: so treat anything stored
there as readable by anyone on your network. `tvweb` tightens the file to `0600`
at startup, but that is mitigation, not a fix.

The Home Assistant API token, set on the **HA & MQTT** tab for the Home
Assistant screen savers, is kept there too, as plain text, like the broker
password. Encrypting it would not help: the server has to use it, so the key
would sit on the same TV. It never leaves the TV through Debloat-TV: the
dashboard only reports whether one is set, backups leave it out, the screen
savers' QML files never contain it, and it is sent only to the saved Home
Assistant address. A long-lived token can do whatever its Home Assistant user
can, so create it under a user made for the TV rather than an administrator,
and revoke it from that user's profile page if the TV is ever compromised.

The question that matters is not whether the bridge is authenticated (it is),
but **what that credential is allowed to do**. Reuse your main Home Assistant
MQTT user and a compromised TV can publish to any topic on the broker,
including the ones driving your lights, locks or alarms.

**1. Give the TV its own broker user with a restricted ACL.** With this in
place, a compromised TV can only lie about its own telemetry:

```conf
# /etc/mosquitto/aclfile
user lgtv
topic write  lgtv/#
topic read   lgtv/command/#
topic write  homeassistant/+/lg_tv/#
```

The last line is deliberately narrow: unrestricted write access to
`homeassistant/#` would let a compromised TV register arbitrary new entities
via MQTT Discovery.

**2. Encrypt the connection.** Without TLS the username and password cross your
network in cleartext in every CONNECT packet, and a reconnect loop resends them
every few seconds:

```json
"mqtt": { "tls": true, "port": 8883 }
```

On TVs whose Node is 0.12, such as a B7 on webOS 3.9, Node does not trust
Let's Encrypt certificates: its built-in root list predates ISRG Root X1, and the connection
fails with "unable to get local issuer certificate". Copy the root that signs
the broker's chain (for Let's Encrypt, ISRG Root X1) to
`/var/lib/tvweb/mqtt-ca.pem` and restart tvweb; the broker is then verified
against that file instead of the built-in list. The same file works for a
broker with a self-signed certificate or a private CA.

Set `"tlsRejectUnauthorized": false` only if your broker uses a self-signed
certificate and the TV cannot be given its CA: the traffic stays
encrypted, but the broker is no longer authenticated, so only do it on a
network you trust.

**3. Consider network segmentation.** Putting the TV on its own VLAN that can
reach only the broker is sound defence in depth. It does not replace the ACL:
the TV must reach the broker by definition, so a stolen credential still works
from inside the segment. The ACL is what limits the blast radius.

**4. Close the root telnet.** While port 23 is an open root shell, nothing
stored on the TV is secret and every measure above is mitigation around that
fact. Installing openssh via the Homebrew Channel and disabling telnet is the
single biggest improvement you can make.

---
