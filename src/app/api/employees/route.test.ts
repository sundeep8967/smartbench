import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from './route';

vi.mock('@/lib/supabase/server', () => ({
    createClient: vi.fn(),
    createAdminClient: vi.fn(),
}));

vi.mock('@/lib/auth/get-tenant-context', () => ({
    getTenantContext: vi.fn(),
}));

describe('Employees Listing API (GET /api/employees)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('keeps deploymentStatus as Available when a worker is Profile_Complete even if availability has active days saved', async () => {
        const { createClient, createAdminClient } = await import('@/lib/supabase/server');
        const { getTenantContext } = await import('@/lib/auth/get-tenant-context');

        (getTenantContext as any).mockResolvedValue({
            company_id: 'comp_1',
            roles: ['admin'],
            status: 'Active',
        });

        const mockSupabase = {
            auth: {
                getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'admin_1' } }, error: null }),
            },
            from: vi.fn((table: string) => {
                if (table === 'company_members') {
                    return {
                        select: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                eq: vi.fn().mockResolvedValue({
                                    data: [
                                        {
                                            id: 'mem_1',
                                            user_id: 'worker_approved_with_dates',
                                            roles: ['worker'],
                                            status: 'Active',
                                            user: {
                                                full_name: 'John Electrician',
                                                email: 'john@example.com',
                                                user_state: 'Profile_Complete',
                                                mobile_number: '555-123-4567',
                                            },
                                        },
                                        {
                                            id: 'mem_2',
                                            user_id: 'worker_listed',
                                            roles: ['worker'],
                                            status: 'Active',
                                            user: {
                                                full_name: 'Jane Plumber',
                                                email: 'jane@example.com',
                                                user_state: 'Listed',
                                                mobile_number: '555-987-6543',
                                            },
                                        },
                                        {
                                            id: 'mem_3',
                                            user_id: 'worker_pending',
                                            roles: ['worker'],
                                            status: 'Active',
                                            user: {
                                                full_name: 'Bob Pending',
                                                email: 'bob@example.com',
                                                user_state: 'Pending_Review',
                                                mobile_number: '555-000-1111',
                                            },
                                        },
                                    ],
                                    error: null,
                                }),
                            }),
                        }),
                    };
                }
                if (table === 'companies') {
                    return {
                        select: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                maybeSingle: vi.fn().mockResolvedValue({ data: { minimum_shift_length_hours: 8 }, error: null }),
                            }),
                        }),
                    };
                }
                if (table === 'insurance_policies') {
                    return {
                        select: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                eq: vi.fn().mockResolvedValue({ data: [], error: null }),
                            }),
                        }),
                    };
                }
                return {};
            }),
        };

        const mockAdminSupabase = {
            from: vi.fn((table: string) => {
                if (table === 'worker_profiles') {
                    return {
                        select: vi.fn().mockReturnValue({
                            in: vi.fn().mockResolvedValue({
                                data: [
                                    {
                                        user_id: 'worker_approved_with_dates',
                                        trade: 'Electrical',
                                        home_zip_code: '55044',
                                        travel_radius_miles: 50,
                                        earliest_start_time: '07:00',
                                        latest_end_time: '17:00',
                                        tools_equipment: 'Full electrician tool set',
                                        languages: [{ name: 'English', proficiency: 'fluent' }],
                                        skills: { holds_recommended_credentials: false, about_me: 'Experienced licensed electrician' },
                                    },
                                    {
                                        user_id: 'worker_listed',
                                        trade: 'Plumbing',
                                        home_zip_code: '55044',
                                        travel_radius_miles: 50,
                                        earliest_start_time: '07:00',
                                        latest_end_time: '17:00',
                                        tools_equipment: 'Full plumber tool set',
                                        languages: [{ name: 'English', proficiency: 'fluent' }],
                                        skills: { holds_recommended_credentials: false, about_me: 'Master plumber with 10 years experience' },
                                    },
                                ],
                                error: null,
                            }),
                        }),
                    };
                }
                if (table === 'worker_certifications') {
                    return {
                        select: vi.fn().mockReturnValue({
                            in: vi.fn().mockResolvedValue({ data: [], error: null }),
                        }),
                    };
                }
                if (table === 'worker_roles') {
                    return {
                        select: vi.fn().mockReturnValue({
                            in: vi.fn().mockResolvedValue({
                                data: [
                                    {
                                        worker_id: 'worker_approved_with_dates',
                                        role_type: 'primary',
                                        years_of_experience: 5,
                                        trades: { name: 'Electrical' },
                                        roles: { name: 'Journeyman Electrician' },
                                        worker_role_specialties: [],
                                    },
                                    {
                                        worker_id: 'worker_listed',
                                        role_type: 'primary',
                                        years_of_experience: 8,
                                        trades: { name: 'Plumbing' },
                                        roles: { name: 'Master Plumber' },
                                        worker_role_specialties: [],
                                    },
                                ],
                                error: null,
                            }),
                        }),
                    };
                }
                if (table === 'worker_rates') {
                    return {
                        select: vi.fn().mockReturnValue({
                            eq: vi.fn().mockResolvedValue({ data: [], error: null }),
                        }),
                    };
                }
                if (table === 'bookings') {
                    return {
                        select: vi.fn().mockReturnValue({
                            or: vi.fn().mockReturnValue({
                                in: vi.fn().mockResolvedValue({ data: [], error: null }),
                            }),
                        }),
                    };
                }
                if (table === 'worker_availability') {
                    return {
                        select: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                eq: vi.fn().mockResolvedValue({
                                    data: [
                                        // Both worker_approved_with_dates and worker_listed have availability rows
                                        { worker_id: 'worker_approved_with_dates' },
                                        { worker_id: 'worker_listed' },
                                    ],
                                    error: null,
                                }),
                            }),
                        }),
                    };
                }
                if (table === 'company_invitations') {
                    return {
                        select: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                eq: vi.fn().mockResolvedValue({ data: [], error: null }),
                            }),
                        }),
                    };
                }
                if (table === 'company_members') {
                    return {
                        select: vi.fn().mockReturnValue({
                            eq: vi.fn().mockReturnValue({
                                eq: vi.fn().mockResolvedValue({ data: [], error: null }),
                            }),
                        }),
                    };
                }
                return {};
            }),
        };

        (createClient as any).mockResolvedValue(mockSupabase);
        (createAdminClient as any).mockResolvedValue(mockAdminSupabase);

        const req = new NextRequest('http://localhost/api/employees');
        const res = await GET(req);
        expect(res.status).toBe(200);
        const data = await res.json();

        const workerApproved = data.employees.find((e: any) => e.user_id === 'worker_approved_with_dates');
        const workerListed = data.employees.find((e: any) => e.user_id === 'worker_listed');
        const workerPending = data.employees.find((e: any) => e.user_id === 'worker_pending');

        // CRITICAL: worker_approved_with_dates must be 'Available' with user_state 'Profile_Complete' (shows "List" button)
        expect(workerApproved.deployment_status).toBe('Available');
        expect(workerApproved.user_state).toBe('Profile_Complete');

        // worker_listed is 'Listed' (shows "Availability" & "Unlist" buttons)
        expect(workerListed.deployment_status).toBe('Listed');
        expect(workerListed.user_state).toBe('Listed');

        // worker_pending is 'Pending Approval'
        expect(workerPending.deployment_status).toBe('Pending Approval');
    });
});
