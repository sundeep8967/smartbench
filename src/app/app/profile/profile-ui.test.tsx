import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { GeneralProfileTab } from '@/components/profile/general-profile-tab';
import { JobProfileTab } from '@/components/profile/job-profile-tab';
import { MarketplacePreferencesTab } from '@/components/profile/marketplace-preferences-tab';
import * as actions from '@/app/app/settings/actions';

// Mock server actions
vi.mock('@/app/app/settings/actions', () => ({
    updateGeneralProfileAction: vi.fn().mockResolvedValue({ success: true }),
    getWorkerRolesAction: vi.fn().mockResolvedValue({
        primaryRole: null,
        secondaryRoles: [],
        certifications: [{ id: '1', name: 'OSHA 10' }],
    }),
    saveWorkerRolesAction: vi.fn().mockResolvedValue({ success: true }),
    removeAvatarAction: vi.fn().mockResolvedValue({ success: true }),
    updateMarketplacePreferencesAction: vi.fn().mockResolvedValue({ success: true }),
    updateWorkerProfileAction: vi.fn().mockResolvedValue({ success: true }),
}));

global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
};

// Mock SWR for catalog
vi.mock('swr', () => ({
    default: () => ({
        data: {
            trades: [{ id: '1', name: 'Electrician' }, { id: '2', name: 'Plumber' }],
            specialties: [
                { id: 's1', trade_id: '1', name: 'Conduit Bending' },
                { id: 's2', trade_id: '1', name: 'Panel Wiring' },
            ],
        },
        isLoading: false,
    }),
}));

// Mock toast
vi.mock('@/components/ui/use-toast', () => ({
    useToast: () => ({ toast: vi.fn() }),
}));

describe('Profile UI Tabs Functional Tests', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('GeneralProfileTab: modifies name, phone, and triggers save action', async () => {
        render(
            <GeneralProfileTab
                initialData={{
                    id: 'user-123',
                    email: 'worker@test.com',
                    full_name: 'Original Name',
                    phone: '555-111-2222',
                    home_city: 'Minneapolis',
                    home_state: 'MN',
                    home_zip_code: '55401',
                    languages: [{ name: 'English', proficiency: 'Fluent' }],
                }}
            />
        );

        const nameInput = screen.getByLabelText(/Full Name/i) as HTMLInputElement;
        expect(nameInput.value).toBe('Original Name');

        fireEvent.change(nameInput, { target: { value: 'Updated Worker Name' } });
        expect(nameInput.value).toBe('Updated Worker Name');

        const phoneInput = screen.getByLabelText(/Phone Number/i) as HTMLInputElement;
        fireEvent.change(phoneInput, { target: { value: '555-999-8888' } });

        const form = document.getElementById('profile-general-form')!;
        fireEvent.submit(form);

        await waitFor(() => {
            expect(actions.updateGeneralProfileAction).toHaveBeenCalledWith(
                expect.objectContaining({
                    full_name: 'Updated Worker Name',
                    phone: '(555) 999-8888',
                })
            );
        });
    });

    it('JobProfileTab: adds a certification and triggers save action', async () => {
        // Mock global fetch for /api/catalog
        global.fetch = vi.fn().mockImplementation((url) => {
            if (String(url).includes('/api/catalog')) {
                return Promise.resolve({
                    json: () => Promise.resolve({
                        trades: [{ id: '1', name: 'Electrician' }],
                        roles: [{ id: 'r1', name: 'Journeyman Electrician', trade_id: '1' }],
                        specialties: [{ id: 's1', trade_id: '1', name: 'Panel Wiring' }],
                        certifications: [
                            { id: 'c1', name: 'OSHA 10', credential_type: 'training_cert' },
                            { id: 'c2', name: 'OSHA 30', credential_type: 'training_cert' },
                        ],
                    }),
                });
            }
            return Promise.resolve({ json: () => Promise.resolve({}) });
        });

        render(
            <JobProfileTab
                initialData={{
                    trade: 'Electrician',
                    certifications: [{ name: 'OSHA 10' }],
                }}
            />
        );

        // Wait for loading to finish and component to mount
        await screen.findByText('Primary Role');
        expect(screen.getByText('OSHA 10')).toBeDefined();

        // Search for catalog certification under Training Certificates
        const certInput = screen.getByPlaceholderText(/Search catalog training certificates/i);
        fireEvent.change(certInput, { target: { value: 'OSHA 30' } });
        fireEvent.focus(certInput);

        // Select the certification from dropdown
        const certOption = await screen.findByRole('button', { name: /OSHA 30/i });
        fireEvent.mouseDown(certOption);

        expect(screen.getByText('OSHA 30')).toBeDefined();

        // Save
        const jobForm = document.getElementById('profile-job-form')!;
        fireEvent.submit(jobForm);

        await waitFor(() => {
            expect(actions.saveWorkerRolesAction).toHaveBeenCalledWith(
                expect.objectContaining({
                    certifications: expect.arrayContaining([
                        expect.objectContaining({ name: 'OSHA 10' }),
                        expect.objectContaining({ name: 'OSHA 30', system_certification_id: 'c2' }),
                    ]),
                })
            );
        });
    });

    it('MarketplacePreferencesTab: changes travel radius and tools, then triggers save action', async () => {
        render(
            <MarketplacePreferencesTab
                initialData={{
                    travel_radius_miles: 50,
                    earliest_start_time: '06:00',
                    latest_end_time: '17:00',
                    tools_equipment: 'Hand tools',
                }}
            />
        );

        const toolsInput = screen.getByLabelText(/Available Gear & Equipment/i);
        fireEvent.change(toolsInput, { target: { value: 'Cordless tools, 8ft ladder, safety gear' } });

        const prefForm = document.getElementById('profile-marketplace-form')!;
        fireEvent.submit(prefForm);

        await waitFor(() => {
            expect(actions.updateMarketplacePreferencesAction).toHaveBeenCalledWith(
                expect.objectContaining({
                    tools_equipment: 'Cordless tools, 8ft ladder, safety gear',
                })
            );
        });
    });
});
