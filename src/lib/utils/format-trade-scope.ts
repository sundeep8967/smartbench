/**
 * Utility functions for formatting and normalizing Sectors and Project Types
 * across Marketplace, Worker Profile Modal, and Cart displays.
 */

export function formatSectorName(val: string): string {
    if (!val) return "";
    const clean = val.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_");
    if (clean === "commercial") return "Commercial";
    if (clean === "residential") return "Residential";
    if (clean === "industrial") return "Industrial";
    // Title case fallback
    return val.trim().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatProjectTypeName(val: string): string {
    if (!val) return "";
    const clean = val.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_");
    if (clean === "new_construction") return "New Construction";
    if (clean === "renovation" || clean.includes("remodel") || clean.includes("retrofit")) return "Renovation";
    if (clean === "service_repair" || clean.includes("repair")) return "Service & Repair";
    // Title case fallback
    return val.trim().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
