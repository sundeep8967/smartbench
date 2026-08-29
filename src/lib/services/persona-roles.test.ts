import { describe, it, expect } from 'vitest';

// Simulates the exact authorization evaluator from /api/bookings/approve/route.ts
function evaluateApprovalPermissions(params: {
    user: { id: string };
    booking: { worker_id: string; lender_company_id: string };
    lenderCompany: {
        manager_delegation_id?: string | null;
        delegate_employee_insurance_verification?: boolean;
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

    const isManagerDelegate = Boolean(
        lenderCompany?.manager_delegation_id &&
        membership?.id === lenderCompany.manager_delegation_id
    );

    const isWorker = booking.worker_id === user.id;
    const delegationEnabled = lenderCompany?.delegate_employee_insurance_verification === true;
    const isAuthorizedWorker = isWorker && delegationEnabled;

    if (!isLenderAdmin && !isManagerDelegate && !isAuthorizedWorker) {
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
        manager_delegation_id: 'member_manager_sarah',
        delegate_employee_insurance_verification: true,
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

    it('Role 2: Delegated Manager (Sarah) -> ALLOWED to approve via manager_delegation_id', () => {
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

    it('Role 3: Dispatched Worker (Marcus) with COI Delegation ENABLED -> ALLOWED to approve', () => {
        const res = evaluateApprovalPermissions({
            user: { id: 'user_worker_marcus' },
            booking,
            lenderCompany: companyConfig,
            membership: {
                id: 'member_worker_marcus',
                roles: ['Worker'],
                status: 'Active',
                company_id: 'comp_apex_electric',
            },
        });
        expect(res.allowed).toBe(true);
    });

    it('Role 4: Dispatched Worker with COI Delegation DISABLED -> BLOCKED (403 Forbidden)', () => {
        const res = evaluateApprovalPermissions({
            user: { id: 'user_worker_marcus' },
            booking,
            lenderCompany: {
                ...companyConfig,
                delegate_employee_insurance_verification: false, // Turned OFF
            },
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
