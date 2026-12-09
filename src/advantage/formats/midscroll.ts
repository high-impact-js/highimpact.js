import {
    AdvantageFormat,
    AdvantageFormatName,
    AdvantageFormatOptions,
    AdvantageFormatSetupContext,
    AdvantageMessageAction,
    AdvantageMidscrollBehavior,
    IAdvantageWrapper
} from "../../types";
import styles from "./midscroll.css?inline";
import scrollStyles from "./midscroll-scroll.css?inline";
import {
    setDimensionsUntilAdvantageAdSlot,
    resetDimensionsUntilAdvantageAdSlot,
    getTopBarHeight
} from "./format-helper";

/** Scroll trackers of active midscroll wrappers, removed on reset and close. */
const scrollTrackers = new WeakMap<IAdvantageWrapper, () => void>();

/**
 * Converts the `height` option to a CSS length.
 * Numbers are percentages of the viewport height (the original API).
 * Returns undefined for values that cannot be used, so the default applies.
 * @internal
 */
export const resolveMidscrollHeight = (
    height: AdvantageFormatOptions["height"]
): string | undefined => {
    if (typeof height === "number") {
        return Number.isFinite(height) && height > 0 && height <= 100
            ? `${height}vh`
            : undefined;
    }
    if (typeof height === "string") {
        const value = height.trim();
        if (!value) return undefined;
        // A bare number in a string keeps the numeric meaning (vh).
        if (/^\d+(\.\d+)?$/.test(value)) {
            return resolveMidscrollHeight(parseFloat(value));
        }
        // Reject anything that could break out of the declaration.
        if (/[;{}<>]/.test(value)) return undefined;
        if (typeof CSS !== "undefined" && typeof CSS.supports === "function") {
            return CSS.supports("height", value) ? value : undefined;
        }
        return value;
    }
    return undefined;
};

/** @internal */
export const resolveMidscrollBehavior = (
    behavior: unknown
): AdvantageMidscrollBehavior =>
    typeof behavior === "string" && behavior.toLowerCase() === "scroll"
        ? "scroll"
        : "fixed";

const VH = /^(\d+(?:\.\d+)?)vh$/;

/** The smaller of two CSS lengths; the browser resolves mixed units. */
const minHeight = (a: string, b: string) => {
    const va = a.match(VH);
    const vb = b.match(VH);
    if (va && vb) return `${Math.min(+va[1], +vb[1])}vh`;
    return a === b ? a : `min(${a}, ${b})`;
};

/**
 * Applies the publisher's limits to what the creative requested.
 *
 * - Height: the creative can ask for less than the publisher's height, never
 *   more. Without a publisher height the limit is the full viewport.
 * - Behavior: the creative's choice wins unless the publisher has set
 *   `allowedBehaviors` and it is not listed.
 *
 * Without a context (setup called directly), all options count as the
 * publisher's, as before.
 * @internal
 */
export const resolveMidscrollSettings = (
    options?: AdvantageFormatOptions,
    context?: AdvantageFormatSetupContext
): { behavior: AdvantageMidscrollBehavior; height?: string } => {
    const publisher = context?.publisherOptions ?? options ?? {};
    const creative = context?.creativeOptions ?? {};

    const publisherHeight = resolveMidscrollHeight(publisher.height);
    const creativeHeight = resolveMidscrollHeight(creative.height);
    const height = creativeHeight
        ? minHeight(creativeHeight, publisherHeight ?? "100vh")
        : publisherHeight;

    const publisherBehavior = resolveMidscrollBehavior(publisher.behavior);
    let behavior = resolveMidscrollBehavior(
        creative.behavior ?? publisher.behavior
    );
    const allowed = (
        Array.isArray(publisher.allowedBehaviors)
            ? publisher.allowedBehaviors
            : []
    )
        .map((b) => String(b).toLowerCase())
        .filter(
            (b): b is AdvantageMidscrollBehavior =>
                b === "fixed" || b === "scroll"
        );
    if (allowed.length && !allowed.includes(behavior)) {
        behavior = allowed.includes(publisherBehavior)
            ? publisherBehavior
            : allowed[0];
    }
    return { behavior, height };
};

/**
 * Calculates where the slot is relative to the visible viewport
 * (the area below the site's top bar).
 * @internal
 */
