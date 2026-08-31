import { describe, it, expect } from 'vitest';

// Simulates the exact authorization evaluator from /api/bookings/approve/route.ts
function evaluateApprovalPermissions(params: {
    user: { id: string };
    booking: { worker_id: string; lender_company_id: string };
    lenderCompany: {
        company_rep_delegation_id?: string | null;
    };
    membership?: {
        id: string;
        roles: string[];
        status: string;
        company_id: string;
    } | null;
}) {
    const { user, booking, lenderCompany, membership } = params;

    const rolesArray = membership?.roles?.map(r => r.toLowerCase()) || [];
    const isLenderAdmin = membership?.status === 'Active' &&
        (rolesArray.includes('admin') || rolesArray.includes('superadmin') || rolesArray.includes('manager'));

    const isCompanyDelegate = Boolean(
        lenderCompany?.company_rep_delegation_id &&
        membership?.id === lenderCompany.company_rep_delegation_id
    );

    if (!isLenderAdmin && !isCompanyDelegate) {
        return { allowed: false, status: 403, error: 'Forbidden' };
    }

    return { allowed: true, status: 200 };
}

describe('Multi-Role Persona Testing (Approval & Cancellation Security Matrix)', () => {
    const booking = {
        id: 'booking_123',
        worker_id: 'user_worker_marcus',
        lender_company_id: 'comp_apex_electric',
    };

    const companyConfig = {
        company_rep_delegation_id: 'member_manager_sarah',
    };

    it('Role 1: Lender Admin (Owner) -> ALLOWED to approve', () => {
        const res = evaluateApprovalPermissions({
            user: { id: 'user_owner_david' },
            booking,
            lenderCompany: companyConfig,
            membership: {
                id: 'member_owner_david',
                roles: ['Admin'],
                status: 'Active',
                company_id: 'comp_apex_electric',
            },
        });
        expect(res.allowed).toBe(true);
    });

    it('Role 2: Designated Company Rep (Sarah) -> ALLOWED to approve via company_rep_delegation_id', () => {
        const res = evaluateApprovalPermissions({
            user: { id: 'user_manager_sarah' },
            booking,
            lenderCompany: companyConfig,
            membership: {
                id: 'member_manager_sarah',
                roles: ['Manager'],
                status: 'Active',
                company_id: 'comp_apex_electric',
            },
        });
        expect(res.allowed).toBe(true);
    });

    it('Role 3: Worker (Marcus) designated as Company Rep (Dual-Capacity) -> ALLOWED to approve', () => {
        const res = evaluateApprovalPermissions({
            user: { id: 'user_worker_marcus' },
            booking,
            lenderCompany: { company_rep_delegation_id: 'member_worker_marcus' },
            membership: {
                id: 'member_worker_marcus',
                roles: ['Worker'],
                status: 'Active',
                company_id: 'comp_apex_electric',
            },
        });
        expect(res.allowed).toBe(true);
    });

    it('Role 4: Dispatched Worker NOT designated as Company Rep -> BLOCKED (403 Forbidden)', () => {
        const res = evaluateApprovalPermissions({
            user: { id: 'user_worker_marcus' },
            booking,
            lenderCompany: companyConfig, // 'member_manager_sarah' is the rep
            membership: {
                id: 'member_worker_marcus',
                roles: ['Worker'],
                status: 'Active',
                company_id: 'comp_apex_electric',
            },
        });
        expect(res.allowed).toBe(false);
        expect(res.status).toBe(403);
    });

    it('Role 5: Unrelated Third Party / Competitor -> BLOCKED (403 Forbidden)', () => {
        const res = evaluateApprovalPermissions({
            user: { id: 'user_stranger_bob' },
            booking,
            lenderCompany: companyConfig,
            membership: {
                id: 'member_other_co',
                roles: ['Worker'],
                status: 'Active',
                company_id: 'comp_other_contractor',
            },
        });
        expect(res.allowed).toBe(false);
        expect(res.status).toBe(403);
    });

    it('Role 6: Inactive/Terminated Lender Admin -> BLOCKED (403 Forbidden)', () => {
        const res = evaluateApprovalPermissions({
            user: { id: 'user_fired_admin' },
            booking,
            lenderCompany: companyConfig,
            membership: {
                id: 'member_fired',
                roles: ['Admin'],
                status: 'Inactive', // Disabled
                company_id: 'comp_apex_electric',
            },
        });
        expect(res.allowed).toBe(false);
        expect(res.status).toBe(403);
    });
});
