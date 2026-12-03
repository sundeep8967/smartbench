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

export interface ProjectAddressFields {
    address?: string | null;
    city?: string | null;
    state?: string | null;
    zip?: string | null;
    name?: string | null;
    lat?: number | null;
    lng?: number | null;
}

const COUNTRY_SEGMENT_RE = /^(usa|u\.s\.a\.|united states|united states of america)$/i;

/**
 * Normalizes a project's street + city/state/zip into two display lines:
 *   Line 1 (street):       e.g. "17450 Gerdine Path"
 *   Line 2 (cityStateZip): e.g. "Lakeville, MN 55044"
 * Handles Google Places formatted_address strings saved in `project.address`
 * (e.g. "17450 Gerdine Path, Lakeville, MN 55044, USA") without duplicating
 * city/state/zip or appending a comma before the ZIP code.
 */
export function splitProjectAddress(
    project?: ProjectAddressFields | null
): { street: string; cityStateZip: string } {
    if (!project) {
        return { street: "Address on file", cityStateZip: "" };
    }

    const rawAddress = (project.address || "").trim();
    const rawSegments = rawAddress
        .split(",")
        .map((s) => s.trim())
        .filter((s) => s.length > 0 && !COUNTRY_SEGMENT_RE.test(s));

    const trimmedCity = (project.city || "").trim();
    const stateAbbr = getStateAbbreviation(project.state);
    const trimmedZip = (project.zip || "").trim();

    let parsedCity = "";
    let parsedState = "";
    let parsedZip = "";

    // If rawAddress contains multiple comma-separated parts (e.g., Google formatted_address),
    // strip the city/state/zip tail from the street line.
    let street = rawAddress;
    if (rawSegments.length >= 2) {
        if (trimmedCity) {
            const cityIdx = rawSegments.findIndex(
                (seg, idx) => idx > 0 && seg.toLowerCase() === trimmedCity.toLowerCase()
            );
            if (cityIdx > 0) {
                street = rawSegments.slice(0, cityIdx).join(", ");
            } else if (!trimmedCity && !stateAbbr && !trimmedZip) {
                street = rawSegments[0];
            } else if (
                rawSegments.slice(1).some((seg) =>
                    seg.toLowerCase().includes(trimmedCity.toLowerCase()) ||
                    (stateAbbr && seg.toUpperCase().includes(stateAbbr)) ||
                    (trimmedZip && seg.includes(trimmedZip))
                )
            ) {
                street = rawSegments[0];
            }
        } else {
            street = rawSegments[0];
            const tail = rawSegments.slice(1);
            if (tail.length === 1) {
                parsedCity = tail[0];
            } else {
                parsedCity = tail[0];
                const rest = tail.slice(1).join(" ").trim();
                const zipMatch = rest.match(/^(.*?)\s+(\d{5}(?:-\d{4})?)$/);
                if (zipMatch) {
                    parsedState = getStateAbbreviation(zipMatch[1]) || zipMatch[1].trim();
                    parsedZip = zipMatch[2];
                } else if (/^\d{5}(?:-\d{4})?$/.test(rest)) {
                    parsedZip = rest;
                } else {
                    parsedState = getStateAbbreviation(rest) || rest;
                }
            }
        }
    } else if (rawSegments.length === 1) {
        street = rawSegments[0];
    }

    const finalCity = trimmedCity || parsedCity;
    const finalState = stateAbbr || parsedState;
    const finalZip = trimmedZip || parsedZip;

    let cityStateZip = "";
    if (finalCity && (finalState || finalZip)) {
        const stateZip = [finalState, finalZip].filter(Boolean).join(" ");
        cityStateZip = `${finalCity}, ${stateZip}`;
    } else if (finalCity) {
        cityStateZip = finalCity;
    } else if (finalState || finalZip) {
        cityStateZip = [finalState, finalZip].filter(Boolean).join(" ");
    }

    if (!street && !cityStateZip) {
        return { street: "Address on file", cityStateZip: "" };
    }

    if (!street && cityStateZip) {
        return { street: cityStateZip, cityStateZip: "" };
    }

    return { street, cityStateZip };
}

export function buildProjectMapsUrl(project?: ProjectAddressFields | null): string {
    if (!project) {
        return "https://www.google.com/maps";
    }
    if (project.lat != null && project.lng != null) {
        return `https://www.google.com/maps?q=${project.lat},${project.lng}`;
    }
    const { street, cityStateZip } = splitProjectAddress(project);
    const fullAddress =
        street && street !== "Address on file"
            ? [street, cityStateZip].filter(Boolean).join(", ")
            : cityStateZip || project.name || "Jobsite";
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddress)}`;
}
