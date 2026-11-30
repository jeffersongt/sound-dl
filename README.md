<div align="center">

<img src="landing/public/og.png" alt="SoundDL — DJ tracklist downloader for Rekordbox" width="100%" />

<br />

**Turn any tracklist into a ready-to-mix Rekordbox library.**
<br />
A macOS desktop app for DJs that finds your tracks on YouTube & SoundCloud,
downloads them as tagged MP3 320, and drops them straight into Rekordbox.

<br />

![Version](https://img.shields.io/badge/version-1.0.0-C084FC?style=for-the-badge&labelColor=0A0A0B)
[![macOS](https://img.shields.io/badge/macOS-Apple_Silicon-C084FC?style=for-the-badge&logo=apple&logoColor=white&labelColor=0A0A0B)](#-install)
[![License](https://img.shields.io/badge/license-MIT-C084FC?style=for-the-badge&labelColor=0A0A0B)](LICENSE)

[![Tauri](https://img.shields.io/badge/Tauri_2-24C8DB?style=flat-square&logo=tauri&logoColor=white)](https://tauri.app)
[![Rust](https://img.shields.io/badge/Rust-000000?style=flat-square&logo=rust&logoColor=white)](https://www.rust-lang.org)
[![React](https://img.shields.io/badge/React_19-20232A?style=flat-square&logo=react&logoColor=61DAFB)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind](https://img.shields.io/badge/Tailwind-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)

<br />

[**📦 Install**](#-install) &nbsp;·&nbsp;
[**📖 How to use**](#-how-to-use-it) &nbsp;·&nbsp;
[**🛠 Troubleshooting**](#-troubleshooting) &nbsp;·&nbsp;
[**🗺 Roadmap**](#-roadmap)

<br />

<!-- 📸 Drop a screenshot or GIF of the app here — it's the #1 thing that makes a repo shine:
<img src="assets/screenshot.png" alt="SoundDL screenshot" width="860" />
-->

</div>

<br />

## ✨ What it does

```mermaid
flowchart LR
    A["📋 Import<br/><sub>Spotify URL · CSV · manual</sub>"] --> B["🔎 Match<br/><sub>YouTube + SoundCloud</sub>"]
    B --> C["⬇️ Download<br/><sub>MP3 320 + metadata</sub>"]
    C --> D["🎛 Rekordbox<br/><sub>Finder drag · XML export</sub>"]

    style A fill:#1a1a1d,stroke:#C084FC,color:#fff
    style B fill:#1a1a1d,stroke:#C084FC,color:#fff
    style C fill:#1a1a1d,stroke:#C084FC,color:#fff
    style D fill:#C084FC,stroke:#C084FC,color:#0A0A0B
```

| | |
|---|---|
| 📋 **Import anything** | Paste a public Spotify playlist URL, drop a CSV (Exportify, Chosic, TuneMyMusic, Soundiiz — auto-detected), or type tracks by hand. |
| 🔎 **Smart matching** | Searches YouTube and SoundCloud in parallel. SoundCloud wins ties — better for edits, bootlegs and unreleased. Unsure picks go to a side-by-side **Match Review**. |
| 🎧 **DJ-grade files** | MP3 320 kbps with title / artist / album tags embedded. Up to 5 parallel downloads. |
| 🎛 **Rekordbox-native** | Drag from Finder into your playlists, or organize tracks inside your real Rekordbox folder tree and export an XML. |
| 🔒 **100% local** | No Spotify account, no DRM, no streaming, no subscription. `yt-dlp` and `ffmpeg` are bundled. |

<br />

## 🆚 Why not Rekordbox's built-in Spotify?

Rekordbox added native Spotify streaming in late 2025. Great at home with solid wifi — not so much at a gig.

| | Spotify in Rekordbox | **SoundDL** |
|---|:---:|:---:|
| Offline playback | ❌ Streaming only | ✅ Local files |
| Persistent hot cues & loops | ❌ | ✅ Saved in your library |
| "Track unavailable" mid-set | ⚠️ Can happen | ✅ You own the file |
| Subscription | 💸 Premium required | ✅ Free |
| Needs internet at the venue | ❌ Yes | ✅ No |
| CDJ / USB export | ❌ | ✅ |

> [!TIP]
> Use **SoundDL** to prep sets for clubs, CDJs, or anywhere wifi might fail. Use **Spotify-in-Rekordbox** for casual mixing at home.

<br />

## 📦 Install

There's no prebuilt `.dmg` yet — build it from source in a few commands (see [**Build from source**](#-build-from-source)), then:

1. Open the generated `.dmg` and drag **SoundDL.app** into **Applications**.
2. First launch: **right-click the app → Open → confirm**. After that it opens normally.

> [!NOTE]
> Currently **macOS Apple Silicon only** (M1 → M4). The build isn't signed yet, which is why macOS shows the "unidentified developer" warning on first launch.

<br />

## 🚀 How to use it

### 1 · Import a tracklist

Click **Import tracklist** (top-right) and choose a source:

- **Spotify URL** — paste a public playlist link. *Private and collaborative playlists aren't supported (Spotify doesn't expose them).*
- **File** — drop a CSV from [Exportify](https://exportify.app), [Chosic](https://chosic.com), TuneMyMusic or Soundiiz.
- **Manual** — name the tracklist, then add rows by hand.

### 2 · Download

Hit **Download all**, or tick specific tracks and use **Download selected**.
When the auto-pick isn't confident, a **Match Review** modal opens — click **Use** next to the right candidate. Multiple reviews queue up in the right-hand panel.

### 3 · Get the files into Rekordbox

<table>
<tr>
<th width="50%">🖱 Finder drag — <i>recommended</i></th>
<th width="50%">🌳 XML round-trip — <i>bulk organization</i></th>
</tr>
<tr>
<td valign="top">

Click **Reveal in Finder** in the tracklist header, select your tracks, and drag them onto a Rekordbox playlist.

Rekordbox analyzes BPM / key on first play.
**One drag, done.**

</td>
<td valign="top">

Open the **Rekordbox export** view. SoundDL reads your real library (folders, playlists, tracks) — drag downloaded tracks onto the playlists you want, then click **Export to Rekordbox**.

The XML is written to
`~/Library/Pioneer/rekordbox/rekordbox.xml`.

</td>
</tr>
</table>

<details>
<summary><b>⚙️ One-time Rekordbox setup for the XML route</b></summary>
<br />

1. **Preferences → View → Layout** → tick `rekordbox xml`. A new section appears in the sidebar.
2. **Preferences → Advanced → Database → Imported Library** → set it to the XML path SoundDL wrote.
3. **Quit and relaunch Rekordbox** — it only reads the XML at launch.
4. The `rekordbox xml` sidebar now shows your tree. It's **read-only and separate from Collection**: drag tracks from `rekordbox xml → playlist` to `Collection → playlist` to use them in your sets.

> [!IMPORTANT]
> Your real Collection (`master.db`) is **never touched**. Everything SoundDL writes lands in the read-only sidebar until you drag tracks across yourself.

</details>

<br />

## ⚙️ Settings

| Section | Options |
|---|---|
| **Downloads** | Output folder (default `~/Music/SoundDL/`), parallel downloads (1–5) |
| **Rekordbox** | XML export path |
| **About** | Theme (Dark / Light / System), reset, app version |

<br />

## 🛠 Troubleshooting

<details>
<summary><b>The app won't open — "developer cannot be verified"</b></summary>
<br />
First launch only. Right-click <code>SoundDL.app</code> → <b>Open</b> → confirm.
</details>

<details>
<summary><b>Downloads don't start / "sidecar not found"</b></summary>
<br />
The <code>yt-dlp</code> and <code>ffmpeg</code> sidecars are missing. Run <code>pnpm fetch:binaries</code> before building.
</details>

<details>
<summary><b>Spotify URL import fails</b></summary>
<br />
Spotify occasionally changes its public playlist HTML. In the meantime, use the <b>File</b> tab with an Exportify CSV.
</details>

<details>
<summary><b>SoundCloud doesn't show up in Match Review</b></summary>
<br />
Both sources always search since v1.0. If only YouTube candidates appear, the track genuinely has no SoundCloud match.
</details>

<details>
<summary><b>Rekordbox doesn't see exported tracks</b></summary>
<br />

1. `Preferences → View → Layout → rekordbox xml` is checked
2. `Preferences → Advanced → Database → Imported Library` points to the right XML
3. **You quit and relaunched Rekordbox** — it caches the XML at launch

</details>

<details>
<summary><b>Tracks I exported aren't in my Collection</b></summary>
<br />
They're under <code>rekordbox xml → your playlist</code> (read-only). Drag them to <code>Collection → your playlist</code> to actually add them.
</details>

<details>
<summary><b>The dock icon is a sharp square</b></summary>
<br />

macOS icon cache. In Terminal:

```bash
killall Dock
# still there?
sudo rm -rf /Library/Caches/com.apple.iconservices.store && killall Dock Finder
```

</details>

<br />

## 🧑‍💻 Build from source

**Requirements:** [Node.js](https://nodejs.org) + [pnpm](https://pnpm.io), [Rust](https://rustup.rs), and the [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/).

```bash
git clone https://github.com/jeffersongt/sound-dl.git
cd sound-dl
pnpm install
pnpm fetch:binaries   # downloads the yt-dlp & ffmpeg sidecars
pnpm tauri dev        # run in dev mode
pnpm tauri build      # produce the .app / .dmg
```

<details>
<summary><b>📁 Project structure</b></summary>
<br />

```
sound-dl/
├── src/            # React 19 + TypeScript UI (Zustand, Tailwind)
├── src-tauri/      # Rust backend, Tauri config, bundled sidecars
├── scripts/        # Binary fetching & icon generation
├── landing/        # Landing page (Vite + Tailwind, not deployed yet)
└── assets/logo/    # App icon sources
```

</details>

<br />

## 🗺 Roadmap

Roughly in priority order:

- [ ] Bandcamp + Mixcloud sources
- [ ] Pause / resume on the download queue
- [ ] Prebuilt `.dmg` on the Releases page + auto-update
- [ ] Code signing + notarization (bye bye "unidentified developer")
- [ ] Intel Mac and Windows builds
- [ ] Cue point preservation across the XML round-trip

Got an idea? [Open an issue](https://github.com/jeffersongt/sound-dl/issues) 💜

<br />

## ⚖️ Legal note

> [!WARNING]
> SoundDL is for **personal use** — backing up tracks you have access to and preparing DJ sets from playlists you've curated. **Don't redistribute downloaded files.** Respect artists, labels, and platform terms of service.

The app hosts no media. Downloads go through [`yt-dlp`](https://github.com/yt-dlp/yt-dlp) and [`ffmpeg`](https://ffmpeg.org), both open-source tools you can review.

<br />

---

<div align="center">

Released under the [MIT License](LICENSE).
<br />
Made with 💜 for DJs by [@jeffersongt](https://github.com/jeffersongt)

<sub>If SoundDL saved your set, drop a ⭐ — it helps a lot.</sub>

</div>
