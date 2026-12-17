// Jest maps all CSS files to one module, so each stylesheet is this string.
jest.mock("./midscroll.css?inline", () => ({ __esModule: true, default: "/* css */" }));

import { midscroll } from "./midscroll";
import { topscroll } from "./topscroll";
import { wantsStickyPinning } from "./pinning";
import { AdvantageFormat, IAdvantageWrapper } from "../../types";

const ATTRIBUTE = "data-adv-pinning";
const BASE_CSS = "/* css */";
const EXTENDED_CSS = "/* css */\n/* css */";

type TestWrapper = IAdvantageWrapper & {
    insertCSS: jest.Mock;
    animateClose: jest.Mock;
};

/**
 * jsdom has no layout, so these stand in for it. The slot is 800px high, like
 * the viewport, and its track reaches 1600px past both ends.
 */
let slotTop = 0;
/** Where the ad ends up with each method. */
let adTop = { sticky: 0, fixed: 0 };
let observers: { callback: () => void; targets: Element[]; disconnected: boolean }[] = [];

const createWrapper = () => {
    const wrapper = document.createElement("div") as any;
    wrapper.container = document.createElement("div");
    wrapper.content = document.createElement("div");
    wrapper.content.className = "content";
    Object.defineProperty(wrapper.content, "offsetHeight", { value: 800, configurable: true });
    wrapper.append(wrapper.container);
    wrapper.container.append(wrapper.content);
    wrapper.insertCSS = jest.fn();
    wrapper.resetCSS = jest.fn();
    wrapper.animateClose = jest.fn();
    wrapper.uiLayer = Object.assign(document.createElement("div"), {
        insertCSS: jest.fn(),
        changeContent: jest.fn()
    });
    const rect = (top: number, height: number) => ({ top, height, bottom: top + height });
    wrapper.getBoundingClientRect = () => rect(slotTop, 800);
    wrapper.container.getBoundingClientRect = () => rect(slotTop - 1600, 4000);
    wrapper.content.getBoundingClientRect = () =>
        rect(wrapper.getAttribute(ATTRIBUTE) === "sticky" ? adTop.sticky : adTop.fixed, 800);
    document.body.append(wrapper);
    return wrapper as TestWrapper;
};

const nextFrame = () =>
    new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

const scrollPage = async () => {
    window.dispatchEvent(new Event("scroll"));
    await nextFrame();
};

/** Everything on the page that can start a position check. */
const changePage = async () => {
    document.body.dispatchEvent(new Event("animationend"));
    document.body.dispatchEvent(new Event("transitionend"));
    document.body.toggleAttribute("data-changed");
    document.documentElement.toggleAttribute("data-changed");
    await scrollPage();
};

const context = (publisherOptions: any, creativeOptions: any = {}) => ({
    publisherOptions,
    creativeOptions
});

beforeEach(() => {
    document.body.innerHTML = `<style>
        .content { position: fixed; }
        [${ATTRIBUTE}="sticky"] .content { position: sticky; }
    </style>`;
    Object.defineProperty(window, "innerHeight", { value: 800, configurable: true });
    slotTop = 0;
    adTop = { sticky: 0, fixed: 0 };
    observers = [];
    (window as any).IntersectionObserver = class {
        entry = { callback: () => {}, targets: [] as Element[], disconnected: false };
        constructor(callback: () => void) {
            this.entry.callback = callback;
            observers.push(this.entry);
        }
        observe(target: Element) {
            this.entry.targets.push(target);
        }
        disconnect() {
            this.entry.disconnected = true;
        }
    };
});

describe("wantsStickyPinning", () => {
    const sticky = { pinning: "sticky" as const };

    it("is false unless the publisher asks for sticky", () => {
        expect(wantsStickyPinning()).toBe(false);
        expect(wantsStickyPinning({})).toBe(false);
        expect(wantsStickyPinning({ pinning: "fixed" })).toBe(false);
        expect(wantsStickyPinning({ pinning: "nonsense" as any })).toBe(false);
        expect(wantsStickyPinning(sticky)).toBe(true);
    });

    it("ignores the creative", () => {
        expect(wantsStickyPinning(sticky, context({}, sticky))).toBe(false);
        expect(wantsStickyPinning({}, context(sticky))).toBe(true);
    });
});

