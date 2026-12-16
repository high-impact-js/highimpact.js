import type { AdvantageFormatOptions } from "../../types";

export function setDimensionsUntilAdvantageAdSlot(
    ad?: HTMLElement,
    inclusive: boolean = true
) {
    function setDimensionsTo100Percent(element: HTMLElement | null) {
        if (element) {
            element.style.setProperty("height", "100%", "important");
            element.style.setProperty("width", "100%", "important");
            // Remove HTML width/height attributes (e.g. from GAM iframes)
            // so they don't override CSS dimensions
            if (element.hasAttribute("width")) {
                element.removeAttribute("width");
            }
            if (element.hasAttribute("height")) {
                element.removeAttribute("height");
            }
        }
    }

    if (ad) {
        let parent = ad.parentElement;
        setDimensionsTo100Percent(ad);
        while (parent) {
            if (parent.slot === "advantage-ad-slot") {
                if (inclusive) {
                    setDimensionsTo100Percent(parent);
                }
                break;
            }
            setDimensionsTo100Percent(parent);
            parent = parent.parentElement;
        }
    }
}

export function resetDimensionsUntilAdvantageAdSlot(
    ad?: HTMLElement,
    inclusive: boolean = true
) {
    function resetDimensions(element: HTMLElement | null) {
        if (element) {
            element.style.removeProperty("height");
            element.style.removeProperty("width");
        }
    }

    if (ad) {
        // loop through the parent elements of the ad to find advantage-ad-slot
        let parent = ad.parentElement;
        resetDimensions(ad);
        while (parent) {
            if (parent.slot === "advantage-ad-slot") {
                if (inclusive) {
                    resetDimensions(parent);
                }
                break;
            }
            resetDimensions(parent);
            parent = parent.parentElement;
        }
    }
}

export function createIframe(
    src: string,
    id: string,
    className?: string,
    styles?: string
): HTMLIFrameElement {
    const iframe = document.createElement("iframe");
    iframe.src = src;
    iframe.id = id;
    if (className) {
        iframe.className = className;
    }
    if (styles) {
        iframe.style.cssText = styles;
    }
    iframe.setAttribute(
        "sandbox",
        "allow-scripts allow-same-origin allow-popups"
    );
    iframe.setAttribute("scrolling", "no");
    return iframe;
}

export const getTopBarHeight = (options?: AdvantageFormatOptions) =>
    Math.max(0, parseFloat(String(options?.topBarHeight)) || 0);

/**
 * Converts the `height` option to a CSS length.
 * Numbers (and numeric strings) are percentages of the viewport height, in
 * `unit`, and must be between 0 and 100. Other strings are used as CSS
 * lengths. Returns undefined for values that cannot be used, so the format's
 * default applies.
 * @internal
 */
export const resolveHeight = (
    height: AdvantageFormatOptions["height"],
    unit = "vh"
): string | undefined => {
    if (typeof height === "number") {
        return Number.isFinite(height) && height > 0 && height <= 100
            ? height + unit
            : undefined;
    }
    if (typeof height === "string") {
        const value = height.trim();
        if (!value) return undefined;
        // A bare number in a string keeps the numeric meaning.
        if (/^\d+(\.\d+)?$/.test(value)) {
            return resolveHeight(parseFloat(value), unit);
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

/**
 * Runs `update` at most once per frame while the page scrolls or resizes.
 * `schedule` requests an extra run, `stop` removes the listeners.
 * @internal
 */
export const onScrollFrame = (update: () => void) => {
    let frame: number | null = null;
    const schedule = () => {
        if (frame !== null) return;
        frame = requestAnimationFrame(() => {
            frame = null;
            update();
        });
    };
    // Capture phase so scrolling inside any scroll container (not just the
    // window) is seen too: element scroll events do not bubble.
    window.addEventListener("scroll", schedule, {
        capture: true,
        passive: true
    });
    window.addEventListener("resize", schedule, { passive: true });
    const stop = () => {
        window.removeEventListener("scroll", schedule, { capture: true });
        window.removeEventListener("resize", schedule);
        if (frame !== null) cancelAnimationFrame(frame);
        frame = null;
    };
    return { schedule, stop };
};
