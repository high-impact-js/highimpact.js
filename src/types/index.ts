export type ADVANTAGE_MESSAGE = "ADVANTAGE";

export enum AdvantageMessageAction {
    START_SESSION = "START_SESSION",
    CONFIRM_SESSION = "CONFIRM_SESSION",
    REQUEST_FORMAT = "REQUEST_FORMAT",
    FORMAT_CONFIRMED = "FORMAT_CONFIRMED",
    FORMAT_REJECTED = "FORMAT_REJECTED",
    SCROLL_PROGRESS = "SCROLL_PROGRESS"
}

export enum AdvantageFormatName {
    TopScroll = "TOPSCROLL",
    DoubleMidscroll = "DOUBLE_MIDSCROLL",
    DoubleMidscrollSingleCreative = "DOUBLE_MIDSCROLL_SINGLE_CREATIVE",
    Midscroll = "MIDSCROLL",
    TripleMidscroll = "TRIPLE_MIDSCROLL",
    WelcomePage = "WELCOME_PAGE"
}

export interface AdvantageAd {
    eventSource: MessageEventSource;
    port: MessagePort;
    iframe?: HTMLElement;
}

/** Controls how a configure call applies its local or remotely loaded config. */
export interface AdvantageConfigureOptions {
    /** Shallow-merge top-level keys by default; false replaces all settings. */
    merge?: boolean;
}

export interface AdvantageConfig {
    configUrlResolver?: (() => string) | undefined;
    formats?: AdvantageFormat[] | undefined;
    formatIntegrations?: AdvantageFormatIntegration[] | undefined;
    messageValidator?: ((
        parentElement: HTMLElement | IAdvantageWrapper,
        message: MessageEvent<any>
    ) => boolean) | undefined;
    enableHighImpactCompatibility?: boolean | undefined;
    /**
     * Enables format-agnostic High Impact JS creatives in the lean Advantage
     * entry point.
     *
     * @experimental The configuration shape may change before release.
     */
    formatAgnosticCreatives?: AdvantageFormatAgnosticCreatives | undefined;
}

/** @experimental The format-agnostic creative API may change before release. */
export type AdvantageAdSize = [number, number];

/** @experimental The format-agnostic creative API may change before release. */
export interface AdvantageCreativeFormatMapping {
    format: AdvantageFormatName | string;
    sizes: AdvantageAdSize[];
}

/**
 * Enables format-agnostic creatives that announce themselves with the
 * High Impact JS AD_RENDERED signal. The rendered size must be reported by an
 * ad-server integration through Advantage.reportSlotRendered().
 *
 * @experimental The configuration shape may change before release.
 */
export interface AdvantageFormatAgnosticCreatives {
    formatMappings: AdvantageCreativeFormatMapping[];
}

/** @experimental The format-agnostic creative API may change before release. */
export interface AdvantageSlotRenderReport {
    elementId: string;
    size?: AdvantageAdSize;
    isEmpty?: boolean;
}

/**
 * Merged configuration passed to format integration hooks.
 * Combines Advantage framework config with High Impact JS global config.
 *
 * Advantage properties (framework-level):
 * - formats: Available format definitions
 * - formatIntegrations: Other integration configurations
 * - messageValidator: Security validation function
 * - enableHighImpactCompatibility: Compatibility mode flag
 *
 * High Impact JS properties (publisher-level):
 * - plugins: Active plugins (e.g., ['gam', 'xandr'])
 * - topBarHeight: Site header height in pixels
 * - bottomBarHeight: Site footer height in pixels
 * - zIndex: Custom z-index for ads
 * - debug: Enable debug logging
 * - ignoreSlotOn: Function to skip certain ads
 */
export interface MergedIntegrationConfig extends Partial<AdvantageConfig> {
    // High Impact JS GlobalConfig properties
    plugins?: string[];
    topBarHeight?: number;
    bottomBarHeight?: number;
    zIndex?: number;
    ignoreSlotOn?: (html: string) => boolean;
    debug?: boolean;
}

export interface IAdvantageWrapper extends HTMLElement {
    container: HTMLElement;
    content: HTMLElement;
    currentFormat?: AdvantageFormatName | string;
    uiLayer: IAdvantageUILayer;
    contentNodes: Node[];
    allowedFormats: string[] | null;
    morphIntoFormat: (
        format: AdvantageFormatName | string,
        message?: AdvantageMessage
    ) => Promise<void>;
    forceFormat: (
        format: AdvantageFormatName | string,
        iframe?: HTMLIFrameElement,
        options?: any
    ) => Promise<void>;
    applyStylesToAllChildElements: (styles: string) => void;
    insertCSS: (CSS: string) => void;
    resetCSS: () => void;
    reset: () => Promise<void>;
    close: () => Promise<void>;
    changeContent: (content: string | HTMLElement) => void;
    simulateFormat: (format: AdvantageFormatName | string) => Promise<void>;
    animateClose: (callback?: () => void) => void;
    setAllowedFormats: (formats: string[]) => void;
    clearAllowedFormats: () => void;
}

