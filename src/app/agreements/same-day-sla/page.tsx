import { getSameDaySlaTemplateAction } from "@/app/app/settings/agreements-actions";
import Link from "next/link";
import { Zap, ArrowLeft, ShieldCheck } from "lucide-react";

export const metadata = {
    title: "Same-Day Booking SLA — SmartBench",
    description: "Official Same-Day Booking Service Level Agreement governing emergency dispatches on the SmartBench marketplace.",
};

export default async function SameDaySlaPage() {
    const template = await getSameDaySlaTemplateAction();

    return (
        <div className="min-h-screen bg-gray-50 py-10 px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl mx-auto space-y-6">
                {/* Navigation / Actions Bar */}
                <div className="flex items-center justify-between not-prose">
                    <Link
                        href="/"
                        className="inline-flex items-center text-xs font-semibold text-gray-600 hover:text-primary transition-colors"
                    >
                        <ArrowLeft size={14} className="mr-1.5" />
                        Back to SmartBench
                    </Link>
                    <span className="text-xs text-text-tertiary">
                        Document Key: <strong className="font-mono text-gray-700">SD</strong> &bull; Version <strong className="font-mono text-gray-700">v{template.version}</strong>
                    </span>
                </div>

                {/* Main Card */}
                <div className="bg-white p-8 sm:p-10 rounded-2xl shadow-sm border border-gray-200 space-y-6">
                    {/* Header */}
                    <div className="border-b border-gray-100 pb-6 flex items-start justify-between gap-4">
                        <div className="space-y-1.5">
                            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold mb-2">
                                <Zap size={13} className="fill-primary" />
                                <span>Official Service Level Agreement</span>
                            </div>
                            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900">
                                {template.display_name || "Same-Day Booking SLA"}
                            </h1>
                            <p className="text-xs text-text-secondary">
                                Published: {new Date(template.updated_at).toLocaleDateString("en-US", {
                                    month: "long",
                                    day: "numeric",
                                    year: "numeric",
                                })} &bull; Enforced for all Same-Day Marketplace opt-ins
                            </p>
                        </div>
                        <div className="h-12 w-12 rounded-2xl bg-primary/5 text-primary flex items-center justify-center shrink-0 border border-primary/20">
                            <ShieldCheck className="h-6 w-6" />
                        </div>
                    </div>

                    {/* Operational Highlights Notice */}
                    <div className="p-4 rounded-xl bg-blue-50/60 border border-blue-100 text-xs text-blue-950 space-y-2">
                        <p className="font-bold text-blue-900">Operational Summary of Terms:</p>
                        <ul className="list-disc pl-4 space-y-1 text-blue-900/90">
                            <li><strong>30-Minute Response Time:</strong> You must accept or decline requests within 30 minutes.</li>
                            <li><strong>Notice Buffer:</strong> Shift requests will always respect your configured notice requirement buffer.</li>
                            <li><strong>Reliability:</strong> Unresponsive requests may temporarily pause your same-day listing.</li>
                        </ul>
                    </div>

                    {/* Legal Body Text */}
                    <div className="space-y-4">
                        <h2 className="text-xs font-bold uppercase tracking-wider text-gray-400">Complete Agreement Terms</h2>
                        <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-6 font-mono text-xs text-gray-800 leading-relaxed whitespace-pre-wrap selection:bg-blue-100">
                            {template.body_text}
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="border-t border-gray-100 pt-6 flex flex-wrap items-center justify-between text-xs text-text-tertiary gap-3">
                        <p>&copy; {new Date().getFullYear()} SmartBench Technologies, Inc. All rights reserved.</p>
                        <p>Questions? Contact support@smartbench.com</p>
                    </div>
                </div>
            </div>
        </div>
    );
}
