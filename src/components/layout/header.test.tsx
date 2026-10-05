import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { Header } from './header';
import { usePathname } from 'next/navigation';
import { useCart } from '@/lib/contexts/CartContext';

vi.mock('next/navigation', () => ({
    usePathname: vi.fn(),
    useRouter: () => ({ push: vi.fn() }),
    useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/lib/contexts/CartContext', () => ({
    useCart: vi.fn(),
}));

vi.mock('@/lib/supabase/client', () => ({
    createClient: () => ({
        auth: { getUser: vi.fn().mockResolvedValue({ data: { user: null } }) },
        from: vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                    maybeSingle: vi.fn().mockResolvedValue({ data: null }),
                }),
            }),
        }),
    }),
}));

vi.mock('swr', () => ({
    default: () => ({ data: null }),
}));

// Mock Link component
vi.mock('next/link', () => {
    return {
        default: ({ children, href }: { children: React.ReactNode, href: string }) => {
            return <a href={href}>{children}</a>;
        }
    };
});

describe('Header Component', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('should render default dashboard view', () => {
        // Arrange
        (usePathname as any).mockReturnValue('/app');
        (useCart as any).mockReturnValue({ cartCount: 0 });

        // Act
        render(<Header />);

        // Assert
        expect(screen.getByText('Dashboard')).toBeInTheDocument();
        expect(screen.getByText('Quick Actions')).toBeInTheDocument();
    });

    it('should render marketplace view with cart actions', () => {
        // Arrange
        (usePathname as any).mockReturnValue('/app/marketplace');
        (useCart as any).mockReturnValue({ cartCount: 3 });

        // Act
        render(<Header />);

        // Assert
        expect(screen.getByText('Marketplace')).toBeInTheDocument();
        expect(screen.getByText(/Cart/i)).toBeInTheDocument();
        expect(screen.getByText('3')).toBeInTheDocument(); // Cart badge
    });

    it('should render employees view with add employee action', () => {
        // Arrange
        (usePathname as any).mockReturnValue('/app/employees');
        (useCart as any).mockReturnValue({ cartCount: 0 });

        // Act
        render(<Header />);

        // Assert
        expect(screen.getByText('Employees')).toBeInTheDocument();
        expect(screen.getByText(/Invite Employees/i)).toBeInTheDocument();
    });

    it('should render Submit for Approval as DISABLED if profile is incomplete', async () => {
        (usePathname as any).mockReturnValue('/app/profile');
        (useCart as any).mockReturnValue({ cartCount: 0 });

        render(<Header />);

        // Simulate worker profile state broadcast where profile is incomplete
        await React.act(async () => {
            window.dispatchEvent(new CustomEvent('profileWorkerState', {
                detail: {
                    userState: 'Pending_Profile',
                    isWorkerOnly: true,
                    isProfileComplete: false,
                }
            }));
        });

        const btn = screen.getByText('Submit for Approval').closest('button');
        expect(btn).toBeInTheDocument();
        expect(btn).toBeDisabled();
    });

    it('should render Submit for Approval as ENABLED when profile is complete', async () => {
        (usePathname as any).mockReturnValue('/app/profile');
        (useCart as any).mockReturnValue({ cartCount: 0 });

        render(<Header />);

        // Simulate worker profile state broadcast where profile is complete
        await React.act(async () => {
            window.dispatchEvent(new CustomEvent('profileWorkerState', {
                detail: {
                    userState: 'Pending_Profile',
                    isWorkerOnly: true,
                    isProfileComplete: true,
                }
            }));
        });

        const btn = screen.getByText('Submit for Approval').closest('button');
        expect(btn).toBeInTheDocument();
        expect(btn).not.toBeDisabled();
    });

    it('should render Cart button on non-marketplace pages when cart has items', () => {
        (usePathname as any).mockReturnValue('/app/employees');
        (useCart as any).mockReturnValue({ cartCount: 2 });

        render(<Header />);

        expect(screen.getByText('Employees')).toBeInTheDocument();
        expect(screen.getByText(/Cart/i)).toBeInTheDocument();
        expect(screen.getByText('2')).toBeInTheDocument();
    });

    it('should NOT render Cart button on non-marketplace pages when cart is empty', () => {
        (usePathname as any).mockReturnValue('/app/employees');
        (useCart as any).mockReturnValue({ cartCount: 0 });

        render(<Header />);

        expect(screen.getByText('Employees')).toBeInTheDocument();
        expect(screen.queryByText(/Cart/i)).not.toBeInTheDocument();
    });

    it('should NOT render duplicate Cart button when already on /app/cart', () => {
        (usePathname as any).mockReturnValue('/app/cart');
        (useCart as any).mockReturnValue({ cartCount: 2 });

        render(<Header />);

        expect(screen.getByText('Continue Shopping')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /^Cart/i })).not.toBeInTheDocument();
    });
});
