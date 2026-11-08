import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
    updateGeneralProfileAction,
    updateMarketplacePreferencesAction,
} from '@/app/app/settings/actions';
import { createClient, createAdminClient } from '@/lib/supabase/server';

vi.mock('next/cache', () => ({
    revalidatePath: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
    createClient: vi.fn(),
    createAdminClient: vi.fn(),
}));

describe('Profile Server Actions', () => {
    const mockUser = { id: 'test-user-id', email: 'worker@test.com' };

    let mockUpdateUser: any;
    let mockUpdateUserById: any;
    let mockFrom: any;
    let mockUsersUpdate: any;
    let mockWorkerUpsert: any;

    beforeEach(() => {
        vi.clearAllMocks();

        mockUpdateUser = vi.fn().mockResolvedValue({ error: null });
        mockUpdateUserById = vi.fn().mockResolvedValue({ error: null });
        mockUsersUpdate = vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({ error: null }),
        });
        mockWorkerUpsert = vi.fn().mockResolvedValue({ error: null });

        mockFrom = vi.fn((table: string) => {
            if (table === 'users') {
                return {
                    update: mockUsersUpdate,
                };
            }
            if (table === 'worker_profiles') {
                return {
                    upsert: mockWorkerUpsert,
                    select: vi.fn().mockReturnValue({
                        eq: vi.fn().mockReturnValue({
                            maybeSingle: vi.fn().mockResolvedValue({ data: { skills: {} }, error: null }),
                        }),
                    }),
                };
            }
            return {};
        });

        const mockClient = {
            auth: {
                getUser: vi.fn().mockResolvedValue({ data: { user: mockUser } }),
                updateUser: mockUpdateUser,
                admin: {
                    updateUserById: mockUpdateUserById,
                },
            },
            from: mockFrom,
        };

        (createClient as any).mockResolvedValue(mockClient);
        (createAdminClient as any).mockResolvedValue(mockClient);
    });

    describe('updateGeneralProfileAction', () => {
        it('should update name, phone, address, and languages across users and worker_profiles', async () => {
            const result = await updateGeneralProfileAction({
                full_name: 'Johnathan Doe',
                phone: '(555) 987-6543',
                avatar_url: 'https://example.com/avatar.jpg',
                languages: [{ name: 'English', proficiency: 'Fluent' }, { name: 'Spanish', proficiency: 'Basic Conversation' }],
                home_city: 'Minneapolis',
                home_state: 'MN',
                home_zip_code: '55401',
                lat: 44.9778,
                lng: -93.2650,
            });

            expect(result).toEqual({ success: true });

            // Verify public.users update
            expect(mockFrom).toHaveBeenCalledWith('users');
            expect(mockUsersUpdate).toHaveBeenCalledWith(expect.objectContaining({
                full_name: 'Johnathan Doe',
                mobile_number: '(555) 987-6543',
                avatar_url: 'https://example.com/avatar.jpg',
            }));

            // Verify auth metadata update
            expect(mockUpdateUserById).toHaveBeenCalledWith('test-user-id', {
                user_metadata: {
                    full_name: 'Johnathan Doe',
                    name: 'Johnathan Doe',
                    phone: '(555) 987-6543',
                    avatar_url: 'https://example.com/avatar.jpg',
                    picture: 'https://example.com/avatar.jpg',
                },
            });

            // Verify worker_profiles upsert
            expect(mockFrom).toHaveBeenCalledWith('worker_profiles');
            expect(mockWorkerUpsert).toHaveBeenCalledWith(expect.objectContaining({
                user_id: 'test-user-id',
                home_city: 'Minneapolis',
                home_state: 'MN',
                home_zip_code: '55401',
                lat: 44.9778,
                lng: -93.2650,
                languages: [
                    { name: 'English', proficiency: 'Fluent' },
                    { name: 'Spanish', proficiency: 'Basic Conversation' },
                ],
            }), { onConflict: 'user_id' });
        });
    });



    describe('updateMarketplacePreferencesAction', () => {
        it('should update travel radius, shift times, tools, and about_me in worker_profiles', async () => {
            const result = await updateMarketplacePreferencesAction({
                travel_radius_miles: 75,
                earliest_start_time: '06:30',
                latest_end_time: '18:00',
                tools_equipment: 'DeWalt power tool kit, 6ft step ladder, multimeter',
                about_me: 'Master electrician with 15 years experience in commercial installations.',
            });

            expect(result).toEqual({ success: true });
            expect(mockFrom).toHaveBeenCalledWith('worker_profiles');
            expect(mockWorkerUpsert).toHaveBeenCalledWith(expect.objectContaining({
                user_id: 'test-user-id',
                travel_radius_miles: 75,
                earliest_start_time: '06:30',
                latest_end_time: '18:00',
                tools_equipment: 'DeWalt power tool kit, 6ft step ladder, multimeter',
                about_me: 'Master electrician with 15 years experience in commercial installations.',
                skills: expect.objectContaining({
                    about_me: 'Master electrician with 15 years experience in commercial installations.',
                }),
            }), { onConflict: 'user_id' });
        });
    });
});
