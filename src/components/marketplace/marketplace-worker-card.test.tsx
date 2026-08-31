import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { MarketplaceWorkerCard, WorkerData } from './marketplace-worker-card';

const mockWorker: WorkerData = {
    id: 'w-1',
    user_id: 'u-1',
    display_name: 'John Doe',
    photo_url: null,
    home_zip_code: '55401',
    lender_city: 'Minneapolis',
    lender_state: 'MN',
    primary_role: {
        id: 'r-1',
        trade_name: 'Carpentry',
        role_name: 'Framing Carpenter',
        years_of_experience: 5,
        average_rating: 4.8,
        sectors: ['Commercial', 'Residential'],
        project_types: ['New Construction'],
        specialties: [{ id: 's-1', name: 'Rough Framing' }, { id: 's-2', name: 'Roof Truss' }],
    },
    secondary_roles: [
        {
            id: 'r-2',
            trade_name: 'Drywall',
            role_name: 'Drywall Hanger',
            years_of_experience: 2,
            average_rating: 4.5,
            specialties: [{ id: 's-3', name: 'Taping' }],
        }
    ],
    certifications: [
        { id: 'c-1', name: 'OSHA 30-Hour Construction', credential_type: 'training_cert', expiration_date: '2028-01-01', document_url: null }
    ],
    trade: 'Carpentry',
    skills: ['Framing', 'Truss'],
    tools_equipment: 'Nail Gun',
    languages: [{ code: 'en', level: 'Native' }],
    hourly_rate: 50.00,
    shifts_worked: 18,
    on_time_pct: 95,
    overall_rating: '4.8',
    review_count: 12,
    long_term_eligible: true,
    same_day_opt_in: true,
    reliability_score: 98,
    avg_response_time_minutes: 15,
    minimum_shift_length_hours: 8,
    start_date: null,
    end_date: null,
    distance: null,
    lender_company_id: 'comp-1',
    lender_break_policy: 'standard',
    lender_lunch_policy: 'unpaid_30',
    lender_insurances: null,
    fulfillment_score: 99,
    reliable_partner: true,
};

describe('MarketplaceWorkerCard Component', () => {
    it('renders Card 1 default state correctly with privacy name, rate ($65.00/hr), and roles', () => {
        const onViewProfile = vi.fn();
        render(
            <MarketplaceWorkerCard
                worker={mockWorker}
                isFav={false}
                isInCart={false}
                onFavorite={vi.fn()}
                onDm={vi.fn()}
                onViewProfile={onViewProfile}
            />
        );

        // Privacy name John D.
        expect(screen.getByText('John D.')).toBeDefined();
        // Rate: $50 * 1.30 = $65.00
        expect(screen.getByText('$65.00')).toBeDefined();
        // Location
        expect(screen.getByText('Minneapolis, MN')).toBeDefined();
        // Shifts & Rating
        expect(screen.getByText('18 Shifts')).toBeDefined();
        expect(screen.getByText('4.8')).toBeDefined();
        // Model eligibility
        expect(screen.getByText('Same-Day')).toBeDefined();
        expect(screen.getByText('Short-Term')).toBeDefined();
        expect(screen.getByText('Long-Term')).toBeDefined();
    });

    it('handles secondary role match search term swapping', () => {
        render(
            <MarketplaceWorkerCard
                worker={mockWorker}
                isFav={false}
                isInCart={false}
                searchQuery="Drywall"
                onFavorite={vi.fn()}
                onDm={vi.fn()}
                onViewProfile={vi.fn()}
            />
        );

        // Drywall Hanger swapped to primary position
        expect(screen.getByText(/Drywall Hanger/)).toBeDefined();
        expect(screen.getByText('(Secondary)')).toBeDefined();
    });
});
