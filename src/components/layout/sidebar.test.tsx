import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import React from 'react';
import { Sidebar } from './sidebar';

vi.mock('next/navigation', () => ({
    usePathname: () => '/app',
    useRouter: () => ({ push: vi.fn() }),
}));

const mockUseAuth = vi.fn();
vi.mock('@/lib/contexts/AuthContext', () => ({
    useAuth: () => mockUseAuth(),
}));

vi.mock('@/lib/contexts/SidebarContext', () => ({
    useSidebar: () => ({ isOpen: true, close: vi.fn() }),
}));

vi.mock('@/lib/supabase/client', () => ({
    createClient: () => ({
        auth: {
            getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'test-user-id' } } }),
        },
        from: vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                    eq: vi.fn().mockReturnValue({
                        then: (cb: any) => cb({ data: [] }),
                    }),
                    maybeSingle: vi.fn().mockResolvedValue({ data: null }),
                }),
            }),
        }),
    }),
}));

vi.mock('next/link', () => ({
    default: ({ children, href }: { children: React.ReactNode, href: string }) => {
        return <a href={href}>{children}</a>;
    },
}));

describe('Sidebar Booking Alert Notifications', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        // Default fetch mock for unread messages
        global.fetch = vi.fn().mockImplementation((url: string) => {
            if (url === '/api/messages') {
                return Promise.resolve({
                    ok: true,
                    json: async () => ({ total_unread: 0 }),
                });
            }
            if (url === '/api/bookings') {
                return Promise.resolve({
                    ok: true,
                    json: async () => [],
                });
            }
            return Promise.resolve({ ok: true, json: async () => ({}) });
        }) as any;
    });

    it('shows booking alert badge on "Bookings" for Lending Company Admin with pending booking', async () => {
        mockUseAuth.mockReturnValue({
            user: { id: 'admin-1', email: 'admin@lender.com' },
            loading: false,
            isAdmin: true,
            isManager: false,
            isSuperAdmin: false,
            isSupervisor: false,
            isWorker: false,
        });

        const mockBookings = [
            {
                id: 'booking-1',
                status: 'Pending',
                is_lender: true,
                is_worker: false,
                worker_signed: false,
            },
        ];

        (global.fetch as any).mockImplementation((url: string) => {
            if (url === '/api/bookings') {
                return Promise.resolve({ ok: true, json: async () => mockBookings });
            }
            return Promise.resolve({ ok: true, json: async () => ({ total_unread: 0 }) });
        });

        render(<Sidebar />);

        const bookingsLink = screen.getByRole('link', { name: /Bookings/i });
        expect(bookingsLink).toBeInTheDocument();

        await waitFor(() => {
            expect(screen.getByText('1')).toBeInTheDocument();
        });
    });

    it('shows booking alert badge on "My Bookings" for Employee when a booking is requested (status: Pending)', async () => {
        mockUseAuth.mockReturnValue({
            user: { id: 'worker-1', email: 'worker@lender.com' },
            loading: false,
            isAdmin: false,
            isManager: false,
            isSuperAdmin: false,
            isSupervisor: false,
            isWorker: true,
        });

        const mockBookings = [
            {
                id: 'booking-employee-1',
                status: 'Pending',
                is_lender: false, // Per API route decoration for worker role
                is_worker: true,
                worker_signed: false,
            },
        ];

        (global.fetch as any).mockImplementation((url: string) => {
            if (url === '/api/bookings') {
                return Promise.resolve({ ok: true, json: async () => mockBookings });
            }
            return Promise.resolve({ ok: true, json: async () => ({ total_unread: 0 }) });
        });

        render(<Sidebar />);

        const myBookingsLink = screen.getByRole('link', { name: /My Bookings/i });
        expect(myBookingsLink).toBeInTheDocument();

        await waitFor(() => {
            expect(screen.getByText('1')).toBeInTheDocument();
        });
    });

    it('shows alert badge on "My Bookings" for Employee when booking is Confirmed but worker has not yet accepted dispatch', async () => {
        mockUseAuth.mockReturnValue({
            user: { id: 'worker-1', email: 'worker@lender.com' },
            loading: false,
            isAdmin: false,
            isManager: false,
            isSuperAdmin: false,
            isSupervisor: false,
            isWorker: true,
        });

        const mockBookings = [
            {
                id: 'booking-employee-2',
                status: 'Confirmed',
                is_lender: false,
                is_worker: true,
                worker_signed: false,
            },
        ];

        (global.fetch as any).mockImplementation((url: string) => {
            if (url === '/api/bookings') {
                return Promise.resolve({ ok: true, json: async () => mockBookings });
            }
            return Promise.resolve({ ok: true, json: async () => ({ total_unread: 0 }) });
        });

        render(<Sidebar />);

        await waitFor(() => {
            expect(screen.getByText('1')).toBeInTheDocument();
        });
    });

    it('does NOT show alert badge when Employee has already accepted dispatch (worker_signed = true)', async () => {
        mockUseAuth.mockReturnValue({
            user: { id: 'worker-1', email: 'worker@lender.com' },
            loading: false,
            isAdmin: false,
            isManager: false,
            isSuperAdmin: false,
            isSupervisor: false,
            isWorker: true,
        });

        const mockBookings = [
            {
                id: 'booking-employee-3',
                status: 'Confirmed',
                is_lender: false,
                is_worker: true,
                worker_signed: true,
            },
        ];

        (global.fetch as any).mockImplementation((url: string) => {
            if (url === '/api/bookings') {
                return Promise.resolve({ ok: true, json: async () => mockBookings });
            }
            return Promise.resolve({ ok: true, json: async () => ({ total_unread: 0 }) });
        });

        render(<Sidebar />);

        await waitFor(() => {
            expect(screen.queryByText('1')).not.toBeInTheDocument();
        });
    });

    it('does NOT show alert badge when booking is Cancelled or Rejected', async () => {
        mockUseAuth.mockReturnValue({
            user: { id: 'worker-1', email: 'worker@lender.com' },
            loading: false,
            isAdmin: false,
            isManager: false,
            isSuperAdmin: false,
            isSupervisor: false,
            isWorker: true,
        });

        const mockBookings = [
            {
                id: 'booking-employee-4',
                status: 'Cancelled',
                is_lender: false,
                is_worker: true,
                worker_signed: false,
            },
            {
                id: 'booking-employee-5',
                status: 'Rejected',
                is_lender: false,
                is_worker: true,
                worker_signed: false,
            },
        ];

        (global.fetch as any).mockImplementation((url: string) => {
            if (url === '/api/bookings') {
                return Promise.resolve({ ok: true, json: async () => mockBookings });
            }
            return Promise.resolve({ ok: true, json: async () => ({ total_unread: 0 }) });
        });

        render(<Sidebar />);

        await waitFor(() => {
            expect(screen.queryByText('1')).not.toBeInTheDocument();
            expect(screen.queryByText('2')).not.toBeInTheDocument();
        });
    });

    it('handles dual-capacity booking (Admin is also the dispatched worker) without double counting', async () => {
        mockUseAuth.mockReturnValue({
            user: { id: 'dual-1', email: 'owner@lender.com' },
            loading: false,
            isAdmin: true,
            isManager: false,
            isSuperAdmin: false,
            isSupervisor: false,
            isWorker: false,
        });

        const mockBookings = [
            {
                id: 'booking-dual-1',
                status: 'Pending',
                is_lender: true,
                is_worker: true,
                worker_signed: false,
            },
        ];

        (global.fetch as any).mockImplementation((url: string) => {
            if (url === '/api/bookings') {
                return Promise.resolve({ ok: true, json: async () => mockBookings });
            }
            return Promise.resolve({ ok: true, json: async () => ({ total_unread: 0 }) });
        });

        render(<Sidebar />);

        await waitFor(() => {
            expect(screen.getByText('1')).toBeInTheDocument();
            expect(screen.queryByText('2')).not.toBeInTheDocument();
        });
    });

    it('does NOT show alert badge for Borrowing Company Admin on requested bookings', async () => {
        mockUseAuth.mockReturnValue({
            user: { id: 'borrower-admin', email: 'admin@borrower.com' },
            loading: false,
            isAdmin: true,
            isManager: false,
            isSuperAdmin: false,
            isSupervisor: false,
            isWorker: false,
        });

        const mockBookings = [
            {
                id: 'booking-borrower-1',
                status: 'Pending',
                is_lender: false, // Borrower requested it, so they are not the lender
                is_worker: false,
                worker_signed: false,
            },
        ];

        (global.fetch as any).mockImplementation((url: string) => {
            if (url === '/api/bookings') {
                return Promise.resolve({ ok: true, json: async () => mockBookings });
            }
            return Promise.resolve({ ok: true, json: async () => ({ total_unread: 0 }) });
        });

        render(<Sidebar />);

        await waitFor(() => {
            expect(screen.queryByText('1')).not.toBeInTheDocument();
        });
    });

    it('refreshes badge count when bookingsUpdated window event is fired', async () => {
        mockUseAuth.mockReturnValue({
            user: { id: 'worker-1', email: 'worker@lender.com' },
            loading: false,
            isAdmin: false,
            isManager: false,
            isSuperAdmin: false,
            isSupervisor: false,
            isWorker: true,
        });

        let currentBookings = [
            {
                id: 'booking-1',
                status: 'Pending',
                is_lender: false,
                is_worker: true,
                worker_signed: false,
            },
        ];

        (global.fetch as any).mockImplementation((url: string) => {
            if (url === '/api/bookings') {
                return Promise.resolve({ ok: true, json: async () => currentBookings });
            }
            return Promise.resolve({ ok: true, json: async () => ({ total_unread: 0 }) });
        });

        render(<Sidebar />);

        await waitFor(() => {
            expect(screen.getByText('1')).toBeInTheDocument();
        });

        // Worker accepts dispatch:
        currentBookings = [
            {
                id: 'booking-1',
                status: 'Pending',
                is_lender: false,
                is_worker: true,
                worker_signed: true,
            },
        ];

        // Trigger window event
        act(() => {
            window.dispatchEvent(new Event('bookingsUpdated'));
        });

        await waitFor(() => {
            expect(screen.queryByText('1')).not.toBeInTheDocument();
        });
    });
});

