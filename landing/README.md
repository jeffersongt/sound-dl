# SoundDL — landing page

Static one-pager for [sounddl.app](https://sounddl.app/). Vite + Tailwind, no JS framework.

## Local dev

```bash
pnpm install
pnpm dev          # http://localhost:5173
```

## Build

```bash
pnpm build        # outputs to ./dist
pnpm preview      # serve the build at http://localhost:4173
```

## Deploy on Vercel (1 click)

1. Push the repo to GitHub.
2. On [vercel.com](https://vercel.com), click **Add new → Project** → import the repo.
3. Set the **Root Directory** to `landing/` (Settings → General → Root Directory).
4. Vercel auto-detects the rest from `vercel.json`. Hit **Deploy**.

Vercel gives you a `*.vercel.app` URL immediately. To use a custom domain:

1. Buy `sounddl.app` (or whatever) on Namecheap / Porkbun / Cloudflare.
2. In Vercel project → Settings → Domains → add `sounddl.app`.
3. Point your DNS A record at `76.76.21.21` (or follow Vercel's instructions).

## SEO baked in

- `<title>` and `<meta name="description">` optimized for "DJ Spotify download" / "Rekordbox import" / "YouTube to Rekordbox" queries
- Open Graph tags + Twitter Card for clean social previews
- `application/ld+json` Schema.org `SoftwareApplication` for rich Google results
- `robots.txt` and `sitemap.xml` shipped as static files
- Semantic HTML throughout (h1/h2/article/section/nav/footer)
- Skip-to-content link, alt text on images, focus states
- Cache headers via `vercel.json` for static assets (1y immutable)

## Customize

- `index.html` — content
- `src/styles.css` — Tailwind base + custom keyframes
- `tailwind.config.ts` — colors, fonts, animations
- `public/og.png` — Open Graph preview (regenerate if you change the design)

When you change the canonical domain (currently `https://sounddl.app/`), update:
- All `<meta property="og:url">` and `og:image` URLs in `index.html`
- The `<link rel="canonical">`
- `public/sitemap.xml`
- `public/robots.txt` Sitemap line
