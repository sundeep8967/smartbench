import { SupabaseClient } from "@supabase/supabase-js";

interface SendContestNotificationParams {
    adminSupabase: SupabaseClient;
    bookingId: string;
    claimType: string;
    accusedParty: "borrower" | "lender";
    borrowerCompanyId: string;
    lenderCompanyId: string;
    projectName?: string;
    workerName?: string;
    contestDeadlineIso: string;
    claimedByUserId?: string;
}

/**
 * Sends in-app notifications to admins, managers, and supervisors of the accused party
 * when a No-Show or Disruption 4-Hour Contest Window is opened.
 */
export async function sendDisruptionContestNotification({
    adminSupabase,
    bookingId,
    claimType,
    accusedParty,
    borrowerCompanyId,
    lenderCompanyId,
    projectName = "Project",
    workerName = "Worker",
    contestDeadlineIso,
    claimedByUserId,
}: SendContestNotificationParams) {
    try {
        const targetCompanyId = accusedParty === "borrower" ? borrowerCompanyId : lenderCompanyId;
        if (!targetCompanyId) return;

        // Query active managers, supervisors, and admins for the accused company
        const { data: members, error } = await adminSupabase
            .from("company_members")
            .select("user_id, roles")
            .eq("company_id", targetCompanyId)
            .eq("status", "Active");

        if (error || !members || members.length === 0) return;

        const allowedRoles = ["admin", "superadmin", "manager", "supervisor"];
        const recipientUserIds = members
            .filter((m: any) => {
                if (claimedByUserId && m.user_id === claimedByUserId) return false;
                const roles: string[] = Array.isArray(m.roles) ? m.roles : [];
                return roles.some((r) => allowedRoles.includes(r.toLowerCase()));
            })
            .map((m: any) => m.user_id);

        if (recipientUserIds.length === 0) return;

        const deadlineDate = new Date(contestDeadlineIso);
        const deadlineFormatted = `${deadlineDate.toLocaleDateString([], { month: "short", day: "numeric" })} at ${deadlineDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;

        const isSupervisorNoShow = claimType === "supervisor_no_show";
        const isWorkerNoShow = claimType === "worker_no_show";

        let title = "4-Hour Contest Window Active";
        let message = `A disruption was logged for ${projectName} (${workerName}). You have until ${deadlineFormatted} to review and acknowledge or contest this decision.`;

        if (isSupervisorNoShow) {
            title = "⚠️ Supervisor No-Show Reported — 4h Contest Window";
            message = `A Supervisor No-Show was recorded for ${projectName} on Booking #${bookingId.slice(0, 8)}. You have until ${deadlineFormatted} to provide an excuse or acknowledge the claim before settlement auto-finalizes.`;
        } else if (isWorkerNoShow) {
            title = "🚨 Worker No-Show Reported — 4h Contest Window";
            message = `Worker No-Show recorded for ${workerName} on Booking #${bookingId.slice(0, 8)}. You have until ${deadlineFormatted} to review or contest the full shift refund deduction.`;
        }

        const notificationsToInsert = recipientUserIds.map((uId: string) => ({
            user_id: uId,
            title,
            message,
            type: "warning",
            read: false,
            action_url: "/app/bookings",
        }));

        await adminSupabase.from("notifications").insert(notificationsToInsert);
    } catch (err) {
        console.error("[Disruption Notification] Failed to send contest notifications:", err);
    }
}
