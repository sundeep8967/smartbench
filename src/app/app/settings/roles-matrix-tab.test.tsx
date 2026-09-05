import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { RolesMatrixTab } from './roles-matrix-tab';

describe('RolesMatrixTab Component', () => {
    it('renders the Roles & Permissions tab header', () => {
        render(<RolesMatrixTab />);
        expect(screen.getByText('Roles & Permissions')).toBeInTheDocument();
        expect(screen.getByText(/Manage permissions, operational access, and administrative capabilities for each role/i)).toBeInTheDocument();
    });

    it('displays all 5 system roles in the left sidebar', () => {
        render(<RolesMatrixTab />);
        expect(screen.getAllByText('Admin').length).toBeGreaterThanOrEqual(1);
        expect(screen.getByText('Office Manager')).toBeInTheDocument();
        expect(screen.getByText('Field Supervisor')).toBeInTheDocument();
        expect(screen.getByText('Field Worker')).toBeInTheDocument();
        expect(screen.getByText('Member')).toBeInTheDocument();
    });

    it('shows the Disabled badge on the Member role', () => {
        render(<RolesMatrixTab />);
        expect(screen.getByText('Disabled')).toBeInTheDocument();
    });

    it('does NOT contain any irrelevant or fictitious ERP rights', () => {
        render(<RolesMatrixTab />);
        expect(screen.queryByText(/Company Estimates & Invoices/i)).not.toBeInTheDocument();
        expect(screen.queryByText(/Purchase Orders & Subcontracts/i)).not.toBeInTheDocument();
        expect(screen.queryByText(/Company Budget & Margins/i)).not.toBeInTheDocument();
        expect(screen.queryByText(/Bid Requests & Marketplace Rates/i)).not.toBeInTheDocument();
        expect(screen.queryByText(/Lending Markup & Burden Calculator/i)).not.toBeInTheDocument();
    });

    it('contains real SmartBench platform features under the 4 pillars', () => {
        render(<RolesMatrixTab />);
        // 1. Marketplace & Bookings
        expect(screen.getByText('MARKETPLACE & BOOKINGS')).toBeInTheDocument();
        expect(screen.getByText('Marketplace Search & Discovery')).toBeInTheDocument();
        expect(screen.getByText('Cart & Booking Checkout')).toBeInTheDocument();
        expect(screen.getByText('SLA Response & Booking Approvals')).toBeInTheDocument();
        expect(screen.getByText('Booking Cancellations & Recalls')).toBeInTheDocument();

        // 2. Crew & Employee Roster
        expect(screen.getByText('CREW & EMPLOYEE ROSTER')).toBeInTheDocument();
        expect(screen.getByText('Team Members & Role Invitations')).toBeInTheDocument();
        expect(screen.getByText('Worker Profiles & Vetting Docs')).toBeInTheDocument();
        expect(screen.getByText('Marketplace Lending Rate Controls')).toBeInTheDocument();
        expect(screen.getByText('Worker Availability & Listing Status')).toBeInTheDocument();

        // 3. Time Tracking & Field Ops
        expect(screen.getByText('TIME TRACKING & FIELD OPS')).toBeInTheDocument();
        expect(screen.getByText('All Crew GPS Punches & Live Status')).toBeInTheDocument();
        expect(screen.getByText('Timesheet Approvals (Lender & Borrower)')).toBeInTheDocument();
        expect(screen.getByText('Manual Time Entry & Audit Edits')).toBeInTheDocument();
        expect(screen.getByText('Job Site Incidents & Safety Reports')).toBeInTheDocument();

        // 4. Payments & Company Policies
        expect(screen.getByText('PAYMENTS & COMPANY POLICIES')).toBeInTheDocument();
        expect(screen.getByText('Stripe Connect & Payout Settings')).toBeInTheDocument();
        expect(screen.getByText('Company Insurance (COI) & Policies')).toBeInTheDocument();
        expect(screen.getByText('Shift Policies & Operating Hours')).toBeInTheDocument();
    });

    it('updates the detail view and shows Assignment Disabled when clicking Member', () => {
        render(<RolesMatrixTab />);
        const memberButton = screen.getByText('Member').closest('button');
        expect(memberButton).not.toBeNull();
        if (memberButton) {
            fireEvent.click(memberButton);
        }

        expect(screen.getByText('Assignment Disabled')).toBeInTheDocument();
        expect(screen.getByText(/Standard member with limited read-only and personal profile access \(assignment currently disabled\)/i)).toBeInTheDocument();
    });
});
