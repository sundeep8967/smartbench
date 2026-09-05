import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { GeneralProfileTab } from '@/components/profile/general-profile-tab';
import { JobProfileTab } from '@/components/profile/job-profile-tab';
import { MarketplacePreferencesTab } from '@/components/profile/marketplace-preferences-tab';
import { CredentialsProfileTab } from '@/components/profile/credentials-profile-tab';
import * as actions from '@/app/app/settings/actions';

// Mock server actions
vi.mock('@/lib/supabase/client', () => ({
    createClient: () => ({
        auth: {
            updateUser: vi.fn().mockResolvedValue({ data: {}, error: null }),
        },
    }),
}));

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

vi.mock('@/app/app/settings/agreements-actions', () => ({
    getSameDaySlaStatusAction: vi.fn().mockResolvedValue({
        workerAccepted: true,
        workerAcceptedAt: '2026-09-04T12:00:00Z',
        workerVersion: '1.0',
        workerTypedName: 'Test Worker',
        companyAccepted: true,
        companyAcceptedAt: '2026-09-04T12:00:00Z',
        companyVersion: '1.0',
        companyTypedName: 'Test Company Admin',
    }),
    getSameDaySlaTemplateAction: vi.fn().mockResolvedValue({
        id: 'sd-test',
        agreement_key: 'SD',
        display_name: 'Same-Day Booking SLA',
        body_text: 'Test SLA Body Text',
        version: '1.0',
        updated_at: '2026-09-04T12:00:00Z',
    }),
    acceptSameDaySlaAction: vi.fn().mockResolvedValue({
        success: true,
        version: '1.0',
        acceptedAt: '2026-09-04T12:00:00Z',
        typedName: 'Test Worker',
    }),
    getLongTermSlaStatusAction: vi.fn().mockResolvedValue({
        workerAccepted: true,
        workerAcceptedAt: '2026-09-04T12:00:00Z',
        workerVersion: '1.0',
        workerTypedName: 'Test Worker',
        companyAccepted: true,
        companyAcceptedAt: '2026-09-04T12:00:00Z',
        companyVersion: '1.0',
        companyTypedName: 'Test Company Admin',
    }),
    getLongTermSlaTemplateAction: vi.fn().mockResolvedValue({
        id: 'lt-test',
        agreement_key: 'LT',
        display_name: 'Long-Term Booking SLA',
        body_text: 'Test Long-Term SLA Body Text',
        version: '1.0',
        updated_at: '2026-09-04T12:00:00Z',
    }),
    acceptLongTermSlaAction: vi.fn().mockResolvedValue({
        success: true,
        version: '1.0',
        acceptedAt: '2026-09-04T12:00:00Z',
        typedName: 'Test Worker',
    }),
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

    it('JobProfileTab: updates experience and triggers save action', async () => {
        // Mock fetch for catalog
        global.fetch = vi.fn().mockImplementation((url: string) => {
            if (url.includes('/api/catalog')) {
                return Promise.resolve({
                    ok: true,
                    json: () => Promise.resolve({
                        trades: [{ id: '1', name: 'Electrician' }],
                        roles: [{ id: 'r1', trade_id: '1', name: 'Journeyman' }],
                        specialties: [{ id: 's1', trade_id: '1', role_id: 'r1', name: 'Conduit Bending' }],
                    }),
                });
            }
            return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
        });

        render(
            <JobProfileTab
                initialData={{
                    trade: 'Electrician',
                }}
            />
        );

        // Wait for loading to finish and component to mount
        await screen.findByText('Primary Role');

        // Save
        const jobForm = document.getElementById('profile-job-form')!;
        fireEvent.submit(jobForm);

        await waitFor(() => {
            expect(actions.saveWorkerRolesAction).toHaveBeenCalled();
        });
    });

    it('JobProfileTab: passes target userId to getWorkerRolesAction when viewing employee', async () => {
        render(
            <JobProfileTab
                userId="employee-wife-456"
                initialData={{ trade: 'Painting' }}
            />
        );

        await waitFor(() => {
            expect(actions.getWorkerRolesAction).toHaveBeenCalledWith('employee-wife-456');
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

        const prefForm = document.getElementById('profile-preferences-form')!;
        fireEvent.submit(prefForm);

        await waitFor(() => {
            expect(actions.updateMarketplacePreferencesAction).toHaveBeenCalledWith(
                expect.objectContaining({
                    tools_equipment: 'Cordless tools, 8ft ladder, safety gear',
                })
            );
        });
    });

    it('GeneralProfileTab: does not pre-populate English proficiency when languages is empty', async () => {
        render(
            <GeneralProfileTab
                initialData={{
                    id: 'user-empty-lang',
                    email: 'newworker@test.com',
                    full_name: 'New Worker',
                    phone: '555-000-1111',
                    home_city: 'Austin',
                    home_state: 'TX',
                    home_zip_code: '78701',
                    languages: [],
                }}
            />
        );

        // English proficiency dropdown placeholder should be visible, and the prompt text shown
        expect(screen.getByText('Select your English proficiency...')).toBeInTheDocument();
        expect(screen.getByText('Select your English proficiency to unlock additional languages.')).toBeInTheDocument();
    });

    it('CredentialsProfileTab: scopes search options to user trades & roles and excludes non-matching trades', async () => {
        global.fetch = vi.fn().mockImplementation((url: string) => {
            if (url.includes('/api/catalog')) {
                return Promise.resolve({
                    ok: true,
                    json: () => Promise.resolve({
                        trades: [
                            { id: 'trade-elec', name: 'Electrician' },
                            { id: 'trade-plumb', name: 'Plumber' },
                        ],
                        roles: [
                            { id: 'role-elec-jrn', name: 'Journeyman Electrician', trade_id: 'trade-elec' },
                            { id: 'role-plumb-mst', name: 'Master Plumber', trade_id: 'trade-plumb' },
                        ],
                        specialties: [],
                        certifications: [
                            { id: 'c1', name: 'Journeyman Electrician License', credential_type: 'license', trade_id: 'trade-elec', role_id: 'role-elec-jrn' },
                            { id: 'c2', name: 'Master Electrician License', credential_type: 'license', trade_id: 'trade-elec', role_id: null },
                            { id: 'c3', name: 'NFPA 70E Arc Flash', credential_type: 'trade_cert', trade_id: 'trade-elec', role_id: null },
                            { id: 'c4', name: 'Master Plumber License', credential_type: 'license', trade_id: 'trade-plumb', role_id: 'role-plumb-mst' },
                            { id: 'c5', name: 'Backflow Certification', credential_type: 'trade_cert', trade_id: 'trade-plumb', role_id: null },
                            { id: 'c6', name: 'OSHA 10 Construction', credential_type: 'training_cert', trade_id: null, role_id: null },
                        ],
                        roleCertifications: [
                            { role_id: 'role-elec-jrn', system_certification_id: 'c1' },
                            { role_id: 'role-plumb-mst', system_certification_id: 'c4' },
                        ],
                    }),
                });
            }
            return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
        });

        (actions.getWorkerRolesAction as any).mockResolvedValueOnce({
            primaryRole: {
                id: 'wr-1',
                trade_id: 'trade-elec',
                role_id: 'role-elec-jrn',
                years_of_experience: 4,
                specialties: [],
            },
            secondaryRoles: [],
            certifications: [],
        });

        render(<CredentialsProfileTab />);

        await screen.findByText('Credentials & Experience');

        // All 5 sections render an input with placeholder="Search"
        const searchInputs = screen.getAllByPlaceholderText('Search');
        // Section 0: State & Municipal Licenses
        const licenseInput = searchInputs[0];
        fireEvent.focus(licenseInput);

        // Electrician licenses should appear in dropdown (Journeyman Electrician License also appears in suggestion banner, so use getAllByText)
        expect(screen.getAllByText('Journeyman Electrician License').length).toBeGreaterThanOrEqual(1);
        expect(screen.getByText('Master Electrician License')).toBeInTheDocument();

        // Plumber license should NOT be in the options
        expect(screen.queryByText('Master Plumber License')).not.toBeInTheDocument();

        // Section 1: Trade Certifications
        const tradeInput = searchInputs[1];
        fireEvent.focus(tradeInput);

        // Electrician trade cert should appear, plumber trade cert should NOT
        expect(screen.getByText('NFPA 70E Arc Flash')).toBeInTheDocument();
        expect(screen.queryByText('Backflow Certification')).not.toBeInTheDocument();

        // Section 2: Training Certificates
        const trainInput = searchInputs[2];
        fireEvent.focus(trainInput);

        // Universal cross-trade cert (OSHA 10) appears for all trades
        expect(screen.getByText('OSHA 10 Construction')).toBeInTheDocument();
    });

    it('CredentialsProfileTab: gracefully falls back to all catalog items if user has no role/trade', async () => {
        global.fetch = vi.fn().mockImplementation((url: string) => {
            if (url.includes('/api/catalog')) {
                return Promise.resolve({
                    ok: true,
                    json: () => Promise.resolve({
                        trades: [],
                        roles: [],
                        specialties: [],
                        certifications: [
                            { id: 'c1', name: 'Journeyman Electrician License', credential_type: 'license', trade_id: 'trade-elec', role_id: 'role-elec-jrn' },
                            { id: 'c4', name: 'Master Plumber License', credential_type: 'license', trade_id: 'trade-plumb', role_id: 'role-plumb-mst' },
                        ],
                        roleCertifications: [],
                    }),
                });
            }
            return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
        });

        (actions.getWorkerRolesAction as any).mockResolvedValueOnce({
            primaryRole: null,
            secondaryRoles: [],
            certifications: [],
        });

        render(<CredentialsProfileTab />);

        await screen.findByText('Credentials & Experience');

        const searchInputs = screen.getAllByPlaceholderText('Search');
        const licenseInput = searchInputs[0];
        fireEvent.focus(licenseInput);

        // When no role/trade selected, all options are offered
        expect(screen.getByText('Journeyman Electrician License')).toBeInTheDocument();
        expect(screen.getByText('Master Plumber License')).toBeInTheDocument();
    });
});

