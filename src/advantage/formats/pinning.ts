import type {
    AdvantageFormatOptions,
    AdvantageFormatSetupContext,
    IAdvantageWrapper
} from "../../types";
import logger from "../../utils/logging";
import { onScrollFrame } from "./format-helper";

/**
 * Set on the wrapper when the publisher asks for sticky pinning. The value is
 * the method in use, so `"fixed"` means that sticky did not work on the page.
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

/**
 * Whether the ad is where `position: fixed` would put it. The track in
 * sticky-pinning.css lets it stick before the slot scrolls into view, so this
 * is checked from one viewport below. Further away it counts as pinned.
 */
const isPinned = (wrapper: IAdvantageWrapper) => {
    const slot = wrapper.getBoundingClientRect();
    if (slot.bottom <= 0 || slot.top >= 2 * window.innerHeight) return true;
    const expected = parseFloat(getComputedStyle(wrapper.content).top) || 0;
    const { top } = wrapper.content.getBoundingClientRect();
    return Math.abs(top - expected) <= TOLERANCE;
};

/**
 * Pins the ad with `position: sticky`. Needs sticky-pinning.css.
 *
 * Sticky follows the nearest scroll container, so it does not work inside an
 * element with `overflow: hidden`, for example. The ad would then leave its
 * slot empty. Since site code can change the page at any time, the position is
 * checked while the page scrolls, and the first time it is wrong the ad goes
 * back to `position: fixed`.
 * @internal
 */
export const startStickyPinning = (wrapper: IAdvantageWrapper) => {
    const { schedule, stop } = onScrollFrame(() => {
        if (isPinned(wrapper)) return;
        stopPositionCheck(wrapper);
        wrapper.setAttribute(PINNING_ATTRIBUTE, "fixed");
        logger.info("Sticky pinning does not work here, using fixed", wrapper);
    });
    positionChecks.set(wrapper, stop);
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
