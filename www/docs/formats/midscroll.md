---
pageClass: docs
---

<p class="text-sm text-slate-500"><code>Docs > Formats</code></p>

# Midscroll

Midscroll format is defined by its appearance (taking 100% width and height of the viewport) and behavior (content is fixed with a clip path creating a parallax scrolling illusion).

<span class="inline-flex items-center rounded-md bg-gray-50 px-2 py-1 text-xs font-medium text-gray-600 ring-1 ring-inset ring-gray-500/10">Width 100%</span> <span class="inline-flex items-center rounded-md bg-gray-50 px-2 py-1 text-xs font-medium text-gray-600 ring-1 ring-inset ring-gray-500/10">Height: 100%</span> <span class="inline-flex items-center rounded-md bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700 ring-1 ring-inset ring-blue-700/10">Parallax Scrolling</span>

## Options

Midscroll accepts options. Without them it behaves as it always has: the ad covers the full viewport height and stays fixed behind the page content.

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `height` | `number \| string` | `100` (100vh) | Height of the slot. A number is a percentage of the viewport height (0–100). A string is a CSS length, for example `"600px"`, `"75svh"` or `"min(80vh, 700px)"`. |
| `behavior` | `"fixed" \| "scroll"` | `"fixed"` | `"fixed"`: the ad stays fixed behind the content (parallax). `"scroll"`: the ad fills the slot and scrolls with the content. |
| `scrollProgress` | `boolean` | `true` for `"scroll"`, otherwise `false` | Sends `SCROLL_PROGRESS` messages to the creative. |
| `allowedBehaviors` | `("fixed" \| "scroll")[]` | all | Publisher only. The behaviors a creative may request. |
| `topBarHeight` | `number` | `0` | Height in pixels of a fixed site header that covers the top of the viewport. |
| `pinning` | `"fixed" \| "sticky"` | `"fixed"` | Publisher only. How `behavior: "fixed"` keeps the ad in place. `"sticky"` gives correct viewability in Safari and Firefox, see [Viewability in Safari and Firefox](#viewability-in-safari-and-firefox). |

### Publisher and creative options

Options come from two sides:

- **Publisher**: High Impact JS template config (compatibility layer), the format integration `options`, and options passed to `forceFormat`. They are applied in that order, so later ones override earlier ones.
- **Creative**: options in the creative's `REQUEST_FORMAT` message.

The creative can override the publisher, within these limits:

- **Height is a maximum.** A creative can ask for a lower height than the publisher's, never a higher one. When the publisher sets no height, the limit is the full viewport (`100vh`). Mixed units are compared by the browser: a creative asking for `90vh` on a site set to `600px` gets `min(90vh, 600px)`.
- **Behavior can be restricted.** With `allowedBehaviors`, a creative that asks for a behavior not on the list gets the publisher's `behavior` if that is on the list, otherwise the first one listed. A creative cannot send `allowedBehaviors` itself.

The format is still confirmed when a request is limited, so creatives should work with any height and with both behaviors.

Custom formats receive the same split as a fourth `setup` argument, `{ publisherOptions, creativeOptions }`, next to the merged options.

### Publisher: set the height per site or market

```typescript
import { Advantage, AdvantageFormatName } from "highimpact.js";

const heights = { se: "80vh", no: "600px" };

Advantage.getInstance().configure({
    formatIntegrations: [
        {
            format: AdvantageFormatName.Midscroll,
            options: {
                height: heights[market] ?? 100,
                // Optional: only allow creatives to request these behaviors
                allowedBehaviors: ["fixed", "scroll"]
            }
        }
    ]
});
```

### Viewability in Safari and Firefox

By default the ad is kept in place with `position: fixed` and clipped with `clip-path`. Safari and Firefox do not account for that clipping when they measure viewability ([w3c/IntersectionObserver#505](https://github.com/w3c/IntersectionObserver/issues/505)). They report the ad as fully in view when it is hidden behind the page content, so viewability is much higher there than in Chrome.

With `pinning: "sticky"`, the ad is kept in place with `position: sticky` and clipped with `overflow: clip`. It looks the same, and browsers report the share of the ad that is really visible. Expect viewability in Safari and Firefox to drop to about the same level as in Chrome.

Measurements that your page makes itself, with an `IntersectionObserver` on the ad iframe, can also change in Chrome. With `position: fixed`, Chrome does not always update them while the page scrolls. Measurements made inside the ad are not affected.

```typescript
Advantage.getInstance().configure({
    formatIntegrations: [
        {
            format: AdvantageFormatName.Midscroll,
            options: { pinning: "sticky" }
        }
    ]
});
```

With the [Slot API](/docs/migration/api):

```js
highImpactJs.setTemplateConfig("midscroll", { pinning: "sticky" });
```

Sticky does not work inside an element with `overflow: hidden`, `auto` or `scroll`. This includes pages where both `<html>` and `<body>` set `overflow-x: hidden`. The format notices this and uses `"fixed"` instead, so the ad still works but viewability is reported as before. If the cause is temporary, such as a dialog that locks scrolling, it returns to sticky once the ad has been scrolled out of view.

To see which one is in use, scroll until the ad is partly out of view and look at the `data-adv-pinning` attribute on `<advantage-wrapper>`. If it says `fixed`, change `overflow: hidden` to `overflow: clip` on the elements around the ad. If such an element contains floats, also give it `display: flow-root`, because `clip` does not keep floats inside it.

If your CSS gives `<advantage-wrapper>` padding, or a `min-height` larger than the format, the ad also fills that extra space with sticky. Use `:not([current-format])` on such rules, so they only apply before the format has started.

The [Topscroll](/docs/formats/topscroll) format has the same option. To compare the two, run `npm run dev` and open `/playground/local-dev/sticky-pinning/index.html`.

### Creative: scroll with the content and react to scroll progress

With `behavior: "scroll"`, the creative receives `SCROLL_PROGRESS` messages with two values:

- `progress`: 0 when the slot enters the bottom of the viewport, 0.5 when it is centred, and 1 when it has left the top (below any `topBarHeight`).
- `visibility`: the share of the slot that is visible, from 0 to 1.

This example shows a different offer at 25, 50 and 75 percent:

```typescript
import {
    AdvantageCreativeMessenger,
    AdvantageMessageAction,
    AdvantageFormatName
} from "highimpact.js/creative";

const messenger = new AdvantageCreativeMessenger();
if (await messenger.startSession()) {
    messenger.onScrollProgress(
        ({ progress }) => showOffer(Math.min(3, Math.floor(progress * 4))),
        { cssVariables: true }
    );
    await messenger.sendMessage({
        action: AdvantageMessageAction.REQUEST_FORMAT,
        format: AdvantageFormatName.Midscroll,
        behavior: "scroll"
    });
}
```

With `cssVariables: true`, the creative's `<html>` element gets `--adv-scroll-progress` and `--adv-scroll-visibility`, so CSS alone can follow the scroll:

```css
.progress-bar { width: calc(var(--adv-scroll-progress, 0) * 100%); }
.hero { opacity: var(--adv-scroll-visibility, 0); }
```

The creative runs in an iframe, so native CSS `animation-timeline: view()` cannot see the publisher page's scroll position. Use these messages or variables instead.

In `"fixed"` mode you can also set `scrollProgress: true`, for example to animate the creative as the parallax window reveals it.

A working demo is in `playground/local-dev/midscroll-scroll/`. Run `npm run dev` and open `/playground/local-dev/midscroll-scroll/index.html`. Add `?behavior=fixed` to compare with the default behaviour, `?creativeHeight=90vh` to see the publisher's 70vh limit apply, or `?allowed=fixed` to restrict behaviors.
