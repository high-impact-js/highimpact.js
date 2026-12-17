// Checks pinning: "sticky" in a real browser: the ad must stay in place like
// position: fixed does, and the browser must report what is really visible.
// Needs the dev server: `npm run dev` (Vite, port 5173).
const PAGE = "http://localhost:5173/playground/local-dev/sticky-pinning/index.html";
const HEIGHT = 800;

type Measurement = {
    pinning: string;
    position: string;
    overflow: string;
    adTop: number;
    visible: number;
    reportedByPage: number;
    reportedByAd: number;
};

const open = (query: string) =>
    cy.visit(`${PAGE}?${query}`).get("body[data-ready='true']");

/** Scrolls until the top of the slot is `top` pixels below the viewport top. */
const scrollSlotTo = (top: number) =>
    cy.window().then((win) => {
        const slot = win.document.querySelector("advantage-wrapper")!;
        win.scrollBy(0, slot.getBoundingClientRect().top - top);
    });

const expectMeasurement = (check: (m: Measurement) => void) =>
    cy.window().should((win) => check((win as any).measurePinning()));

// Chromium also measures position: fixed correctly, so the numbers alone do not
// show that sticky works. Safari and Firefox need both of these.
const expectSticky = (m: Measurement) => {
    expect(m.pinning, "attribute").to.equal("sticky");
    expect(m.position, "position").to.equal("sticky");
    expect(m.overflow, "overflow").to.equal("clip");
};

const expectFixedInPlace = (m: Measurement) => {
    expect(m.pinning, "attribute").to.equal("fixed");
    expect(m.position, "position").to.equal("fixed");
    expect(m.adTop, "ad position").to.be.closeTo(0, 1);
};

const setOverflow = (value: string, ...selectors: string[]) =>
    cy.document().then((doc) => {
        for (const selector of selectors) {
            doc.querySelector<HTMLElement>(selector)!.style.overflow = value;
        }
    });

/** The elements in the middle of the page, from top to bottom. */
const hits = () =>
    cy.document().then((doc) =>
        Array.from({ length: 20 }, (_, i) =>
            doc.elementFromPoint(500, (i + 0.5) * (HEIGHT / 20))?.tagName
        )
    );

const slotHeight = () =>
    cy.get("advantage-wrapper").then(($el) => $el[0].getBoundingClientRect().height);

