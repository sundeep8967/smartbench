import { describe, it, expect } from "vitest";
import { getStateAbbreviation, formatCityState } from "./format-location";

describe("format-location utility", () => {
    describe("getStateAbbreviation", () => {
        it("abbreviates full state names to 2-letter uppercase postal abbreviations", () => {
            expect(getStateAbbreviation("Minnesota")).toBe("MN");
            expect(getStateAbbreviation("minnesota")).toBe("MN");
            expect(getStateAbbreviation("MINNESOTA")).toBe("MN");
            expect(getStateAbbreviation("Wisconsin")).toBe("WI");
            expect(getStateAbbreviation("Texas")).toBe("TX");
            expect(getStateAbbreviation("California")).toBe("CA");
            expect(getStateAbbreviation("New York")).toBe("NY");
            expect(getStateAbbreviation("District of Columbia")).toBe("DC");
        });

        it("handles already-abbreviated state codes correctly", () => {
            expect(getStateAbbreviation("MN")).toBe("MN");
            expect(getStateAbbreviation("mn")).toBe("MN");
            expect(getStateAbbreviation("tx")).toBe("TX");
            expect(getStateAbbreviation("CA")).toBe("CA");
        });

        it("handles whitespace correctly", () => {
            expect(getStateAbbreviation("  Minnesota  ")).toBe("MN");
            expect(getStateAbbreviation("  mn  ")).toBe("MN");
        });

        it("handles null, undefined, and empty string gracefully", () => {
            expect(getStateAbbreviation(null)).toBe("");
            expect(getStateAbbreviation(undefined)).toBe("");
            expect(getStateAbbreviation("")).toBe("");
            expect(getStateAbbreviation("   ")).toBe("");
        });

        it("handles unknown or foreign inputs gracefully", () => {
            expect(getStateAbbreviation("Ontario")).toBe("Ontario");
            expect(getStateAbbreviation("XY")).toBe("XY");
        });
    });

    describe("formatCityState", () => {
        it("formats city and full state name to 'City, ST'", () => {
            expect(formatCityState("Lakeville", "Minnesota")).toBe("Lakeville, MN");
            expect(formatCityState("Minneapolis", "Minnesota")).toBe("Minneapolis, MN");
            expect(formatCityState("Austin", "Texas")).toBe("Austin, TX");
        });

        it("formats city and already abbreviated state to 'City, ST'", () => {
            expect(formatCityState("Lakeville", "MN")).toBe("Lakeville, MN");
            expect(formatCityState("Saint Paul", "mn")).toBe("Saint Paul, MN");
        });

        it("handles missing state or missing city gracefully", () => {
            expect(formatCityState("Lakeville", null)).toBe("Lakeville");
            expect(formatCityState("", "Minnesota")).toBe("MN");
            expect(formatCityState(null, "MN")).toBe("MN");
            expect(formatCityState(null, null)).toBe("");
        });
    });
});