export interface IAdvantageUILayer extends HTMLElement {
    changeContent: (content: string | HTMLElement) => void;
    insertCSS: (CSS: string) => void;
    getSlottedElement: (selector: string) => HTMLElement | null;
    getAllSlottedElements: (selector: string) => HTMLElement[];
    querySlottedElements: (selector: string) => HTMLElement[];
}

export interface AdvantageFormat {
    name: AdvantageFormatName | string;
    description: string;
    setup: (
        wrapper: IAdvantageWrapper,
        adIframe?: HTMLElement,
        options?: AdvantageFormatOptions,
        context?: AdvantageFormatSetupContext
    ) => Promise<void>;
    reset: (wrapper: IAdvantageWrapper, adIframe?: HTMLElement) => void;
    close?: (wrapper: IAdvantageWrapper, adIframe?: HTMLElement) => void;
    simulate?: (wrapper: IAdvantageWrapper) => void;
}

/** Scroll behaviour of the Midscroll format. */
export type AdvantageMidscrollBehavior = "fixed" | "scroll";

/** How a format keeps the ad in place while the page scrolls over it. */
export type AdvantagePinning = "fixed" | "sticky";

/**
 * Where the options passed to a format's setup came from. `options` is the
 * merged result; use this to let publisher settings limit what a creative
 * can request, for example a maximum height.
 */
export interface AdvantageFormatSetupContext {
    /**
     * Options set by the publisher: High Impact JS template config, format
     * integration options and options passed to `forceFormat`.
     */
    publisherOptions: AdvantageFormatOptions;
    /** Options the creative sent in its `REQUEST_FORMAT` message. */
    creativeOptions: AdvantageFormatOptions;
}

export interface AdvantageFormatOptions {
    closeButton?: boolean;
    closeButtonText?: string;
    closeButtonAnimationDuration?: number;
    downArrow?: boolean;
    /**
     * URL of an image to show in the scroll-down arrow button instead of the
     * built-in chevron. Used by the Topscroll format.
     */
    downArrowImage?: string;
    /**
     * Height of the format.
     * A number is read as a percentage of the viewport height (`80` → `80vh`)
     * and must be between 0 and 100. A string is used as a CSS length, for
     * example `"600px"`, `"75svh"` or `"min(80vh, 700px)"`.
     *
     * Used by the Midscroll format (defaults to the full viewport height)
     * and the Topscroll format (defaults to `80svh`; numbers are read as
     * `svh`).
     * A height requested by the creative can never be taller than the
     * publisher's height (or the full viewport when the publisher sets none).
     */
    height?: number | string;
    /**
     * How the Midscroll format behaves while the page scrolls.
     *
     * - `"fixed"` (default): the ad stays fixed behind the page content and is
     *   revealed through the slot, creating the parallax effect.
     * - `"scroll"`: the ad scrolls together with the page content, like a
     *   regular element. Combine it with `scrollProgress` to drive
     *   scroll-based animations in the creative.
     *
     * @default "fixed"
     */
    behavior?: AdvantageMidscrollBehavior;
    /**
     * Publisher only: the behaviors a creative may request. When a creative
     * asks for one that is not listed, the publisher's `behavior` is used if
     * it is listed, otherwise the first listed behavior. Ignored when sent
     * by a creative.
     *
     * Used by the Midscroll format. By default all behaviors are allowed.
     */
    allowedBehaviors?: AdvantageMidscrollBehavior[];
    /**
     * Sends `SCROLL_PROGRESS` messages to the creative while the format is
     * active. Each message carries `progress` (0 when the slot enters the
     * bottom of the viewport, 1 when it has left the top) and `visibility`
     * (the share of the slot that is visible, 0 to 1).
     *
     * Used by the Midscroll format. Defaults to `true` when `behavior` is
     * `"scroll"` and `false` otherwise.
     */
    scrollProgress?: boolean;
    /**
     * Publisher only: how the ad is kept in place while the page scrolls over
     * it. Both look the same to the user. Ignored when sent by a creative.
     *
     * - `"fixed"` (default): `position: fixed`, clipped with `clip-path`.
     *   Safari and Firefox do not account for the clipping when they measure
     *   viewability, and report the ad as in view when it is not.
     * - `"sticky"`: `position: sticky`, clipped with `overflow: clip`, which
     *   is measured correctly. Uses `"fixed"` for as long as sticky does not
     *   work on the page, for example inside an element with
     *   `overflow: hidden`.
     *
     * The wrapper's `data-adv-pinning` attribute shows which one is in use
     * after `"sticky"` was requested.
     *
     * Used by the Topscroll format and by the Midscroll format when its
     * `behavior` is `"fixed"`.
     *
     * @default "fixed"
     */
    pinning?: AdvantagePinning;
    topBarHeight?: number;
    sessionID?: string;
    /**
     * The duration in seconds before the format closes automatically.
     * If set to 0, the format will not close automatically.
     *
     * @type {number}
     * @defult 12
     */
    autoCloseDuration?: number;
    /**
     * You can customize this item to replace the default site title.
     * When set to `false`, title will be hidden. Useful when you have customize `continueToLabel`.
     *
     * @type {(string | boolean)}
     * @default window.location.hostname
     */
    siteTitle?: string | boolean;
    /**
     * Logo file to display in Welcome page header bar, right before the `continueToLabel`. Accepts a path string to the image.
     * If not set, current sites favicon will be displayed.
     * If set to `false`, logo will be hidden.
     *
     * @type {string | boolean}
     * @default https://icons.duckduckgo.com/ip3/[hostname].ico
     */
    logo?: string;
    scrollBackToTop?: boolean;
    adLabel?: string;
    /**
     * Can be used to customize the label of the continue to site
     * @defaul Continue to */
    continueToLabel?: string;
    /**
     * URL to the background ad. Only used in the Double Midscroll format.
     * This is set from the foreground ad.
     */
    backgroundAdURL?: string;
    allowedOrigins?: string[];
    dangerouslyAllowAllOrigins?: boolean;
}

