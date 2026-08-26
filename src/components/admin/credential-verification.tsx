"use client";

import { useState } from "react";
import useSWR, { mutate as globalMutate } from "swr";
import { fetcher } from "@/lib/swr-fetcher";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import {
    CheckCircle2, XCircle, Clock, ExternalLink,
    FileText, Loader2, ChevronDown, ChevronUp,
    ShieldCheck, ShieldX, ShieldAlert,
} from "lucide-react";
import {
    Dialog, DialogContent, DialogHeader,
    DialogTitle, DialogFooter,
} from "@/components/ui/dialog";

// ─── Helpers ────────────────────────────────────────────────────────────────

const TYPE_META: Record<string, { label: string; color: string }> = {
    license:       { label: "🏛️ License",         color: "bg-blue-50 text-blue-700 border-blue-200" },
    trade_cert:    { label: "📜 Trade Cert",       color: "bg-violet-50 text-violet-700 border-violet-200" },
    training_cert: { label: "🎓 Training Cert",    color: "bg-amber-50 text-amber-700 border-amber-200" },
    equipment:     { label: "🚜 Equipment",        color: "bg-orange-50 text-orange-700 border-orange-200" },
    designation:   { label: "🛡️ Designation",      color: "bg-rose-50 text-rose-700 border-rose-200" },
};

function StatusBadge({ status }: { status: string }) {
    if (status === "approved") return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-green-50 text-green-700 border border-green-200">
            <CheckCircle2 size={11} /> Approved
        </span>
    );
    if (status === "rejected") return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-red-50 text-red-700 border border-red-200">
            <XCircle size={11} /> Rejected
        </span>
    );
    return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
            <Clock size={11} /> Pending
        </span>
    );
}

