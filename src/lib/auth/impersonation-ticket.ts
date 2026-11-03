import crypto from "crypto";

const TICKET_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

export interface ImpersonationTicketPayload {
    adminUserId: string;
    adminEmail?: string;
    exp: number; // Unix timestamp ms
}

function getSecret(): string {
    const secret = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "fallback_godmode_secret";
    return secret;
}

/**
 * Creates a cryptographically signed impersonation ticket (HMAC SHA-256)
 * valid for 24 hours.
 */
export function createImpersonationTicket(adminUserId: string, adminEmail?: string): string {
    const payload: ImpersonationTicketPayload = {
        adminUserId,
        adminEmail,
        exp: Date.now() + TICKET_TTL_MS,
    };
    const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const sig = crypto.createHmac("sha256", getSecret()).update(data).digest("base64url");
    return `${data}.${sig}`;
}

/**
 * Verifies and decodes an impersonation ticket.
 * Returns payload if valid and not expired, or null if invalid or tampered with.
 */
export function verifyImpersonationTicket(ticket: string): ImpersonationTicketPayload | null {
    if (!ticket || typeof ticket !== "string") return null;
    const parts = ticket.split(".");
    if (parts.length !== 2) return null;
    const [data, sig] = parts;

    try {
        const expectedSig = crypto.createHmac("sha256", getSecret()).update(data).digest("base64url");
        // Timing safe equal comparison to prevent timing attacks
        const sigBuf = Buffer.from(sig);
        const expectedBuf = Buffer.from(expectedSig);
        if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
            return null;
        }

        const payload: ImpersonationTicketPayload = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
        if (!payload || !payload.adminUserId || typeof payload.exp !== "number") {
            return null;
        }

        if (Date.now() > payload.exp) {
            return null; // Expired
        }

        return payload;
    } catch {
        return null;
    }
}
