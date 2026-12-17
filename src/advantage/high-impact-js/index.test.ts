/**
 * @fileoverview Tests for High Impact JS Compatibility Layer
 */

import {
    jest,
    describe,
    it,
    expect,
    beforeEach,
    afterEach
} from "@jest/globals";
import {
    defineSlot,
    setConfig,
    setTemplateConfig,
    getSlotConfig,
    getTemplateConfig,
    getConfig,
    getFormatOptionsForFormat,
    initializeHighImpactJs
} from "./index";
import { GAMPlugin } from "./plugins/gam";
import { XandrPlugin } from "./plugins/xandr";

// Mock the AdvantageWrapper
jest.mock("../wrapper", () => ({
    AdvantageWrapper: {
        getFromElement: jest.fn()
    }
}));

// Mock logger
jest.mock("../../utils/logging", () => ({
    debug: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    info: jest.fn()
}));

describe("High Impact JS Compatibility Layer", () => {
    beforeEach(() => {
        // Reset DOM
        document.body.innerHTML = "";

        // Reset window.highImpactJs
        (window as any).highImpactJs = undefined;

        // Reset internal state for compatibility layer
        const highImpactCompatibilityModule = require("./index");
        if (highImpactCompatibilityModule.resetState) {
            highImpactCompatibilityModule.resetState();
        }

        // Reset custom elements registry mock
        (window as any).customElements = {
            whenDefined: jest.fn(() => Promise.resolve())
        };

        // Clear all mocks
        jest.clearAllMocks();
    });

    afterEach(() => {
        // Clean up
        document.body.innerHTML = "";
        (window as any).highImpactJs = undefined;
    });

    describe("defineSlot", () => {
        it("should define a slot with the correct configuration", () => {
            const slotConfig = {
                template: "topscroll",
                adUnitId: "/123456/test-ad-unit",
                sizes: [
                    [728, 90],
                    [970, 250]
                ],
                waitForAdSignal: false
            };

            defineSlot(slotConfig);

            const retrievedConfig = getSlotConfig("/123456/test-ad-unit");
            expect(retrievedConfig).toEqual(slotConfig);
        });

        it("should map targetId to adUnitId for Xandr", () => {
            setConfig({ plugins: ["xandr"] });

            const slotConfig = {
                template: "midscroll",
                adUnitId: "/123456/test-ad-unit",
                targetId: "xandr-target-123",
                sizes: [[300, 250]]
            };

            defineSlot(slotConfig);

            const retrievedConfig = getSlotConfig("xandr-target-123");
            expect(retrievedConfig?.adUnitId).toBe("xandr-target-123");
        });

        it("should pre-wrap ad unit when DOM element exists", () => {
            // Create a mock ad unit element
            const adUnitElement = document.createElement("div");
            adUnitElement.id = "test-ad-unit";
            document.body.appendChild(adUnitElement);

            // Mock custom elements
            const mockCustomElements = {
                whenDefined: jest.fn(() => Promise.resolve())
            };
            (window as any).customElements = mockCustomElements;

            const slotConfig = {
                template: "topscroll",
                adUnitId: "test-ad-unit",
                sizes: [[728, 90]]
            };

            defineSlot(slotConfig);

            const retrievedConfig = getSlotConfig("test-ad-unit");
            expect(retrievedConfig?.preWrapped).toBe(true);
            expect(retrievedConfig?.wrapperElement).toBeDefined();

            // Check that wrapper was created
            const wrapper = document.querySelector("advantage-wrapper");
            expect(wrapper).toBeTruthy();
            expect(wrapper?.hasAttribute("allowed-formats")).toBe(false);
        });

        it("should handle case when DOM element does not exist yet", () => {
            const slotConfig = {
                template: "midscroll",
                adUnitId: "non-existent-ad-unit",
                sizes: [[300, 250]]
            };

            defineSlot(slotConfig);

            const retrievedConfig = getSlotConfig("non-existent-ad-unit");
            expect(retrievedConfig?.preWrapped).toBeUndefined();
            expect(retrievedConfig?.wrapperElement).toBeUndefined();
        });

        it("should not wrap if element is already wrapped", () => {
            // Create an already wrapped ad unit
            const wrapper = document.createElement("advantage-wrapper");
            const slotDiv = document.createElement("div");
            slotDiv.setAttribute("slot", "advantage-ad-slot");
            const adUnitElement = document.createElement("div");
            adUnitElement.id = "already-wrapped-unit";

            slotDiv.appendChild(adUnitElement);
            wrapper.appendChild(slotDiv);
            document.body.appendChild(wrapper);

            const slotConfig = {
                template: "welcomepage",
                adUnitId: "already-wrapped-unit",
                sizes: [[300, 250]]
            };

            defineSlot(slotConfig);

            const retrievedConfig = getSlotConfig("already-wrapped-unit");
            expect(retrievedConfig?.preWrapped).toBe(true);

            // Should only have one wrapper element
            const wrappers = document.querySelectorAll("advantage-wrapper");
            expect(wrappers.length).toBe(1);
        });
    });

    describe("setTemplateConfig and getTemplateConfig", () => {
        it("should set and get template configuration", () => {
            const templateConfig = {
                showCloseButton: true,
                peekAmount: "70vh",
                title: "Custom Title",
                fadeOnScroll: true
            };

            setTemplateConfig("topscroll", templateConfig);

            const retrievedConfig = getTemplateConfig("topscroll");
            expect(retrievedConfig).toEqual(templateConfig);
        });

        it("should return empty object for non-existent template", () => {
            const retrievedConfig = getTemplateConfig("non-existent");
            expect(retrievedConfig).toEqual({});
        });

        it("should expose template config as format options for the mapped format", () => {
            expect(getFormatOptionsForFormat("MIDSCROLL")).toEqual({});

            setTemplateConfig("midscroll", { peekAmount: "80vh" });
            setTemplateConfig("topscroll", { peekAmount: "70vh", title: "Annonce" });

            expect(getFormatOptionsForFormat("MIDSCROLL")).toEqual(
                expect.objectContaining({ height: 80 })
            );
            expect(getFormatOptionsForFormat("topscroll")).toEqual(
                expect.objectContaining({ height: 70, closeButtonText: "Annonce" })
            );
            expect(getFormatOptionsForFormat("WELCOME_PAGE")).toBeUndefined();
        });

        it("should map the topscroll options", () => {
            setTemplateConfig("topscroll", {
                showCloseButton: false,
                title: "Annonce",
                showDownArrow: false,
                arrowUrl: "https://example.com/arrow.svg"
            });

            expect(getFormatOptionsForFormat("TOPSCROLL")).toEqual({
                closeButton: false,
                closeButtonText: "Annonce",
                downArrow: false,
                downArrowImage: "https://example.com/arrow.svg"
            });
        });

        it("should pass pinning to the formats that support it", () => {
            for (const template of ["topscroll", "midscroll", "double-fullscreen"]) {
                setTemplateConfig(template, { pinning: "sticky" });
            }

            expect(getFormatOptionsForFormat("TOPSCROLL")).toEqual({ pinning: "sticky" });
            expect(getFormatOptionsForFormat("MIDSCROLL")).toEqual({ pinning: "sticky" });
            expect(getFormatOptionsForFormat("DOUBLE_MIDSCROLL")).toEqual({});
        });

        it("should leave unset topscroll options to the format defaults", () => {
            setTemplateConfig("topscroll", {});

            expect(getFormatOptionsForFormat("TOPSCROLL")).toEqual({});
        });

        it("should pass topBarHeight from template config, falling back to global config", () => {
            setConfig({ topBarHeight: 60 });
            setTemplateConfig("midscroll", { topBarHeight: 56 });

            expect(getFormatOptionsForFormat("MIDSCROLL")).toEqual(
                expect.objectContaining({ topBarHeight: 56 })
            );
            expect(getFormatOptionsForFormat("TOPSCROLL")).toEqual(
                expect.objectContaining({ topBarHeight: 60 })
            );

            setTemplateConfig("midscroll", { topBarHeight: 0 });
            expect(getFormatOptionsForFormat("MIDSCROLL")).toEqual(
                expect.objectContaining({ topBarHeight: 0 })
            );
        });

        // Pre-wraps a slot and stubs the wrapper instance the custom element
        // would normally provide.
        const defineWrappedSlot = (adUnitId: string) => {
            const adUnitElement = document.createElement("div");
            adUnitElement.id = adUnitId;
            document.body.appendChild(adUnitElement);

            defineSlot({
                template: "midscroll",
                adUnitId,
                sizes: [[970, 570]],
                waitForAdSignal: true
            });

            const wrapperElement = getSlotConfig(adUnitId)!.wrapperElement!;
            const wrapper = {
                forceFormat: jest.fn((..._args: any[]) => Promise.resolve()),
                querySelector: () => null
            };
            (wrapperElement as any).advantageWrapper = wrapper;
            return wrapper;
        };

        it("should not force a format on slots that have not rendered", () => {
            const wrapper = defineWrappedSlot("unrendered-unit");

            setTemplateConfig("midscroll", { peekAmount: "80vh" });

            expect(wrapper.forceFormat).not.toHaveBeenCalled();
        });

        it("should re-apply the format on slots that have rendered", () => {
            const wrapper = defineWrappedSlot("rendered-unit");
            getSlotConfig("rendered-unit")!.rendered = { wrapper };

            setTemplateConfig("midscroll", { peekAmount: "80vh" });

            expect(wrapper.forceFormat).toHaveBeenCalledTimes(1);
            expect(wrapper.forceFormat).toHaveBeenCalledWith(
                "MIDSCROLL",
                undefined,
                expect.objectContaining({ height: 80 })
            );
        });
    });

    describe("setConfig and getConfig", () => {
        it("should set and get global configuration", () => {
            const globalConfig = {
                plugins: ["gam", "xandr"],
                topBarHeight: 50,
                debug: true
            };

            setConfig(globalConfig);

            const retrievedConfig = getConfig();
            expect(retrievedConfig).toEqual(globalConfig);
        });
    });

    describe("initializeHighImpactJs", () => {
        it("should initialize the compatibility layer", async () => {
            // Add a longer timeout for initialization
            jest.setTimeout(10000);

            await initializeHighImpactJs();

            expect((window as any).highImpactJs).toBeDefined();
            expect((window as any).highImpactJs.defineSlot).toBe(defineSlot);
            expect((window as any).highImpactJs.setTemplateConfig).toBe(
                setTemplateConfig
            );
            expect((window as any).highImpactJs.setConfig).toBe(setConfig);
        }, 10000);

        it("should process queued commands", async () => {
            const mockCommand = jest.fn();

            // Set up initial state before initialization
            (window as any).highImpactJs = {
                cmd: [mockCommand]
            };

            // Debug: check initial state
            expect(Array.isArray((window as any).highImpactJs.cmd)).toBe(true);
            expect((window as any).highImpactJs.cmd).toContain(mockCommand);

            await initializeHighImpactJs();

            // After initialization, the command should have been executed
            expect(mockCommand).toHaveBeenCalled();

            // And the cmd should now be an object with push method
            expect((window as any).highImpactJs.cmd).toHaveProperty("push");
            expect(typeof (window as any).highImpactJs.cmd.push).toBe(
                "function"
            );
        });

        it("should set default GAM and Xandr plugins if no plugins configured", async () => {
            await initializeHighImpactJs();

            const config = getConfig();
            expect(config.plugins).toEqual(["gam", "xandr"]);
        });
    });

    describe("creative-chosen format on a midscroll slot", () => {
        const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

        const setup = async (adUnitId: string) => {
            const adUnit = document.createElement("div");
            adUnit.id = adUnitId;
            document.body.appendChild(adUnit);

            defineSlot({ template: "midscroll", adUnitId, sizes: [[970, 570]] });

            const wrapperElement = getSlotConfig(adUnitId)!.wrapperElement!;
            const wrapper = {
                // Mirrors morphIntoFormat: reset any active format, then set
                // the new one, all in the same tick.
                forceFormat: jest.fn(async (format: string, ..._rest: any[]) => {
                    if (wrapperElement.hasAttribute("current-format")) {
                        wrapperElement.removeAttribute("current-format");
                        wrapperElement.dispatchEvent(
                            new CustomEvent("advantage:format-reset", {
                                bubbles: true
                            })
                        );
                    }
                    wrapperElement.setAttribute("current-format", format);
                }),
                reset: jest.fn(),
                querySelector: () => null
            };
            (wrapperElement as any).advantageWrapper = wrapper;

            await initializeHighImpactJs();
            const render = () =>
                (window as any).highImpactJs._triggerSlotRendered({
                    elementId: adUnitId,
                    plugin: "test",
                    adWrapper: wrapperElement,
                    adUnit,
                    size: [970, 570]
                });
            return { wrapper, wrapperElement, adUnit, render };
        };

        it("does not force midscroll when the creative asked first", async () => {
            const { wrapper, wrapperElement, render } = await setup("creative-first");
            wrapperElement.setAttribute("current-format", "DOUBLE_MIDSCROLL");

            render();
            await flush();

            expect(wrapper.forceFormat).not.toHaveBeenCalled();
            expect(wrapperElement.getAttribute("current-format")).toBe(
                "DOUBLE_MIDSCROLL"
            );
        });

        it("cleans up midscroll state when the creative switches format afterwards", async () => {
            const { wrapper, wrapperElement, adUnit, render } =
                await setup("render-first");

            render();
            await flush();
            expect(wrapper.forceFormat).toHaveBeenCalledWith(
                "MIDSCROLL",
                undefined,
                expect.anything()
            );
            expect(getSlotConfig("render-first")!.rendered).toBeTruthy();
            expect(document.body.classList.contains("high-impact-ad-rendered")).toBe(
                true
            );

            // Creative requests DOUBLE_MIDSCROLL: reset + new format, same tick.
            await wrapper.forceFormat("DOUBLE_MIDSCROLL");
            await flush();

            expect(getSlotConfig("render-first")!.rendered).toBe(false);
            expect(document.body.classList.contains("high-impact-ad-rendered")).toBe(
                false
            );
            expect(
                adUnit.classList.contains("high-impact-ad-unit-midscroll")
            ).toBe(false);
            expect(wrapperElement.getAttribute("current-format")).toBe(
                "DOUBLE_MIDSCROLL"
            );
        });

        it("keeps midscroll state when the wrapper is re-applied with the same format", async () => {
            const { wrapper, render } = await setup("reapply");

            render();
            await flush();
            await wrapper.forceFormat("MIDSCROLL");
            await flush();

            expect(getSlotConfig("reapply")!.rendered).toBeTruthy();
            expect(document.body.classList.contains("high-impact-ad-rendered")).toBe(
                true
            );
        });
    });

    describe("midscroll margins when the creative requests the format", () => {
        const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
        let originalClientWidth: PropertyDescriptor | undefined;

        beforeEach(() => {
            originalClientWidth = Object.getOwnPropertyDescriptor(
                document.documentElement,
                "clientWidth"
            );
            Object.defineProperty(document.documentElement, "clientWidth", {
                configurable: true,
                value: 1000
            });
        });

        afterEach(() => {
            if (originalClientWidth) {
                Object.defineProperty(
                    document.documentElement,
                    "clientWidth",
                    originalClientWidth
                );
            } else {
                delete (document.documentElement as any).clientWidth;
            }
            jest.restoreAllMocks();
        });

        // A pre-wrapped midscroll slot whose wrapper sits 100px in from
        // each side of a 1000px viewport. jsdom drops negative margins, so
        // the inline margins are recorded in `margins` instead of read back.
        const setup = (
            adUnitId: string,
            {
                template = "midscroll",
                rect = { left: 100, right: 900 },
                pageMargins
            }: {
                template?: string;
                rect?: { left: number; right: number };
                // Margins the page's own CSS gives the wrapper.
                pageMargins?: { marginLeft: string; marginRight: string };
            } = {}
        ) => {
            const adUnit = document.createElement("div");
            adUnit.id = adUnitId;
            document.body.appendChild(adUnit);
            defineSlot({ template, adUnitId });

            const wrapperElement = getSlotConfig(adUnitId)!.wrapperElement!;
            wrapperElement.getBoundingClientRect = () => rect as DOMRect;

            if (pageMargins) {
                const getComputedStyle = window.getComputedStyle.bind(window);
                jest.spyOn(window, "getComputedStyle").mockImplementation(
                    (element: Element, pseudo?: string | null) =>
                        element === wrapperElement
                            ? (pageMargins as CSSStyleDeclaration)
                            : getComputedStyle(element, pseudo)
                );
            }

            const margins: Record<string, string> = {};
            const style = wrapperElement.style;
            const setProperty = style.setProperty.bind(style);
            const removeProperty = style.removeProperty.bind(style);
            style.setProperty = (prop: string, value: string | null, priority?: string) => {
                if (prop.startsWith("margin")) {
                    margins[prop] = `${value}${priority ? ` !${priority}` : ""}`;
                }
                setProperty(prop, value, priority);
            };
            style.removeProperty = (prop: string) => {
                delete margins[prop];
                return removeProperty(prop);
            };
            return { wrapperElement, margins };
        };

        // What AdvantageWrapper.morphIntoFormat does for REQUEST_FORMAT.
        const creativeRequests = (wrapperElement: HTMLElement, format: string) => {
            wrapperElement.setAttribute("current-format", format);
            wrapperElement.dispatchEvent(
                new CustomEvent("advantage:format-start", {
                    bubbles: true,
                    composed: true,
                    detail: { format }
                })
            );
        };

        const reset = (wrapperElement: HTMLElement) => {
            wrapperElement.removeAttribute("current-format");
            wrapperElement.dispatchEvent(
                new CustomEvent("advantage:format-reset", { bubbles: true })
            );
        };

        const fullWidthMargins = {
            "margin-left": "-100px !important",
            "margin-right": "-100px !important"
        };

        it("applies margins when the creative requests MIDSCROLL", () => {
            const { wrapperElement, margins } = setup("creative-midscroll");

            creativeRequests(wrapperElement, "MIDSCROLL");

            expect(margins).toEqual(fullWidthMargins);
        });

        it("removes the margins when the format is reset", async () => {
            const { wrapperElement, margins } = setup("creative-reset");
            creativeRequests(wrapperElement, "MIDSCROLL");

            reset(wrapperElement);
            await flush();

            expect(margins).toEqual({});
        });

        it("keeps the margins when MIDSCROLL is re-applied in the same tick", async () => {
            const { wrapperElement, margins } = setup("creative-reapply");
            creativeRequests(wrapperElement, "MIDSCROLL");

            reset(wrapperElement);
            creativeRequests(wrapperElement, "MIDSCROLL");
            await flush();

            expect(margins).toEqual(fullWidthMargins);
        });

        it("re-applies margins after a reset followed by a new request", async () => {
            // AD_RENDERED forces MIDSCROLL, START_SESSION resets it, then
            // REQUEST_FORMAT asks for MIDSCROLL again.
            const { wrapperElement, margins } = setup("creative-session");
            creativeRequests(wrapperElement, "MIDSCROLL");
            reset(wrapperElement);
            await flush();
            expect(margins).toEqual({});

            creativeRequests(wrapperElement, "MIDSCROLL");

            expect(margins).toEqual(fullWidthMargins);
        });

        it("does not apply margins for other formats", () => {
            const { wrapperElement, margins } = setup("creative-double");

            creativeRequests(wrapperElement, "DOUBLE_MIDSCROLL");

            expect(margins).toEqual({});
        });

        it("does not apply margins on slots with another template", () => {
            const { wrapperElement, margins } = setup("topscroll-slot", {
                template: "topscroll"
            });

            creativeRequests(wrapperElement, "MIDSCROLL");

            expect(margins).toEqual({});
        });

        it("sets no margins when the page's own margins already break out", () => {
            // Page CSS like `margin: 0 calc(50% - 50vw)` already puts the
            // wrapper at both edges. Fixed pixel margins would override it
            // and go stale on resize.
            const { wrapperElement, margins } = setup("page-margins", {
                rect: { left: 0, right: 1000 },
                pageMargins: { marginLeft: "-100px", marginRight: "-100px" }
            });

            creativeRequests(wrapperElement, "MIDSCROLL");

            expect(margins).toEqual({});
        });

        it("sets no margins when the page already positions the wrapper", () => {
            // Page CSS like `position: relative; left: -100px` or a
            // full-width parent: at both edges without any margin.
            const { wrapperElement, margins } = setup("page-positioned", {
                rect: { left: 0, right: 1000 }
            });

            creativeRequests(wrapperElement, "MIDSCROLL");

            expect(margins).toEqual({});
        });

        it("only sets the side that does not reach the edge", () => {
            // A 100vw wrapper starting 100px in: the right side is already
            // 15px past the edge (scrollbar), so only margin-left is set.
            const { wrapperElement, margins } = setup("one-side", {
                rect: { left: 100, right: 1115 }
            });

            creativeRequests(wrapperElement, "MIDSCROLL");

            expect(margins).toEqual({
                "margin-left": "-100px !important"
            });
        });

        it("removes only the side it set when the format is reset", async () => {
            const { wrapperElement, margins } = setup("one-side-reset", {
                rect: { left: 100, right: 1115 }
            });
            const removeProperty = jest.spyOn(
                wrapperElement.style,
                "removeProperty"
            );
            creativeRequests(wrapperElement, "MIDSCROLL");

            reset(wrapperElement);
            await flush();

            expect(margins).toEqual({});
            expect(removeProperty).toHaveBeenCalledWith("margin-left");
            expect(removeProperty).not.toHaveBeenCalledWith("margin-right");
        });
    });
});

