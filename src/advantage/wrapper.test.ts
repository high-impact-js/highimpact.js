import { Advantage } from "./core";
import { registerCompatibilityLayer } from "./compatibility-registry";
import type { AdvantageFormat, AdvantageFormatIntegration, IAdvantageWrapper } from "../types";

const definitions = () => ({
    format: {
        name: "CUSTOM", description: "Lifecycle test",
        setup: jest.fn().mockResolvedValue(undefined),
        reset: jest.fn(), close: jest.fn()
    } satisfies AdvantageFormat,
    integration: {
        format: "CUSTOM", setup: jest.fn().mockResolvedValue(undefined),
        reset: jest.fn(), close: jest.fn()
    } satisfies AdvantageFormatIntegration
});
const createWrapper = () => {
    const wrapper = document.createElement("advantage-wrapper") as IAdvantageWrapper;
    document.body.append(wrapper);
    return wrapper;
};

describe("active wrapper lifecycle configuration", () => {
    beforeEach(() => {
        document.body.innerHTML = "";
        Advantage.getInstance().configure({}, { merge: false });
    });

    it.each(["reset", "close"] as const)("keeps old %s hooks when definitions are replaced", async (action) => {
        const advantage = Advantage.getInstance();
        const old = definitions();
        const next = definitions();
        advantage.configure({ formats: [old.format], formatIntegrations: [old.integration] });
        const wrapper = createWrapper();
        await wrapper.morphIntoFormat("CUSTOM");
        const setupConfig = old.integration.setup.mock.calls[0][2];
        advantage.configure({ formats: [next.format], formatIntegrations: [next.integration] });
        await wrapper[action]();
        expect(old.format[action]).toHaveBeenCalledTimes(1);
        expect(old.integration[action]).toHaveBeenCalledWith(wrapper, undefined, setupConfig);
        expect(next.format[action]).not.toHaveBeenCalled();
        expect(next.integration[action]).not.toHaveBeenCalled();
        await wrapper.morphIntoFormat("CUSTOM");
        await wrapper[action]();
        expect(next.format[action]).toHaveBeenCalledTimes(1);
        expect(next.integration[action]).toHaveBeenCalledTimes(1);
    });

    it.each(["reset", "close"] as const)("keeps %s hooks when configuration is cleared", async (action) => {
        const advantage = Advantage.getInstance();
        const old = definitions();
        advantage.configure({ formats: [old.format], formatIntegrations: [old.integration] });
        const wrapper = createWrapper();
        await wrapper.morphIntoFormat("CUSTOM");
        advantage.configure({}, { merge: false });
        await wrapper[action]();
        expect(old.format[action]).toHaveBeenCalledTimes(1);
        expect(old.integration[action]).toHaveBeenCalledTimes(1);
        expect(wrapper.currentFormat).toBe("");
        expect(advantage.formats.has("CUSTOM")).toBe(false);
    });

    it("does not run cleanup for an integration added after activation", async () => {
        const { format, integration } = definitions();
        const advantage = Advantage.getInstance();
        advantage.configure({ formats: [format] });
        const wrapper = createWrapper();
        await wrapper.morphIntoFormat("CUSTOM");
        advantage.configure({ formatIntegrations: [integration] });
        await wrapper.reset();
        expect(format.reset).toHaveBeenCalledTimes(1);
        expect(integration.reset).not.toHaveBeenCalled();
    });

    it("activates an options-only integration without a setup hook", async () => {
        const { format } = definitions();
        const advantage = Advantage.getInstance();
        advantage.configure({
            formats: [format],
            formatIntegrations: [{ format: "CUSTOM", options: { closeButton: false } }]
        });
        const wrapper = createWrapper();
        await expect(wrapper.morphIntoFormat("CUSTOM")).resolves.toBeUndefined();
        expect(format.setup).toHaveBeenCalledWith(
            wrapper, undefined, expect.objectContaining({ closeButton: false }), expect.anything()
        );
        await wrapper.reset();
        expect(format.reset).toHaveBeenCalledTimes(1);
    });

    it("applies compatibility format options below integration and message options", async () => {
        registerCompatibilityLayer({
            initialize: jest.fn().mockResolvedValue(undefined),
            getConfig: () => ({}),
            getFormatOptions: (name) =>
                name === "CUSTOM" ? { height: 70, closeButton: true } : undefined
        });
        const { format } = definitions();
        Advantage.getInstance().configure({
            formats: [format],
            formatIntegrations: [{ format: "CUSTOM", options: { closeButton: false } }]
        });
        const wrapper = createWrapper();
        await wrapper.morphIntoFormat("CUSTOM");
        expect(format.setup).toHaveBeenLastCalledWith(
            wrapper, undefined, expect.objectContaining({ height: 70, closeButton: false }),
            { publisherOptions: { height: 70, closeButton: false }, creativeOptions: {} }
        );
        await wrapper.reset();
        await wrapper.morphIntoFormat("CUSTOM", {
            type: "ADVANTAGE", action: "REQUEST_FORMAT", format: "CUSTOM", sessionID: "s", height: 50
        } as any);
        expect(format.setup).toHaveBeenLastCalledWith(
            wrapper, undefined, expect.objectContaining({ height: 50, closeButton: false }),
            {
                publisherOptions: { height: 70, closeButton: false },
                creativeOptions: { sessionID: "s", height: 50 }
            }
        );
    });

    it("passes forceFormat options as publisher options", async () => {
        const { format } = definitions();
        Advantage.getInstance().configure({
            formats: [format],
            formatIntegrations: [{ format: "CUSTOM", options: { height: 70 } }]
        });
        const wrapper = createWrapper();
        await wrapper.forceFormat("CUSTOM", undefined, { height: 60 });
        const [, , options, context] = format.setup.mock.calls.at(-1)!;
        expect(options).toEqual(expect.objectContaining({ height: 60 }));
        expect(context.publisherOptions).toEqual(expect.objectContaining({ height: 60 }));
        expect(context.creativeOptions).toEqual({});

        // A later creative request is not treated as the publisher's.
        await wrapper.reset();
        await wrapper.morphIntoFormat("CUSTOM", {
            type: "ADVANTAGE", action: "REQUEST_FORMAT", format: "CUSTOM", sessionID: "s", height: 90
        } as any);
        const [, , , creativeContext] = format.setup.mock.calls.at(-1)!;
        expect(creativeContext.publisherOptions).toEqual(expect.objectContaining({ height: 70 }));
        expect(creativeContext.creativeOptions).toEqual({ sessionID: "s", height: 90 });
    });

    it("ignores security options and publisher limits sent by the creative", async () => {
        const { format } = definitions();
        Advantage.getInstance().configure({
            formats: [format],
            formatIntegrations: [
                { format: "CUSTOM", options: { allowedOrigins: ["https://pub.example"] } }
            ]
        });
        const wrapper = createWrapper();
        await wrapper.morphIntoFormat("CUSTOM", {
            type: "ADVANTAGE", action: "REQUEST_FORMAT", format: "CUSTOM", sessionID: "s",
            height: 50,
            allowedOrigins: ["https://evil.example"],
            dangerouslyAllowAllOrigins: true,
            allowedBehaviors: ["scroll"],
            pinning: "sticky"
        } as any);
        const [, , options, context] = format.setup.mock.calls.at(-1)!;
        expect(context.creativeOptions).toEqual({ sessionID: "s", height: 50 });
        expect(options.allowedOrigins).toEqual(["https://pub.example"]);
        expect(options.dangerouslyAllowAllOrigins).toBeUndefined();
        expect(options.allowedBehaviors).toBeUndefined();
        expect(options.pinning).toBeUndefined();
    });
});

