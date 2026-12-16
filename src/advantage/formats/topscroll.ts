import {
    AdvantageFormat,
    AdvantageFormatName,
    AdvantageFormatOptions
} from "../../types";
import topscrollCSS from "./topscroll.css?inline";
import stickyPinningCSS from "./sticky-pinning.css?inline";
import topscrollUICSS from "./topscroll-ui.css?inline";
import {
    setDimensionsUntilAdvantageAdSlot,
    resetDimensionsUntilAdvantageAdSlot,
    getTopBarHeight,
    resolveHeight
} from "./format-helper";
import {
    startStickyPinning,
    stopPositionCheck,
    stopStickyPinning,
    wantsStickyPinning
} from "./pinning";
import logger from "../../utils/logging";

const DEFAULT_HEIGHT = "80svh";

/**
 * Scrolls past the ad when the down arrow is clicked. Uses the rendered
 * height of the wrapper, which already has the top bar subtracted, so it works
 * for any CSS length.
 */
const handleDownArrowClick = (wrapper: HTMLElement) => {
    logger.debug("Down arrow clicked");
    window.scrollBy({
        top: wrapper.getBoundingClientRect().height,
        behavior: "smooth"
    });
};

/**
 * Topscroll reads numeric heights as svh percentages (as before) and accepts
 * any other CSS length. Invalid values fall back to the default height.
 * @internal
 */
export const resolveTopscrollHeight = (
    height: AdvantageFormatOptions["height"]
): string => {
    const value = resolveHeight(height, "svh");
    if (!value && height !== undefined) {
        logger.info("Topscroll: invalid height", height);
    }
    return value || DEFAULT_HEIGHT;
};

export const topscroll: AdvantageFormat = {
    name: AdvantageFormatName.TopScroll,
    description:
        "A format that sticks the ad to the top of the page as the user scrolls down.",
    setup: (wrapper, ad, options, context) => {
        const defaults: AdvantageFormatOptions = {
            closeButton: true,
            closeButtonText: "Close ad",
            downArrow: true,
            closeButtonAnimationDuration: 0.5
        };
        const config = { ...defaults, ...(options || {}) };

        return new Promise((resolve) => {
            const sticky = wantsStickyPinning(options, context);
            stopStickyPinning(wrapper);
            // Insert the CSS for the top scroll format
            wrapper.insertCSS(
                sticky ? `${topscrollCSS}\n${stickyPinningCSS}` : topscrollCSS
            );
            // Set the styles for the ad iframe
            if (ad) {
                setDimensionsUntilAdvantageAdSlot(ad);
            }

            // Change the content of the UI layer
            const uiContainer = document.createElement("div");
            uiContainer.id = "ui-container";

            const height = resolveTopscrollHeight(config.height);
            const topBarHeight = getTopBarHeight(config);
            wrapper.style.setProperty(
                "--adv-topscroll-height",
                `calc(${height} - ${topBarHeight}px)`
            );

            if (config?.closeButton) {
                const closeBtn = document.createElement("div");
                closeBtn.id = "close";
                closeBtn.addEventListener("click", () => {
                    logger.debug("Close button clicked");
                    wrapper.close();
                });
                uiContainer.appendChild(closeBtn);
                wrapper.uiLayer.style.setProperty(
                    "--before-content",
                    `'${config.closeButtonText}'`
                );
                wrapper.style.setProperty(
                    "--adv-close-button-animation-duration",
                    `${config.closeButtonAnimationDuration}s`
                );
            }

            if (config?.downArrow) {
                const downArrow = document.createElement("div");
                downArrow.id = "down-arrow";
                if (config.downArrowImage) {
                    // Encode characters that would end the CSS string early,
                    // e.g. the quotes in an inline SVG data URL.
                    const url = config.downArrowImage.replace(
                        /["\\\n\r]/g,
                        (char) => encodeURIComponent(char)
                    );
                    downArrow.style.backgroundImage = `url("${url}")`;
                }
                downArrow.addEventListener("click", () =>
                    handleDownArrowClick(wrapper)
                );
                uiContainer.appendChild(downArrow);
            }

            wrapper.uiLayer.insertCSS(topscrollUICSS);
            wrapper.uiLayer.changeContent(uiContainer);

            if (sticky) startStickyPinning(wrapper);

            resolve();
        });
    },
    simulate: (wrapper) => {
        wrapper.resetCSS();
        wrapper.insertCSS(topscrollCSS);
        const ad = document.createElement("div");
        ad.id = "simulated-ad";
        wrapper.changeContent(ad);

        // Change the content of the UI layer
        const uiContainer = document.createElement("div");
        uiContainer.id = "ui-container";
        const closeBtn = document.createElement("div");
        closeBtn.id = "close";
        const downArrow = document.createElement("div");
        downArrow.id = "down-arrow";
        uiContainer.appendChild(closeBtn);
        uiContainer.appendChild(downArrow);
        wrapper.uiLayer.insertCSS(topscrollUICSS);
        wrapper.uiLayer.changeContent(uiContainer);

        closeBtn.addEventListener("click", () => {
            logger.debug("Close button clicked");
            wrapper.close();
        });

        downArrow.addEventListener("click", () =>
            handleDownArrowClick(wrapper)
        );
    },
    reset: (wrapper, ad?) => {
        if (ad) {
            resetDimensionsUntilAdvantageAdSlot(ad);
        }
        stopStickyPinning(wrapper);
        wrapper.resetCSS();
        wrapper.style.removeProperty("--adv-topscroll-height");
        wrapper.style.removeProperty("--adv-close-button-animation-duration");
        wrapper.uiLayer.style.removeProperty("--before-content");
    },
    close: (wrapper) => {
        stopPositionCheck(wrapper);
        wrapper.animateClose(() => {
            stopStickyPinning(wrapper);
            wrapper.resetCSS();
            wrapper.style.removeProperty("--adv-topscroll-height");
            wrapper.style.removeProperty(
                "--adv-close-button-animation-duration"
            );
            wrapper.uiLayer.style.removeProperty("--before-content");
        });
    }
};
