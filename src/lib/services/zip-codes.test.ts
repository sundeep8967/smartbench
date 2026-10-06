import { describe, it, expect } from "vitest";
import { calculateDistance, getZipCoordinates, KNOWN_ZIP_COORDINATES } from "./zip-codes";

describe("zip-codes service", () => {
    it("accurately calculates distance between Lakeville 55044 and Saint Paul 55106", () => {
        const lakeville = KNOWN_ZIP_COORDINATES["55044"];
        const stPaul = KNOWN_ZIP_COORDINATES["55106"];

        expect(lakeville).toBeDefined();
        expect(stPaul).toBeDefined();

        const distance = calculateDistance(lakeville.lat, lakeville.lng, stPaul.lat, stPaul.lng);
        // Distance is ~22.7 miles (well under 55 miles travel radius)
        expect(distance).toBeGreaterThan(20);
        expect(distance).toBeLessThan(26);
    });

    it("resolves built-in Twin Cities zip coordinates synchronously from memory cache", async () => {
        const coords55044 = await getZipCoordinates("55044");
        expect(coords55044).toEqual({ lat: 44.6497, lng: -93.2427 });

        const coords55106 = await getZipCoordinates("55106");
        expect(coords55106).toEqual({ lat: 44.9684, lng: -93.0488 });
    });

    it("handles invalid or partial zip codes gracefully", async () => {
        expect(await getZipCoordinates("")).toBeNull();
        expect(await getZipCoordinates("123")).toBeNull();
        expect(await getZipCoordinates(null)).toBeNull();
    });
});
