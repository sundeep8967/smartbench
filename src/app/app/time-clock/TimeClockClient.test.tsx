import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import TimeClockClient from './TimeClockClient';
import { timeClockAction } from './actions';
import { useToast } from '@/components/ui/use-toast';

// Mock React's useOptimistic to behave synchronously for standard testing
vi.mock('react', async () => {
    const actual = await vi.importActual('react') as any;
    return {
        ...actual,
        useOptimistic: (initialState: any, updateFn: any) => {
            const [state, setState] = actual.useState(initialState);
            const dispatch = (action: any) => {
                const newState = updateFn(state, action);
                setState(newState);
            };
            return [state, dispatch];
        },
    };
});

vi.mock('./actions', () => ({
    timeClockAction: vi.fn(),
    editTimeEntryFieldAction: vi.fn(),
    submitManualTimesheetForBookingAction: vi.fn(),
}));

vi.mock('@/components/ui/use-toast', () => ({
    useToast: vi.fn(),
}));

vi.mock('@/lib/offline-sync', () => ({
    getPendingActions: vi.fn().mockResolvedValue([]),
    addPendingAction: vi.fn().mockResolvedValue('action-id'),
    removePendingAction: vi.fn().mockResolvedValue(undefined),
    isOnline: vi.fn().mockReturnValue(true),
}));

// Minimal mock booking for tests
const mockBooking = {
    id: 'booking-1',
    start_date: new Date().toISOString().split('T')[0],
    lender_company_name: 'Acme Corp',
    project: { id: 'proj-1', name: 'Downtown Highrise', address: '123 Main St' },
    access_window: null, // no enforced time window in tests
};

const mockActiveShift = {
    id: 'shift-1',
    clock_in: new Date().toISOString(),
    clock_out: null,
    break_start: null,
    break_end: null,
    total_break_minutes: 0,
    status: 'Active',
    project: { name: 'Downtown Highrise' },
    travel_start: null,
    travel_duration_minutes: 0,
};

describe('TimeClockClient', () => {
    const mockToast = vi.fn();

    beforeEach(() => {
        vi.clearAllMocks();
        (useToast as any).mockReturnValue({ toast: mockToast });
    });

    it('should render No Active Shift state when no booking', () => {
        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={null}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );
        expect(screen.getByText('No Active Shift Today')).toBeInTheDocument();
    });

    it('should render Ready to Start when booking exists but not clocked in', () => {
        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={mockBooking}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );
        expect(screen.getByText('Ready to Start?')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /take photo & clock in/i })).toBeInTheDocument();
    });

    it('should render Active Shift state if initialized with one', () => {
        render(
            <TimeClockClient
                initialActiveShift={mockActiveShift as any}
                recentShifts={[]}
                activeBooking={mockBooking}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );
        expect(screen.getByText('Clocked In')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /start break/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /clock out/i })).toBeInTheDocument();
    });

    it('should show the booking project name when clocked in', () => {
        render(
            <TimeClockClient
                initialActiveShift={mockActiveShift as any}
                recentShifts={[]}
                activeBooking={mockBooking}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );
        expect(screen.getAllByText('Downtown Highrise')[0]).toBeInTheDocument();
    });
});
