// Checks pinning: "sticky" in a real browser: the ad must stay in place like
// position: fixed does, and the browser must report what is really visible.
// Needs the dev server: `npm run dev` (Vite, port 5173).
const PAGE = "http://localhost:5173/playground/local-dev/sticky-pinning/index.html";
const HEIGHT = 800;

type Measurement = {
    pinning: string;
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
                    expect(m.pinning).to.equal("sticky");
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

    it("goes back to fixed inside a scroll container, before the ad is in view", () => {
        open("format=midscroll&pinning=sticky&page=hidden");
        scrollSlotTo(HEIGHT + 100);
        expectMeasurement((m) => {
            expect(m.pinning).to.equal("fixed");
            expect(m.adTop).to.be.closeTo(0, 1);
        });
    });

    it("goes back to fixed when the page stops sticky from working later", () => {
        open("format=midscroll&pinning=sticky&page=late");
        scrollSlotTo(300);
        expectMeasurement((m) => {
            expect(m.pinning).to.equal("fixed");
            expect(m.adTop).to.be.closeTo(0, 1);
        });
    });

    it("does not change anything by default", () => {
        open("format=midscroll");
        cy.get("advantage-wrapper").should("not.have.attr", "data-adv-pinning");
        cy.get("advantage-wrapper").shadow().find("#ad-slot").should("have.css", "position", "fixed");
    });
});
