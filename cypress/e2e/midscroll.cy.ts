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
                <div slot="advantage-ad-slot"><iframe srcdoc="Ad"></iframe></div>
            </advantage-wrapper>
            <div style="height: 2000px"></div>`;
        doc.body.replaceChildren(main);
        const wrapper = main.querySelector<any>("advantage-wrapper")!;
        await wrapper.forceFormat("MIDSCROLL", wrapper.querySelector("iframe"), { behavior });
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
            tagAt(HEIGHT * 0.25).should("not.equal", "IFRAME");
            tagAt(HEIGHT * 0.75).should("equal", "IFRAME");
        });
    }

    // Without it, Safari 26 and later colours its toolbar after the ad. No
    // automated browser shows that, so this only guards the rule.
    it("keeps Safari from colouring its toolbar after the ad", () => {
        open("fixed");
        cy.get("advantage-wrapper").shadow().find("#ad-slot").should("have.css", "z-index", "-1");
    });
});
