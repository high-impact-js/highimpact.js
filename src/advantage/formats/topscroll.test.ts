jest.mock("./topscroll.css?inline", () => ({ __esModule: true, default: "" }));
jest.mock("./topscroll-ui.css?inline", () => ({ __esModule: true, default: "" }));

import { resolveTopscrollHeight, topscroll } from "./topscroll";
import { IAdvantageWrapper } from "../../types";

describe("resolveTopscrollHeight", () => {
    it("reads numbers and numeric strings as svh", () => {
        expect(resolveTopscrollHeight(60)).toBe("60svh");
        expect(resolveTopscrollHeight(100)).toBe("100svh");
        expect(resolveTopscrollHeight("70")).toBe("70svh");
        expect(resolveTopscrollHeight(" 55.5 ")).toBe("55.5svh");
    });

    it("accepts CSS lengths", () => {
        expect(resolveTopscrollHeight("70vh")).toBe("70vh");
        expect(resolveTopscrollHeight("600px")).toBe("600px");
        expect(resolveTopscrollHeight("min(80vh, 700px)")).toBe("min(80vh, 700px)");
    });

    it("never resolves to zero or below", () => {
        expect(resolveTopscrollHeight(0)).toBe("80svh");
        expect(resolveTopscrollHeight("0")).toBe("80svh");
        expect(resolveTopscrollHeight(" ")).toBe("80svh");
        expect(resolveTopscrollHeight("")).toBe("80svh");
        expect(resolveTopscrollHeight(-10)).toBe("80svh");
    });

    it("falls back to the default for heights it cannot use", () => {
        expect(resolveTopscrollHeight(101)).toBe("80svh");
        expect(resolveTopscrollHeight(NaN)).toBe("80svh");
        expect(resolveTopscrollHeight("100px; color: red")).toBe("80svh");
        expect(resolveTopscrollHeight(undefined)).toBe("80svh");
    });
});

describe("topscroll setup", () => {
    const createWrapper = () => {
        const wrapper = document.createElement("div") as any;
        wrapper.insertCSS = jest.fn();
        wrapper.uiLayer = { insertCSS: jest.fn(), changeContent: jest.fn(), style: document.createElement("div").style };
        wrapper.getBoundingClientRect = jest.fn(() => ({ height: 540 }));
        return wrapper as IAdvantageWrapper & { uiLayer: { changeContent: jest.Mock } };
    };

    it("subtracts the top bar from a CSS length height", async () => {
        const wrapper = createWrapper();
        await topscroll.setup(wrapper, undefined, { height: "600px", topBarHeight: 60 });
        expect(wrapper.style.getPropertyValue("--adv-topscroll-height")).toBe(
            "calc(600px - 60px)"
        );
    });

    it("scrolls by the rendered wrapper height when the down arrow is clicked", async () => {
        const wrapper = createWrapper();
        const scrollBy = jest.fn();
        window.scrollBy = scrollBy as any;
        await topscroll.setup(wrapper, undefined, { height: "600px", topBarHeight: 60 });
        const ui = wrapper.uiLayer.changeContent.mock.calls[0][0] as HTMLElement;
        (ui.querySelector("#down-arrow") as HTMLElement).click();
        expect(scrollBy).toHaveBeenCalledWith({ top: 540, behavior: "smooth" });
    });
});
