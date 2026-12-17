// Checks how the midscroll ad is layered with the rest of the page.
// Needs the dev server: `npm run dev` (Vite, port 5173).
const URL = "http://localhost:5173/playground/local-dev/midscroll-scroll/index.html";
const HEIGHT = 800;

/** A page with its own background around the slot. */
const open = (behavior: "fixed" | "scroll") => {
    cy.visit(URL);
    cy.window().should((win) => {
        expect(win.customElements.get("advantage-wrapper")).to.be.a("function");
    });
    cy.document().then(async (doc) => {
        const main = doc.createElement("main");
        main.style.background = "#fff";
        main.innerHTML = `
            <div style="height: 1200px"></div>
            <advantage-wrapper>
                <div slot="advantage-ad-slot" style="height: 100%">
                    <a id="ad" href="#ad" style="display: block; height: 100%">Ad</a>
                </div>
            </advantage-wrapper>
            <div style="height: 2000px"></div>`;
        doc.body.replaceChildren(main);
        const wrapper = main.querySelector<any>("advantage-wrapper")!;
        await wrapper.forceFormat("MIDSCROLL", undefined, { behavior });
        // Half the slot is in view, below the page content.
        doc.defaultView!.scrollBy(0, wrapper.getBoundingClientRect().top - HEIGHT / 2);
    });
};

const tagAt = (y: number) =>
    cy.document().then((doc) => doc.elementFromPoint(500, y)?.tagName);

describe("midscroll layering", () => {
    beforeEach(() => cy.viewport(1000, HEIGHT));

    for (const behavior of ["fixed", "scroll"] as const) {
        it(`shows the ad above the page background, inside its slot: ${behavior}`, () => {
            open(behavior);
            tagAt(HEIGHT * 0.25).should("not.equal", "A");
            tagAt(HEIGHT * 0.75).should("equal", "A");
        });

        it(`lets the visitor click the ad: ${behavior}`, () => {
            open(behavior);
            cy.get("#ad").then(($ad) => {
                $ad[0].addEventListener("click", cy.stub().as("click"));
            });
            cy.window().then((win) => win.scrollBy(0, HEIGHT / 2)); // Slot fills the screen
            // Fails if something else covers the ad.
            cy.get("#ad").click({ scrollBehavior: false });
            cy.get("@click").should("have.been.calledOnce");
        });
    }

    // Otherwise Safari 26 and later colours its toolbar after the ad. No
    // automated browser shows that, so this only guards the sizes it depends on.
    it("makes the fixed element taller than the screen, but not the ad", () => {
        open("fixed");
        cy.get("#ad").invoke("outerHeight").should("equal", HEIGHT);
        cy.get("advantage-wrapper")
            .shadow()
            .find("#ad-slot")
            .invoke("outerHeight")
            .should("be.greaterThan", HEIGHT * 1.05);
    });
});