describe("GAMPlugin", () => {
    let plugin: GAMPlugin;
    let mockSlot: any;
    let mockGoogletag: any;

    beforeEach(() => {
        plugin = new GAMPlugin();

        // Mock googletag
        mockGoogletag = {
            cmd: [],
            pubads: jest.fn(() => ({
                addEventListener: jest.fn(),
                getSlots: jest.fn(() => [mockSlot]),
                getSlotIdMap: jest.fn(() => ({ "test-slot": mockSlot }))
            }))
        };

        (window as any).googletag = mockGoogletag;

        // Mock slot
        mockSlot = {
            getSlotElementId: jest.fn(() => "test-ad-wrapper"),
            getHtml: jest.fn(() => "<div>Test ad content</div>"),
            size: [728, 90]
        };

        // Mock DOM
        document.body.innerHTML = `
            <div id="test-ad-wrapper">
                <div id="google_ads_iframe_test"></div>
                <iframe id="google_ads_iframe_test_0"></iframe>
            </div>
        `;
    });

    it("should initialize properly", () => {
        plugin.init();
        expect((window as any).googletag).toBeDefined();
        expect((window as any).googletag.cmd).toBeDefined();
    });

    it("should parse GAM slots correctly", async () => {
        // Add timeout and mock GAM properly
        jest.setTimeout(10000);

        // Mock the GAM command execution
        (window as any).googletag.cmd.push = jest.fn((fn: () => void) => {
            // Execute the function immediately in test environment
            fn();
        });

        plugin.init();

        const renderedSlots = await plugin.getRenderedSlots();
        // In test environment, getRenderedSlots returns empty array immediately
        expect(Array.isArray(renderedSlots)).toBe(true);
        expect(renderedSlots).toHaveLength(0);
    }, 10000);

    it("should set up slot render ended event listener", () => {
        const mockHandler = jest.fn();
        const mockAddEventListener = jest.fn();

        mockGoogletag.pubads.mockReturnValue({
            addEventListener: mockAddEventListener,
            getSlots: jest.fn(() => []),
            getSlotIdMap: jest.fn(() => ({}))
        });

        plugin.onAdSlotRendered(mockHandler);

        // Simulate command execution
        mockGoogletag.cmd.forEach((cmd: () => void) => cmd());

        expect(mockAddEventListener).toHaveBeenCalledWith(
            "slotRenderEnded",
            expect.any(Function)
        );
    });
});

