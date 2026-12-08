import { render, screen, fireEvent, waitFor } from '@testing-library/react';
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
    reportSickAction: vi.fn(),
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

vi.mock('@/lib/utils/geofence', () => ({
    captureFreshGps: vi.fn().mockResolvedValue({
        status: 'unavailable',
        capturedAt: new Date().toISOString(),
    }),
    evaluateGeofence: vi.fn().mockReturnValue({
        verdict: 'inside',
        distanceFeet: 15,
        accuracyFeet: 33,
        radiusFeet: 500,
        effectiveDistanceFeet: 0,
        reading: { status: 'unavailable', capturedAt: new Date().toISOString() },
    }),
}));

vi.mock('@/lib/offline/time-clock-db', () => ({
    cacheTimeClockContext: vi.fn().mockResolvedValue(undefined),
    getCachedTimeClockContext: vi.fn().mockResolvedValue(null),
    savePendingPunchEvent: vi.fn().mockResolvedValue(undefined),
    listPendingPunchEvents: vi.fn().mockResolvedValue([]),
    removePendingPunchEvent: vi.fn().mockResolvedValue(undefined),
    compressImageToBlob: vi.fn().mockResolvedValue(new Blob(['test'], { type: 'image/jpeg' })),
}));

vi.mock('@/lib/supabase/client', () => ({
    createClient: vi.fn(() => ({
        storage: {
            from: vi.fn(() => ({
                upload: vi.fn().mockResolvedValue({ data: { path: 'clock_out_test.jpg' }, error: null }),
                getPublicUrl: vi.fn(() => ({ data: { publicUrl: 'https://example.com/clock_out_test.jpg' } })),
            })),
        },
    })),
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

    it('should render No Scheduled Shifts state when no booking (State A)', () => {
        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={null}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );
        expect(screen.getByText('No Scheduled Shifts')).toBeInTheDocument();
        expect(screen.getByText('The Time Clock will appear prior to a scheduled shift.')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /message thread/i })).not.toBeInTheDocument();
    });

    it('should NOT render Message Thread button in header when in State A (no booking)', () => {
        // Create mock portal element
        const portalDiv = document.createElement('div');
        portalDiv.id = 'header-actions-portal';
        document.body.appendChild(portalDiv);

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={null}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );

        expect(screen.queryByRole('button', { name: /message thread/i })).not.toBeInTheDocument();
        document.body.removeChild(portalDiv);
    });

    it('should render Message Thread button in header when booking exists (not State A)', () => {
        const portalDiv = document.createElement('div');
        portalDiv.id = 'header-actions-portal';
        document.body.appendChild(portalDiv);

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={mockBooking}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );

        expect(screen.getByRole('button', { name: /message thread/i })).toBeInTheDocument();
        document.body.removeChild(portalDiv);
    });

    it('should NOT show Timesheet in State B when shift is > 1 hour away', () => {
        // Mock shift starting 3 hours from current time
        const now = new Date();
        const futureStart = new Date(now.getTime() + 3 * 60 * 60 * 1000);
        const futureEnd = new Date(now.getTime() + 11 * 60 * 60 * 1000);
        const openDate = new Date(futureStart.getTime() - 60 * 60 * 1000); // 2 hours in the future
        const closeDate = new Date(futureEnd.getTime() + 4 * 60 * 60 * 1000);

        const bookingStateB = {
            ...mockBooking,
            shift_start_time: `${String(futureStart.getHours()).padStart(2, '0')}:${String(futureStart.getMinutes()).padStart(2, '0')}`,
            shift_end_time: `${String(futureEnd.getHours()).padStart(2, '0')}:${String(futureEnd.getMinutes()).padStart(2, '0')}`,
            access_window: {
                open: openDate.toISOString(),
                close: closeDate.toISOString()
            }
        };

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={bookingStateB}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );

        // Timesheet panel should NOT be visible
        expect(screen.queryByText(/today's timesheet/i)).not.toBeInTheDocument();
        // Clock-in button and Ready to Start should NOT be visible in State B
        expect(screen.queryByRole('button', { name: /take photo & clock in/i })).not.toBeInTheDocument();
        expect(screen.queryByText('Ready to Start?')).not.toBeInTheDocument();

        // State B cards SHOULD be visible
        expect(screen.getByText(/current time/i)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /report as sick/i })).toBeInTheDocument();
        expect(screen.getByText(/next scheduled shift/i)).toBeInTheDocument();
    });

    it('should render Ready to Start when booking exists but not clocked in within 1 hour', () => {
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
        expect(screen.getByRole('button', { name: /take photo & clock in/i })).not.toBeDisabled();
    });

    it('should show State C (I\'m Here + Today\'s Shift) when shift starts in 10 minutes (arrival window)', () => {
        // Shift starts 10 minutes in future (e.g. 11:00 PM when now is 10:50 PM)
        const now = new Date();
        const tenMinFuture = new Date(now.getTime() + 10 * 60 * 1000);
        const shiftStartStr = `${String(tenMinFuture.getHours()).padStart(2, '0')}:${String(tenMinFuture.getMinutes()).padStart(2, '0')}`;
        // Suppose server sent a skewed UTC ISO string that is in the future
        const skewedServerUtcOpen = new Date(now.getTime() + 2 * 60 * 60 * 1000).toISOString();

        const bookingWithinWindow = {
            ...mockBooking,
            shift_start_time: shiftStartStr,
            shift_end_time: '23:59:00',
            supervisor_on_site: false,
            access_window: {
                open: skewedServerUtcOpen,
                close: new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString()
            }
        };

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={bookingWithinWindow}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );

        // State C elements: "I'm Here" button, "Today's Shift" card, and supervisor status badge
        expect(screen.getByRole('button', { name: /i'm here/i })).toBeInTheDocument();
        expect(screen.getByText(/today's shift/i)).toBeInTheDocument();
        expect(screen.getByText(/supervisor off site/i)).toBeInTheDocument();
    });

    it('should UNLOCK clock-in when shift has already started (e.g. 2 minutes past scheduled start)', () => {
        // Shift started 2 minutes ago (e.g. 10:50 PM when now is 10:52 PM)
        const now = new Date();
        const twoMinAgo = new Date(now.getTime() - 2 * 60 * 1000);
        const shiftStartStr = `${String(twoMinAgo.getHours()).padStart(2, '0')}:${String(twoMinAgo.getMinutes()).padStart(2, '0')}`;
        const skewedServerUtcOpen = new Date(now.getTime() + 2 * 60 * 60 * 1000).toISOString();

        const bookingStarted = {
            ...mockBooking,
            shift_start_time: shiftStartStr,
            shift_end_time: '23:59:00',
            access_window: {
                open: skewedServerUtcOpen,
                close: new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString()
            }
        };

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={bookingStarted}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );

        // Clock-in button should be enabled
        expect(screen.getByRole('button', { name: /take photo & clock in/i })).not.toBeDisabled();
        expect(screen.queryByText(/the time clock will unlock 1 hour prior/i)).not.toBeInTheDocument();
    });

    it('should render Active Shift state if initialized with one', () => {
        render(
            <TimeClockClient
                initialActiveShift={mockActiveShift as any}
                recentShifts={[]}
                activeBooking={mockBooking}
                todayTimeEntry={null}
                breakPolicy={null}
                scheduledShiftHours={0}
            />
        );
        expect(screen.getByText('Clocked In')).toBeInTheDocument();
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

    it('should render Overtime Request Banner when there is a pending OT request', () => {
        const mockPendingOt = {
            id: 'ot_1',
            booking_id: 'booking-1',
            worker_id: 'worker-1',
            requested_hours: 2,
            overtime_rate: 60,
            worker_payout_amount_cents: 12000,
            status: 'Pending_Worker_Approval',
            shift_date: new Date().toISOString().split('T')[0],
            requester: { full_name: 'John Supervisor' },
        };

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={mockBooking}
                todayTimeEntry={null}
                breakPolicy={null}
                todayOvertimeRequests={[mockPendingOt as any]}
            />
        );

        expect(screen.getByText('Overtime Request')).toBeInTheDocument();
        expect(screen.getByText(/John Supervisor requested/i)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /accept overtime/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /decline/i })).toBeInTheDocument();
    });

    it('should show Shift Completed for Today when worker clocked out and no approved overtime', () => {
        const completedShift = {
            id: 'entry-1',
            clock_in: new Date(Date.now() - 9 * 3600000).toISOString(),
            clock_out: new Date().toISOString(),
            status: 'Pending_Verification',
        };

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={mockBooking}
                todayTimeEntry={completedShift as any}
                breakPolicy={null}
                todayOvertimeRequests={[]}
                totalHoursWorkedToday={8}
                scheduledShiftHours={8}
            />
        );

        expect(screen.getByText(/Shift Completed/i)).toBeInTheDocument();
        expect(screen.getByText(/You have clocked out of your shift for today/i)).toBeInTheDocument();
        expect(screen.getByText(/Total Billable Hours/i)).toBeInTheDocument();
        expect(screen.getByText(/Total Non-Billable Hours/i)).toBeInTheDocument();
    });

    it('should prevent starting another shift after clock out even if shift was less than 8 hours', () => {
        const partialShift = {
            id: 'entry-partial-1',
            clock_in: new Date(Date.now() - 4 * 3600000).toISOString(),
            clock_out: new Date().toISOString(),
            status: 'Pending_Verification',
        };

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={mockBooking}
                todayTimeEntry={partialShift as any}
                breakPolicy={null}
                todayOvertimeRequests={[]}
                totalHoursWorkedToday={4}
                scheduledShiftHours={8}
            />
        );

        expect(screen.getByText(/Shift Completed/i)).toBeInTheDocument();
        expect(screen.queryByText('Resume Your Shift')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /take photo & clock in/i })).not.toBeInTheDocument();
    });

    it('should enable Overtime Clock In when an overtime request has been approved', () => {
        const completedShift = {
            id: 'entry-1',
            clock_in: new Date(Date.now() - 9 * 3600000).toISOString(),
            clock_out: new Date().toISOString(),
            status: 'Pending_Verification',
        };

        const approvedOt = {
            id: 'ot_approved_1',
            booking_id: 'booking-1',
            worker_id: 'worker-1',
            requested_hours: 2,
            status: 'Approved',
            shift_date: new Date().toISOString().split('T')[0],
        };

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={mockBooking}
                todayTimeEntry={completedShift as any}
                breakPolicy={null}
                todayOvertimeRequests={[approvedOt as any]}
                totalHoursWorkedToday={8}
                scheduledShiftHours={8}
            />
        );

        expect(screen.getByText(/Overtime Shift Authorized/i)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /take photo & clock in \(overtime\)/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /take photo & clock in \(overtime\)/i })).not.toBeDisabled();
    });

    it('should show hours worked and populated timesheet with Pending Verification for completed shift', () => {
        const completedShift = {
            id: 'entry-early-1',
            clock_in: new Date(Date.now() - 3600000).toISOString(),
            clock_out: new Date().toISOString(),
            break_start: null,
            break_end: null,
            total_break_minutes: 0,
            status: 'Pending_Verification',
            notes: null,
        };

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[completedShift as any]}
                activeBooking={mockBooking}
                todayTimeEntry={completedShift as any}
                breakPolicy={null}
                todayOvertimeRequests={[]}
                totalHoursWorkedToday={1}
                scheduledShiftHours={4}
            />
        );

        expect(screen.getByText(/Shift Completed/i)).toBeInTheDocument();
        expect(screen.getByText('1.0')).toBeInTheDocument();
        // Today's timesheet should show "Pending Review", NOT "Not Started"
        expect(screen.queryByText(/Not Started/i)).not.toBeInTheDocument();
        expect(screen.getByText(/Pending Review/i)).toBeInTheDocument();
    });

    it('should floor/ceil short shifts (>0 ms) to at least 0.1h rather than 0.0h', () => {
        const shortShift = {
            id: 'entry-short-1',
            clock_in: new Date(Date.now() - 45000).toISOString(), // 45 seconds ago
            clock_out: new Date().toISOString(),
            break_start: null,
            break_end: null,
            total_break_minutes: 0,
            status: 'Pending_Verification',
            notes: null,
        };

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[shortShift as any]}
                activeBooking={mockBooking}
                todayTimeEntry={shortShift as any}
                breakPolicy={null}
                todayOvertimeRequests={[]}
                totalHoursWorkedToday={0}
                scheduledShiftHours={4}
            />
        );

        expect(screen.getByText(/Shift Completed/i)).toBeInTheDocument();
        expect(screen.getByText('0.1')).toBeInTheDocument();
        expect(screen.queryByText(/Not Started/i)).not.toBeInTheDocument();
        expect(screen.getByText(/Pending Review/i)).toBeInTheDocument();
    });

    it('should LOCK clock-in and show expired shift notice when scheduled shift has ended', () => {
        // Shift scheduled for earlier today: e.g. ended 2 hours ago
        const now = new Date();
        const pastStart = new Date(now.getTime() - 4 * 60 * 60 * 1000);
        const pastEnd = new Date(now.getTime() - 2 * 60 * 60 * 1000);
        const pad = (n: number) => String(n).padStart(2, '0');

        const expiredBooking = {
            ...mockBooking,
            shift_start_time: `${pad(pastStart.getHours())}:${pad(pastStart.getMinutes())}:00`,
            shift_end_time: `${pad(pastEnd.getHours())}:${pad(pastEnd.getMinutes())}:00`,
        };

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={expiredBooking}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );

        // Clock-in button should be disabled
        const clockInBtn = screen.getByRole('button', { name: /take photo & clock in/i });
        expect(clockInBtn).toBeDisabled();

        // Expired notice should be visible
        expect(screen.getByText(/Shift Ended at/i)).toBeInTheDocument();
        expect(screen.getByText(/This shift has ended. Clock-in is closed for unstarted past shifts/i)).toBeInTheDocument();

        // Report As Sick button should NOT be shown for an already ended shift
        expect(screen.queryByRole('button', { name: /report as sick/i })).not.toBeInTheDocument();
    });

    it('should open Report Absence dialog when Report As Sick button is clicked', () => {
        // Shift active today, not expired
        const now = new Date();
        const start = new Date(now.getTime() - 30 * 60 * 1000);
        const end = new Date(now.getTime() + 4 * 60 * 60 * 1000);
        const pad = (n: number) => String(n).padStart(2, '0');

        const activeTodayBooking = {
            ...mockBooking,
            shift_start_time: `${pad(start.getHours())}:${pad(start.getMinutes())}:00`,
            shift_end_time: `${pad(end.getHours())}:${pad(end.getMinutes())}:00`,
        };

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={activeTodayBooking}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );

        const sickBtn = screen.getByRole('button', { name: /report as sick/i });
        expect(sickBtn).toBeInTheDocument();
        fireEvent.click(sickBtn);

        // The modal dialog should open
        expect(screen.getByText(/Report Absence \/ Illness/i)).toBeInTheDocument();
        expect(screen.getByText(/Reporting sick logs your absence for today's shift/i)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Confirm & Report Sick/i })).toBeInTheDocument();
    });

    it('should show Supervisor On Site badge in State C when supervisor is active on site', () => {
        const now = new Date();
        const thirtyMinFuture = new Date(now.getTime() + 30 * 60 * 1000);
        const pad = (n: number) => String(n).padStart(2, '0');
        const startStr = `${pad(thirtyMinFuture.getHours())}:${pad(thirtyMinFuture.getMinutes())}:00`;

        const bookingSupervisorOnSite = {
            ...mockBooking,
            shift_start_time: startStr,
            shift_end_time: '23:59:00',
            supervisor_on_site: true,
        };

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={bookingSupervisorOnSite}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );

        expect(screen.getByText(/today's shift/i)).toBeInTheDocument();
        expect(screen.getByText(/supervisor on site/i)).toBeInTheDocument();
    });

    it('should display Checked In On Site status banner when worker already checked in with I\'m Here', () => {
        const now = new Date();
        const thirtyMinFuture = new Date(now.getTime() + 30 * 60 * 1000);
        const pad = (n: number) => String(n).padStart(2, '0');
        const startStr = `${pad(thirtyMinFuture.getHours())}:${pad(thirtyMinFuture.getMinutes())}:00`;

        const bookingAlreadyCheckedIn = {
            ...mockBooking,
            shift_start_time: startStr,
            shift_end_time: '23:59:00',
            supervisor_on_site: true,
            worker_checked_in: true,
            worker_checked_in_at: new Date().toISOString(),
        };

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={bookingAlreadyCheckedIn}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );

        // Worker should not see the "I'm Here" button again
        expect(screen.queryByRole('button', { name: /i'm here/i })).not.toBeInTheDocument();
        // Checked in on site banner should be displayed
        expect(screen.getByText(/checked in on site/i)).toBeInTheDocument();
        expect(screen.getByText(/you will be clocked in at shift start/i)).toBeInTheDocument();
    });

    it('should display Start Shift Early button and mutual approval banner when supervisor requested early start', () => {
        const now = new Date();
        const thirtyMinFuture = new Date(now.getTime() + 30 * 60 * 1000);
        const pad = (n: number) => String(n).padStart(2, '0');
        const startStr = `${pad(thirtyMinFuture.getHours())}:${pad(thirtyMinFuture.getMinutes())}:00`;

        const bookingEarlyStart = {
            ...mockBooking,
            shift_start_time: startStr,
            shift_end_time: '23:59:00',
            supervisor_on_site: true,
            worker_checked_in: true,
            worker_checked_in_at: new Date().toISOString(),
            early_start_requested: true,
            early_start_requested_by: "Paul Hello",
        };

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={bookingEarlyStart}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );

        expect(screen.getByText(/early shift start requested/i)).toBeInTheDocument();
        expect(screen.getByText(/Paul Hello/i)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /start shift early/i })).toBeInTheDocument();
    });

    it('should render STATE D (WORKER - ACTIVE SHIFT): Wall clock, timer with "Hours This Shift", Take Break, Start Travel, End Shift Early, and Today\'s Shift card', () => {
        const activeShift: any = {
            id: 'shift-d',
            clock_in: new Date(Date.now() - 90 * 1000).toISOString(), // 1 min 30 sec ago
            clock_out: null,
            break_start: null,
            break_end: null,
            total_break_minutes: 0,
            travel_start: null,
            travel_duration_minutes: 0,
            status: 'Active',
            project: { id: 'p1', name: 'Wegier Kitchen' },
        };

        render(
            <TimeClockClient
                initialActiveShift={activeShift}
                recentShifts={[]}
                activeBooking={mockBooking}
                todayTimeEntry={activeShift}
                breakPolicy={{
                    break_required_after_hours: 4,
                    break_duration_minutes: 15,
                    break_is_paid: true,
                    lunch_required_after_hours: 6,
                    lunch_duration_minutes: 30,
                    lunch_is_paid: false,
                }}
            />
        );

        // Header Project Name & Status Badge
        expect(screen.getAllByText(/wegier kitchen/i)[0]).toBeInTheDocument();
        expect(screen.getByText(/clocked in/i)).toBeInTheDocument();

        // Wall clock & Timer
        expect(screen.getByText(/current time/i)).toBeInTheDocument();
        expect(screen.getByText(/hours this shift/i)).toBeInTheDocument();

        // 3 Action Buttons
        expect(screen.getByRole('button', { name: /take break/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /start travel/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /end shift early/i })).toBeInTheDocument();

        // Timesheet on right and Today's Shift below
        expect(screen.getByText(/today's timesheet/i)).toBeInTheDocument();
        expect(screen.queryByText(/shift in progress/i)).not.toBeInTheDocument();
        expect(screen.getByText(/today's shift/i)).toBeInTheDocument();
        const elapsedMain = screen.getByText('00:01');
        expect(elapsedMain.nextElementSibling?.textContent).toMatch(/^:\d{2}$/);
        expect(elapsedMain.nextElementSibling).toHaveClass('text-2xl');
    });

    it('should render STATE E (WORKER - ACTIVE SHIFT - DURING BREAK): Timer with "Current Break", End Break button, On Break badge, and formatted Break Start in timesheet', () => {
        const breakStartTime = new Date(Date.now() - 45 * 1000).toISOString();
        const activeShiftOnBreak: any = {
            id: 'shift-e',
            clock_in: new Date(Date.now() - 3600 * 1000).toISOString(),
            clock_out: null,
            break_start: breakStartTime,
            break_end: null,
            total_break_minutes: 0,
            travel_start: null,
            travel_duration_minutes: 0,
            status: 'Active',
            project: { id: 'p1', name: 'Wegier Kitchen' },
        };

        render(
            <TimeClockClient
                initialActiveShift={activeShiftOnBreak}
                recentShifts={[]}
                activeBooking={mockBooking}
                todayTimeEntry={activeShiftOnBreak}
                breakPolicy={{
                    break_required_after_hours: 4,
                    break_duration_minutes: 15,
                    break_is_paid: true,
                    lunch_required_after_hours: 6,
                    lunch_duration_minutes: 30,
                    lunch_is_paid: false,
                }}
            />
        );

        // Status Badge & Timer
        expect(screen.getByText('On Break - 15m')).toBeInTheDocument();
        expect(screen.getByText(/current break/i)).toBeInTheDocument();
        const breakMain = screen.getByText('00:00');
        expect(breakMain.nextElementSibling?.textContent).toMatch(/^:\d{2}$/);
        expect(breakMain.nextElementSibling).toHaveClass('text-2xl');

        // Solid End Break button
        expect(screen.getByRole('button', { name: /end break/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /start travel/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /end shift early/i })).toBeInTheDocument();

        // Timesheet Break Start is populated without Shift In Progress badge
        expect(screen.queryByText(/shift in progress/i)).not.toBeInTheDocument();
        expect(screen.getAllByText(/break start/i)[0]).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /take break/i })).not.toBeInTheDocument();
    });

    it('should show scheduled Lunch duration ("On Break - 30m") when first break is completed and worker is on second break', () => {
        const breakStartTime = new Date(Date.now() - 20 * 1000).toISOString();
        const activeShiftOnLunch: any = {
            id: 'shift-lunch',
            clock_in: new Date(Date.now() - 4 * 3600 * 1000).toISOString(),
            clock_out: null,
            break_start: breakStartTime,
            break_end: null,
            total_break_minutes: 15,
            travel_start: null,
            travel_duration_minutes: 0,
            status: 'Active',
            notes: '[BREAKS_JSON:[{"start":"2026-11-08T10:00:00.000Z","end":"2026-11-08T10:15:00.000Z","duration_minutes":15}]]',
            project: { id: 'p1', name: 'Wegier Kitchen' },
        };

        render(
            <TimeClockClient
                initialActiveShift={activeShiftOnLunch}
                recentShifts={[]}
                activeBooking={{ ...mockBooking, supervisor_on_site: true } as any}
                todayTimeEntry={activeShiftOnLunch}
                breakPolicy={{
                    break_required_after_hours: 4,
                    break_duration_minutes: 15,
                    break_is_paid: true,
                    lunch_required_after_hours: 6,
                    lunch_duration_minutes: 30,
                    lunch_is_paid: false,
                }}
            />
        );

        expect(screen.getByText('On Break - 30m')).toBeInTheDocument();
        expect(screen.getByText('Supervisor On Site')).toBeInTheDocument();
    });

    it('should render STATE F (WORKER - ACTIVE SHIFT - WITH CLOCK OUT button): Solid red Clock Out button when required breaks completed', () => {
        const completedBreaksNotes = '[BREAKS_JSON:[{"start":"2026-11-08T10:00:00.000Z","end":"2026-11-08T10:15:00.000Z","duration_minutes":15}]]';
        const activeShiftReadyToClockOut: any = {
            id: 'shift-f',
            clock_in: new Date(Date.now() - 4 * 3600 * 1000).toISOString(),
            clock_out: null,
            break_start: null,
            break_end: '2026-11-08T10:15:00.000Z',
            total_break_minutes: 15,
            travel_start: null,
            travel_duration_minutes: 0,
            status: 'Active',
            notes: completedBreaksNotes,
            project: { id: 'p1', name: 'Wegier Kitchen' },
        };

        render(
            <TimeClockClient
                initialActiveShift={activeShiftReadyToClockOut}
                recentShifts={[]}
                activeBooking={{
                    ...mockBooking,
                    shift_start_time: '07:00:00',
                    shift_end_time: '11:00:00', // 4h shift -> requires only break1 (4h policy)
                }}
                todayTimeEntry={activeShiftReadyToClockOut}
                breakPolicy={{
                    break_required_after_hours: 4,
                    break_duration_minutes: 15,
                    break_is_paid: true,
                    lunch_required_after_hours: 6,
                    lunch_duration_minutes: 30,
                    lunch_is_paid: false,
                }}
            />
        );

        // Solid red Clock Out button
        expect(screen.getByRole('button', { name: /clock out/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /start travel/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /end shift early/i })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /take break/i })).not.toBeInTheDocument();
    });

    it('should render STATE G (WORKER - REVIEW TIME SHEET): read-only initially with Scheduled/Actual Hours cards, Edit toggle, and photo capture on Confirm & Clock Out', async () => {
        const completedBreaksNotes = '[BREAKS_JSON:[{"start":"2026-11-08T10:00:00.000Z","end":"2026-11-08T10:15:00.000Z","duration_minutes":15}]]';
        const activeShiftReadyToClockOut: any = {
            id: 'shift-g',
            clock_in: new Date(Date.now() - 4 * 3600 * 1000).toISOString(),
            clock_out: null,
            break_start: null,
            break_end: '2026-11-08T10:15:00.000Z',
            total_break_minutes: 15,
            travel_start: null,
            travel_duration_minutes: 0,
            status: 'Active',
            notes: completedBreaksNotes,
            project: { id: 'p1', name: 'Wegier Kitchen' },
        };

        render(
            <TimeClockClient
                initialActiveShift={activeShiftReadyToClockOut}
                recentShifts={[]}
                activeBooking={{
                    ...mockBooking,
                    shift_start_time: '07:00:00',
                    shift_end_time: '11:00:00',
                }}
                todayTimeEntry={activeShiftReadyToClockOut}
                breakPolicy={{
                    break_required_after_hours: 4,
                    break_duration_minutes: 15,
                    break_is_paid: false,
                    lunch_required_after_hours: 6,
                    lunch_duration_minutes: 30,
                    lunch_is_paid: false,
                }}
            />
        );

        const clockOutBtn = screen.getByRole('button', { name: /clock out/i });
        fireEvent.click(clockOutBtn);

        // Modal title & summary cards
        expect(screen.getByText(/Review Timesheet & Clock Out/i)).toBeInTheDocument();
        expect(screen.getByText('Scheduled Hours')).toBeInTheDocument();
        expect(screen.getByText('Actual Hours')).toBeInTheDocument();
        expect(screen.getAllByText('Billable Hours:')).toHaveLength(2);
        expect(screen.getAllByText('Non-Billable Hours:')).toHaveLength(2);

        // Fields initially disabled (not editable)
        const clockInInput = screen.getByLabelText('Clock In') as HTMLInputElement;
        const breakStartInput = screen.getByLabelText('Break Start') as HTMLInputElement;
        const breakEndInput = screen.getByLabelText('Break End') as HTMLInputElement;
        const clockOutInput = screen.getByLabelText('Clock Out') as HTMLInputElement;

        expect(clockInInput).toBeDisabled();
        expect(breakStartInput).toBeDisabled();
        expect(breakEndInput).toBeDisabled();
        expect(clockOutInput).toBeDisabled();

        // Clicking Edit unlocks fields, edits break end (10:00 -> 10:20 local time), then clicks Done
        fireEvent.click(screen.getByRole('button', { name: /^Edit$/i }));
        expect(clockInInput).not.toBeDisabled();
        expect(breakStartInput).not.toBeDisabled();
        expect(breakEndInput).not.toBeDisabled();
        expect(clockOutInput).not.toBeDisabled();

        fireEvent.change(breakStartInput, { target: { value: '10:00' } });
        fireEvent.change(breakEndInput, { target: { value: '10:20' } });
        fireEvent.click(screen.getByRole('button', { name: /^Done$/i }));
        expect(breakEndInput).toBeDisabled();

        // Confirm & Clock Out triggers modal photo input and preserves edited break minutes even after Done
        const confirmBtn = screen.getByRole('button', { name: /confirm & clock out/i });
        const fileInput = screen.getByTestId('clock-out-photo-input') as HTMLInputElement;
        const clickSpy = vi.spyOn(fileInput, 'click').mockImplementation(() => {});

        fireEvent.click(confirmBtn);
        await waitFor(() => {
            expect(clickSpy).toHaveBeenCalledTimes(1);
        });

        const file = new File(['photo'], 'clockout.jpg', { type: 'image/jpeg' });
        fireEvent.change(fileInput, { target: { files: [file] } });

        await vi.waitFor(() => {
            expect(timeClockAction).toHaveBeenCalledWith(
                'clock_out',
                'proj-1',
                'shift-g',
                null,
                'https://example.com/clock_out_test.jpg',
                expect.objectContaining({
                    total_break_minutes: 20,
                    notes: expect.stringContaining('"duration_minutes":20'),
                })
            );
        });
    });

    it('anchors both clock_out and system_clock_out to when Clock Out button was clicked even if confirmed in the next minute', async () => {
        const clickInstant = new Date('2026-12-04T19:21:50.000Z');
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(clickInstant);

        try {
            const activeShiftReadyToClockOut = {
                id: 'shift-clk-time',
                project_id: 'proj-1',
                clock_in: '2026-12-04T15:21:00.000Z',
                clock_out: null,
                break_start: null,
                break_end: null,
                travel_start: null,
                travel_duration_minutes: 0,
                status: 'Active',
                project: { name: 'Downtown Office Renovation' },
                total_break_minutes: 0,
            };

            render(
                <TimeClockClient
                    initialActiveShift={activeShiftReadyToClockOut}
                    recentShifts={[]}
                    activeBooking={{
                        ...mockBooking,
                        shift_start_time: '09:21:00',
                        shift_end_time: '13:21:00',
                    }}
                    todayTimeEntry={activeShiftReadyToClockOut}
                    breakPolicy={null}
                />
            );

            // Worker clicks Clock Out at 19:21:50Z
            fireEvent.click(screen.getByRole('button', { name: /^clock out$/i }));
            expect(screen.getByText(/Review Timesheet & Clock Out/i)).toBeInTheDocument();

            // Simulate reviewing modal until next minute (19:22:15Z)
            vi.setSystemTime(new Date('2026-12-04T19:22:15.000Z'));

            const confirmBtn = screen.getByRole('button', { name: /confirm & clock out/i });
            const fileInput = screen.getByTestId('clock-out-photo-input') as HTMLInputElement;
            vi.spyOn(fileInput, 'click').mockImplementation(() => {});

            fireEvent.click(confirmBtn);
            const file = new File(['photo'], 'clockout2.jpg', { type: 'image/jpeg' });
            fireEvent.change(fileInput, { target: { files: [file] } });

            await vi.waitFor(() => {
                expect(timeClockAction).toHaveBeenCalledWith(
                    'clock_out',
                    'proj-1',
                    'shift-clk-time',
                    null,
                    'https://example.com/clock_out_test.jpg',
                    expect.objectContaining({
                        clock_out: clickInstant.toISOString(),
                        system_clock_out: clickInstant.toISOString(),
                    })
                );
            });
        } finally {
            vi.useRealTimers();
        }
    });

    it('should render STATE H (SHIFT COMPLETED): metric boxes, Completed Shift card, and locked timesheet without edit icons or orange banner', () => {
        const now = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
        const clockInIso = new Date(now.getTime() - 9.5 * 3600 * 1000).toISOString();
        const clockOutIso = new Date(now.getTime() - 1 * 3600 * 1000).toISOString();
        const breakStartIso = new Date(now.getTime() - 5 * 3600 * 1000).toISOString();
        const breakEndIso = new Date(now.getTime() - 4.5 * 3600 * 1000).toISOString();
        const completedBreaksNotes = `[BREAKS_JSON:${JSON.stringify([{ start: breakStartIso, end: breakEndIso, duration_minutes: 30 }])}]`;
        const completedShift: any = {
            id: 'shift-h',
            clock_in: clockInIso,
            clock_out: clockOutIso,
            break_start: null,
            break_end: breakEndIso,
            total_break_minutes: 30,
            worked_hours: 8.0,
            status: 'Verified',
            notes: completedBreaksNotes,
            project: { id: 'p1', name: 'Wegier Kitchen' },
        };

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[completedShift]}
                activeBooking={{
                    ...mockBooking,
                    start_date: todayStr,
                    end_date: todayStr,
                    shift_start_time: '07:00:00',
                    shift_end_time: '15:30:00',
                    access_window: {
                        open: new Date(now.getTime() - 10.5 * 3600 * 1000).toISOString(),
                        close: new Date(now.getTime() + 3 * 3600 * 1000).toISOString(),
                    },
                }}
                todayTimeEntry={completedShift}
                breakPolicy={null}
                totalHoursWorkedToday={8.0}
                scheduledShiftHours={8}
            />
        );

        // Header and Metric Boxes
        expect(screen.getByText('Shift Completed')).toBeInTheDocument();
        expect(screen.getByText('Total Billable Hours')).toBeInTheDocument();
        expect(screen.getByText('Total Non-Billable Hours')).toBeInTheDocument();
        expect(screen.getByText('8.0')).toBeInTheDocument();
        expect(screen.getByText('0.5')).toBeInTheDocument();

        // Explanatory guidance text
        expect(screen.getByText(/You have clocked out of your shift for today/i)).toBeInTheDocument();

        // Completed Shift card beneath clock card
        expect(screen.getByText('Completed Shift')).toBeInTheDocument();

        // Today's Timesheet is locked with Verified badge, without the extra green alert box
        expect(screen.getByText(/today's timesheet/i)).toBeInTheDocument();
        expect(screen.getByText(/Verified/i)).toBeInTheDocument();
        expect(screen.queryByText(/Verified by supervisor — no further edits allowed/i)).not.toBeInTheDocument();

        // No orange review banner or break footer
        expect(screen.queryByText(/awaiting supervisor review/i)).not.toBeInTheDocument();
        expect(screen.queryByText(/total break time recorded/i)).not.toBeInTheDocument();
    });

    it('should expire Shift Completed state > 4 hours after shift end and revert to State A (No Scheduled Shifts) when no future days remain', () => {
        const now = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        const yesterday = new Date(now.getTime() - 24 * 3600 * 1000);
        const yesterdayStr = `${yesterday.getFullYear()}-${pad(yesterday.getMonth() + 1)}-${pad(yesterday.getDate())}`;
        const clockInIso = new Date(now.getTime() - 23 * 3600 * 1000).toISOString();
        const clockOutIso = new Date(now.getTime() - 19 * 3600 * 1000).toISOString();
        const completedOldShift: any = {
            id: 'shift-h-expired',
            booking_id: 'booking-1',
            clock_in: clockInIso,
            clock_out: clockOutIso,
            total_break_minutes: 15,
            status: 'Verified',
            project: { id: 'p1', name: 'House Remodel' },
        };

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[completedOldShift]}
                activeBooking={{
                    ...mockBooking,
                    start_date: yesterdayStr,
                    end_date: yesterdayStr,
                    shift_start_time: '12:15:00',
                    shift_end_time: '16:15:00',
                }}
                todayTimeEntry={completedOldShift}
                breakPolicy={null}
                totalHoursWorkedToday={3.8}
                scheduledShiftHours={4}
            />
        );

        expect(screen.getByText('No Scheduled Shifts')).toBeInTheDocument();
        expect(screen.queryByText('Shift Completed')).not.toBeInTheDocument();
    });

    it('should expire Day 1 Shift Completed state > 4 hours after shift end and revert to State B on a multi-day booking', () => {
        const now = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
        const tomorrow = new Date(now.getTime() + 24 * 3600 * 1000);
        const tomorrowStr = `${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}`;
        const fiveHoursAgoEnd = new Date(now.getTime() - 5 * 3600 * 1000);
        const nineHoursAgoStart = new Date(now.getTime() - 9 * 3600 * 1000);
        // Only run day-2 multi-day State B assertion cleanly when fiveHoursAgoEnd is on the same calendar date or yesterday
        const clockOutIso = fiveHoursAgoEnd.toISOString();
        const clockInIso = nineHoursAgoStart.toISOString();

        const completedDay1: any = {
            id: 'shift-day1-expired',
            booking_id: 'booking-1',
            clock_in: clockInIso,
            clock_out: clockOutIso,
            total_break_minutes: 0,
            status: 'Verified',
            project: { id: 'p1', name: 'House Remodel' },
        };

        const endStr = `${pad(fiveHoursAgoEnd.getHours())}:${pad(fiveHoursAgoEnd.getMinutes())}:00`;
        const startStr = `${pad(nineHoursAgoStart.getHours())}:${pad(nineHoursAgoStart.getMinutes())}:00`;

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[completedDay1]}
                activeBooking={{
                    ...mockBooking,
                    start_date: todayStr,
                    end_date: tomorrowStr,
                    shift_start_time: startStr,
                    shift_end_time: endStr,
                    worker_signed: true,
                }}
                todayTimeEntry={completedDay1}
                breakPolicy={null}
                totalHoursWorkedToday={4}
                scheduledShiftHours={4}
            />
        );

        expect(screen.queryByText('Shift Completed')).not.toBeInTheDocument();
        expect(screen.getByText('Next Scheduled Shift')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /report as sick/i })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /clock in/i })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /i'm here/i })).not.toBeInTheDocument();
    });

    it('should render Shift Cancelled state (no billable hours, no timesheet, Cancelled Shift card) when Reported_Sick within shift + 4h window', () => {
        const now = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
        const sickEntry: any = {
            id: 'shift-sick',
            clock_in: now.toISOString(),
            clock_out: now.toISOString(),
            break_start: null,
            break_end: null,
            total_break_minutes: 0,
            status: 'Reported_Sick',
            notes: `[Reported Sick - ${todayStr}] Flu`,
            project: { id: 'p1', name: 'Wegier Kitchen' },
        };

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[sickEntry]}
                activeBooking={{
                    ...mockBooking,
                    start_date: todayStr,
                    end_date: todayStr,
                    lender_company_name: 'Peter Construction',
                    borrower_company: { id: 'b1', name: 'Hello Construction' },
                    shift_start_time: '00:00:00',
                    shift_end_time: '04:00:00',
                    access_window: {
                        open: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
                        close: new Date(Date.now() + 2 * 3600 * 1000).toISOString(),
                    },
                } as any}
                todayTimeEntry={sickEntry}
                breakPolicy={null}
                totalHoursWorkedToday={0}
                scheduledShiftHours={4}
            />
        );

        expect(screen.getByText('Shift Cancelled')).toBeInTheDocument();
        expect(screen.getByText(/This Shift has been cancelled by:/i)).toBeInTheDocument();
        expect(screen.getByText('Peter Construction')).toBeInTheDocument();
        expect(screen.getByText(/Please contact your Manager for more information\./i)).toBeInTheDocument();
        expect(screen.getByText('Cancelled Shift')).toBeInTheDocument();

        expect(screen.queryByText('Shift Completed')).not.toBeInTheDocument();
        expect(screen.queryByText('Completed Shift')).not.toBeInTheDocument();
        expect(screen.queryByText('Total Billable Hours')).not.toBeInTheDocument();
        expect(screen.queryByText(/today's timesheet/i)).not.toBeInTheDocument();
    });

    it('should hide Cancelled Shift state and show No Scheduled Shifts once > 4 hours after scheduled shift end', () => {
        const now = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
        const sevenHoursAgo = new Date(Date.now() - 7 * 3600 * 1000);
        const sickEntry: any = {
            id: 'shift-sick-expired',
            clock_in: sevenHoursAgo.toISOString(),
            clock_out: sevenHoursAgo.toISOString(),
            break_start: null,
            break_end: null,
            total_break_minutes: 0,
            status: 'Reported_Sick',
            notes: `[Reported Sick - ${todayStr}] Flu`,
            project: { id: 'p1', name: 'Wegier Kitchen' },
        };

        const portalDiv = document.createElement('div');
        portalDiv.id = 'header-actions-portal';
        document.body.appendChild(portalDiv);

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[sickEntry]}
                activeBooking={{
                    ...mockBooking,
                    start_date: todayStr,
                    end_date: todayStr,
                    lender_company_name: 'Peter Construction',
                    borrower_company: { id: 'b1', name: 'Hello Construction' },
                    shift_start_time: '00:00:00',
                    shift_end_time: '04:00:00',
                    // Shift ended 7 hours ago -> 4h post-shift window closed 3 hours ago
                    access_window: {
                        open: new Date(Date.now() - 12 * 3600 * 1000).toISOString(),
                        close: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
                    },
                } as any}
                todayTimeEntry={sickEntry}
                breakPolicy={null}
                totalHoursWorkedToday={0}
                scheduledShiftHours={4}
            />
        );

        expect(screen.getByText('No Scheduled Shifts')).toBeInTheDocument();
        expect(screen.queryByText('Shift Cancelled')).not.toBeInTheDocument();
        expect(screen.queryByText('Cancelled Shift')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /message thread/i })).not.toBeInTheDocument();
        document.body.removeChild(portalDiv);
    });

    it('should show Supervisor Off Site and Supervisor On Site badge after shift start time (Clock In state)', () => {
        const now = new Date();
        const thirtyMinAgo = new Date(now.getTime() - 30 * 60 * 1000);
        const fourHoursLater = new Date(now.getTime() + 4 * 60 * 60 * 1000);
        const pad = (n: number) => String(n).padStart(2, '0');
        const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
        const startStr = `${pad(thirtyMinAgo.getHours())}:${pad(thirtyMinAgo.getMinutes())}:00`;
        const endStr = `${pad(fourHoursLater.getHours())}:${pad(fourHoursLater.getMinutes())}:00`;

        // If 30m ago crossed midnight, clamp to 00:00 today so test stays deterministic at midnight
        const effectiveStartStr = thirtyMinAgo.getDate() === now.getDate() ? startStr : '00:00:00';
        const effectiveEndStr = fourHoursLater.getDate() === now.getDate() ? endStr : '23:59:00';

        const { rerender } = render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={{
                    ...mockBooking,
                    start_date: todayStr,
                    end_date: todayStr,
                    shift_start_time: effectiveStartStr,
                    shift_end_time: effectiveEndStr,
                    supervisor_on_site: false,
                    worker_checked_in: true,
                } as any}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );

        expect(screen.getByRole('button', { name: /take photo & clock in/i })).toBeInTheDocument();
        expect(screen.getByText("Today's Shift")).toBeInTheDocument();
        expect(screen.getByText('Supervisor Off Site')).toBeInTheDocument();
        expect(screen.queryByText(/checked in on site/i)).not.toBeInTheDocument();

        rerender(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={{
                    ...mockBooking,
                    start_date: todayStr,
                    end_date: todayStr,
                    shift_start_time: effectiveStartStr,
                    shift_end_time: effectiveEndStr,
                    supervisor_on_site: true,
                } as any}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );

        expect(screen.getByText('Supervisor On Site')).toBeInTheDocument();
    });

    it('should show Supervisor status badge during Active Shift (Today\'s Shift)', () => {
        const activeShift: any = {
            ...mockActiveShift,
            clock_in: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
        };

        render(
            <TimeClockClient
                initialActiveShift={activeShift}
                recentShifts={[]}
                activeBooking={{
                    ...mockBooking,
                    supervisor_on_site: true,
                } as any}
                todayTimeEntry={activeShift}
                breakPolicy={null}
            />
        );

        expect(screen.getByText(/today's shift/i)).toBeInTheDocument();
        expect(screen.getByText('Supervisor On Site')).toBeInTheDocument();
    });

    it('should auto-clock-in at shift start after "I\'m Here" WITHOUT calling navigator.geolocation a second time', async () => {
        const now = new Date();
        const fiveMinAgo = new Date(now.getTime() - 5 * 60 * 1000);
        const fourHrsLater = new Date(now.getTime() + 4 * 60 * 60 * 1000);
        const pad = (n: number) => String(n).padStart(2, '0');
        const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
        const startStr = `${pad(fiveMinAgo.getHours())}:${pad(fiveMinAgo.getMinutes())}:00`;
        const endStr = `${pad(fourHrsLater.getHours())}:${pad(fourHrsLater.getMinutes())}:00`;

        const getCurrentPositionMock = vi.fn();
        Object.defineProperty(navigator, 'geolocation', {
            value: { getCurrentPosition: getCurrentPositionMock },
            configurable: true,
        });
        (timeClockAction as any).mockResolvedValue({ id: 'shift-auto-1', status: 'Active' });

        const savedGps = { lat: 44.6982, lng: -93.2077, accuracy: 25 };
        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={{
                    ...mockBooking,
                    start_date: todayStr,
                    end_date: todayStr,
                    shift_start_time: startStr,
                    shift_end_time: endStr,
                    worker_checked_in: true,
                    worker_checked_in_at: fiveMinAgo.toISOString(),
                    worker_checked_in_photo_url: 'https://example.com/im_here_photo.jpg',
                    worker_checked_in_gps: savedGps,
                } as any}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );

        await waitFor(() => {
            expect(timeClockAction).toHaveBeenCalledWith(
                'clock_in',
                'proj-1',
                undefined,
                savedGps,
                'https://example.com/im_here_photo.jpg',
                undefined
            );
        });

        // Must NOT prompt or collect GPS a second time when auto-clocking in after "I'm Here"
        expect(getCurrentPositionMock).not.toHaveBeenCalled();
    });

    it('should NOT fire auto-clock-in while clocking out after "I\'m Here" + Early Start', async () => {
        const now = new Date();
        const twoMinAgo = new Date(now.getTime() - 2 * 60 * 1000);
        const fourHrsLater = new Date(now.getTime() + 4 * 60 * 60 * 1000);
        const pad = (n: number) => String(n).padStart(2, '0');
        const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
        const startStr = `${pad(twoMinAgo.getHours())}:${pad(twoMinAgo.getMinutes())}:00`;
        const endStr = `${pad(fourHrsLater.getHours())}:${pad(fourHrsLater.getMinutes())}:00`;

        Object.defineProperty(navigator, 'geolocation', {
            value: {
                getCurrentPosition: vi.fn((cb) =>
                    cb({ coords: { latitude: 44.69, longitude: -93.2, accuracy: 10 } })
                ),
            },
            configurable: true,
        });

        let resolveClockOut: any;
        (timeClockAction as any).mockImplementation((action: string) => {
            if (action === 'clock_out') {
                return new Promise((res) => { resolveClockOut = res; });
            }
            return Promise.resolve(null);
        });

        const activeShiftAfterBreak: any = {
            ...mockActiveShift,
            clock_in: new Date(now.getTime() - 3 * 60 * 60 * 1000).toISOString(),
            break_end: new Date(now.getTime() - 20 * 60 * 1000).toISOString(),
            total_break_minutes: 15,
        };

        render(
            <TimeClockClient
                initialActiveShift={activeShiftAfterBreak}
                recentShifts={[]}
                activeBooking={{
                    ...mockBooking,
                    start_date: todayStr,
                    end_date: todayStr,
                    shift_start_time: startStr,
                    shift_end_time: endStr,
                    worker_checked_in: true,
                    worker_checked_in_at: twoMinAgo.toISOString(),
                } as any}
                todayTimeEntry={activeShiftAfterBreak}
                breakPolicy={null}
            />
        );

        // Open Confirm & Clock Out modal and click Confirm & Clock Out
        fireEvent.click(screen.getByRole('button', { name: /clock out/i }));
        fireEvent.click(await screen.findByRole('button', { name: /confirm & clock out/i }));

        //Simulate photo upload change on clock-out input
        const fileInputs = document.querySelectorAll('input[type="file"]');
        const clockOutInput = fileInputs[fileInputs.length - 1] as HTMLInputElement;
        const fakeFile = new File(['img'], 'clockout.jpg', { type: 'image/jpeg' });
        fireEvent.change(clockOutInput, { target: { files: [fakeFile] } });

        await waitFor(() => {
            expect(timeClockAction).toHaveBeenCalledWith(
                'clock_out',
                expect.anything(),
                'shift-1',
                expect.anything(),
                expect.anything(),
                expect.anything()
            );
        });

        if (resolveClockOut) resolveClockOut(null);

        // Verify clock_in was NEVER triggered during or after clock_out
        const clockInCalls = (timeClockAction as any).mock.calls.filter((c: any[]) => c[0] === 'clock_in');
        expect(clockInCalls).toHaveLength(0);
    });

    it('counts Paid 15m rest break as 4.0 Billable / 0.0 Non-Billable Hours in Review Modal and Shift Completed (4h shift)', () => {
        const now = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
        const clockInIso = new Date(now.getTime() - 4 * 3600 * 1000).toISOString();
        const breakStartIso = new Date(now.getTime() - 25 * 60 * 1000).toISOString();
        const breakEndIso = new Date(now.getTime() - 9 * 60 * 1000).toISOString();
        const clockOutIso = now.toISOString();
        const paidBreaksNotes = `[BREAKS_JSON:${JSON.stringify([{ start: breakStartIso, end: breakEndIso, duration_minutes: 16 }])}]`;

        const completedPaidShift: any = {
            id: 'shift-paid-break',
            clock_in: clockInIso,
            clock_out: clockOutIso,
            break_start: null,
            break_end: breakEndIso,
            total_break_minutes: 16,
            status: 'Pending_Verification',
            notes: paidBreaksNotes,
            project: { id: 'p1', name: 'House Remodel' },
        };

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[completedPaidShift]}
                activeBooking={{
                    ...mockBooking,
                    start_date: todayStr,
                    end_date: todayStr,
                    shift_start_time: '09:21:00',
                    shift_end_time: '13:21:00',
                    access_window: {
                        open: new Date(now.getTime() - 5 * 3600 * 1000).toISOString(),
                        close: new Date(now.getTime() + 3 * 3600 * 1000).toISOString(),
                    },
                }}
                todayTimeEntry={completedPaidShift}
                breakPolicy={{
                    break_required_after_hours: 4,
                    break_duration_minutes: 15,
                    break_is_paid: true,
                    lunch_required_after_hours: 6,
                    lunch_duration_minutes: 30,
                    lunch_is_paid: false,
                }}
                scheduledShiftHours={4}
            />
        );

        expect(screen.getByText('Shift Completed')).toBeInTheDocument();
        expect(screen.getByText('4.0')).toBeInTheDocument();
        expect(screen.getByText('0.0')).toBeInTheDocument();
    });

    it('should NOT auto-clock-in when earlyStartRequested is true or a shift already exists for the booking', async () => {
        const now = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[{ id: 'te-1', booking_id: mockBooking.id, clock_in: now.toISOString(), clock_out: now.toISOString(), status: 'Verified' } as any]}
                activeBooking={{
                    ...mockBooking,
                    start_date: todayStr,
                    end_date: todayStr,
                    shift_start_time: '00:01:00',
                    shift_end_time: '23:59:00',
                    worker_checked_in: true,
                    early_start_requested: true,
                }}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );

        await new Promise(r => setTimeout(r, 50));
        expect(timeClockAction).not.toHaveBeenCalledWith('clock_in', expect.anything(), expect.anything(), expect.anything(), expect.anything(), expect.anything());
    });

    it('should refresh server props on window focus after Time Travel', () => {
        render(
            <TimeClockClient
                initialActiveShift={mockActiveShift as any}
                recentShifts={[]}
                activeBooking={mockBooking}
                todayTimeEntry={mockActiveShift as any}
                breakPolicy={null}
            />
        );

        fireEvent(window, new Event('focus'));
        expect(screen.getByText('Hours This Shift')).toBeInTheDocument();
    });

    it('shows State A (No Scheduled Shifts) when shift is > 16 hours away, and State B (Next Scheduled Shift) within 16 hours', () => {
        const now = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        const fmtDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        const fmtTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}:00`;

        // Case 1: Shift starts 20 hours from now (> 16h) -> State A
        const farStart = new Date(now.getTime() + 20 * 60 * 60 * 1000);
        const farEnd = new Date(farStart.getTime() + 8 * 60 * 60 * 1000);
        const { unmount } = render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={{
                    ...mockBooking,
                    start_date: fmtDate(farStart),
                    end_date: fmtDate(farEnd),
                    shift_start_time: fmtTime(farStart),
                    shift_end_time: fmtTime(farEnd),
                }}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );
        expect(screen.getByText('No Scheduled Shifts')).toBeInTheDocument();
        unmount();

        // Case 2: Shift starts 10 hours from now (between 16h and 1h) -> State B
        const nearStart = new Date(now.getTime() + 10 * 60 * 60 * 1000);
        const nearEnd = new Date(nearStart.getTime() + 8 * 60 * 60 * 1000);
        render(
            <TimeClockClient
                initialActiveShift={null}
                recentShifts={[]}
                activeBooking={{
                    ...mockBooking,
                    start_date: fmtDate(nearStart),
                    end_date: fmtDate(nearEnd),
                    shift_start_time: fmtTime(nearStart),
                    shift_end_time: fmtTime(nearEnd),
                }}
                todayTimeEntry={null}
                breakPolicy={null}
            />
        );
        expect(screen.getByText('Next Scheduled Shift')).toBeInTheDocument();
    });
});