function TypeBadge({ type }: { type: string }) {
    const meta = TYPE_META[type] || { label: type, color: "bg-gray-100 text-gray-600 border-gray-200" };
    return (
        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${meta.color}`}>
            {meta.label}
        </span>
    );
}

// ─── Credential Row ──────────────────────────────────────────────────────────

function CredentialRow({
    cred,
    onAction,
}: {
    cred: any;
    onAction: (id: string, action: "approve" | "reject", note?: string) => Promise<void>;
}) {
    const [expanded, setExpanded] = useState(false);
    const [loading, setLoading] = useState(false);
    const [rejectNote, setRejectNote] = useState("");
    const [showRejectInput, setShowRejectInput] = useState(false);

    const handleApprove = async () => {
        setLoading(true);
        await onAction(cred.id, "approve");
        setLoading(false);
    };

    const handleReject = async () => {
        setLoading(true);
        await onAction(cred.id, "reject", rejectNote);
        setLoading(false);
        setShowRejectInput(false);
        setRejectNote("");
    };

    return (
        <div className="bg-white border border-gray-100 rounded-xl shadow-sm overflow-hidden">
            {/* Main row */}
            <div className="flex items-center gap-4 px-4 py-3.5">
                {/* Worker initials avatar */}
                <div className="h-9 w-9 rounded-full bg-gray-800 text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {cred.worker_name.split(" ").map((n: string) => n[0]).join("").toUpperCase().slice(0, 2)}
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-semibold text-gray-900 truncate">{cred.name}</p>
                        <TypeBadge type={cred.credential_type} />
                    </div>
                    <p className="text-xs text-text-secondary mt-0.5 truncate">
                        {cred.worker_name} · {cred.worker_email}
                    </p>
                </div>

                {/* Status + actions */}
                <div className="flex items-center gap-2 shrink-0">
                    <StatusBadge status={cred.verification_status} />

                    {cred.verification_status === "pending" && !showRejectInput && (
                        <>
                            <Button
                                size="sm"
                                className="h-7 px-3 text-xs bg-green-600 hover:bg-green-700 text-white"
                                onClick={handleApprove}
                                disabled={loading}
                            >
                                {loading ? <Loader2 size={12} className="animate-spin" /> : <><CheckCircle2 size={12} className="mr-1" />Approve</>}
                            </Button>
                            <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-3 text-xs border-red-300 text-red-600 hover:bg-red-50"
                                onClick={() => setShowRejectInput(true)}
                                disabled={loading}
                            >
                                <XCircle size={12} className="mr-1" />Reject
                            </Button>
                        </>
                    )}

                    <button
                        onClick={() => setExpanded(!expanded)}
                        className="text-text-tertiary hover:text-text-secondary p-1 rounded"
                    >
                        {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </button>
                </div>
            </div>

            {/* Reject note input */}
            {showRejectInput && (
                <div className="px-4 pb-3 pt-0 bg-red-50/40 border-t border-red-100">
                    <p className="text-xs font-semibold text-red-700 mb-1.5">Reason for rejection (optional — visible to worker):</p>
                    <textarea
                        value={rejectNote}
                        onChange={e => setRejectNote(e.target.value)}
                        placeholder="e.g. Document is expired or unreadable. Please re-upload..."
                        className="w-full text-xs border border-red-200 rounded-lg p-2.5 resize-none min-h-[64px] focus:outline-none focus:ring-2 focus:ring-red-300 bg-white"
                    />
                    <div className="flex gap-2 mt-2">
                        <Button
                            size="sm"
                            className="h-7 px-3 text-xs bg-red-600 hover:bg-red-700 text-white"
                            onClick={handleReject}
                            disabled={loading}
                        >
                            {loading ? <Loader2 size={12} className="animate-spin" /> : "Confirm Rejection"}
                        </Button>
                        <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-3 text-xs"
                            onClick={() => { setShowRejectInput(false); setRejectNote(""); }}
                        >
                            Cancel
                        </Button>
                    </div>
                </div>
            )}

            {/* Expanded detail panel */}
            {expanded && (
                <div className="px-4 pb-4 pt-2 border-t border-gray-100 bg-gray-50/50 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    {cred.issuing_org && (
                        <div>
                            <p className="text-[10px] font-bold text-text-tertiary uppercase tracking-wider">Issuing Org</p>
                            <p className="mt-0.5 text-gray-800 font-medium">{cred.issuing_org}</p>
                        </div>
                    )}
                    {cred.cert_number && (
                        <div>
                            <p className="text-[10px] font-bold text-text-tertiary uppercase tracking-wider">Cert Number</p>
                            <p className="mt-0.5 text-gray-800 font-mono">{cred.cert_number}</p>
                        </div>
                    )}
                    {cred.issue_date && (
                        <div>
                            <p className="text-[10px] font-bold text-text-tertiary uppercase tracking-wider">Issue Date</p>
                            <p className="mt-0.5 text-gray-800">{new Date(cred.issue_date).toLocaleDateString()}</p>
                        </div>
                    )}
                    {cred.expiration_date && (
                        <div>
                            <p className="text-[10px] font-bold text-text-tertiary uppercase tracking-wider">Expiry</p>
                            <p className="mt-0.5 text-gray-800">{new Date(cred.expiration_date).toLocaleDateString()}</p>
                        </div>
                    )}
                    {cred.verified_at && (
                        <div>
                            <p className="text-[10px] font-bold text-text-tertiary uppercase tracking-wider">Actioned</p>
                            <p className="mt-0.5 text-gray-800">{new Date(cred.verified_at).toLocaleDateString()}</p>
                        </div>
                    )}
                    {cred.admin_note && (
                        <div className="col-span-2 sm:col-span-3">
                            <p className="text-[10px] font-bold text-text-tertiary uppercase tracking-wider">Admin Note</p>
                            <p className="mt-0.5 text-red-700 font-medium">{cred.admin_note}</p>
                        </div>
                    )}
                    {cred.document_url && (
                        <div className="col-span-2 sm:col-span-3">
                            <a
                                href={cred.document_url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 text-primary font-semibold hover:underline"
                            >
                                <FileText size={13} />
                                View Document <ExternalLink size={11} />
                            </a>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

// ─── Main Component ──────────────────────────────────────────────────────────

export function CredentialVerification() {
    const { toast } = useToast();
    const [statusTab, setStatusTab] = useState<"pending" | "approved" | "rejected">("pending");

    const swrKey = `/api/admin/credential-verification?status=${statusTab}`;
    const { data, isLoading, mutate } = useSWR(swrKey, fetcher, {
        revalidateOnFocus: true,
    });

    const credentials: any[] = data?.credentials || [];

    const handleAction = async (id: string, action: "approve" | "reject", note?: string) => {
        try {
            const res = await fetch("/api/admin/credential-verification", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id, action, note }),
            });
            const result = await res.json();
            if (!res.ok) throw new Error(result.error || "Action failed");
            await mutate();
            // Also refresh the other tabs' counts
            globalMutate(`/api/admin/credential-verification?status=pending`);
            globalMutate(`/api/admin/credential-verification?status=approved`);
            globalMutate(`/api/admin/credential-verification?status=rejected`);
            toast({
                title: action === "approve" ? "✅ Approved" : "❌ Rejected",
                description: action === "approve"
                    ? "Credential marked as verified."
                    : "Credential rejected. The worker will be notified.",
                variant: action === "approve" ? ("success" as any) : "destructive",
            });
        } catch (e: any) {
            toast({ title: "Error", description: e.message, variant: "destructive" });
        }
    };

    const tabs: { key: "pending" | "approved" | "rejected"; label: string; icon: React.ReactNode }[] = [
        { key: "pending",  label: "Pending Review", icon: <ShieldAlert size={14} className="text-amber-500" /> },
        { key: "approved", label: "Approved",        icon: <ShieldCheck size={14} className="text-green-600" /> },
        { key: "rejected", label: "Rejected",        icon: <ShieldX size={14} className="text-red-500" /> },
    ];

    return (
        <div className="space-y-6">
            <div>
                <h2 className="text-lg font-bold text-gray-900">Credential Verification</h2>
                <p className="text-sm text-text-secondary mt-0.5">
                    Review and approve worker-submitted credentials. Workers see a ✅ badge on approved items.
                </p>
            </div>

            {/* Status tabs */}
            <div className="flex gap-1.5 bg-gray-100/80 p-1.5 rounded-xl w-fit">
                {tabs.map(t => (
                    <button
                        key={t.key}
                        onClick={() => setStatusTab(t.key)}
                        className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
                            statusTab === t.key
                                ? "bg-white shadow-sm text-gray-900"
                                : "text-text-secondary hover:text-gray-700"
                        }`}
                    >
                        {t.icon}
                        {t.label}
                    </button>
                ))}
            </div>

            {/* Content */}
            {isLoading ? (
                <div className="flex items-center justify-center py-16">
                    <Loader2 size={24} className="animate-spin text-text-tertiary" />
                </div>
            ) : credentials.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-center">
                    <ShieldCheck size={40} className="text-green-400 mb-3" />
                    <p className="font-semibold text-gray-700">
                        {statusTab === "pending" ? "No credentials pending review" : `No ${statusTab} credentials`}
                    </p>
                    <p className="text-sm text-text-tertiary mt-1">
                        {statusTab === "pending" ? "All caught up! New submissions will appear here." : ""}
                    </p>
                </div>
            ) : (
                <div className="space-y-2">
                    {credentials.map((cred: any) => (
                        <CredentialRow
                            key={cred.id}
                            cred={cred}
                            onAction={handleAction}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}
