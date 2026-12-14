jest.mock("./midscroll.css?inline", () => ({ __esModule: true, default: "/* base */" }));
jest.mock("./midscroll-scroll.css?inline", () => ({ __esModule: true, default: "/* scroll */" }));

import {
    midscroll,
    resolveMidscrollBehavior,
    resolveMidscrollSettings,
    calculateScrollProgress
} from "./midscroll";
import { resolveHeight } from "./format-helper";
import { AdvantageMessageAction, IAdvantageWrapper } from "../../types";

const createWrapper = () => {
    const wrapper = document.createElement("div") as any;
    wrapper.insertCSS = jest.fn();
    wrapper.resetCSS = jest.fn();
    wrapper.animateClose = jest.fn((cb?: () => void) => cb?.());
    wrapper.uiLayer = { changeContent: jest.fn() };
    wrapper.messageHandler = { sendMessage: jest.fn() };
    wrapper.getBoundingClientRect = jest.fn(() => ({ top: 1000, height: 500 }));
    document.body.append(wrapper);
    return wrapper as IAdvantageWrapper & {
        insertCSS: jest.Mock;
        messageHandler: { sendMessage: jest.Mock };
        getBoundingClientRect: jest.Mock;
    };
};

const flushFrame = () =>
    new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

describe("midscroll options", () => {
    beforeEach(() => {
        document.body.innerHTML = "";
        Object.defineProperty(window, "innerHeight", { value: 800, configurable: true });
    });

    describe("backward compatibility", () => {
        it("keeps the original setup when no options are given", async () => {
            const wrapper = createWrapper();
            await midscroll.setup(wrapper);
            expect(wrapper.insertCSS).toHaveBeenCalledTimes(1);
            expect(wrapper.style.getPropertyValue("--adv-midscroll-height")).toBe("");
            expect(wrapper.style.getPropertyValue("--adv-top-bar")).toBe("0px");
            expect(wrapper.messageHandler.sendMessage).not.toHaveBeenCalled();
        });

        it("reads a numeric height as vh", async () => {
            const wrapper = createWrapper();
            await midscroll.setup(wrapper, undefined, { height: 80 });
            expect(wrapper.style.getPropertyValue("--adv-midscroll-height")).toBe("80vh");
        });

        it("ignores numeric heights above 100", async () => {
            const wrapper = createWrapper();
            await midscroll.setup(wrapper, undefined, { height: 150 });
            expect(wrapper.style.getPropertyValue("--adv-midscroll-height")).toBe("");
        });

        it("uses the same stylesheet for fixed as for no behavior", async () => {
            const plain = createWrapper();
            const fixed = createWrapper();
            await midscroll.setup(plain);
            await midscroll.setup(fixed, undefined, { behavior: "fixed" });
            expect(fixed.insertCSS.mock.calls[0][0]).toBe(plain.insertCSS.mock.calls[0][0]);
        });
    });

    describe("height", () => {
        it.each([
            [80, "80vh"],
            ["80", "80vh"],
            ["600px", "600px"],
            ["75svh", "75svh"],
            [0, undefined],
            [-10, undefined],
            ["", undefined],
            ["100px; color: red", undefined],
            [undefined, undefined]
        ])("resolves %p to %p", (input, expected) => {
            expect(resolveHeight(input as any)).toBe(expected);
        });
    });

    describe("behavior", () => {
        it("defaults to fixed", () => {
            expect(resolveMidscrollBehavior(undefined)).toBe("fixed");
            expect(resolveMidscrollBehavior("nonsense")).toBe("fixed");
            expect(resolveMidscrollBehavior("SCROLL")).toBe("scroll");
        });

        it("adds the scroll stylesheet in scroll mode", async () => {
            const plain = createWrapper();
            const scrolling = createWrapper();
            await midscroll.setup(plain);
            await midscroll.setup(scrolling, undefined, { behavior: "scroll" });
            const css = scrolling.insertCSS.mock.calls[0][0] as string;
            expect(css).not.toBe(plain.insertCSS.mock.calls[0][0]);
            expect(css.startsWith(String(plain.insertCSS.mock.calls[0][0]))).toBe(true);
        });
    });

    describe("scroll progress", () => {
        it("calculates progress and visibility", () => {
            // Slot just below the viewport.
            expect(calculateScrollProgress({ top: 800, height: 400 }, 800)).toEqual({ progress: 0, visibility: 0 });
            // Slot fully visible in the middle.
            expect(calculateScrollProgress({ top: 200, height: 400 }, 800)).toEqual({ progress: 0.5, visibility: 1 });
            // Half of the slot visible at the bottom.
            expect(calculateScrollProgress({ top: 600, height: 400 }, 800)).toEqual({ progress: 0.1667, visibility: 0.5 });
            // Slot has left the top.
            expect(calculateScrollProgress({ top: -400, height: 400 }, 800)).toEqual({ progress: 1, visibility: 0 });
            // Full viewport slot covering the viewport.
            expect(calculateScrollProgress({ top: 0, height: 800 }, 800)).toEqual({ progress: 0.5, visibility: 1 });
        });

        it("accounts for the top bar", () => {
            // Slot bottom reaches the bottom edge of a 100px top bar.
            expect(calculateScrollProgress({ top: -300, height: 400 }, 800, 100)).toEqual({ progress: 1, visibility: 0 });
        });

        it("is sent by default in scroll mode and stops on reset", async () => {
            const wrapper = createWrapper();
            await midscroll.setup(wrapper, undefined, { behavior: "scroll" });
            expect(wrapper.messageHandler.sendMessage).toHaveBeenLastCalledWith({
                action: AdvantageMessageAction.SCROLL_PROGRESS,
                progress: 0,
                visibility: 0
            });

            wrapper.getBoundingClientRect.mockReturnValue({ top: 200, height: 400 });
            window.dispatchEvent(new Event("scroll"));
            await flushFrame();
            expect(wrapper.messageHandler.sendMessage).toHaveBeenLastCalledWith({
                action: AdvantageMessageAction.SCROLL_PROGRESS,
                progress: 0.5,
                visibility: 1
            });

            // Unchanged positions are not sent again.
            const calls = wrapper.messageHandler.sendMessage.mock.calls.length;
            window.dispatchEvent(new Event("scroll"));
            await flushFrame();
            expect(wrapper.messageHandler.sendMessage).toHaveBeenCalledTimes(calls);

            midscroll.reset(wrapper);
            wrapper.getBoundingClientRect.mockReturnValue({ top: -400, height: 400 });
            window.dispatchEvent(new Event("scroll"));
            await flushFrame();
            expect(wrapper.messageHandler.sendMessage).toHaveBeenCalledTimes(calls);
        });

        it("follows scrolling inside a scroll container", async () => {
            const container = document.createElement("div");
            document.body.append(container);
            const wrapper = createWrapper();
            container.append(wrapper);
            await midscroll.setup(wrapper, undefined, { behavior: "scroll" });

            wrapper.getBoundingClientRect.mockReturnValue({ top: 200, height: 400 });
            // Element scroll events do not bubble.
            container.dispatchEvent(new Event("scroll", { bubbles: false }));
            await flushFrame();
            expect(wrapper.messageHandler.sendMessage).toHaveBeenLastCalledWith({
                action: AdvantageMessageAction.SCROLL_PROGRESS,
                progress: 0.5,
                visibility: 1
            });

            midscroll.reset(wrapper);
            const calls = wrapper.messageHandler.sendMessage.mock.calls.length;
            wrapper.getBoundingClientRect.mockReturnValue({ top: -400, height: 400 });
            container.dispatchEvent(new Event("scroll", { bubbles: false }));
            await flushFrame();
            expect(wrapper.messageHandler.sendMessage).toHaveBeenCalledTimes(calls);
            container.remove();
        });

        it("can be disabled in scroll mode and enabled in fixed mode", async () => {
            const scrolling = createWrapper();
            await midscroll.setup(scrolling, undefined, { behavior: "scroll", scrollProgress: false });
            expect(scrolling.messageHandler.sendMessage).not.toHaveBeenCalled();

            const fixed = createWrapper();
            await midscroll.setup(fixed, undefined, { scrollProgress: true });
            expect(fixed.messageHandler.sendMessage).toHaveBeenCalledTimes(1);
            midscroll.close?.(fixed);
        });
    });

    describe("publisher controls", () => {
        const ctx = (publisherOptions: any, creativeOptions: any) => ({ publisherOptions, creativeOptions });

        it("keeps the publisher height when the creative sends none", () => {
            expect(resolveMidscrollSettings(undefined, ctx({ height: 80 }, {})).height).toBe("80vh");
            expect(resolveMidscrollSettings(undefined, ctx({}, {})).height).toBeUndefined();
        });

        it("lets the creative ask for less, never more", () => {
            expect(resolveMidscrollSettings(undefined, ctx({ height: 80 }, { height: 60 })).height).toBe("60vh");
            expect(resolveMidscrollSettings(undefined, ctx({ height: 80 }, { height: 90 })).height).toBe("80vh");
            expect(resolveMidscrollSettings(undefined, ctx({ height: "600px" }, { height: 90 })).height).toBe("min(90vh, 600px)");
        });

        it("caps creative heights at the full viewport without a publisher height", () => {
            expect(resolveMidscrollSettings(undefined, ctx({}, { height: "300vh" })).height).toBe("100vh");
            expect(resolveMidscrollSettings(undefined, ctx({}, { height: "5000px" })).height).toBe("min(5000px, 100vh)");
        });

        it("falls back to the publisher height when the creative height is invalid", () => {
            expect(resolveMidscrollSettings(undefined, ctx({ height: 70 }, { height: "bad;" })).height).toBe("70vh");
        });

        it("treats all options as the publisher's without a context", () => {
            expect(resolveMidscrollSettings({ height: "300vh", behavior: "scroll" })).toEqual({ height: "300vh", behavior: "scroll" });
        });

        it("lets the creative choose the behavior by default", () => {
            expect(resolveMidscrollSettings(undefined, ctx({}, { behavior: "scroll" })).behavior).toBe("scroll");
            expect(resolveMidscrollSettings(undefined, ctx({ behavior: "scroll" }, { behavior: "fixed" })).behavior).toBe("fixed");
            expect(resolveMidscrollSettings(undefined, ctx({ behavior: "scroll" }, {})).behavior).toBe("scroll");
        });

        it("enforces allowedBehaviors", () => {
            expect(resolveMidscrollSettings(undefined, ctx({ allowedBehaviors: ["fixed"] }, { behavior: "scroll" })).behavior).toBe("fixed");
            expect(resolveMidscrollSettings(undefined, ctx({ allowedBehaviors: ["scroll", "fixed"] }, { behavior: "scroll" })).behavior).toBe("scroll");
            // Not allowed and the publisher's own behavior is allowed → use it.
            expect(resolveMidscrollSettings(undefined, ctx({ behavior: "scroll", allowedBehaviors: ["scroll"] }, { behavior: "fixed" })).behavior).toBe("scroll");
            // Unknown values are ignored; an empty list allows everything.
            expect(resolveMidscrollSettings(undefined, ctx({ allowedBehaviors: ["sideways"] }, { behavior: "scroll" })).behavior).toBe("scroll");
        });

        it("ignores allowedBehaviors sent by the creative", () => {
            expect(resolveMidscrollSettings(undefined, ctx({ allowedBehaviors: ["fixed"] }, { behavior: "scroll", allowedBehaviors: ["scroll"] })).behavior).toBe("fixed");
        });

        it("applies the cap in setup", async () => {
            const wrapper = createWrapper();
            await midscroll.setup(wrapper, undefined, { height: 90 }, ctx({ height: 80 }, { height: 90 }));
            expect(wrapper.style.getPropertyValue("--adv-midscroll-height")).toBe("80vh");
        });
    });
});
