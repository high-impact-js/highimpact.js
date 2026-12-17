import type {
    AdvantageFormatOptions,
    AdvantageFormatSetupContext,
    AdvantagePinning,
    IAdvantageWrapper
} from "../../types";
import { onScrollFrame } from "./format-helper";

/**
 * Set on the wrapper when the publisher asks for sticky pinning. The value is
 * the method in use, so `"fixed"` means that sticky does not work on the page.
 */
const PINNING_ATTRIBUTE = "data-adv-pinning";

/** How far in pixels the ad may be from its position and still count as pinned. */
const TOLERANCE = 2;

/** Position checks of active wrappers, removed on reset and close. */
const positionChecks = new WeakMap<IAdvantageWrapper, () => void>();

/**
 * Whether the publisher asked for sticky pinning. Only the publisher can: it
 * depends on the page, not on the creative. Without a context (setup called
 * directly), all options count as the publisher's.
 * @internal
 */
export const wantsStickyPinning = (
    options?: AdvantageFormatOptions,
    context?: AdvantageFormatSetupContext
) => (context?.publisherOptions ?? options)?.pinning === "sticky";

const isClose = (a: number, b: number) => Math.abs(a - b) <= TOLERANCE;

/**
 * Uses sticky if it works on the page as it is now, otherwise fixed. Runs
 * within one frame, so the ad is not painted in between.
 */
const choosePinning = (wrapper: IAdvantageWrapper) => {
    const { container, content } = wrapper;
    const use = (pinning: AdvantagePinning) => {
        if (wrapper.getAttribute(PINNING_ATTRIBUTE) !== pinning) {
            wrapper.setAttribute(PINNING_ATTRIBUTE, pinning);
        }
    };

    use("sticky");
    const track = container.getBoundingClientRect();
    const ad = content.getBoundingClientRect();
    const { position, top } = getComputedStyle(content);
    // Not sticky when the page has replaced the format's stylesheet.
    const isSticky = position === "sticky";
    // CSS zoom changes the measured positions, but not the computed offset.
    const zoom = ad.height / content.offsetHeight || 1;
    // The ad sticks at its top offset, or waits at the end of the track while
    // the slot is far away.
    const pin = Math.min((parseFloat(top) || 0) * zoom, track.bottom - ad.height);
    if (isSticky && isClose(ad.top, Math.max(track.top, pin))) return;

    use("fixed");
    // The page can move both, for example with a transform or zoom. Fixed is
    // only better when it puts the ad somewhere else.
    if (isSticky && isClose(ad.top, content.getBoundingClientRect().top)) {
        use("sticky");
    }
};

/**
 * Pins the ad with `position: sticky`. Needs sticky-pinning.css.
 *
 * Sticky follows the nearest scroll container, so it does not work inside an
 * element with `overflow: hidden`, for example. The ad would then leave its
 * slot empty. Site code can change the page at any time, so the position is
 * checked while the page scrolls, when <html> or <body> changes, and when the
 * visible share of the slot or the ad changes.
 *
 * The cause can be temporary, such as a dialog that locks scrolling, so sticky
 * is tried again each time the slot enters or leaves the viewport, and when an
 * animation that moves the slot ends.
 * @internal
 */
export const startStickyPinning = (wrapper: IAdvantageWrapper) => {
    let wasInView = false;
    const check = () => {
        const { top, bottom } = wrapper.getBoundingClientRect();
        const inView = bottom > 0 && top < window.innerHeight;
        const crossed = inView !== wasInView;
        wasInView = inView;
        const isSticky = wrapper.getAttribute(PINNING_ATTRIBUTE) === "sticky";
        if (isSticky || crossed) choosePinning(wrapper);
    };
    const { schedule, stop } = onScrollFrame(check);
    // Dialogs lock scrolling on these. Checked at once, before the next paint,
    // so the slot is never shown empty.
    const locks = new MutationObserver(check);
    for (const element of [document.documentElement, document.body]) {
        locks.observe(element, { attributes: true });
    }
    // Other page changes do not always come with a scroll or resize event, but
    // when they move the ad out of its slot, less of it is visible. The slot is
    // observed too, since it can be hidden at first and then shown.
    const observer = new IntersectionObserver(schedule, {
        threshold: Array.from({ length: 21 }, (_, i) => i / 20)
    });
    observer.observe(wrapper.content);
    observer.observe(wrapper);
    // An entrance animation moves the ad while it runs.
    const retry = ({ target }: Event) => {
        if ((target as Node).contains(wrapper)) choosePinning(wrapper);
    };
    const endEvents = ["animationend", "transitionend"];
    endEvents.forEach((name) => document.addEventListener(name, retry, true));
    positionChecks.set(wrapper, () => {
        stop();
        locks.disconnect();
        observer.disconnect();
        endEvents.forEach((name) => document.removeEventListener(name, retry, true));
    });
    wrapper.setAttribute(PINNING_ATTRIBUTE, "sticky");
    schedule();
};

/**
 * Stops the position check but keeps the pinning method, so the ad stays in
 * place during a close animation.
 * @internal
 */
export const stopPositionCheck = (wrapper: IAdvantageWrapper) => {
    positionChecks.get(wrapper)?.();
    positionChecks.delete(wrapper);
};

/** Stops the position check and removes the pinning method. @internal */
export const stopStickyPinning = (wrapper: IAdvantageWrapper) => {
    stopPositionCheck(wrapper);
    wrapper.removeAttribute(PINNING_ATTRIBUTE);
};
