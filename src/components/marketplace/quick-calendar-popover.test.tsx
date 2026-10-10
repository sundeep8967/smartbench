import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { QuickCalendarPopover } from './quick-calendar-popover';

describe('QuickCalendarPopover Component', () => {
    it('renders the trigger button and opens the popover with binary availability grid', () => {
        render(
            <QuickCalendarPopover
                workerName="John Doe"
                blockedDates={['2026-08-25', '2026-08-26']}
                conflictDates={['2026-08-27']}
            />
        );

        const trigger = screen.getByText('View Calendar');
        expect(trigger).toBeDefined();

        // Open popover
        fireEvent.click(trigger);

        // Header days of week
        expect(screen.getByText('Mo')).toBeDefined();
        expect(screen.getByText('Tu')).toBeDefined();
        expect(screen.getByText('We')).toBeDefined();
        expect(screen.getByText('Th')).toBeDefined();
        expect(screen.getByText('Fr')).toBeDefined();
        expect(screen.getByText('Sa')).toBeDefined();
        expect(screen.getByText('Su')).toBeDefined();

        // Legend
        expect(screen.getByText('Available')).toBeDefined();
        expect(screen.getByText('Booked / Off')).toBeDefined();
    });

    it('marks past dates and ineligible today with past date style instead of green available', () => {
        render(
            <QuickCalendarPopover
                workerName="Jane Doe"
                availableDates={['2026-10-01', '2026-10-02', '2026-10-09', '2026-10-10', '2026-10-12']}
                sameDayOptIn={false}
            />
        );

        const trigger = screen.getByText('View Calendar');
        fireEvent.click(trigger);

        // Past dates should be marked as "Past Date", not "Available"
        const pastTiles = screen.getAllByTitle(/: Past Date$/);
        expect(pastTiles.length).toBeGreaterThan(0);
    });
});
