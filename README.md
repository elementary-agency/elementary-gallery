> [!IMPORTANT]
> **Obsolete — Continued as Elementary Blocks:** Standalone development of **Elementary Gallery** has ended. Active development continues in **[Elementary Blocks](https://wordpress.org/plugins/elementary-blocks/)**.
> - **WordPress.org:** https://wordpress.org/plugins/elementary-blocks/
> - **GitHub:** https://github.com/elementary-agency/elementary-blocks (`https://github.com/elementary-agency/elementary-blocks.git`)

# Elementary Gallery – Carousel, Mosaic & Lightbox for WordPress FSE

Lightweight, FSE-native responsive image carousel, mosaic/grid gallery and lightbox block built specifically for Gutenberg and modern WordPress block themes.

## Key Features

- **Dual Display Modes:** Switch effortlessly between an interactive **Carousel** and a static **Mosaic / Grid Gallery** inside a single unified block (`Elementary Gallery`).
- **Smart Breakpoint Layout Engine:** Configure independent aspect ratios and column counts across Desktop (`1025px+`), Tablet (`768px–1024px`) and Mobile (`0–767px`). Selecting `Original` renders an uncropped CSS multi-column mosaic, while fixed ratios (`2:3`, `3:4`, `4:5`, `1:1`, `4:3`, `3:2` and `16:9`) render a clean CSS grid.
- **Dynamic Single Source of Truth:** Populate homepage or showcase carousels dynamically from any published gallery page using **From Page** mode, optional **HTML Anchor** targeting, nested container traversal and **Hybrid Random 20** shuffling that stays fast behind page caching.
- **Conditional Asset Loading:** Enqueues zero frontend JavaScript on static gallery pages, loads a standalone zero-dependency keyboard and touch lightbox (`~3 KB`) only when enabled in gallery mode and loads modular Swiper assets strictly when carousel mode is active.
- **Native FSE Integration:** Inherits theme color palettes, transparency controls, spacing scales and wide/full alignments without external runtime dependencies or jQuery.

## Development Setup

Install dependencies in the plugin directory:

```bash
npm install
```

Start the local development watcher:

```bash
npm start
```

Compile production assets:

```bash
npm run build
```

Generate a clean, installable WordPress plugin archive (`elementary-gallery.zip`):

```bash
npm run package
```

## Author and Contact

Developed and maintained by **Elementary Agency — Ege Güngör**.

- **Website:** [https://elementary.com.tr](https://elementary.com.tr)
- **Email:** [ege@elementary.com.tr](mailto:ege@elementary.com.tr)
- **Phone:** +90 212 909 10 44

## License

Released under the GPL-2.0-or-later license.