describe.each<[string, AdvantageFormat]>([
    ["midscroll", midscroll],
    ["topscroll", topscroll]
])("%s with pinning", (_, format) => {
    const sticky = { pinning: "sticky" as const };
    const setup = async (wrapper: TestWrapper, options: any = sticky) => {
        await format.setup(wrapper, undefined, options, context(options));
        return wrapper;
    };

    it.each([undefined, {}, { pinning: "fixed" }])("leaves the default untouched for %p", async (options) => {
        const wrapper = createWrapper();
        await format.setup(wrapper, undefined, options as any);
        expect(wrapper.insertCSS).toHaveBeenCalledTimes(1);
        expect(wrapper.insertCSS).toHaveBeenCalledWith(BASE_CSS);
        expect(wrapper.hasAttribute(ATTRIBUTE)).toBe(false);
    });

    it("uses sticky when the publisher asks for it", async () => {
        const wrapper = await setup(createWrapper());
        expect(wrapper.insertCSS).toHaveBeenCalledWith(EXTENDED_CSS);
        expect(wrapper.getAttribute(ATTRIBUTE)).toBe("sticky");
    });

    it("ignores sticky from the creative", async () => {
        const wrapper = createWrapper();
        await format.setup(wrapper, undefined, sticky, context({}, sticky));
        expect(wrapper.insertCSS).toHaveBeenCalledWith(BASE_CSS);
        expect(wrapper.hasAttribute(ATTRIBUTE)).toBe(false);
    });

    it("stays sticky while the ad is in place", async () => {
        const wrapper = await setup(createWrapper());
        adTop.sticky = 1; // Subpixel layout
        await scrollPage();
        expect(wrapper.getAttribute(ATTRIBUTE)).toBe("sticky");
    });

    it("goes back to fixed when the ad is out of place", async () => {
        const wrapper = await setup(createWrapper());
        adTop.sticky = -300;
        await scrollPage();
        expect(wrapper.getAttribute(ATTRIBUTE)).toBe("fixed");
    });

    it("checks the position without waiting for a scroll", async () => {
        adTop.sticky = -300;
        const wrapper = await setup(createWrapper());
        await nextFrame();
        expect(wrapper.getAttribute(ATTRIBUTE)).toBe("fixed");
    });

    it("checks the position when the visible share of the ad or the slot changes", async () => {
        const wrapper = await setup(createWrapper());
        await nextFrame();
        expect(observers[0].targets).toEqual([wrapper.content, wrapper]);
        adTop.sticky = -300;
        observers[0].callback();
        await nextFrame();
        expect(wrapper.getAttribute(ATTRIBUTE)).toBe("fixed");
    });

    it.each(["documentElement", "body"] as const)(
        "checks the position before the next frame when document.%s changes",
        async (element) => {
            const wrapper = await setup(createWrapper());
            await nextFrame();
            adTop.sticky = -300;
            document[element].style.overflow = "hidden"; // A dialog locks scrolling
            await Promise.resolve();
            expect(wrapper.getAttribute(ATTRIBUTE)).toBe("fixed");
            document[element].style.overflow = "";
        }
    );

    it.each(["animationend", "transitionend"])("tries sticky again on %s around the slot", async (name) => {
        adTop.sticky = -300;
        const wrapper = await setup(createWrapper());
        await nextFrame();
        expect(wrapper.getAttribute(ATTRIBUTE)).toBe("fixed");
        adTop.sticky = 0;

        // Something else on the page, such as a hover effect.
        const other = document.body.appendChild(document.createElement("p"));
        other.dispatchEvent(new Event(name, { bubbles: true }));
        expect(wrapper.getAttribute(ATTRIBUTE)).toBe("fixed");

        document.body.dispatchEvent(new Event(name, { bubbles: true }));
        expect(wrapper.getAttribute(ATTRIBUTE)).toBe("sticky");
    });

    it("does not try fixed when the page is zoomed with CSS", async () => {
        const wrapper = createWrapper();
        wrapper.content.style.top = "80px";
        // Measured positions are zoomed, computed offsets are not.
        Object.defineProperty(wrapper.content, "offsetHeight", { value: 1000 });
        adTop = { sticky: 64, fixed: 64 };
        await setup(wrapper);
        const setAttribute = jest.spyOn(wrapper, "setAttribute");
        await scrollPage();
        expect(setAttribute).not.toHaveBeenCalled();
    });

    it("allows for the ad's own top offset", async () => {
        const wrapper = createWrapper();
        wrapper.content.style.top = "50px";
        adTop = { sticky: 50, fixed: 50 };
        await setup(wrapper);
        await scrollPage();
        expect(wrapper.getAttribute(ATTRIBUTE)).toBe("sticky");
        adTop.sticky = 0;
        await scrollPage();
        expect(wrapper.getAttribute(ATTRIBUTE)).toBe("fixed");
    });

    it("stays sticky when fixed would not put the ad in a better place", async () => {
        const wrapper = await setup(createWrapper());
        // For example an entrance animation that moves the page content.
        adTop = { sticky: 20, fixed: 20 };
        await scrollPage();
        expect(wrapper.getAttribute(ATTRIBUTE)).toBe("sticky");
    });

    it("finds a misplaced ad before the slot scrolls into view from below or above", async () => {
        for (const top of [1500, -1000]) {
            slotTop = top;
            adTop.sticky = top - 1600;
            const wrapper = await setup(createWrapper());
            await nextFrame();
            expect(wrapper.getAttribute(ATTRIBUTE)).toBe("fixed");
            format.reset(wrapper);
        }
    });

    it("stays sticky while the slot is too far away for the ad to stick", async () => {
        const wrapper = createWrapper();
        // The ad waits at the end of the track that is closest to the viewport.
        for (const [top, sticky] of [[3000, 1400], [-4000, -2400]]) {
            slotTop = top;
            adTop.sticky = sticky;
            await setup(wrapper);
            await scrollPage();
            expect(wrapper.getAttribute(ATTRIBUTE)).toBe("sticky");
        }
    });

    it("does not depend on the window height, which can differ from 100vh on mobile", async () => {
        Object.defineProperty(window, "innerHeight", { value: 1000, configurable: true });
        const wrapper = await setup(createWrapper());
        slotTop = 1800;
        adTop.sticky = 200;
        await scrollPage();
        expect(wrapper.getAttribute(ATTRIBUTE)).toBe("sticky");
    });

    it("tries sticky again when the slot leaves or enters the viewport", async () => {
        const wrapper = await setup(createWrapper());
        adTop.sticky = -300;
        await scrollPage();
        expect(wrapper.getAttribute(ATTRIBUTE)).toBe("fixed");

        // Works again, but the ad is in view, so it is left alone.
        adTop.sticky = 0;
        await scrollPage();
        expect(wrapper.getAttribute(ATTRIBUTE)).toBe("fixed");

        slotTop = -900;
        await scrollPage();
        expect(wrapper.getAttribute(ATTRIBUTE)).toBe("sticky");
    });

    it("stays fixed on a page where sticky never works", async () => {
        const wrapper = await setup(createWrapper());
        for (const top of [900, 400, -400, -900, 0]) {
            slotTop = top;
            adTop.sticky = top - 1600;
            await scrollPage();
            expect(wrapper.getAttribute(ATTRIBUTE)).toBe("fixed");
        }
    });

    it("reports fixed when the page has replaced the format's stylesheet", async () => {
        const wrapper = await setup(createWrapper());
        wrapper.content.style.position = "fixed";
        await scrollPage();
        expect(wrapper.getAttribute(ATTRIBUTE)).toBe("fixed");
    });

    it("cleans up on reset", async () => {
        const wrapper = await setup(createWrapper());
        format.reset(wrapper);
        expect(wrapper.hasAttribute(ATTRIBUTE)).toBe(false);
        expect(observers[0].disconnected).toBe(true);
        adTop.sticky = -300;
        await changePage();
        expect(wrapper.hasAttribute(ATTRIBUTE)).toBe(false);
    });

    it("keeps the ad pinned until the close animation is done", async () => {
        const wrapper = await setup(createWrapper());
        format.close!(wrapper);
        expect(observers[0].disconnected).toBe(true);
        adTop.sticky = -300;
        await changePage();
        expect(wrapper.getAttribute(ATTRIBUTE)).toBe("sticky");
        wrapper.animateClose.mock.calls[0][0]();
        expect(wrapper.hasAttribute(ATTRIBUTE)).toBe(false);
    });
});

describe("midscroll with behavior scroll", () => {
    it("does not pin the ad", async () => {
        const wrapper = createWrapper();
        const options = { behavior: "scroll" as const, pinning: "sticky" as const };
        (wrapper as any).messageHandler = { sendMessage: jest.fn() };
        await midscroll.setup(wrapper, undefined, options, context(options));
        expect(wrapper.insertCSS).toHaveBeenCalledWith(EXTENDED_CSS);
        expect(wrapper.hasAttribute(ATTRIBUTE)).toBe(false);
        midscroll.reset(wrapper);
    });
});
