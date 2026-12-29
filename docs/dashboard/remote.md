# Remote

The **Remote** tab, `/?tab=remote`, sets what the remote's buttons do. It has two parts:

* **Quick Access:** what holding a number key opens.
* **Remote keys:** what the other buttons do, such as the streaming buttons, the color keys and the channel keys.

The tab is left out on a TV that has neither.

## Quick Access

![Quick Access, number keys 1 to 9, each with what it opens](../screenshots/apps-quick-access.png)

Holding a number key from 1 to 9 opens what it is set to: an app, an HDMI input or Live TV. Holding 0 shows the list on the TV. The keys are laid out like the remote's number pad; choose one to see its choices. A change applies straight away, and the TV's own Quick Access list shows it too.

* **As LG has it** puts the key back as it was before Debloat-TV changed it.
* **None** makes the key open nothing, including one LG set itself, such as its help on 9.
* **App not installed** shows for a key LG set for an app that is not on the TV, as it does for some regions' channel apps.
* A key set to a live TV channel on the TV shows the channel. It can be changed here, but not set to another channel.

## Remote keys

![Remote keys as tiles in streaming buttons, voice assistant buttons, color keys and other keys, each showing what the key does, with buttons on remotes sold elsewhere folded at the end](../screenshots/apps-remote-keys.png)

Each button is a tile showing what it does now, grouped as **Streaming buttons**, **Voice assistant buttons**, **Channel keys**, **Color keys** and **Other keys**. Choose a tile to see its choices beneath the row. A change applies straight away, on every screen, and lasts across restarts.

Home, Back, volume, mute and power cannot be changed.

### What a key can do {#available-actions}

