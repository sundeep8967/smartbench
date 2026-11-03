import { describe, it, expect } from "vitest";
import { createImpersonationTicket, verifyImpersonationTicket } from "./impersonation-ticket";

describe("impersonation-ticket", () => {
    it("should create and verify a valid ticket", () => {
        const ticket = createImpersonationTicket("admin-123", "admin@smartbench.com");
        expect(ticket).toBeTruthy();

        const payload = verifyImpersonationTicket(ticket);
        expect(payload).not.toBeNull();
        expect(payload?.adminUserId).toBe("admin-123");
        expect(payload?.adminEmail).toBe("admin@smartbench.com");
    });

    it("should reject tampered tickets", () => {
        const ticket = createImpersonationTicket("admin-123", "admin@smartbench.com");
        const tampered = ticket.slice(0, -3) + "xyz";
        expect(verifyImpersonationTicket(tampered)).toBeNull();
    });

    it("should reject empty or malformed tickets", () => {
        expect(verifyImpersonationTicket("")).toBeNull();
        expect(verifyImpersonationTicket("not-a-valid-ticket")).toBeNull();
    });
});