export interface AdvantageFormatIntegration {
    format: AdvantageFormatName | string;
    options?: AdvantageFormatOptions;
    /** Optional site-specific adjustments; omit it to only supply options. */
    setup?: (
        wrapper: IAdvantageWrapper,
        adIframe?: HTMLIFrameElement | HTMLElement,
        config?: MergedIntegrationConfig
    ) => Promise<void>;
    teardown?: (
        wrapper: IAdvantageWrapper,
        adIframe?: HTMLIFrameElement | HTMLElement,
        config?: MergedIntegrationConfig
    ) => void;
    close?: (
        wrapper: IAdvantageWrapper,
        adIframe?: HTMLIFrameElement | HTMLElement,
        config?: MergedIntegrationConfig
    ) => void;
    reset?: (
        wrapper: IAdvantageWrapper,
        adIframe?: HTMLIFrameElement | HTMLElement,
        config?: MergedIntegrationConfig
    ) => void;
    /** @deprecated use close */
    onClose?: (
        wrapper: IAdvantageWrapper,
        adIframe?: HTMLIFrameElement | HTMLElement
    ) => void;
    /** @deprecated use reset */
    onReset?: (
        wrapper: IAdvantageWrapper,
        adIframe?: HTMLIFrameElement | HTMLElement
    ) => void;
}

/**
 * A message between a creative and Advantage. A `REQUEST_FORMAT` message can
 * also carry format options (for example `height` or `behavior`); they
 * override the options the publisher has configured, within the limits the
 * format applies. Security options (`allowedOrigins`,
 * `dangerouslyAllowAllOrigins`) and publisher limits (`allowedBehaviors`)
 * are ignored when sent by a creative.
 */
export interface AdvantageMessage extends AdvantageFormatOptions {
    sessionID: string;
    type: ADVANTAGE_MESSAGE;
    action: AdvantageMessageAction;
    format?: AdvantageFormatName;
    origins?: string[];
    gqid?: string;
    targetingMap?: { [key: string]: string[] };
    backgroundAdURL?: string;
    /** `SCROLL_PROGRESS` only: progress through the viewport, 0 to 1. */
    progress?: number;
    /** `SCROLL_PROGRESS` only: share of the slot that is visible, 0 to 1. */
    visibility?: number;
}

// Lifecycle event types
export interface AdvantageEventDetail {
    format: AdvantageFormatName | string;
    wrapper: IAdvantageWrapper;
    iframe?: HTMLElement;
}

export interface AdvantageEventMap {
    "advantage:format-start": CustomEvent<AdvantageEventDetail>;
    "advantage:format-close": CustomEvent<AdvantageEventDetail>;
    "advantage:format-reset": CustomEvent<AdvantageEventDetail>;
}
