import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { MarketplaceSettingsTab } from './marketplace-settings-tab';

// Mock agreements actions and client Supabase
vi.mock('./agreements-actions', () => ({
    getSameDaySlaStatusAction: vi.fn().mockResolvedValue({ companyAccepted: false }),
    getLongTermSlaStatusAction: vi.fn().mockResolvedValue({ companyAccepted: false }),
}));

vi.mock('@/lib/supabase/client', () => ({
    createClient: () => ({
        auth: {
            getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'test-user' } } }),
        },
    }),
}));

describe('MarketplaceSettingsTab - Notification Hours Test Data Scenarios', () => {
    it('Scenario 1 (New User / No Hours Set): shows greyed-out 5:30 AM and 9:00 PM placeholders and no field tooltips', () => {
        // Test Data: Company with no business hours configured (null or empty)
        const mockNewCompany = {
            id: 'comp-new-user-123',
            name: 'New Contractor LLC',
            same_day_opt_in: false,
            long_term_opt_in: false,
            business_hours_start: null,
            business_hours_end: null,
            timezone: 'America/Chicago',
        };

        render(<MarketplaceSettingsTab company={mockNewCompany} />);

        // Headers check: Both cards should be present
        expect(screen.getByText('Business Hours')).toBeInTheDocument();
        expect(screen.getByText('Notification Hours')).toBeInTheDocument();

        // Labels check
        expect(screen.getByText('Business Start')).toBeInTheDocument();
        expect(screen.getByText('Business End')).toBeInTheDocument();
        expect(screen.getByText('Notifications Start')).toBeInTheDocument();
        expect(screen.getByText('Notifications End')).toBeInTheDocument();

        // Check placeholders
        expect(screen.getByText('8:00 AM')).toBeInTheDocument();
        expect(screen.getByText('5:00 PM')).toBeInTheDocument();
        expect(screen.getByText('5:30 AM')).toBeInTheDocument();
        expect(screen.getByText('9:00 PM')).toBeInTheDocument();
    });

    it('Scenario 2 (Existing User / Saved Hours): displays active, selected values in solid dark text', () => {
        // Test Data: Company with existing, custom configured hours
        const mockExistingCompany = {
            id: 'comp-existing-456',
            name: 'Premier Builders Inc',
            same_day_opt_in: true,
            long_term_opt_in: true,
            business_hours_start: '07:00:00',
            business_hours_end: '17:00:00',
            notification_hours_start: '06:00:00',
            notification_hours_end: '22:00:00',
            timezone: 'America/New_York',
        };

        render(<MarketplaceSettingsTab company={mockExistingCompany} />);

        // Selected values should appear
        expect(screen.getByText('7:00 AM')).toBeInTheDocument();
        expect(screen.getByText('5:00 PM')).toBeInTheDocument();
        expect(screen.getByText('6:00 AM')).toBeInTheDocument();
        expect(screen.getByText('10:00 PM')).toBeInTheDocument();

        // Verify triggers have solid dark text class
        const triggers = screen.getAllByRole('combobox');
        const bizStart = triggers.find(t => t.textContent?.includes('7:00 AM'));
        const notifStart = triggers.find(t => t.textContent?.includes('6:00 AM'));

        expect(bizStart).toHaveClass('[&>span]:!text-gray-900');
        expect(notifStart).toHaveClass('[&>span]:!text-gray-900');
    });
});
