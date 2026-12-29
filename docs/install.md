# Installing

## Quick start

1. On a rooted TV, install [Debloat-TV Channel](https://github.com/Edocsil90/Debloat-TV-Channel) (or the upstream [Homebrew Channel](https://github.com/webosbrew/webos-homebrew-channel)), with SSH on and your computer's key on the TV.
2. Clone this repository on a computer that can reach the TV.
3. Run `./deploy.sh <tv-ip>` from the `server/` directory.
4. Pair a phone from the TV app: **Settings**, then **Pair a phone**. For a computer, run `./deploy.sh <tv-ip> --show-token` and open the link it prints.

That's it. The dashboard is ready to use.

## Requirements

* A rooted LG webOS TV with [Debloat-TV Channel](https://github.com/Edocsil90/Debloat-TV-Channel) or the upstream [Homebrew Channel](https://github.com/webosbrew/webos-homebrew-channel).
* A computer to install from that can reach the TV over the network: a Mac, a Linux machine, or a Windows PC. The installation uses Git and requires no other software on the computer. The TV does not need internet access.
* Where the TV is on its own network or VLAN, a firewall rule letting the computer reach the TV on TCP port 22 (SSH) and 8080 (the dashboard). Nothing needs opening towards the internet.

The MQTT bridge also needs an MQTT broker on the network. Home Assistant's Mosquitto add-on is one option, but any compatible MQTT broker works.

The models confirmed so far are listed under [Tested TVs](tested-tvs.md). LG names its webOS versions two ways; [webOS version numbers](tested-tvs.md#webos-version-numbers) gives both.

## Install steps

### 1. Get the files

> [!TIP]
> **Git is required.** On Windows, install [Git for Windows](https://git-scm.com/download/win), which also provides the Git Bash window used by the commands below. Run them in Git Bash, not PowerShell or Command Prompt: `deploy.sh` is a bash script. macOS and most Linux distributions already include Git or make it available through their standard package manager.

Download the project onto a computer on the same network as the TV.

```bash
git clone https://github.com/Edocsil90/Debloat-TV.git
cd Debloat-TV/server
```

### 2. Install the dashboard

Find the TV's address under Settings → Network on the TV, or in the router's list of devices. The installer uses SSH. It cannot type a password, so SSH needs your computer's key on the TV first: see [moving from telnet to SSH](SECURITY.md#moving-from-telnet-to-ssh). For a TV that only has telnet, add `--telnet`. Debloat-TV Channel starts with telnet off and SSH on.

> [!CAUTION]
> Rooting an LG TV will often open an unauthenticated telnet server by default, leaving a root shell open on the local network. It is good practice to turn telnet off and turn SSH on, for more secure access — [moving from telnet to SSH](SECURITY.md#moving-from-telnet-to-ssh) takes about five minutes and is strongly recommended.

Then, from the `server/` directory in a terminal:

```bash
./deploy.sh <tv-ip>
```

For example:

```bash
./deploy.sh 192.168.1.50
```

The script takes about ten seconds to copy the server files and verify that the service is running. It ends with the dashboard's address, without the access token. Once complete:

* **In your browser:** On a phone or tablet, scan the code under **Settings → Pair a phone** in the TV app. On a computer, run `./deploy.sh <tv-ip> --show-token` and open the link it prints, `http://<tv-ip>:8080/?k=<token>`. Type `http://` in full: the dashboard has no HTTPS. The browser keeps the token after the first visit and takes it out of the address bar, so later visits need only `http://<tv-ip>:8080/`. A browser without it, such as a private window, shows the page empty and says it is not paired. Keep the link private: anyone with it can use the dashboard.
* **On the TV:** Open the new **Debloat-TV** tile on your TV's home screen using your remote (see [The TV app](apps/tv-app.md)).

> [!TIP]
> **Static IP recommendation:** Reserving a fixed DHCP IP address for the TV in your home router settings ensures the dashboard address never changes.

> [!NOTE]
> **Private & local by default:** The server runs directly on the TV and talks only to your local network. No analytics or telemetry leave your home. The TV reaches the internet only when checking for new Debloat-TV releases.

## Configuration options

Debloat-TV can be configured either directly on the TV screen with the remote or headlessly via `config.json` and command-line flags:

=== "On-screen TV setup (Recommended)"

    When Debloat-TV is installed, opening the app on the TV for the first time starts an interactive setup wizard designed for the remote.

    ![Network access selection in the Debloat-TV TV app setup wizard](screenshots/tv-app-setup-network.png)

    *Choosing whether the web dashboard is open to devices on the home network or TV-local only.*

    The wizard guides you through three key choices:

    * **Web dashboard access**: Choose between opening the web dashboard to phones and computers on your home network, or keeping it private to this TV only (`127.0.0.1`).
    * **Home Assistant integration**: Connect your TV to Home Assistant via MQTT. The TV displays a QR code to scan with your phone, allowing you to enter your MQTT broker credentials easily from your mobile browser without typing on the TV remote.
    * **Active Standby (Always-on)**: On TVs that support Always Ready / Active Standby (such as the LG C2 or G2), choose whether Debloat-TV and Home Assistant remain connected with the screen off so the TV can be controlled and turned back on over the network.

    Any choice made during setup can be changed at any time from the TV app's **Settings** tab or the web dashboard. For a full walkthrough with screenshots, see [The TV app setup wizard](apps/tv-app.md#first-run-setup-wizard).

=== "Configuration file & flags (Headless)"

    For headless installs, multi-TV households, or users who prefer configuring files directly, Debloat-TV reads its settings from `/var/lib/tvweb/config.json` on the TV.

    To pre-configure a TV before installation, create a `server/config.json` file (or `server/config.<tv-ip>.json` if deploying to multiple TVs) in your cloned repository before running `./deploy.sh`. Over SSH, the installer automatically seeds the TV with that configuration on first deploy.

    #### Core settings

    These are the most common properties you can set in `config.json`:

    | Property | Default | Description |
    | :--- | :--- | :--- |
    | `port` | `8080` | Port for the web dashboard and REST API. Also set under Server → Advanced → Dashboard port; the port after it (`port + 1`) and the one after that (`port + 2`) serve the phone handoff and the icons. |
    | `host` | `"::"` | Bind address. `"::"` listens dual-stack (IPv4 and IPv6), `"0.0.0.0"` listens on all IPv4 interfaces, and `"127.0.0.1"` keeps the dashboard private to the TV only. |
    | `token` | made on first start | Access token. Every web dashboard visit and API request requires `?k=<token>`. With none set, the server makes one on first start and writes it here; `deploy.sh --show-token` prints the link with it. Phones and computers paired from the TV app have [tokens of their own](SECURITY.md#paired-devices). Write it in quotes. |
    | `allowNoToken` | `false` | `true` keeps a dashboard with no token, open to anyone on the network. |
    | `allowControl` | `true` | When `false`, disables remote TV controls (volume, inputs, screen on/off, app launch, toast). |
    | `allowPower` | `true` | When `false`, hides and refuses power off, power on, and reboot actions. |
    | `mqtt.enabled` | `false` | Enables the Home Assistant MQTT bridge. |
    | `mqtt.host` | `""` | IP address or hostname of your MQTT broker (e.g., `"192.168.1.5"`). |
    | `mqtt.port` | `1883` / `8883` | Broker port. Defaults to `1883` (plain) or `8883` when `mqtt.tls` is `true`. |
    | `mqtt.tls` | `false` | Encrypts the broker connection with TLS. |
    | `mqtt.username` | `""` | MQTT username (use a dedicated user restricted to the TV's topics). |
    | `mqtt.password` | `""` | MQTT password. |
    | `mqtt.topicPrefix` | `"lgtv"` | Root segment for published state topics and commands. |
    | `mqtt.discoveryPrefix` | `"homeassistant"` | Home Assistant MQTT discovery prefix. |

    An example `config.json` with Home Assistant enabled:

    ```json
    {
      "port": 8080,
      "token": "my-secret-token",
      "mqtt": {
        "enabled": true,
        "host": "192.168.1.50",
        "username": "lgtv",
        "password": "broker-password"
      }
    }
    ```

    #### Advanced and hardware settings

    Advanced settings can be adjusted in `config.json` or through the dashboard's Server and Tools tabs:

    | Property | Default | Description |
    | :--- | :--- | :--- |
    | `panel` | Auto | Overrides panel detection with `"oled"` or `"lcd"` if automatic detection does not detect your panel correctly. |
    | `logging.level` | `"info"` | Server logging verbosity: `"quiet"` (warnings/errors only), `"info"` (standard), or `"debug"` (verbose diagnostics). |
    | `ntp.server` | `""` | Hostname of an NTP server (e.g., `"pool.ntp.org"`) to synchronize the TV's clock on boot and hourly. |
    | `syslog.server` | `""` | Remote syslog server address to forward TV and Debloat-TV logs over RFC 5424 UDP (port `514`). |
    | `allowTileHiding` | `false` | Experimental: allows hiding built-in LG system tiles and apps on the home screen. |
    | `allowExperimentalScreensavers` | `false` | Experimental: allows custom QML screensavers on webOS 12 and newer, which are untried there. Named `allowOnWebos10` before 0.105; that name is still read, and renamed when the server starts. |
    | `screensaverPowerOffMinutes` | unset (off) | Puts the TV in standby once a screen saver has been on this many minutes (1 to 1440). Also set from the Screensaver tab as **Power off after**, which offers 15 minutes to 4 hours and keeps any other number set here. |
    | `muteDim` | `false` | Lowers the panel brightness while the sound is muted. Also set from the Remote tab as **Dim the picture while muted**. |
    | `idlePowerOff` | unset (off) | Puts the TV in standby once its remote has not been used for `minutes` (1 to 1440), with a warning a minute before. `volumeCounts` (default `true`) counts the volume and mute buttons as use; `skipGame` (default `true`) keeps the TV on while the picture is in Game mode. Also set from the System tab as **Power off when the remote isn't used**. |
    | `allowNetworkDebugger` | `false` | Exposes the webOS app inspector on port `9998` over the local network for developers using `ares-inspect`. |
    | `iconServer` | `false` | Serves installed apps' icons, read-only and without a token, at `http://<tv-ip>:8082/icons/<appId>.png` (the dashboard's port plus two), for launchers on other devices. Home Assistant's Launch App select then lists each icon's address in `app_icons`. Also switched from the HA & MQTT tab. |
    | `update.check` | `false` | When `true`, automatically queries GitHub once daily for new Debloat-TV releases. |

    #### Command-line flags

    **Installer flags (`./deploy.sh <tv-ip> [flags]`)**:

    * `--app`: Ensure the Debloat-TV app tile is installed on the TV home screen.
    * `--no-app`: Omit installing the TV app tile (runs the background server only).
    * `--telnet`: Install over telnet instead of SSH. Telnet is not encrypted, so a `config.json` on the computer is not sent and the access token is not shown.
    * `--show-token`: Show the link with the access token. Without it, no install prints the token.
    * `--no-persist`: Run the server only until the next TV reboot (skips the boot persistence hook).

    **Server flags (`node tvweb.js [flags]`)**:

    Used when running the server directly in testing or custom scripts:

    * `--port <port>`: Overrides the configured listening port.
    * `--host <host>`: Overrides the configured bind address.
    * `--config <path>`: Loads a specific configuration file instead of `/var/lib/tvweb/config.json`.
    * `--no-mqtt`: Disables the MQTT bridge regardless of the configuration file.
    * `--no-control`: Disables remote control actions.
    * `--log-level <quiet|info|debug>` (or `-q` / `-d`): Sets logging verbosity.
    * `--emulate-setup`: Simulates the first-run setup wizard in non-destructive test mode without altering TV settings or restarting.

## Troubleshooting

* **`ssh: connect to host <tv-ip> port 22: Connection timed out`.** SSH is off on the TV, or a firewall between your computer's network and the TV's drops the connection. Switch on **SSH** in the Homebrew Channel's settings and restart the TV: the setting is read at boot. Where the TV is on another VLAN, allow the computer to reach it on TCP 22 and 8080.
* **"Couldn't log in over SSH" during install.** The lines above it are SSH's own. The installer can't type a password, so add your computer's key first: see [moving from telnet to SSH](SECURITY.md#moving-from-telnet-to-ssh). `./deploy.sh <tv-ip> --telnet` connects over telnet instead, while telnet is still on.
* **"The key it answered with is not the one this computer knows".** Expected after the TV was reset or rooted again: run `ssh-keygen -R <tv-ip>`, then install again. Otherwise check that the address is still the TV's.
* **The browser says `SSL_ERROR_RX_RECORD_TOO_LONG` or "secure connection failed".** It tried HTTPS, which the dashboard does not serve. Type `http://<tv-ip>:8080/` in full, and where the browser's HTTPS-only mode keeps upgrading it, add an exception for the TV's address.
* **The dashboard says "This device is not paired with the TV".** On the TV, open the Debloat-TV app, then **Settings**, choose **Pair a phone** and scan the code. For a computer, run `./deploy.sh <tv-ip> --show-token` for the link with `?k=<token>`; on the TV, `grep token /var/lib/tvweb/config.json` shows it.
* **"Couldn't reach the TV" on a Mac, though the TV is on.** macOS lets an app reach devices on your home network only once you have allowed it. Switch on your terminal app under System Settings → Privacy & Security → Local Network, then run the installer again.
* **Nothing on port 8080 after editing `config.json`.** A file that is not valid JSON, such as one with a comma after the last entry, is left as it is and the dashboard answers only on the TV itself, where the Debloat-TV app still opens. `/var/lib/tvweb/tvweb.log` says where the mistake is. Correct it, then run `/var/lib/tvweb/tvwebctl restart`.
* **Nothing on port 8080.** On the TV, `/var/lib/tvweb/tvwebctl status` says whether the server is running and `/var/lib/tvweb/tvweb.log` says why it is not.
* **Panel hours and OLED Care missing on an OLED TV**, or showing on an LCD one. Panel detection went the wrong way: set `"panel": "oled"` or `"panel": "lcd"` in `server/config.json` before a first deploy, or in `/var/lib/tvweb/config.json` on a TV that already has one.
