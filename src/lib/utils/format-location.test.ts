import { describe, it, expect } from "vitest";
import { getStateAbbreviation, formatCityState, splitProjectAddress, buildProjectMapsUrl } from "./format-location";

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

    describe("splitProjectAddress", () => {
        it("deduplicates Google Places formatted_address with USA suffix and structured fields", () => {
            expect(
                splitProjectAddress({
                    address: "17450 Gerdine Path, Lakeville, MN 55044, USA",
                    city: "Lakeville",
                    state: "Minnesota",
                    zip: "55044",
                })
            ).toEqual({
                street: "17450 Gerdine Path",
                cityStateZip: "Lakeville, MN 55044",
            });
        });

        it("combines street-only address with structured city, full state, and zip cleanly", () => {
            expect(
                splitProjectAddress({
                    address: "17450 Gerdine Path",
                    city: "Lakeville",
                    state: "Minnesota",
                    zip: "55044",
                })
            ).toEqual({
                street: "17450 Gerdine Path",
                cityStateZip: "Lakeville, MN 55044",
            });
        });

        it("parses formatted_address even when structured city/state/zip are omitted", () => {
            expect(
                splitProjectAddress({
                    address: "17450 Gerdine Path, Lakeville, MN 55044, USA",
                })
            ).toEqual({
                street: "17450 Gerdine Path",
                cityStateZip: "Lakeville, MN 55044",
            });
            expect(
                splitProjectAddress({
                    address: "17450 Gerdine Path, Lakeville, Minnesota, 55044",
                })
            ).toEqual({
                street: "17450 Gerdine Path",
                cityStateZip: "Lakeville, MN 55044",
            });
        });

        it("preserves suite/unit comma parts before city", () => {
            expect(
                splitProjectAddress({
                    address: "17450 Gerdine Path, Suite 200, Lakeville, MN 55044",
                    city: "Lakeville",
                    state: "MN",
                    zip: "55044",
                })
            ).toEqual({
                street: "17450 Gerdine Path, Suite 200",
                cityStateZip: "Lakeville, MN 55044",
            });
        });

        it("handles null or empty address safely", () => {
            expect(splitProjectAddress(null)).toEqual({
                street: "Address on file",
                cityStateZip: "",
            });
            expect(splitProjectAddress({ address: "" })).toEqual({
                street: "Address on file",
                cityStateZip: "",
            });
        });
    });

    describe("buildProjectMapsUrl", () => {
        it("prefers lat/lng coordinates when both are present", () => {
            expect(
                buildProjectMapsUrl({
                    address: "17450 Gerdine Path, Lakeville, MN 55044, USA",
                    lat: 44.696,
                    lng: -93.242,
                })
            ).toBe("https://www.google.com/maps?q=44.696,-93.242");
        });

        it("falls back to deduplicated query string when coordinates are absent", () => {
            expect(
                buildProjectMapsUrl({
                    address: "17450 Gerdine Path, Lakeville, MN 55044, USA",
                    city: "Lakeville",
                    state: "MN",
                    zip: "55044",
                })
            ).toBe("https://www.google.com/maps/search/?api=1&query=17450%20Gerdine%20Path%2C%20Lakeville%2C%20MN%2055044");
        });
    });
});