describe("pinning: sticky", () => {
    beforeEach(() => cy.viewport(1000, HEIGHT));

    const formats = [
        { name: "midscroll", query: "format=midscroll", pin: 0, tops: [600, 400, 0, -400, -700] },
        {
            name: "midscroll with a height and a top bar",
            query: "format=midscroll&height=60&topBarHeight=50",
            pin: 50,
            tops: [700, 400, 0, -200, -350]
        },
        { name: "topscroll", query: "format=topscroll", pin: 0, tops: [0, -200, -600] }
    ];

    for (const { name, query, pin, tops } of formats) {
        it(`keeps the ad in place and reports its visibility: ${name}`, () => {
            open(`${query}&pinning=sticky`);
            for (const top of tops) {
                scrollSlotTo(top);
                expectMeasurement((m) => {
                    expectSticky(m);
                    expect(m.adTop, `ad position, slot at ${top}`).to.be.closeTo(pin, 1);
                    expect(m.visible, "visible share").to.be.greaterThan(0);
                    expect(m.reportedByPage, "reported by the page").to.be.closeTo(m.visible, 0.02);
                    expect(m.reportedByAd, "reported by the ad").to.be.closeTo(m.visible, 0.02);
                });
            }
        });

        it(`reports nothing once the slot is out of view: ${name}`, () => {
            open(`${query}&pinning=sticky`);
            slotHeight().then((height) => scrollSlotTo(-height - 10));
            expectMeasurement((m) => {
                expect(m.reportedByPage).to.equal(0);
                expect(m.reportedByAd).to.equal(0);
            });
        });
    }

    it("lays out the page the same way as fixed", () => {
        for (const page of ["", "float"]) {
            const layout = () =>
                cy.window().then((win) => {
                    const slot = win.document.querySelector("advantage-wrapper")!;
                    const { top, left, width, height } = slot.getBoundingClientRect();
                    const { scrollHeight, scrollWidth } = win.document.documentElement;
                    return { top: top + win.scrollY, left, width, height, scrollHeight, scrollWidth };
                });
            open(`format=midscroll&pinning=fixed&page=${page}`);
            layout().then((fixed) => {
                open(`format=midscroll&pinning=sticky&page=${page}`);
                layout().should("deep.equal", fixed);
            });
        }
    });

    it("stays sticky while the slot is further away than the ad can stick", () => {
        open("format=midscroll&pinning=sticky");
        // The track reaches two viewports above the slot.
        for (const top of [2.5, 1.9, 1.5]) {
            scrollSlotTo(top * HEIGHT);
            cy.wait(100);
            expectMeasurement(expectSticky);
        }
    });

    it("goes back to fixed inside a scroll container, before the ad is in view", () => {
        open("format=midscroll&pinning=sticky&page=hidden");
        scrollSlotTo(HEIGHT + 100);
        expectMeasurement(expectFixedInPlace);
    });

    it("goes back to fixed when the page stops sticky from working later", () => {
        open("format=midscroll&pinning=sticky&page=late");
        scrollSlotTo(300);
        expectMeasurement(expectFixedInPlace);
    });

    it("shows an ad that starts in view inside a scroll container, without scrolling", () => {
        open("format=midscroll&pinning=sticky&page=hidden");
        scrollSlotTo(100);
        cy.get<any>("advantage-wrapper").then(async ($el) => {
            const wrapper = $el[0];
            await wrapper.reset();
            await wrapper.forceFormat("MIDSCROLL", wrapper.querySelector("iframe"));
        });
        // forceFormat can move the page, so only the ad's position is checked.
        expectMeasurement(expectFixedInPlace);
    });

    // Locking moves the ad by the distance the page has scrolled: out of the slot
    // far down the page, and partly out of it near the top.
    for (const [where, space] of [["far down the page", 1200], ["near the top", 300]] as const) {
        it(`keeps the ad in its slot when a dialog locks scrolling, and recovers: ${where}`, () => {
            open("format=midscroll&pinning=sticky");
            cy.get("#before").invoke("css", { height: space, padding: 0, overflow: "clip" });
            scrollSlotTo(200);
            cy.wait(200); // Until the checks from this scroll are done
            expectMeasurement(expectSticky);
            // No scroll or resize event, but <body> is now a scroll container.
            setOverflow("hidden", "html", "body");
            expectMeasurement((m) => {
                expectFixedInPlace(m);
                expect(m.visible, "visible share").to.be.closeTo(0.75, 0.01);
            });
            setOverflow("", "html", "body");
            scrollSlotTo(-HEIGHT - 100);
            expectMeasurement(expectSticky);
            scrollSlotTo(-200);
            expectMeasurement((m) => {
                expectSticky(m);
                expect(m.visible, "visible share").to.be.closeTo(0.75, 0.01);
            });
        });
    }

    // The ad moves with its slot here, so its visible share does not change.
    it("does not move a topscroll when a dialog locks scrolling", () => {
        open("format=topscroll&pinning=sticky");
        scrollSlotTo(-300);
        cy.wait(200);
        expectMeasurement(expectSticky);
        setOverflow("hidden", "html", "body");
        expectMeasurement(expectFixedInPlace);
    });

    it("never shows an empty slot when a dialog locks scrolling", () => {
        open("format=midscroll&pinning=sticky");
        scrollSlotTo(200);
        cy.wait(200);
        cy.document().then(async (doc) => {
            doc.documentElement.style.overflow = doc.body.style.overflow = "hidden";
            await Promise.resolve(); // Before the browser paints
            expect(doc.elementFromPoint(500, 500)?.tagName).to.equal("IFRAME");
        });
    });

    it("keeps the ad in its slot when an ancestor becomes a scroll container", () => {
        open("format=midscroll&pinning=sticky");
        scrollSlotTo(200);
        cy.wait(200);
        setOverflow("hidden", "main"); // No scroll, and no change on <html> or <body>
        expectMeasurement(expectFixedInPlace);
    });

    it("shows the ad when a hidden slot is shown inside a scroll container", () => {
        open("format=midscroll&pinning=sticky");
        setOverflow("hidden", "main");
        const display = (value: string) =>
            cy.get<HTMLElement>("#slot").then(($el) => void ($el[0].style.display = value));
        display("none");
        cy.window().then((win) => win.scrollTo(0, 1000));
        cy.wait(200);
        display("");
        expectMeasurement((m) => {
            expectFixedInPlace(m);
            expect(m.visible, "visible share").to.be.greaterThan(0);
        });
    });

    it("stays sticky when the ad has a margin", () => {
        open("format=midscroll&pinning=sticky");
        cy.get("[slot='advantage-ad-slot']").invoke("css", "margin", "24px 0");
        for (const top of [3 * HEIGHT, 1.2 * HEIGHT, 200, -1.2 * HEIGHT]) {
            cy.get("#before").invoke("css", "height", "400vh");
            scrollSlotTo(top);
            cy.wait(100);
            expectMeasurement(expectSticky);
        }
    });

    it("keeps a topscroll that is taller than two viewports in place", () => {
        open("format=topscroll&pinning=sticky&height=2400px");
        for (const top of [-1800, -2300]) {
            scrollSlotTo(top);
            expectMeasurement((m) => {
                expectSticky(m);
                expect(m.adTop, `ad position, slot at ${top}`).to.be.closeTo(0, 1);
            });
        }
    });

    it("does not switch method while scrolling on a zoomed page", () => {
        open("format=midscroll&pinning=sticky&topBarHeight=80");
        cy.get("html").invoke("css", "zoom", "0.9");
        scrollSlotTo(300);
        cy.wait(200);
        cy.get("advantage-wrapper").then(($el) => {
            const changes = cy.stub().as("changes");
            const win = $el[0].ownerDocument.defaultView as any;
            new win.MutationObserver(changes).observe($el[0], {
                attributeFilter: ["data-adv-pinning"]
            });
        });
        scrollSlotTo(100);
        cy.wait(200);
        expectMeasurement(expectSticky);
        cy.get("@changes").should("not.have.been.called");
    });

    it("returns to sticky when an entrance animation ends", () => {
        open("format=topscroll&pinning=sticky");
        cy.document().then((doc) => {
            const bar = doc.createElement("div");
            bar.style.height = "60px";
            doc.querySelector("main")!.before(bar);
            const style = doc.createElement("style");
            style.textContent = `
                @keyframes enter { from { transform: translateY(20px); } }
                main { animation: enter 1s; }`;
            doc.head.append(style);
        });
        cy.window().trigger("resize");
        expectMeasurement((m) => expect(m.pinning).to.equal("fixed"));
        expectMeasurement(expectSticky);
    });

    it("keeps the slot clear of floats when the page sets display: block", () => {
        const slotTop = () =>
            cy.get("advantage-wrapper").then(($el) => {
                $el[0].style.display = "block";
                return $el[0].getBoundingClientRect().top + $el[0].ownerDocument.defaultView!.scrollY;
            });
        open("format=midscroll&pinning=fixed&page=float");
        slotTop().then((fixed) => {
            open("format=midscroll&pinning=sticky&page=float");
            slotTop().should("equal", fixed);
        });
    });

    // Without it, the clipped edge lags behind the page while scrolling in
    // Safari. No automated browser shows that, so this only guards the rule.
    it("moves the ad to its own layer for Safari", () => {
        open("format=midscroll&pinning=sticky");
        cy.get("advantage-wrapper").shadow().find("#ad-slot").should("not.have.css", "transform", "none");
    });

    it("stays sticky when the page content moves in while the ad starts", () => {
        open("format=topscroll&pinning=sticky");
        cy.get("main").invoke("css", "transform", "translateY(20px)");
        cy.window().trigger("resize"); // Runs the position check
        cy.wait(100);
        expectMeasurement(expectSticky);
        cy.get("main").invoke("css", "transform", "");
        scrollSlotTo(-200);
        expectMeasurement((m) => {
            expectSticky(m);
            expect(m.adTop).to.be.closeTo(0, 1);
        });
    });

    for (const value of ["visible", "hidden"]) {
        it(`keeps clipping the ad when the page sets overflow: ${value} on the wrapper`, () => {
            open("format=midscroll&pinning=sticky");
            setOverflow(value, "advantage-wrapper");
            scrollSlotTo(600);
            cy.wait(100);
            expectMeasurement(expectSticky);
            hits().then((tags) => {
                // The slot starts at 600 of 800 pixels.
                expect(tags.slice(0, 15)).not.to.include("IFRAME");
                expect(new Set(tags.slice(15))).to.deep.equal(new Set(["IFRAME"]));
            });
        });
    }

    it("clips fixed elements inside the ad", () => {
        open("format=midscroll&pinning=sticky");
        cy.get("[slot='advantage-ad-slot']").then(($slot) => {
            const child = $slot[0].ownerDocument.createElement("ins");
            child.style.cssText = "position: fixed; inset: 0; background: red";
            $slot[0].append(child);
        });
        scrollSlotTo(600);
        hits().then((tags) => {
            expect(tags.slice(0, 15)).not.to.include("INS");
            expect(new Set(tags.slice(15))).to.deep.equal(new Set(["INS"]));
        });
    });

    it("does not change anything by default", () => {
        open("format=midscroll");
        cy.get("advantage-wrapper").should("not.have.attr", "data-adv-pinning");
        cy.get("advantage-wrapper").shadow().find("#ad-slot").should("have.css", "position", "fixed");
    });
});
