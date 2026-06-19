"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

interface TablePaginationProps {
    /** Current active page (1-indexed) */
    currentPage: number;
    /** Total number of pages */
    totalPages: number;
    /** Total number of items (for the "Showing X–Y of Z" label) */
    totalItems: number;
    /** Number of items per page */
    itemsPerPage: number;
    /** Label for the item type, e.g. "projects", "bookings" */
    itemLabel?: string;
    /** Called when the user clicks a page */
    onPageChange: (page: number) => void;
}

/**
 * Reusable pagination footer for any table or list view.
 * Returns null when totalPages <= 1 so no empty UI is rendered.
 */
export function TablePagination({
    currentPage,
    totalPages,
    totalItems,
    itemsPerPage,
    itemLabel = "items",
    onPageChange,
}: TablePaginationProps) {
    if (totalPages <= 1) return null;

    const from = totalItems === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1;
    const to = Math.min(currentPage * itemsPerPage, totalItems);

    // Build smart page range with ellipsis
    const pageRange: (number | "...")[] = [];
    if (totalPages <= 7) {
        for (let i = 1; i <= totalPages; i++) pageRange.push(i);
    } else {
        pageRange.push(1);
        if (currentPage > 3) pageRange.push("...");
        const start = Math.max(2, currentPage - 1);
        const end = Math.min(totalPages - 1, currentPage + 1);
        for (let i = start; i <= end; i++) pageRange.push(i);
        if (currentPage < totalPages - 2) pageRange.push("...");
        pageRange.push(totalPages);
    }

    const go = (page: number) => {
        const clamped = Math.min(Math.max(1, page), totalPages);
        if (clamped !== currentPage) onPageChange(clamped);
    };

    return (
        <div className="flex items-center justify-between gap-2 flex-wrap">
            <p className="text-sm text-text-secondary">
                Showing {from}–{to} of {totalItems} {itemLabel}
            </p>
            <div className="flex items-center gap-1">
                <button
                    onClick={() => go(currentPage - 1)}
                    disabled={currentPage === 1}
                    className="p-1.5 rounded-md border border-card-border text-text-secondary hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    aria-label="Previous page"
                >
                    <ChevronLeft className="h-4 w-4" />
                </button>
                {pageRange.map((p, i) =>
                    p === "..." ? (
                        <span key={`ellipsis-${i}`} className="px-2 text-text-tertiary text-sm select-none">…</span>
                    ) : (
                        <button
                            key={p}
                            onClick={() => go(p as number)}
                            className={`min-w-[32px] h-8 px-2 rounded-md text-sm font-medium transition-colors border ${
                                currentPage === p
                                    ? "bg-primary text-white border-primary shadow-sm"
                                    : "border-card-border text-text-tertiary hover:bg-gray-100"
                            }`}
                        >
                            {p}
                        </button>
                    )
                )}
                <button
                    onClick={() => go(currentPage + 1)}
                    disabled={currentPage === totalPages}
                    className="p-1.5 rounded-md border border-card-border text-text-secondary hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    aria-label="Next page"
                >
                    <ChevronRight className="h-4 w-4" />
                </button>
            </div>
        </div>
    );
}
