import { describe, it, expect } from 'vitest';
import { isBookingActiveInNext12Hours } from './booking-active-window';

describe('isBookingActiveInNext12Hours', () => {
    // Fixed reference time: 2026-11-03 14:00:00 (2:00 PM)
    const refNow = new Date(2026, 10, 3, 14, 0, 0);

    it('returns true when a shift is currently in progress', () => {
        const booking = {
            status: 'Confirmed',
            start_date: '2026-11-03',
            end_date: '2026-11-03',
            shift_start_time: '07:00:00',
            shift_end_time: '15:30:00',
        };

        expect(isBookingActiveInNext12Hours(booking, refNow)).toBe(true);
    });

    it('returns true when a shift starts within the next 12 hours (e.g. in 4 hours at 18:00)', () => {
        const booking = {
            status: 'Confirmed',
            start_date: '2026-11-03',
            end_date: '2026-11-03',
            shift_start_time: '18:00:00',
            shift_end_time: '23:00:00',
        };

        expect(isBookingActiveInNext12Hours(booking, refNow)).toBe(true);
    });

    it('returns true when a shift starts early tomorrow morning within the next 12 hours (e.g. at 01:00 AM)', () => {
        const booking = {
            status: 'Confirmed',
            start_date: '2026-11-04',
            end_date: '2026-11-05',
            shift_start_time: '01:00:00',
            shift_end_time: '09:00:00',
        };

        expect(isBookingActiveInNext12Hours(booking, refNow)).toBe(true);
    });

    it('returns false when a shift starts more than 12 hours away (e.g. tomorrow at 10:00 AM = 20 hours away)', () => {
        const booking = {
            status: 'Confirmed',
            start_date: '2026-11-04',
            end_date: '2026-11-05',
            shift_start_time: '10:00:00',
            shift_end_time: '18:00:00',
        };

        expect(isBookingActiveInNext12Hours(booking, refNow)).toBe(false);
    });

    it('returns false when a shift ended earlier today (e.g. 06:00 to 12:00 when now is 14:00)', () => {
        const booking = {
            status: 'Confirmed',
            start_date: '2026-11-03',
            end_date: '2026-11-03',
            shift_start_time: '06:00:00',
            shift_end_time: '12:00:00',
        };

        expect(isBookingActiveInNext12Hours(booking, refNow)).toBe(false);
    });

    it('returns false when booking is Cancelled or Rejected', () => {
        const cancelled = {
            status: 'Cancelled',
            start_date: '2026-11-03',
            end_date: '2026-11-03',
            shift_start_time: '14:00:00',
            shift_end_time: '18:00:00',
        };
        const rejected = {
            status: 'Rejected',
            start_date: '2026-11-03',
            end_date: '2026-11-03',
            shift_start_time: '14:00:00',
            shift_end_time: '18:00:00',
        };

        expect(isBookingActiveInNext12Hours(cancelled, refNow)).toBe(false);
        expect(isBookingActiveInNext12Hours(rejected, refNow)).toBe(false);
    });

    it('handles overnight shifts crossing midnight', () => {
        // Shift 22:00 to 06:00 next day
        // Reference time: 23:00 (in progress)
        const lateNow = new Date(2026, 10, 3, 23, 0, 0);
        const booking = {
            status: 'Active',
            start_date: '2026-11-03',
            end_date: '2026-11-04',
            shift_start_time: '22:00:00',
            shift_end_time: '06:00:00',
        };

        expect(isBookingActiveInNext12Hours(booking, lateNow)).toBe(true);
    });

    it('returns true when booking covers today without configured shift times', () => {
        const booking = {
            status: 'Confirmed',
            start_date: '2026-11-03',
            end_date: '2026-11-05',
        };

        expect(isBookingActiveInNext12Hours(booking, refNow)).toBe(true);
    });
});

