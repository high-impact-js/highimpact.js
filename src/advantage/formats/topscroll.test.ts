jest.mock("./topscroll.css?inline", () => ({ __esModule: true, default: "" }));
jest.mock("./topscroll-ui.css?inline", () => ({ __esModule: true, default: "" }));

import { resolveTopscrollHeight } from "./topscroll";

describe("resolveTopscrollHeight", () => {
    it("keeps valid numeric heights", () => {
        expect(resolveTopscrollHeight(60)).toBe(60);
        expect(resolveTopscrollHeight(100)).toBe(100);
        expect(resolveTopscrollHeight("70")).toBe(70);
        expect(resolveTopscrollHeight(" 55.5 ")).toBe(55.5);
    });

    it("never resolves to zero or below", () => {
        expect(resolveTopscrollHeight(0)).toBe(80);
        expect(resolveTopscrollHeight("0")).toBe(80);
        expect(resolveTopscrollHeight(" ")).toBe(80);
        expect(resolveTopscrollHeight("")).toBe(80);
        expect(resolveTopscrollHeight(-10)).toBe(80);
    });

    it("falls back to the default for heights it cannot use", () => {
        expect(resolveTopscrollHeight(101)).toBe(80);
        expect(resolveTopscrollHeight(NaN)).toBe(80);
        expect(resolveTopscrollHeight("70vh")).toBe(80);
        expect(resolveTopscrollHeight("600px")).toBe(80);
        expect(resolveTopscrollHeight(undefined)).toBe(80);
    });
});
