import { AdvantageCreativeMessenger } from "@src/advantage/messaging/creative-side";
import { AdvantageMessageAction, AdvantageFormatName } from "@src/types";

/*
Creative side. Requests a midscroll that scrolls with the content and
switches offer at 25, 50 and 75 percent scroll progress.
*/
async function main() {
    const messenger = new AdvantageCreativeMessenger();
    if (!(await messenger.startSession())) return;

    const offers = Array.from(document.querySelectorAll(".offer"));
    const readout = document.getElementById("readout")!;
    messenger.onScrollProgress(
        ({ progress, visibility }) => {
            const index = Math.min(3, Math.floor(progress * 4));
            offers.forEach((offer, i) => offer.classList.toggle("active", i === index));
            readout.textContent = `progress ${progress.toFixed(2)} · visible ${((visibility ?? 0) * 100).toFixed(0)}%`;
        },
        { cssVariables: true }
    );

    const params = new URLSearchParams(location.search);
    const height = params.get("creativeHeight");
    await messenger.sendMessage({
        action: AdvantageMessageAction.REQUEST_FORMAT,
        format: AdvantageFormatName.Midscroll,
        behavior:
            new URLSearchParams(location.search).get("behavior") === "fixed"
                ? "fixed"
                : "scroll",
        scrollProgress: true,
        ...(height && { height })
    });
}
main();
