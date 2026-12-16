jest.mock("../../utils/messaging", () => ({
    sendMessageAndOpenChannel: jest.fn(),
    sendMessageAndAwaitResponse: jest.fn()
}));

import { sendMessageAndOpenChannel } from "../../utils/messaging";
import { AdvantageCreativeMessenger } from "./creative-side";
import { AdvantageMessageAction } from "../../types";

const startMessenger = async () => {
    const port1 = new EventTarget();
    (sendMessageAndOpenChannel as jest.Mock).mockResolvedValue({
        messageChannel: { port1 },
        reply: { action: AdvantageMessageAction.CONFIRM_SESSION }
    });
    const messenger = new AdvantageCreativeMessenger();
    await messenger.startSession();
    const send = (data: object) =>
        port1.dispatchEvent(new MessageEvent("message", { data }));
    return { messenger, send };
};

describe("onScrollProgress", () => {
    const root = document.documentElement.style;

    afterEach(() => {
        root.removeProperty("--adv-scroll-progress");
        root.removeProperty("--adv-scroll-visibility");
    });

    it("writes the CSS variables and clears visibility when a message has none", async () => {
        const { messenger, send } = await startMessenger();
        const callback = jest.fn();
        messenger.onScrollProgress(callback, { cssVariables: true });

        send({ action: AdvantageMessageAction.SCROLL_PROGRESS, progress: 0.25, visibility: 1 });
        expect(root.getPropertyValue("--adv-scroll-progress")).toBe("0.25");
        expect(root.getPropertyValue("--adv-scroll-visibility")).toBe("1");

        send({ action: AdvantageMessageAction.SCROLL_PROGRESS, progress: 0.5 });
        expect(root.getPropertyValue("--adv-scroll-progress")).toBe("0.5");
        expect(root.getPropertyValue("--adv-scroll-visibility")).toBe("");
        expect(callback).toHaveBeenLastCalledWith({ progress: 0.5, visibility: undefined });
    });
});
