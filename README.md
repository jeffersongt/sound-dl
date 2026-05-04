# SoundDL

A desktop app for DJs that downloads tracks from public sources and drops them straight into your Rekordbox library.

![macOS](https://img.shields.io/badge/macOS-Apple_Silicon-blue) ![License](https://img.shields.io/badge/license-MIT-lightgrey) ![Version](https://img.shields.io/badge/version-1.0.0-purple)

---

## What it does

1. **Import** a tracklist — paste a public Spotify URL, drop a CSV (Exportify, Chosic, TuneMyMusic, Soundiiz), or type tracks manually.
2. **Match** each track on YouTube and SoundCloud automatically. When the auto-pick isn't confident enough, you pick from a side-by-side list.
3. **Download** as MP3 320 with title / artist / album metadata embedded.
4. **Drop** into Rekordbox — either drag from Finder straight into your playlists, or organize the tracks into your existing folders inside SoundDL and export an XML Rekordbox imports.

The whole thing runs locally. No Spotify account, no DRM, no streaming, no subscription.

---

## Why use it instead of Rekordbox's built-in Spotify

Rekordbox added native Spotify integration in late 2025. It's fine for mixing at home with a stable wifi. For anything else it falls short:

| Spotify in Rekordbox | SoundDL |
|---|---|
| Streaming only — no offline | Local files |
| No persistent hot cues / loops | Cues survive in your library |
| Random "track unavailable" mid-set | You own the file forever |
| Spotify Premium required | No subscription |
| Stable internet at the gig | Works offline |

Use SoundDL when preparing a set you'll play in a club, on CDJs, or anywhere wifi might fail. Use Spotify-in-Rekordbox when mixing at home with internet.

---

## Install

1. Download the latest **`.dmg`** from the [Releases page](https://github.com/jeffersongt/sound-dl/releases/latest).
2. Open it, drag **SoundDL.app** into Applications.
3. First launch: macOS warns it's an unsigned developer build. **Right-click the app → Open → confirm.** After that it launches normally.

Currently macOS Apple Silicon only (M1 / M2 / M3 / M4). The app bundles `yt-dlp` and `ffmpeg` so there's nothing else to install.

---

## How to use it

### 1. Import a tracklist

Click **Import tracklist** in the top-right.

- **Spotify URL** — paste a public playlist link, hit Import. Private and collaborative playlists aren't supported (Spotify doesn't expose them publicly).
- **File** — drop a CSV exported from [Exportify](https://exportify.app), [Chosic](https://chosic.com), TuneMyMusic, or Soundiiz. Auto-detected.
- **Manual** — name the tracklist, then add rows by hand.

### 2. Download

Click **Download all** on a tracklist. You can also tick specific tracks and use **Download selected**.

For each track SoundDL searches YouTube + SoundCloud in parallel. SoundCloud is preferred when scores tie (better catalog for edits, unreleased, bootlegs). When the auto-pick is uncertain a **Match Review** modal opens — click **Use** next to the right candidate. If multiple tracks need review they queue up in the panel on the right.

### 3. Get the files into Rekordbox

Two paths.

**Easy (Finder drag) — recommended for most cases**

When downloads are done, click **Reveal in Finder** in the tracklist header. Finder opens on your tracks. Select them, drag onto a Rekordbox playlist (`Collection → Playlists → psytrance`, etc.). Rekordbox analyzes BPM/key on first play. One drag, done.

**Tree-based (XML round-trip) — for bulk organization**

Open the **Rekordbox export** view. SoundDL reads your real Rekordbox library directly (folders, playlists, existing tracks). Drag your downloaded tracks from the left panel onto the playlists you want — multi-select supported.

When ready, click **Export to Rekordbox**. This writes an XML to `~/Library/Pioneer/rekordbox/rekordbox.xml`. Then in Rekordbox:

1. **Preferences → View → Layout** → tick `rekordbox xml`. A new section appears in the sidebar.
2. **Preferences → Advanced → Database → Imported Library** → set to the XML path SoundDL just wrote.
3. **Quit and relaunch Rekordbox.** It only reads the XML at launch.
4. The `rekordbox xml` sidebar now shows your tree. **It's read-only and separate from Collection.** To use the new tracks in your sets, drag them from `rekordbox xml → playlist` to `Collection → playlist`.

Your existing Collection (real master.db) is never touched — Pioneer's design treats it as private. Everything we write goes into the read-only sidebar until you drag tracks across yourself.

---

## Settings

- **Downloads** — where files land (defaults to `~/Music/SoundDL/`), how many tracks run in parallel (1-5)
- **Rekordbox** — XML export path
- **About** — theme (Dark / Light / System), reset, app version

---

## Troubleshooting

**The app won't open — "developer cannot be verified"**
First launch only. Right-click SoundDL.app → Open → confirm in the dialog.

**Downloads don't start / "sidecar not found"**
The `.dmg` includes everything needed. If you got the message, redownload from the Releases page; the bundle was likely incomplete.

**Spotify URL import fails**
Spotify occasionally changes their public playlist HTML. Use the File tab with an Exportify CSV in the meantime.

**SoundCloud doesn't show up in match review**
Sources are hardcoded to YouTube + SoundCloud since v1.0 — both should always search. If only YouTube candidates appear, the track genuinely doesn't have a SoundCloud match.

**Rekordbox doesn't see exported tracks**
Three checks:
1. `Preferences → View → Layout → rekordbox xml` is checked
2. `Preferences → Advanced → Database → Imported Library` points to the right XML
3. **You quit and relaunched Rekordbox** — it caches the XML at launch

**Tracks I dragged into psytrance aren't in my Collection**
They're under `rekordbox xml → psytrance` (read-only). Drag them from there to `Collection → psytrance` to actually add them. Rekordbox analyzes BPM/key on first play.

**The dock icon is a sharp square**
macOS icon cache. In Terminal: `killall Dock`. If it persists: `sudo rm -rf /Library/Caches/com.apple.iconservices.store && killall Dock Finder`.

---

## What's not in v1.0

Roadmap items, in rough priority order:

- Bandcamp + Mixcloud sources
- Pause/resume on the download queue
- Auto-update mechanism (currently you redownload the `.dmg` for new versions)
- Apple Silicon code signing + notarization (no more "unidentified developer" warning)
- Intel Mac and Windows builds
- Cue point preservation across the XML round-trip

---

## Legal note

SoundDL is for **personal use** — backing up tracks you have access to and preparing DJ sets from playlists you've curated. **Don't redistribute downloaded files.** Respect artists, labels, and platform terms of service.

The app does not host any media. Downloads go through `yt-dlp` and `ffmpeg`, both of which are open-source tools you can review.

---

## License

[MIT](LICENSE)