export const calculateScrollProgress = (
    rect: { top: number; height: number },
    viewportHeight: number,
    topBarHeight = 0
) => {
    const visibleTop = Math.min(topBarHeight, viewportHeight);
    const visibleHeight = viewportHeight - visibleTop;
    const clamp = (value: number) =>
        Math.round(Math.min(1, Math.max(0, value)) * 10000) / 10000;
    if (rect.height <= 0 || visibleHeight <= 0) {
        return { progress: 0, visibility: 0 };
    }
    const bottom = rect.top + rect.height;
    // 0 when the slot's top meets the bottom of the viewport,
    // 1 when the slot's bottom meets the top of the visible viewport.
    const progress = (viewportHeight - rect.top) / (visibleHeight + rect.height);
    const visiblePart =
        Math.min(bottom, viewportHeight) - Math.max(rect.top, visibleTop);
    const visibility = visiblePart / Math.min(rect.height, visibleHeight);
    return { progress: clamp(progress), visibility: clamp(visibility) };
};

const stopScrollTracking = (wrapper: IAdvantageWrapper) => {
    scrollTrackers.get(wrapper)?.();
    scrollTrackers.delete(wrapper);
};

const startScrollTracking = (
    wrapper: IAdvantageWrapper,
    topBarHeight: number
) => {
    stopScrollTracking(wrapper);
    let rafId: number | null = null;
    let last = "";

    const update = () => {
        rafId = null;
        const { progress, visibility } = calculateScrollProgress(
            wrapper.getBoundingClientRect(),
            window.innerHeight,
            topBarHeight
        );
        const key = `${progress}:${visibility}`;
        if (key === last) return;
        last = key;
        (wrapper as any).messageHandler?.sendMessage?.({
            action: AdvantageMessageAction.SCROLL_PROGRESS,
            progress,
            visibility
        });
    };
    const schedule = () => {
        if (rafId === null) rafId = requestAnimationFrame(update);
    };

    // Capture phase so scrolling inside any scroll container (not just the
    // window) is seen too: element scroll events do not bubble.
    window.addEventListener("scroll", schedule, {
        capture: true,
        passive: true
    });
    window.addEventListener("resize", schedule, { passive: true });
    // The slot height can animate in, so measure again once it has settled.
    wrapper.addEventListener("transitionend", schedule);
    update();

    scrollTrackers.set(wrapper, () => {
        window.removeEventListener("scroll", schedule, { capture: true });
        window.removeEventListener("resize", schedule);
        wrapper.removeEventListener("transitionend", schedule);
        if (rafId !== null) cancelAnimationFrame(rafId);
    });
};

const clearProperties = (wrapper: IAdvantageWrapper) => {
    wrapper.style.removeProperty("--adv-midscroll-height");
    wrapper.style.removeProperty("--adv-top-bar");
};

/**
 * The Midscroll format.
 *
 * Options (all optional, the defaults match the original format):
 * - `height`: number (vh, 0–100) or a CSS length string. Default `100vh`.
 * - `behavior`: `"fixed"` keeps the ad fixed behind the content (default),
 *   `"scroll"` lets the ad scroll with the content.
 * - `scrollProgress`: send `SCROLL_PROGRESS` messages to the creative.
 *   Default `true` for `"scroll"`, `false` for `"fixed"`.
 * - `allowedBehaviors` (publisher only): behaviors a creative may request.
 *
 * A creative's `height` is capped at the publisher's height.
 */
export const midscroll: AdvantageFormat = {
    name: AdvantageFormatName.Midscroll,
    description:
        "A fullscreen format that fixes the ad to the middle of the page as the user scrolls down.",
    setup: (wrapper, ad, options, context) => {
        return new Promise((resolve) => {
            const { behavior, height } = resolveMidscrollSettings(
                options,
                context
            );
            wrapper.insertCSS(
                behavior === "scroll" ? `${styles}\n${scrollStyles}` : styles
            );
            if (ad) setDimensionsUntilAdvantageAdSlot(ad);

            // Height of the visible window. In "fixed" mode the ad itself
            // stays full viewport behind it; in "scroll" mode the ad fills it.
            if (height) {
                wrapper.style.setProperty("--adv-midscroll-height", height);
            }

            const topBarHeight = getTopBarHeight(options);
            wrapper.style.setProperty("--adv-top-bar", `${topBarHeight}px`);

            const uiContainer = document.createElement("div");
            uiContainer.id = "ui-container";

            wrapper.uiLayer.changeContent(uiContainer);

            const sendProgress =
                typeof options?.scrollProgress === "boolean"
                    ? options.scrollProgress
                    : behavior === "scroll";
            if (sendProgress) startScrollTracking(wrapper, topBarHeight);

            resolve();
        });
    },
    reset: (wrapper, ad?) => {
        stopScrollTracking(wrapper);
        if (ad) {
            resetDimensionsUntilAdvantageAdSlot(ad);
        }
        wrapper.resetCSS();
        clearProperties(wrapper);
    },
    close: (wrapper) => {
        stopScrollTracking(wrapper);
        wrapper.animateClose(() => clearProperties(wrapper));
    }
};
