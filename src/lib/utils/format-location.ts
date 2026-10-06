/**
 * Utility functions for US state abbreviations and city/state formatting.
 * Used across Marketplace Cards, Worker Profile Modal, and other location displays.
 */

export const US_STATE_ABBREVIATIONS: Record<string, string> = {
    alabama: "AL",
    alaska: "AK",
    arizona: "AZ",
    arkansas: "AR",
    california: "CA",
    colorado: "CO",
    connecticut: "CT",
    delaware: "DE",
    "district of columbia": "DC",
    florida: "FL",
    georgia: "GA",
    hawaii: "HI",
    idaho: "ID",
    illinois: "IL",
    indiana: "IN",
    iowa: "IA",
    kansas: "KS",
    kentucky: "KY",
    louisiana: "LA",
    maine: "ME",
    maryland: "MD",
    massachusetts: "MA",
    michigan: "MI",
    minnesota: "MN",
    mississippi: "MS",
    missouri: "MO",
    montana: "MT",
    nebraska: "NE",
    nevada: "NV",
    "new hampshire": "NH",
    "new jersey": "NJ",
    "new mexico": "NM",
    "new york": "NY",
    "north carolina": "NC",
    "north dakota": "ND",
    ohio: "OH",
    oklahoma: "OK",
    oregon: "OR",
    pennsylvania: "PA",
    "rhode island": "RI",
    "south carolina": "SC",
    "south dakota": "SD",
    tennessee: "TN",
    texas: "TX",
    utah: "UT",
    vermont: "VT",
    virginia: "VA",
    washington: "WA",
    "west virginia": "WV",
    wisconsin: "WI",
    wyoming: "WY",
    // US Territories
    "american samoa": "AS",
    guam: "GU",
    "northern mariana islands": "MP",
    "puerto rico": "PR",
    "virgin islands": "VI",
};

const VALID_STATE_CODES = new Set(Object.values(US_STATE_ABBREVIATIONS));

/**
 * Converts a full state name or state code to standard 2-letter uppercase abbreviation.
 * e.g. "Minnesota" -> "MN", "minnesota" -> "MN", "mn" -> "MN", "MN" -> "MN"
 */
export function getStateAbbreviation(state?: string | null): string {
    if (!state) return "";
    const trimmed = state.trim();
    if (!trimmed) return "";

    const upper = trimmed.toUpperCase();
    if (upper.length === 2 && VALID_STATE_CODES.has(upper)) {
        return upper;
    }

    const lower = trimmed.toLowerCase();
    if (US_STATE_ABBREVIATIONS[lower]) {
        return US_STATE_ABBREVIATIONS[lower];
    }

    // Fallback: If 2 letters return uppercase, else return trimmed original
    if (trimmed.length === 2) {
        return upper;
    }

    return trimmed;
}

/**
 * Formats city and state into "City, ST" format (e.g. "Lakeville, MN").
 * Gracefully handles missing city or state.
 */
export function formatCityState(city?: string | null, state?: string | null): string {
    const trimmedCity = city?.trim();
    const stateAbbr = getStateAbbreviation(state);

    if (trimmedCity && stateAbbr) {
        return `${trimmedCity}, ${stateAbbr}`;
    }
    if (trimmedCity) {
        return trimmedCity;
    }
    if (stateAbbr) {
        return stateAbbr;
    }
    return "";
}
