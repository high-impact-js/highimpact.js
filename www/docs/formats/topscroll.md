---
pageClass: docs
---

<p class="text-sm text-slate-500"><code>Docs > Formats</code></p>

# Topscroll

The Topscroll is the first users see, making it perfect as a branding format. Positioned at the top of the site, it fills the screen to 70%. This format features a scrolling effect, providing an elegant transition into the site as the user scrolls down.

<span class="inline-flex items-center rounded-md bg-gray-50 px-2 py-1 text-xs font-medium text-gray-600 ring-1 ring-inset ring-gray-500/10">Width 100%</span> <span class="inline-flex items-center rounded-md bg-gray-50 px-2 py-1 text-xs font-medium text-gray-600 ring-1 ring-inset ring-gray-500/10">Height: 70%</span> <span class="inline-flex items-center rounded-md bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700 ring-1 ring-inset ring-blue-700/10">Parallax Scrolling</span> <span class="inline-flex items-center rounded-md bg-green-50 px-2 py-1 text-xs font-medium text-green-700 ring-1 ring-inset ring-green-600/20">Close Button</span> <span class="inline-flex items-center rounded-md bg-pink-50 px-2 py-1 text-xs font-medium text-pink-700 ring-1 ring-inset ring-pink-700/10">Scroll Down Arrow</span>

## Options

Set these in a format integration's `options`, or let the creative send them with its `REQUEST_FORMAT` message. With the [Slot API](/docs/migration/api), use the `setTemplateConfig` name instead.

| Option            | Type               | Default      | `setTemplateConfig` name | Description                                                                              |
| :---------------- | :----------------- | :----------- | :----------------------- | :--------------------------------------------------------------------------------------- |
| `closeButton`     | `boolean`          | `true`       | `showCloseButton`        | Whether to show the close button.                                                        |
| `closeButtonText` | `string`           | `"Close ad"` | `title`                  | Label of the close button.                                                               |
| `downArrow`       | `boolean`          | `true`       | `showDownArrow`          | Whether to show the scroll-down arrow.                                                   |
| `downArrowImage`  | `string`           | -            | `arrowUrl`               | URL of an image to use in the scroll-down arrow instead of the built-in chevron.         |
| `height`          | `number \| string` | `80`         | `peekAmount`             | Height of the format. A number is a percentage of `svh`; a string is used as CSS length. |
| `pinning`         | `"fixed" \| "sticky"` | `"fixed"` | `pinning`             | Publisher only. `"sticky"` gives correct viewability in Safari and Firefox, see [Midscroll](/docs/formats/midscroll#viewability-in-safari-and-firefox). |
