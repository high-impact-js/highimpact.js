import { Advantage } from "@src/advantage";
import { AdvantageFormatName, AdvantagePinning, IAdvantageWrapper } from "@src/types";

/*
Publisher side. Compares the visible share of the ad with what
IntersectionObserver reports, from the page and from inside the ad.

Knobs:
  ?format=midscroll|topscroll
  ?pinning=fixed|sticky
  ?height=60 &topBarHeight=50
  ?page=hidden   an ancestor has overflow: hidden from the start
  ?page=late     the same, set after the format has started
  ?page=float    a floated element sits right before the slot
*/
const params = new URLSearchParams(location.search);
const page = params.get("page") ?? "";
const format =
    params.get("format") === "topscroll"
        ? AdvantageFormatName.TopScroll
        : AdvantageFormatName.Midscroll;
const wrapper = document.querySelector<IAdvantageWrapper>("advantage-wrapper")!;
const iframe = wrapper.querySelector("iframe")!;

if (page === "hidden") document.body.dataset.page = page;
if (page === "float") {
    const float = document.createElement("div");
    float.className = "float";
    wrapper.before(float);
}
// A topscroll is the first thing on the page.
if (format === AdvantageFormatName.TopScroll) {
    wrapper.after(document.getElementById("before")!);
}

Advantage.getInstance().configure({
    formatIntegrations: [
        {
            format,
            options: {
                pinning: (params.get("pinning") ?? "fixed") as AdvantagePinning,
                ...(params.has("height") && { height: params.get("height")! }),
                topBarHeight: Number(params.get("topBarHeight") ?? 0)
            }
        }
    ]
});

const reported = { page: 0, ad: 0 };
const threshold = Array.from({ length: 101 }, (_, i) => i / 100);
new IntersectionObserver(
    (entries) => {
        reported.page = entries[entries.length - 1].intersectionRatio;
    },
    { threshold }
).observe(iframe);
window.addEventListener("message", (event) => {
    if (event.source === iframe.contentWindow && "adRatio" in event.data) {
        reported.ad = event.data.adRatio;
    }
});

/** The share of the ad that is inside both the slot and the viewport. */
const visibleShare = () => {
    const slot = wrapper.getBoundingClientRect();
    const ad = wrapper.content.getBoundingClientRect();
    const top = Math.max(slot.top, ad.top, 0);
    const bottom = Math.min(slot.bottom, ad.bottom, window.innerHeight);
    return ad.height ? Math.max(0, bottom - top) / ad.height : 0;
};

const readout = document.getElementById("readout")!;
const percent = (value: number) => `${Math.round(value * 100)}%`.padStart(4);
const measure = () => ({
    pinning: wrapper.getAttribute("data-adv-pinning") ?? "fixed",
    // The method the browser really uses, and what clips the ad.
    position: getComputedStyle(wrapper.content).position,
    overflow: getComputedStyle(wrapper).overflowY,
    adTop: wrapper.content.getBoundingClientRect().top,
    visible: visibleShare(),
    reportedByPage: reported.page,
    reportedByAd: reported.ad
});
const render = () => {
    const now = measure();
    readout.innerText = [
        `pinning in use:    ${now.pinning}`,
        `visible:           ${percent(now.visible)}`,
        `reported, page:    ${percent(now.reportedByPage)}`,
        `reported, in ad:   ${percent(now.reportedByAd)}`
    ].join("\n");
    requestAnimationFrame(render);
};

wrapper.forceFormat(format, iframe).then(() => {
    if (page === "late") document.body.dataset.page = "hidden";
    // Used by cypress/e2e/sticky-pinning.cy.ts
    (window as any).measurePinning = measure;
    document.body.dataset.ready = "true";
    render();
});