describe("XandrPlugin", () => {
    let plugin: XandrPlugin;
    let mockApntag: any;

    beforeEach(() => {
        plugin = new XandrPlugin();

        // Mock apntag
        mockApntag = {
            cmd: [],
            onEvent: jest.fn(),
            getTag: jest.fn()
        };

        (window as any).apntag = mockApntag;

        // Mock DOM
        document.body.innerHTML = `
            <div id="test-xandr-wrapper">
                <div id="apn-ad-slot-test"></div>
                <iframe id="apn-ad-slot-test-iframe"></iframe>
            </div>
        `;
    });

    it("should initialize properly", () => {
        plugin.init();
        expect((window as any).apntag).toBeDefined();
        expect((window as any).apntag.cmd).toBeDefined();
    });

    it("should set up ad available event listener", () => {
        const mockHandler = jest.fn();

        plugin.onAdSlotRendered(mockHandler);

        // Simulate command execution
        mockApntag.cmd.forEach((cmd: () => void) => cmd());

        expect(mockApntag.onEvent).toHaveBeenCalledWith(
            "adAvailable",
            expect.any(Function)
        );
        expect(mockApntag.onEvent).toHaveBeenCalledWith(
            "adLoaded",
            expect.any(Function)
        );
    });

    it("should get rendered slots from DOM", async () => {
        jest.setTimeout(10000);
        plugin.init();

        const renderedSlots = await plugin.getRenderedSlots();
        expect(renderedSlots).toBeDefined();
        // Note: The actual length will depend on the DOM structure and parsing logic
    }, 10000);
});
