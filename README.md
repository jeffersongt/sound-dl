# SoundDL

> Desktop app for DJs: import a tracklist, find each track on YouTube/SoundCloud, download as MP3 320, organize into your existing Rekordbox playlists, export. Local-first, no Spotify account, no DRM.

![macOS](https://img.shields.io/badge/macOS-supported-blue) ![Linux](https://img.shields.io/badge/Linux-supported-green) ![Windows](https://img.shields.io/badge/Windows-supported-blueviolet) ![License](https://img.shields.io/badge/license-MIT-lightgrey) ![Version](https://img.shields.io/badge/version-1.0.0-purple)

---

## Why this exists

Rekordbox added native Spotify integration in September 2025. It works for streaming at home — but for any serious DJ workflow it falls short:

| Spotify-in-Rekordbox | SoundDL |
|---|---|
| ❌ Streaming only — no offline | ✅ Local files (MP3 320 / source M4A) |
| ❌ No persistent hot cues / loops | ✅ Cues persist in your Rekordbox library |
| ❌ DRM — no recording, no stems | ✅ Real files: stems, recording, full editing |
| ❌ Random "track unavailable" mid-set | ✅ You own the file — never disappears |
| ❌ Spotify Premium required | ✅ No subscription |
| ❌ Stable internet at the gig | ✅ Works offline |

**Use SoundDL when** preparing a set for a club, on CDJs, or anywhere a missing wifi bar would ruin your night. **Use Spotify-in-Rekordbox when** mixing at home with internet and you don't care about cue persistence.

---

## What it does

1. **Import** a tracklist — Spotify URL (public scraping, no account), CSV from Exportify / Chosic / TuneMyMusic / Soundiiz, or manual entry.
2. **Match** each track on **YouTube AND SoundCloud** in parallel via `yt-dlp`. Confidence-scored. SoundCloud is prioritized (better for niche / unreleased / edits). Auto-pick when the top candidate is obviously right; ambiguous matches surface a side-by-side review modal.
3. **Download** as MP3 320 CBR with embedded title/artist/album metadata, or pass-through M4A/Opus from the source for zero re-encoding.
4. **Organize** by reading your **actual Rekordbox library** directly from the encrypted `master.db` — your real folders & playlists (psytrance, techno, etc.) appear in SoundDL. Drag downloads into them. Or skip the tree entirely and use **Reveal in Finder** to drag tracks straight from the file system into Rekordbox playlists.
5. **Export** a Rekordbox-compatible XML preserving the tree. Rekordbox imports it via Preferences → Advanced → Database → Imported Library, then you drag tracks into Collection.

The whole UI is a Tauri 2 desktop window — ~25 MB native bundle, dark + light themes, macOS / Windows / Linux.

---

## Install (release binaries)

Grab the latest `.dmg` (macOS) or installer from the [Releases page](https://github.com/jeffersongt/sound-dl/releases).

Open the `.dmg`, drag SoundDL.app to Applications, launch. macOS will warn it's an unsigned developer build the first time — right-click the app → **Open** → confirm.

The bundled `yt-dlp` and `ffmpeg` sidecars are included; no separate install required.

---

## Stack

- **Frontend** — React 19 + TypeScript + Vite + Tailwind v3 + Zustand + @tanstack/react-virtual
- **Backend** — Rust (Tauri 2, Tokio, reqwest, scraper, quick-xml, rusqlite + SQLCipher)
- **Sidecars** — `yt-dlp` and `ffmpeg` shipped via Tauri externalBin
- **Persistence** — `tauri-plugin-store` JSON (tracklists, settings)

---

## Dev setup

Prerequisites: Node 20+, `pnpm`, Rust toolchain (`rustup`).

```bash
git clone https://github.com/jeffersongt/sound-dl.git
cd sound-dl

pnpm install
pnpm fetch:binaries     # download yt-dlp + ffmpeg for your platform (~70 MB, one time)
pnpm tauri dev          # first build is ~3 min (compiles SQLCipher + OpenSSL); ~5 s incremental
```

For UI-only iteration without the Tauri shell:

```bash
pnpm dev    # Vite on http://localhost:1420 (backend commands no-op, persistence falls back to localStorage)
```

### Building distributables

```bash
pnpm tauri build
# macOS: src-tauri/target/release/bundle/dmg/SoundDL_1.0.0_aarch64.dmg
# Linux: src-tauri/target/release/bundle/{deb,rpm,AppImage}/
# Windows: src-tauri/target/release/bundle/{msi,nsis}/
```

### Regenerating icons

App icon source lives at `assets/logo/app-icon.png` (1024×1024 squircle).

```bash
pnpm build:icons   # regenerates 16 PNGs + .icns + .ico into src-tauri/icons/
```

`build.rs` watches `src-tauri/icons/`, so the next `pnpm tauri dev` rebuilds automatically.

---

## How match scoring works

For each track:

1. `yt-dlp ytsearch5:"{artist} {title} audio"` and `yt-dlp scsearch5:…` run in parallel via `tokio::join!`.
2. Each candidate is scored on:
   - title-token overlap (×0.45),
   - artist appearing in title or channel (+0.25),
   - duration delta within ±10s (×0.30),
   - "VEVO" / "- Topic" channel bonus (+0.10).
3. **SoundCloud bonus** of +0.10 — niche/unreleased/edits tend to live there; YouTube wins for old mainstream tracks naturally via metadata.
4. Auto-pick rules per strictness preset:
   - `strict`: top score ≥ 0.85 AND beats #2 by ≥ 0.20
   - `normal` (default): top ≥ 0.65 AND gap ≥ 0.10, OR top ≥ 0.95 (shortcut for "obvious 1.0 matches")
   - `loose`: top ≥ 0.50 AND gap ≥ 0.05, OR top ≥ 0.85
5. Otherwise the track lands in the manual review queue, candidates surface in a modal with thumbnails and confidence badges. Multiple needs-review tracks queue up via a banner in the queue panel.

Tweak in [`src-tauri/src/matcher.rs`](src-tauri/src/matcher.rs).

---

## Architecture notes

### Reading Rekordbox's library

Rekordbox keeps everything in `~/Library/Pioneer/rekordbox/master.db`, an SQLCipher-encrypted SQLite database. SoundDL opens it read-only with the well-known v6 password (used by `pyrekordbox` / `RekordCloud` / etc.) and queries `djmdPlaylist` (folder/playlist tree), `djmdContent` (tracks), `djmdSongPlaylist` (track-in-playlist relations) plus joins for artist/album/key.

This gives SoundDL the user's exact library structure with **zero export step** required. If the direct read ever fails (Pioneer rotates the key on a future Rekordbox version, db is locked), the user can fall back to a manual XML export from Rekordbox via the bare-tree CTA.

### Writing back

SoundDL never writes to `master.db` — Pioneer's design treats it as private. Instead, SoundDL writes a Rekordbox-compatible XML the user points Rekordbox at via `Preferences → Advanced → Database → Imported Library`. Rekordbox loads it into a separate read-only sidebar called `rekordbox xml` (must be enabled via `Preferences → View → Layout`). From there, the user drags tracks into Collection — that's the step where Rekordbox analyzes BPM/key on first play.

### Output format

Default is **MP3 320 CBR** (`libmp3lame`, ~17 MB / 7 min). The "Source" mode skips ffmpeg entirely and keeps the native YouTube/SC container (M4A/Opus) — fastest and zero re-encoding. WAV is intentionally not the default: wrapping a lossy YouTube source in a lossless container is bigger for zero quality gain.

---

## Project layout

```
sounddl/
├── src/                              # React frontend
│   ├── components/
│   │   ├── shell/                    # Topbar, Sidebar
│   │   ├── tracklist/                # TracklistView, TrackTable, EmptyState
│   │   ├── downloads/                # DownloadQueue (queue + logs view)
│   │   ├── import/                   # ImportModal — 3 tabs (Spotify URL, File, Manual)
│   │   ├── match-review/             # MatchReviewModal (FIFO queue with X/N counter)
│   │   ├── export/                   # ExportView, RekordboxTree, TrackPicker, ExportPathModal, RekordboxPrefsHelper
│   │   ├── settings/                 # SettingsView (Downloads/Rekordbox/Sources/About)
│   │   ├── onboarding/               # OnboardingModal (first launch + reopenable)
│   │   └── ui/                       # Button, Input, Badge, StatusPill, Progress, Artwork, Logo
│   ├── stores/                       # Zustand: tracklists, settings, downloads, export
│   ├── lib/                          # tauri bridge, parsers, types, formatters, storage, logger, theme, artwork
│   └── styles/                       # globals.css with theme CSS variables
├── src-tauri/                        # Rust backend
│   ├── src/
│   │   ├── lib.rs                    # entry, plugin registration, command wiring
│   │   ├── commands.rs               # all #[tauri::command] surface
│   │   ├── importer.rs               # Spotify public scraper (reqwest + scraper)
│   │   ├── matcher.rs                # Multi-source search + scoring (YT + SC, SC priority bonus)
│   │   ├── downloader.rs             # yt-dlp + ffmpeg pipeline (per-track FSM, semaphore)
│   │   ├── rekordbox.rs              # XML reader & writer (quick-xml)
│   │   ├── rekordbox_db.rs           # master.db direct read (rusqlite + SQLCipher)
│   │   ├── events.rs                 # typed event payloads
│   │   └── error.rs                  # AppError + serializable Result alias
│   ├── icons/                        # bundle icons, regenerated by build:icons
│   ├── binaries/                     # yt-dlp + ffmpeg sidecars (gitignored)
│   ├── tauri.conf.json
│   └── Cargo.toml
├── assets/logo/                      # source artwork (1024×1024)
├── scripts/
│   ├── fetch-binaries.{sh,ps1,mjs}   # cross-platform sidecar fetcher
│   └── build-icons.sh                # regenerate 16 OS icons from a single PNG
├── tailwind.config.ts
├── package.json
└── README.md
```

---

## v1.0.0 release notes

What's in v1.0:

- **Multi-source matching** — YouTube + SoundCloud searched in parallel, SoundCloud prioritized
- **MP3 320 default** + Source pass-through option
- **Direct Rekordbox `master.db` read** via SQLCipher — zero export step, your real folders/playlists appear in SoundDL
- **Drag-and-drop downloads into Rekordbox playlists** within SoundDL, with multi-select
- **XML export** preserving the full edited tree
- **Match review queue** — multiple ambiguous tracks queue up with FIFO + persistent banner
- **Reveal in Finder** for the cross-app drag workflow (skip the tree, drop directly from Finder)
- **Light + dark themes** with system follow option
- **Onboarding walkthrough** on first launch, re-openable from Settings → About
- **CSV import** with auto-detect (Exportify, Chosic, TuneMyMusic, Soundiiz, plain text)
- **Settings**: download folder, concurrent downloads (1-5), source toggle/reorder, Rekordbox XML path, theme

What's NOT in v1.0 (roadmap):

- Bandcamp, Mixcloud sources
- Pause/resume on the download queue
- BPM/key detection in-app (Rekordbox handles it on Collection drag)
- Auto-update mechanism
- Cue point preservation across the XML round-trip

---

## MVP limitations

- **Spotify scraping is fragile** — if Spotify changes their `/embed/playlist/{id}` JSON shape, scraping breaks until [`importer.rs`](src-tauri/src/importer.rs) is updated. The CSV import is the recommended fallback.
- **Rekordbox 7+ key change risk** — direct master.db read uses the v6 SQLCipher key. If Pioneer rotates it, the bare-tree fallback to a manual XML export still works.
- **macOS Apple Silicon tested most**.

---

## Legal

SoundDL is for **personal use** — backing up tracks you already have access to, preparing DJ sets from playlists you've curated. **Don't redistribute downloaded files.** Respect artists, labels, and platform terms of service.

The app does not host any media. Downloads happen via `yt-dlp` and `ffmpeg`, both reviewable & replaceable.

---

## Troubleshooting

**"sidecar not found"** — run `pnpm fetch:binaries`. Verify `ls src-tauri/binaries/` shows `yt-dlp-{triple}` and `ffmpeg-{triple}`.

**App icon shows as a sharp square in the Dock** — macOS icon cache. `killall Dock`. If stubborn, `sudo rm -rf /Library/Caches/com.apple.iconservices.store && killall Dock Finder`.

**Rekordbox doesn't see my exported tracks** — three checks: (1) Preferences → View → Layout has `rekordbox xml` checked. (2) Preferences → Advanced → Database → Imported Library points at the SoundDL XML path. (3) **You restarted Rekordbox** after step 2 — it caches the XML at launch.

**Tracks I dragged into psytrance aren't in my Collection** — they're in `rekordbox xml → psytrance` (read-only). Drag from there to `Collection → psytrance` to actually add them. Rekordbox analyzes BPM/key on first play.

**Spotify URL import fails** — Spotify likely changed their embed shape. Use the File tab with an Exportify CSV as a fallback.

**SoundCloud not searched** — Settings → Sources → confirm SoundCloud toggle is on (default).

---

## Contributing

PRs welcome. Before opening one:

```bash
pnpm format     # Prettier on src/
cd src-tauri && cargo fmt
pnpm exec tsc --noEmit
cargo check
```

The Rust crate has zero unit tests yet — adding coverage on `matcher::score_candidate` and `rekordbox::generate_xml` would be a great first contribution. Same for a `parsers.test.ts` covering Exportify / generic-CSV / TXT detection.

---

## License

[MIT](LICENSE)

Built with [Claude Code](https://claude.com/claude-code).
