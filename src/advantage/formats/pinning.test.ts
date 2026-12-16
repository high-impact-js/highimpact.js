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

/** Position of the slot and the ad; jsdom has no layout. */
let slotTop = 0;
let adTop = 0;

const createWrapper = () => {
    const wrapper = document.createElement("div") as any;
    wrapper.content = document.createElement("div");
    wrapper.append(wrapper.content);
    wrapper.insertCSS = jest.fn();
    wrapper.resetCSS = jest.fn();
    wrapper.animateClose = jest.fn();
    wrapper.uiLayer = Object.assign(document.createElement("div"), {
        insertCSS: jest.fn(),
        changeContent: jest.fn()
    });
    wrapper.getBoundingClientRect = () => ({ top: slotTop, bottom: slotTop + 800, height: 800 });
    wrapper.content.getBoundingClientRect = () => ({ top: adTop });
    document.body.append(wrapper);
    return wrapper as TestWrapper;
};

const scrollPage = async () => {
    window.dispatchEvent(new Event("scroll"));
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
};

const context = (publisherOptions: any, creativeOptions: any = {}) => ({
    publisherOptions,
    creativeOptions
});

beforeEach(() => {
    document.body.innerHTML = "";
    Object.defineProperty(window, "innerHeight", { value: 800, configurable: true });
    slotTop = 0;
    adTop = 0;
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
        adTop = 1; // Subpixel layout
        await scrollPage();
        expect(wrapper.getAttribute(ATTRIBUTE)).toBe("sticky");
    });

    it("goes back to fixed when the ad is out of place", async () => {
        const wrapper = await setup(createWrapper());
        adTop = -300;
        await scrollPage();
        expect(wrapper.getAttribute(ATTRIBUTE)).toBe("fixed");
        // The choice is final for this ad.
        adTop = 0;
        await scrollPage();
        expect(wrapper.getAttribute(ATTRIBUTE)).toBe("fixed");
    });

    it("allows for the ad's own top offset", async () => {
        const wrapper = createWrapper();
        wrapper.content.style.top = "50px";
        await setup(wrapper);
        adTop = 50;
        await scrollPage();
        expect(wrapper.getAttribute(ATTRIBUTE)).toBe("sticky");
        adTop = 0;
        await scrollPage();
        expect(wrapper.getAttribute(ATTRIBUTE)).toBe("fixed");
    });

    it("goes back to fixed before the slot scrolls into view", async () => {
        const wrapper = await setup(createWrapper());
        slotTop = 1500;
        adTop = 700;
        await scrollPage();
        expect(wrapper.getAttribute(ATTRIBUTE)).toBe("fixed");
    });

    // The ad only sticks while the slot is near the viewport.
    it.each([
        ["far below", 1600],
        ["above", -800]
    ])("does not check the position while the slot is %s the viewport", async (_position, top) => {
        const wrapper = await setup(createWrapper());
        slotTop = top;
        adTop = -300;
        await scrollPage();
        expect(wrapper.getAttribute(ATTRIBUTE)).toBe("sticky");
    });

    it("cleans up on reset", async () => {
        const wrapper = await setup(createWrapper());
        format.reset(wrapper);
        expect(wrapper.hasAttribute(ATTRIBUTE)).toBe(false);
        adTop = -300;
        await scrollPage();
        expect(wrapper.hasAttribute(ATTRIBUTE)).toBe(false);
    });

    it("keeps the ad pinned until the close animation is done", async () => {
        const wrapper = await setup(createWrapper());
        format.close!(wrapper);
        adTop = -300;
        await scrollPage();
        expect(wrapper.getAttribute(ATTRIBUTE)).toBe("sticky");
        wrapper.animateClose.mock.calls[0][0]();
        expect(wrapper.hasAttribute(ATTRIBUTE)).toBe(false);
    });

    it("does not carry over to the next ad in the same wrapper", async () => {
        const wrapper = await setup(createWrapper());
        // Closed, but replaced before the animation has finished.
        format.close!(wrapper);
        await setup(wrapper, {});
        expect(wrapper.insertCSS).toHaveBeenLastCalledWith(BASE_CSS);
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