| Choice | What it does |
| :----- | :----------- |
| **As LG has it** | What the button does on a TV without Debloat-TV. |
| **Nothing** | The button does nothing. |
| **An app, an HDMI input or Live TV** | Opens it. |
| **Debloat-TV** | Opens one of Debloat-TV's own: Debloat-TV Home or its [Internet TV guide](internet-tv.md#electronic-programme-guide-epg), [Debloat-TV Bar](launchers.md#debloat-tv-bar), the [Home Assistant control bar](../HOME-ASSISTANT.md#home-assistant-control-bar), the [input bar](inputs.md#debloat-tv-input-bar) or the dashboard. |
| **Home** | Opens Debloat-TV Home where it has taken LG's Home's place, and LG's Home otherwise. |
| **Screen off** | Turns the picture off while the sound plays on. Any button turns it back on. |
| **LG signal info (VRR, HDMI)** | Opens LG's hidden signal info overlay, which LG shows when Green is pressed 7 times: the HDMI signal and VRR details. Another press moves it to the next corner. It shows only while an HDMI input is in front. Offered on webOS 4 to 10, where Debloat-TV's key filter runs, and not on webOS 11. The Control tab has the same as buttons. |
| **Brightness up** / **Brightness down** | Steps the panel brightness, and shows a level bar. See [Brightness keys](#brightness-keys). |
| **Sound output** | Moves the sound to the next of the outputs you choose, and names it on the TV. See [Sound output key](#sound-output-key). |
| **Power off** | Puts the TV in standby when the button is let go. On a Magic Remote's radio buttons, this turns one TV off without the infrared reaching another beside it. |
| **Ambient light** | Turns [PicCap](../piccap.md)'s capture on or off. Offered where PicCap is installed. |
| **Buttons** | Acts as **OK**, or sends **Play**, **Pause**, **Stop**, **Rewind**, **Fast forward**, **Volume up**, **Volume down** or **Mute**. Volume repeats while held, and works a soundbar on HDMI ARC. |
| **Home Assistant** | Does nothing on the TV, and leaves the button to your [Home Assistant automations](../HOME-ASSISTANT-REMOTE-BUTTONS.md). |
| **Input switcher** | Opens LG's quick input picker, where the TV has one (such as a C5 on webOS 11). |

Home Assistant hears the streaming buttons, the color keys, the microphone and Google Assistant as [remote button events](../HOME-ASSISTANT-REMOTE-BUTTONS.md) whatever they are set to, while MQTT is on.

On webOS 11 fewer choices are offered: see [webOS 11](#webos-11).

### Which buttons are listed

The tab lists the buttons the TV's software knows, which can be more than your remote has: a Magic Remote has no color or Guide keys, and a standard remote has no streaming buttons. Setting a button your remote lacks does nothing and does no harm.

* **Display only buttons for your remote** (on by default) hides the buttons none of your remotes have. It shows where every remote paired with the TV, or used in the last 30 days, is one Debloat-TV knows fully ([Remotes](../development/remotes.md)). Off, those buttons come back under **Buttons on other remotes**. A button you have changed always shows.
* **Buttons on remotes sold elsewhere** holds buttons only sold on remotes in other countries, such as Hulu in the US or BBC iPlayer in the UK.
* A button goes by the name printed on your remote: with an MR25GA, the microphone key is listed as **AI**.
* Where none of your remotes has number keys, **Quick Access** starts closed.

### Brightness keys

**Brightness up** and **Brightness down** change the OLED Light (or Backlight on an LCD) for the current picture mode and input, by the **Brightness step**: 10 out of 100 unless changed, from 5 to 25. Holding the button repeats. Set one button to each.

Each press shows the level in Debloat-TV's own bar. **Level bar style** chooses its look: vertical at the right edge like the TV's volume bar, horizontal low on the screen, or **No bar**. Both settings are under **Brightness key settings**, at the bottom of the tab, once a button is set to Brightness.

On Debloat-TV Home, a channel key set to Brightness steps the [Home Assistant tile](home.md) in focus instead, where that tile can step.

### Sound output key

Tick the outputs to use under **Sound output key settings**, below the buttons, once a button is set to **Sound output**. Each press moves to the next one ticked, in the order shown. The TV can take a few seconds to move the sound. Press again meanwhile to go further along.

With a [Preferred sound output](audio.md) set, the output you choose with the button stays until the TV changes it or is switched off.

### Sound system volume

With a receiver or soundbar on HDMI ARC or eARC, the TV's own volume bar can keep showing the level the sound system first reported. **Show the sound system's volume**, at the bottom of the tab, shows its real level in the TV's volume bar instead, as it changes, whichever remote changes it. It takes effect only while the TV's sound goes out over ARC, and only where the sound system reports its volume to the TV. Between its reports, the TV's own volume buttons move the level by the sound system's step, which Debloat-TV learns, such as half a level on a Denon receiver. Not on webOS 11.

### Volume display

**Volume display**, below the sound system setting, changes how the TV's volume looks when you turn it up or down: **LG's own** bar, a **Dial** at the right edge, or a **Slim bar** low on the screen, in the same grey as Debloat-TV's brightness bar. LG's mute icon stays as it is. With a sound system's volume shown, it uses the same look. **Dimmer in HDR** draws the dial or slim bar darker while HDR video plays, where white is much brighter; it is on unless you switch it off. Shown only on TVs where it can take the place of LG's volume bar, which the TV is checked for; not on webOS 4 or 11.

### Dim the picture while muted

**Dim the picture while muted**, below Volume display and off by default, darkens the screen when the sound is muted, so commercials take less attention, and brings the brightness back with the sound. It lowers the TV's own panel brightness to 1, so everything on screen dims, LG's menus included, and the dashboards and Home Assistant show the lowered value meanwhile. Set the brightness while it is dimmed and yours is kept. In the TV app it is on the Picture tab.

### Channel keys

**Channel up** and **Channel down** can be changed on webOS 4 to 10, and on some webOS 11 TVs. While set, the key no longer changes the channel anywhere, Live TV included; **As LG has it** brings that back.

### Microphone and other buttons

* **Microphone:** set to anything else, it no longer starts voice control, for a press or a hold.
* **?**, **123** and **Home Hub** on MR25 remotes can be changed where the TV's software names them, as on webOS 10. Set, a button takes both its press and its hold.
* **Text**, **T.Opt**, **Live Zoom** and **AD**, on remotes sold with a TV tuner such as the MR18, can be changed on webOS 4 to 10. Text and T.Opt are teletext's: outside Live TV, LG only says "This function is not available" for them, so they are good buttons to give a job. The **123** button can be changed on webOS 4 too.

### Number keys

**1** to **9** and **0** can each be set like any other button, under **Number keys**. A number key set here no longer types its number, in Live TV or when entering a PIN, and holding it no longer opens what [Quick Access](#quick-access) sets for it. **As LG has it** brings both back. The group shows only where your remote has number keys.

### How it works

Debloat-TV puts its own filter first in the TV's key handling, so a button it has changed never reaches the app on screen: a color key set here no longer works teletext on Live TV, for example. The filter works from the moment the TV starts, before Debloat-TV itself. Setting every button back to **As LG has it**, or running `tvwebctl restore-keys` on the TV, takes the filter out. See [Remote keys through the compositor's filter chain](../IMPLEMENTATION.md#remote-keys-through-the-compositors-filter-chain).

> [!WARNING]
> **LG Input Hook:** if [LG Input Hook](https://repo.webosbrew.org/apps/org.webosbrew.inputhook/) is installed from the Homebrew Channel, it takes the streaming buttons first, and Debloat-TV cannot change them. Uninstall it and restart the TV.

## webOS 11

On webOS 11 (LG's webOS 26), LG keeps the button settings itself, and allows less:

* **Can be changed:** the streaming buttons, Apps, Guide, Home Hub (MR25 remotes), AI, Alexa and **?** (press and hold separately). On some TVs also **Input**, **Channel up** and **Channel down**. Search, Info, Home and 123 cannot.
* **Choices:** mostly opening an app or an input. **Screen off**, **Brightness**, **Sound output** and **Ambient light** are offered on Netflix, Prime Video, Home Hub and, where they can be changed, the channel keys. **Nothing** shows LG's "This function is not supported" notice. **OK**, the media buttons, **Power off** and **Home Assistant** are not offered.
* **Color keys** can open an app, an input or the input switcher while Debloat-TV runs. The key still reaches the app on screen too, so **Nothing** is not offered.
* **Guide**, **Input** and the **channel keys** need a small change to LG's key handling on the TVs Debloat-TV knows. Setting one restarts the TV's screen once, about 35 seconds, and again each time the TV starts.
* **AI:** changing it turns off LG's voice assistant until it is **As LG has it** again.
* **Alexa:** changing it stops Alexa opening. Some TVs refuse; the button is then no longer offered.

The details for each button and TV are in [webOS 11 remote keys in detail](../IMPLEMENTATION.md#webos-11-remote-keys-in-detail).
