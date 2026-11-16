import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { GeneralProfileTab } from '@/components/profile/general-profile-tab';
import { JobProfileTab } from '@/components/profile/job-profile-tab';
import { MarketplacePreferencesTab } from '@/components/profile/marketplace-preferences-tab';
import { CredentialsProfileTab } from '@/components/profile/credentials-profile-tab';
import { CredentialSection, CredentialItem } from '@/components/profile/credential-section';
import { Landmark, ScrollText, GraduationCap, Tractor, ShieldAlert } from 'lucide-react';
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

    it('JobProfileTab: renders experience pills with "- yrs exp:" label and "...." placeholder', async () => {
        (actions.getWorkerRolesAction as any).mockResolvedValueOnce({
            primaryRole: {
                id: 'wr-pill',
                trade_id: '1',
                role_id: 'r1',
                years_of_experience: 5,
                specialties: [],
                sectors: ['commercial'],
                sector_years: { commercial: 'yrs' },
            },
            secondaryRoles: [],
            certifications: [],
        });

        render(
            <JobProfileTab
                initialData={{ trade: 'Electrician' }}
            />
        );

        await screen.findByText('Primary Role');

        // Verify active sector pill shows "Commercial - yrs exp:" and placeholder "...."
        expect(screen.getByText('Commercial - yrs exp:')).toBeInTheDocument();
        expect(screen.getByText('....')).toBeInTheDocument();
    });


    it('MarketplacePreferencesTab: renders greyed-out card with empty input when travel_radius_miles is null', async () => {
        render(
            <MarketplacePreferencesTab
                initialData={{
                    travel_radius_miles: null,
                    earliest_start_time: '06:00',
                    latest_end_time: '17:00',
                    tools_equipment: 'Hand tools',
                }}
            />
        );

        // Status pill was removed from header
        expect(screen.queryByText('Not Configured')).not.toBeInTheDocument();
        expect(screen.queryByText('Required')).not.toBeInTheDocument();
        const milesInput = screen.getByRole('spinbutton') as HTMLInputElement;
        expect(milesInput.value).toBe('');
        expect(milesInput.placeholder).toBe('');

        // Entering a value updates the input and activates the card
        fireEvent.change(milesInput, { target: { value: '45' } });
        expect(milesInput.value).toBe('45');
    });

    it('MarketplacePreferencesTab: changes travel radius and tools, then triggers save action', async () => {
        render(
            <MarketplacePreferencesTab
                initialData={{
                    travel_radius_miles: 50,
                    earliest_start_time: '06:00',
                    latest_end_time: '17:00',
                    tools_equipment: 'Hand tools',
                    about_me: 'Experienced electrician with 10 years experience.',
                }}
            />
        );

        const toolsInput = screen.getByLabelText(/Tools & Equipment/i);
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

        // English proficiency dropdown placeholder should be visible ("Select your English proficiency..."), and the orange prompt text removed
        expect(screen.getByText('Select your English proficiency...')).toBeInTheDocument();
        expect(screen.queryByText('Select your English proficiency to unlock additional languages.')).not.toBeInTheDocument();
        // Additional languages proficiency placeholder should say "Select Proficiency"
        expect(screen.getByText('Select Proficiency')).toBeInTheDocument();
        expect(screen.queryByText('Speaks and understands complex instructions & safety protocols')).not.toBeInTheDocument();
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

        // Check Recommended Credentials banner and Yes/No toggle
        expect(screen.getByText('Do you hold any of the Recommended Credentials shown below?')).toBeInTheDocument();
        expect(screen.getByText('💡 Recommended Credentials')).toBeInTheDocument();

        // Initially Yes: "+ Add" button is clickable
        const addButtons = screen.getAllByRole('button', { name: /Add/i });
        const bannerAddBtn = addButtons.find(b => b.closest('.inline-flex'));
        expect(bannerAddBtn).toBeInTheDocument();
        expect(bannerAddBtn).not.toBeDisabled();

        // Switch toggle to "No"
        const toggleBtn = screen.getByRole('switch');
        expect(toggleBtn).toHaveAttribute('aria-checked', 'true');
        fireEvent.click(toggleBtn);
        expect(toggleBtn).toHaveAttribute('aria-checked', 'false');

        // Banner Add button and credential section elements should be disabled
        expect(bannerAddBtn).toBeDisabled();

        // Warning text should be visible indicating sections are disabled
        expect(screen.getByText(/Credential sections are disabled because “No” is selected above/i)).toBeInTheDocument();

        // Try clicking disabled Add button - credential should not be added
        fireEvent.click(bannerAddBtn!);
        expect(actions.saveWorkerRolesAction).not.toHaveBeenCalled();

        // Switch toggle back to "Yes"
        fireEvent.click(toggleBtn);
        expect(toggleBtn).toHaveAttribute('aria-checked', 'true');
        expect(bannerAddBtn).not.toBeDisabled();
        expect(screen.getByText('Yes')).toBeInTheDocument();

        // Toggle to No
        fireEvent.click(toggleBtn);
        expect(toggleBtn).toHaveAttribute('aria-checked', 'false');
        expect(screen.getByText('No')).toBeInTheDocument();
    });

    it('CredentialsProfileTab: displays recommended credentials for both primary and secondary roles', async () => {
        global.fetch = vi.fn().mockImplementation((url: string) => {
            if (url.includes('/api/catalog')) {
                return Promise.resolve({
                    ok: true,
                    json: () => Promise.resolve({
                        trades: [
                            { id: 'trade-elec', name: 'Electrical' },
                            { id: 'trade-plumb', name: 'Plumbing' },
                        ],
                        roles: [
                            { id: 'role-elec-jrn', name: 'Journeyman Electrician', trade_id: 'trade-elec' },
                            { id: 'role-plumb-jrn', name: 'Journeyman Plumber', trade_id: 'trade-plumb' },
                        ],
                        specialties: [],
                        certifications: [
                            { id: 'c-elec', name: 'Journeyman Electrician License', credential_type: 'license', trade_id: 'trade-elec', role_id: 'role-elec-jrn' },
                            { id: 'c-plumb', name: 'Journeyman Plumber License', credential_type: 'license', trade_id: 'trade-plumb', role_id: 'role-plumb-jrn' },
                        ],
                        roleCertifications: [
                            { role_id: 'role-elec-jrn', system_certification_id: 'c-elec', tier: 'recommended' },
                            { role_id: 'role-plumb-jrn', system_certification_id: 'c-plumb', tier: 'recommended' },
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
                years_of_experience: 5,
                specialties: [],
            },
            secondaryRoles: [
                {
                    id: 'wr-2',
                    trade_id: 'trade-plumb',
                    role_id: 'role-plumb-jrn',
                    years_of_experience: 3,
                    specialties: [],
                }
            ],
            certifications: [],
        });

        render(<CredentialsProfileTab />);

        await screen.findByText('Credentials & Experience');

        // Both primary (Electrician) and secondary (Plumbing) credentials must appear in Recommended Credentials
        expect(screen.getByText('💡 Recommended Credentials')).toBeInTheDocument();
        expect(screen.getAllByText('Journeyman Electrician License').length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText('Journeyman Plumber License').length).toBeGreaterThanOrEqual(1);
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

    it('GeneralProfileTab: hides "Leave Company" button when user is company admin', () => {
        render(
            <GeneralProfileTab
                initialData={{
                    id: 'user-admin',
                    email: 'admin@company.com',
                    full_name: 'Admin User',
                    phone: '555-123-4567',
                    home_city: 'Chicago',
                    home_state: 'IL',
                    home_zip_code: '60601',
                    languages: [],
                }}
                hasCompany={true}
                isCompanyAdmin={true}
            />
        );

        // Leave Company button and entire My Account card must NOT be rendered for company admin
        expect(screen.queryByRole('button', { name: 'Leave Company' })).not.toBeInTheDocument();
        expect(screen.queryByText('My Account')).not.toBeInTheDocument();
    });

    it('GeneralProfileTab: shows "Leave Company" button when user is NOT company admin', () => {
        render(
            <GeneralProfileTab
                initialData={{
                    id: 'user-worker',
                    email: 'worker@company.com',
                    full_name: 'Worker User',
                    phone: '555-123-4567',
                    home_city: 'Chicago',
                    home_state: 'IL',
                    home_zip_code: '60601',
                    languages: [],
                }}
                hasCompany={true}
                isCompanyAdmin={false}
            />
        );

        // Leave Company button and My Account card must be rendered for regular worker
        expect(screen.getByRole('button', { name: 'Leave Company' })).toBeInTheDocument();
        expect(screen.getByText('My Account')).toBeInTheDocument();
    });

    it('CredentialSection: handles State & Municipal Licenses with 50-state dropdown and perpetual expiration', () => {
        const onUpdateItem = vi.fn();
        const onRemoveItem = vi.fn();
        const onAddItem = vi.fn();

        const sampleLicense: CredentialItem = {
            name: 'Journeyman Electrician License',
            credential_type: 'license',
            issuing_state: 'Minnesota',
            cert_number: 'EL-12345',
            does_not_expire: false,
            expiration_date: '2027-12-31',
        };

        render(
            <CredentialSection
                title="State & Municipal Licenses"
                description="State licenses"
                icon={Landmark}
                credentialType="license"
                systemOptions={[{ id: '1', name: 'Journeyman Electrician License', credential_type: 'license' }]}
                selectedItems={[sampleLicense]}
                onAddItem={onAddItem}
                onUpdateItem={onUpdateItem}
                onRemoveItem={onRemoveItem}
            />
        );

        // Verify title & item name
        expect(screen.getByText('Journeyman Electrician License')).toBeInTheDocument();
        expect(screen.getByText('State & Municipal Licenses')).toBeInTheDocument();

        // State select dropdown
        const stateSelect = screen.getByDisplayValue('Minnesota') as HTMLSelectElement;
        expect(stateSelect).toBeInTheDocument();
        fireEvent.change(stateSelect, { target: { value: 'Wisconsin' } });
        expect(onUpdateItem).toHaveBeenCalledWith(0, expect.objectContaining({
            issuing_state: 'Wisconsin',
            issuing_org: 'Wisconsin',
        }));

        // Perpetual checkbox
        const perpetualCheckbox = screen.getByLabelText(/Does not expire \/ Perpetual/i) as HTMLInputElement;
        expect(perpetualCheckbox.checked).toBe(false);
        fireEvent.click(perpetualCheckbox);
        expect(onUpdateItem).toHaveBeenCalledWith(0, expect.objectContaining({
            does_not_expire: true,
            expiration_date: '',
        }));
    });

    it('CredentialSection: handles Equipment Experience with stepper, recency, and 3rd-party conditionals', () => {
        const onUpdateItem = vi.fn();
        const onRemoveItem = vi.fn();
        const onAddItem = vi.fn();

        const sampleEquipment: CredentialItem = {
            name: 'Boom Lift (MEWP Type 3B)',
            credential_type: 'equipment',
            years_experience: 3,
            last_operated: 'Within last 6 months',
            verification_type: 'self_reported',
        };

        const { rerender } = render(
            <CredentialSection
                title="Equipment & Machinery Experience"
                description="Equipment experience"
                icon={Tractor}
                credentialType="equipment"
                systemOptions={[{ id: 'eq1', name: 'Boom Lift (MEWP Type 3B)', credential_type: 'equipment' }]}
                selectedItems={[sampleEquipment]}
                onAddItem={onAddItem}
                onUpdateItem={onUpdateItem}
                onRemoveItem={onRemoveItem}
            />
        );

        // Experience stepper
        const stepper = screen.getByDisplayValue('3') as HTMLInputElement;
        expect(stepper.value).toBe('3');
        fireEvent.change(stepper, { target: { value: '5' } });
        expect(onUpdateItem).toHaveBeenCalledWith(0, expect.objectContaining({
            years_experience: 5,
        }));

        // Recency select
        const recencySelect = screen.getByDisplayValue('Within last 6 months') as HTMLSelectElement;
        expect(recencySelect).toBeInTheDocument();
        fireEvent.change(recencySelect, { target: { value: '6–12 months' } });
        expect(onUpdateItem).toHaveBeenCalledWith(0, expect.objectContaining({
            last_operated: '6–12 months',
        }));

        // Verification type radio: self_reported is selected, 3rd party fields are NOT shown
        expect(screen.queryByPlaceholderText('e.g. NCCCO, Manufacturer')).not.toBeInTheDocument();

        // Switch to 3rd-party certified
        const thirdPartyRadio = screen.getByLabelText(/3rd-Party \/ Manufacturer Certified/i);
        fireEvent.click(thirdPartyRadio);
        expect(onUpdateItem).toHaveBeenCalledWith(0, expect.objectContaining({
            verification_type: 'third_party',
        }));

        // Rerender with third_party selected to verify conditional fields appear
        rerender(
            <CredentialSection
                title="Equipment & Machinery Experience"
                description="Equipment experience"
                icon={Tractor}
                credentialType="equipment"
                systemOptions={[{ id: 'eq1', name: 'Boom Lift (MEWP Type 3B)', credential_type: 'equipment' }]}
                selectedItems={[{
                    ...sampleEquipment,
                    verification_type: 'third_party',
                }]}
                onAddItem={onAddItem}
                onUpdateItem={onUpdateItem}
                onRemoveItem={onRemoveItem}
            />
        );

        expect(screen.getByPlaceholderText('e.g. NCCCO, Manufacturer')).toBeInTheDocument();
        expect(screen.getByText(/Card \/ Cert #/i)).toBeInTheDocument();
    });

    it('CredentialSection: handles Employer Designations with OSHA notice banner and appointing employer', () => {
        const onUpdateItem = vi.fn();
        const onRemoveItem = vi.fn();
        const onAddItem = vi.fn();

        const sampleDesignation: CredentialItem = {
            name: 'Competent Person - Excavation & Trenching',
            credential_type: 'designation',
            appointing_employer: 'Acme Builders LLC',
            issue_date: '2025-05-10',
        };

        render(
            <CredentialSection
                title="Employer Designations & Authorizations"
                description="Employer designations"
                icon={ShieldAlert}
                credentialType="designation"
                defaultEmployerName="Acme Builders LLC"
                systemOptions={[{ id: 'des1', name: 'Competent Person - Excavation & Trenching', credential_type: 'designation' }]}
                selectedItems={[sampleDesignation]}
                onAddItem={onAddItem}
                onUpdateItem={onUpdateItem}
                onRemoveItem={onRemoveItem}
            />
        );

        // Verify OSHA notice banner is present
        expect(screen.getByText(/Competent Person designations are employer-specific and non-portable per OSHA 1926.32/i)).toBeInTheDocument();

        // Appointing Employer defaults / renders correctly
        const employerInput = screen.getByDisplayValue('Acme Builders LLC') as HTMLInputElement;
        expect(employerInput).toBeInTheDocument();

        fireEvent.change(employerInput, { target: { value: 'Global Prime Contractors' } });
        expect(onUpdateItem).toHaveBeenCalledWith(0, expect.objectContaining({
            appointing_employer: 'Global Prime Contractors',
        }));
    });
});


