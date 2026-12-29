<p align="center"><img src="docs/logo/debloat-tv-512.png" width="128" alt="Debloat-TV logo: a TV screen with a spark"></p>

<h1 align="center">Debloat-TV</h1>

<p align="center"><b>Debloat your LG TV.</b> Ads, telemetry and clutter out; control back in your hands.</p>

<p align="center">
  <a href="#english">English</a> · <a href="#português">Português</a>
</p>

---

## English

Debloat-TV runs on a **rooted LG webOS TV** and gives it a local control panel
in the browser of any phone or computer on your network. Nothing goes through
LG's cloud.

### What it does

- **Debloat:** uninstall or hide LG's preinstalled apps, and install others
  from the Homebrew Channel catalog.
- **Ads and telemetry:** block LG's ad and tracking servers, withdraw from the
  viewing-data agreements, and see what the TV is set to collect.
- **A cleaner Home screen:** an optional replacement Home app with your own
  wallpapers, clock, weather and rows.
- **Remote and control:** a remote in the browser, remappable buttons
  (Netflix, Prime Video, colour keys), picture and sound settings.
- **Screen savers:** a set of OLED-friendly screen savers in place of LG's.
- **Live dashboard:** CPU, memory, temperature, network and, on OLED panels,
  panel wear and burn-in protections.
- **Home Assistant:** an MQTT bridge that brings the TV in as one device with
  its controls, sensors and remote buttons.

### Security first

This project started from a security review, and these are on by design:

- the dashboard always needs an access token, which the TV makes itself;
- every dashboard request is checked against DNS rebinding;
- installing apps, updates, backups and other sensitive switches need the
  access token from the network;
- the Home Assistant token and MQTT password are never sent to a new address
  without being typed again;
- Home Assistant/MQTT can only use an allowlist of commands;
- updates come only from this repository, and only releases signed with its
  key.

Never expose port 8080 to the internet. See [Security](docs/SECURITY.md) and
[Updates](docs/FORK-UPDATES.md).

### Getting started

1. On a rooted TV, install
   [Debloat-TV Channel](https://github.com/Edocsil90/Debloat-TV-Channel)
   (or the upstream Homebrew Channel), with SSH on and telnet off, and your
   computer's SSH key on the TV
   ([moving from telnet to SSH](docs/SECURITY.md#moving-from-telnet-to-ssh)).
2. On a computer that can reach the TV over the network (on Windows, in
   Git Bash):

    ```sh
    git clone https://github.com/Edocsil90/Debloat-TV.git
    cd Debloat-TV/server
    ./deploy.sh <tv-ip>
    ```

3. On a phone, scan the code under **Settings → Pair a phone** in the TV app. On
   a computer, run `./deploy.sh <tv-ip> --show-token` and open the link it
   prints, with `http://`: the dashboard has no HTTPS. The browser keeps the
   token after the first visit, so later visits need only
   `http://<tv-ip>:8080/`. Keep the link private.

The [installation guide](docs/install.md) has the details. The
[documentation](docs/index.md) covers each tab, Home Assistant and what the
server changes on the TV.

> [!WARNING]
> **Status: early.** Debloat-TV has been tried on an LG G2 (OLED65G26LA,
> webOS 9.2.1); the Home Assistant bridge not yet. Rooting a TV voids support
> from LG and is at your own risk.

---

## Português

O Debloat-TV corre numa **TV LG webOS com root** e dá-lhe um painel de
controlo local, aberto no browser de qualquer telemóvel ou computador da tua
rede, sem passar pela cloud da LG.

- **Debloat:** desinstalar ou esconder as apps da LG e instalar outras do
  catálogo do Homebrew Channel.
- **Anúncios e telemetria:** bloquear os servidores de publicidade e
  rastreamento da LG e retirar os consentimentos de recolha de dados.
- **Ecrã inicial mais limpo**, com os teus wallpapers, relógio e meteorologia.
- **Comando no browser**, botões remapeáveis, imagem e som.
- **Proteções de ecrã** pensadas para OLED.
- **Painel ao vivo:** CPU, memória, temperatura, rede e desgaste do painel OLED.
- **Home Assistant** por MQTT.

Para instalar:

1. Numa TV com root, instala o
   [Debloat-TV Channel](https://github.com/Edocsil90/Debloat-TV-Channel),
   com o SSH ligado, o telnet desligado e a chave SSH do teu computador na TV.
2. No computador (no Windows, no Git Bash), corre os comandos de
   [Getting started](#getting-started): `git clone`, depois
   `./deploy.sh <ip-da-tv>`.
3. No telemóvel, lê o código em **Definições → Emparelhar um telemóvel**, na
   app da TV. No computador, corre `./deploy.sh <ip-da-tv> --show-token` e abre
   o link que ele mostra, com `http://` (o painel não tem HTTPS). O browser
   guarda o token na primeira visita; não partilhes o link.

Nunca abras a porta 8080 para a internet.

> [!WARNING]
> **Estado: inicial.** Testado numa LG G2 (OLED65G26LA, webOS 9.2.1); a
> ligação ao Home Assistant ainda não. Fazer root à TV é por tua conta e risco.

---

## Credits and licence

Debloat-TV is built on [Glasshouse](https://github.com/rorygallagher2024/glasshouse)
by Rory Gallagher, used under the MIT licence. Debloat-TV adds its own security
hardening, signed updates, branding and documentation.

Released under the [MIT licence](LICENSE).
