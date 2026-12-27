=== Elementary Gallery – Carousel, Mosaic & Lightbox for FSE ===
Contributors: elementaryagency
Tags: gallery, carousel, slider, lightbox, fse
Requires at least: 6.4
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 2.2.5
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Lightweight, FSE-native responsive image carousel, mosaic/grid gallery and zero-dependency lightbox block for Gutenberg.

== Description ==

**IMPORTANT — Discontinued & Moved to Elementary Blocks:** Standalone development of **Elementary Gallery** has ended. Active development continues in **[Elementary Blocks](https://wordpress.org/plugins/elementary-blocks/)** ([GitHub Repository](https://github.com/elementary-agency/elementary-blocks)).

Active development continues as the Elementary Gallery (elementary/gallery) block inside Elementary Blocks with hybrid per-device Gallery and Carousel modes.

**Elementary Gallery** provides a clean, fast and dependency-free visual gallery block built natively for WordPress Full Site Editing (FSE) and modern block themes.

Manage both static **Mosaic / Grid Galleries** and dynamic **Showcase Carousels** inside a single unified Gutenberg block without jQuery or bloat.

= Key Features =

* **Dual Display Modes:** Switch between an interactive **Carousel** and a static **Mosaic / Grid Gallery**.
* **Smart Breakpoint Layout Engine:** Independent percentage container width (`10%–100%`), aspect ratios and column counts across Desktop (`1025px+`), Tablet (`768px–1024px`) and Mobile (`0–767px`). Choose `Original` for an uncropped CSS multi-column mosaic or fixed ratios (`2:3`, `3:4`, `4:5`, `1:1`, `4:3`, `3:2` and `16:9`) for a uniform CSS grid.
* **Dynamic Single Source of Truth:** Pull images dynamically from any published gallery page using **From Page** mode, optional **HTML Anchor** targeting, nested container traversal and cache-friendly **Hybrid Random 20** shuffling.
* **Conditional Asset Loading:** Enqueues zero frontend JavaScript on static galleries without lightbox, loads a tiny standalone keyboard and touch lightbox only when enabled in Gallery or Carousel mode and loads modular Swiper assets strictly when Carousel mode is active.
* **Native FSE Theme Sync:** Defaults to centered full-container spread with theme color palettes, alpha transparency, spacing scales and wide/full alignments.

= Source Code & Development =

Uncompiled ESNext/JSX and SCSS source files along with `@wordpress/scripts` build instructions are publicly available on GitHub:
https://github.com/elementary-agency/elementary-gallery

== Installation ==

1. Upload the `elementary-gallery` folder to the `/wp-content/plugins/` directory or install the plugin archive directly through the WordPress Plugins screen.
2. Activate the plugin through the **Plugins** menu in WordPress.
3. Insert the **Elementary Gallery** block inside the Block Editor or Site Editor.

== Changelog ==

= 2.2.5 =
* Discontinued standalone plugin: active development has moved to Elementary Blocks (https://wordpress.org/plugins/elementary-blocks/).
* Added migration guidance and Plugins screen notice directing users to Elementary Blocks (https://github.com/elementary-agency/elementary-blocks).

= 2.2.4 =
* Fixed carousel width overflow inside Flex, Stack, Grid and Spectra containers.
* Synchronized plugin version headers for automatic updates.

= 2.2.2 =
* Added fullscreen lightbox support to Carousel mode with drag-guard protection and shuffled loop order sync.
* Added responsive percentage width controls (`10%–100%`) across Desktop, Tablet and Mobile with automatic horizontal centering and default full-container spread.

= 2.2.1 =
* Tested and verified full compatibility with WordPress 7.2.
* Replaced deprecated `ButtonGroup` usage in block inspector controls with accessible state switchers.

= 2.2.0 =
* Added card frame styling controls, editable card titles and optional per-card custom links.
* Hardened server-side color sanitization, escaping and WordPress.org Plugin Check compliance.

= 2.1.0 =
* Added optional zero-dependency fullscreen lightbox with keyboard navigation, touch swipe and image counter for Gallery mode.
* Standardized plugin slug and text domain to `elementary-gallery`.

= 2.0.0 =
* Added static Gallery display mode with per-device CSS multi-column mosaic and CSS grid switching.
* Added dynamic From Page image sourcing with HTML Anchor filtering and Hybrid Random 20 shuffling.
* Added conditional frontend asset loading for zero-JS static galleries.

= 1.1.0 =
* Added arrow icon stroke width control and multi-origin color palettes with full alpha/transparent support.

= 1.0.0 =
* Initial release.

== Upgrade Notice ==

= 2.2.5 =
Standalone development has ended. Active development continues as Elementary Blocks (https://wordpress.org/plugins/elementary-blocks/).