describe("sticky pinning", () => {
    // A close animation that is interrupted by the next ad does not clean up.
    it("does not carry over to the next format", async () => {
        const { format } = definitions();
        Advantage.getInstance().configure({ formats: [format] });
        const wrapper = createWrapper();
        wrapper.setAttribute("data-adv-pinning", "sticky");
        await wrapper.morphIntoFormat("CUSTOM");
        expect(wrapper.hasAttribute("data-adv-pinning")).toBe(false);
    });
});

describe("wrapper layout without a format", () => {
    const shadowCSS = (wrapper: IAdvantageWrapper) => {
        const root = wrapper.shadowRoot!;
        const adopted = (root.adoptedStyleSheets ?? []).flatMap((sheet) =>
            Array.from(sheet.cssRules, (rule) => rule.cssText)
        );
        const inline = Array.from(root.querySelectorAll("style"), (el) => el.textContent ?? "");
        return [...adopted, ...inline].join("\n").trim();
    };

    beforeEach(() => {
        document.body.innerHTML = "";
    });

    // The wrapper should lay out like the ad element it wraps, so it must not
    // add host styles of its own; only an active format may size it.
    it("adds no styles until a format inserts its CSS, and none after a reset", () => {
        const wrapper = createWrapper();
        expect(shadowCSS(wrapper)).toBe("");
        wrapper.insertCSS(":host { width: 100vw; }");
        expect(shadowCSS(wrapper)).toMatch(/width:\s*100vw/);
        wrapper.resetCSS();
        expect(shadowCSS(wrapper)).toBe("");
    });
});
