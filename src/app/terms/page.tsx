import Link from "next/link";

export default function TermsOfServicePage() {
    return (
        <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
            <div className="max-w-4xl mx-auto bg-white p-8 rounded-xl shadow-sm border border-gray-100 prose prose-blue max-w-none">
                <div className="mb-8 border-b pb-4">
                    <h1 className="text-3xl font-bold tracking-tight text-gray-900 mb-2">Terms of Service</h1>
                    <p className="text-text-secondary">Last Updated: {new Date().toLocaleDateString()}</p>
                </div>

                <h2>1. Acceptance of Terms</h2>
                <p>
                    By accessing and using SmartBench ("the Platform"), you accept and agree to be bound by the terms and provision of this agreement. If you do not agree to abide by the above, please do not use this service.
                </p>

                <h2>2. Description of Service</h2>
                <p>
                    SmartBench provides a marketplace connecting construction workers with lending companies. We facilitate the discovery, booking, time-tracking, and payment processing for these engagements.
                </p>

                <h2>3. Account Registration & Deactivation</h2>
                <p>
                    You are required to register with SmartBench to access certain features. You may choose to deactivate your account at any time via your dashboard settings.
                </p>
                <div className="bg-primary/5 border-l-4 border-primary p-4 my-4 rounded-r-md">
                    <h3 className="text-primary mt-0">Data Retention Policy Upon Account Closure</h3>
                    <p className="text-primary mb-0">
                        Upon account closure or deactivation, your active access will be immediately revoked. However, <strong>your data will be retained for 7 years</strong> to comply with financial, legal, and tax regulations, after which it will be permanently removed from our active systems. Support staff may perform hard deletions earlier only if legally permissible under your jurisdiction.
                    </p>
                </div>

                <h2>4. Payments and Fees</h2>
                <p>
                    All payments are processed securely through our third-party provider, Stripe. Users agree to abide by Stripe's Connected Account Agreement.
                </p>

                <h2>5. User Conduct</h2>
                <p>
                    Users agree to use the Platform for lawful purposes only and to interact professionally with other users on the marketplace.
                </p>

                <div className="mt-12 pt-8 border-t flex justify-center">
                    <Link href="/login" className="text-primary hover:text-primary font-medium">
                        &larr; Return to Login
                    </Link>
                </div>
            </div>
        </div>
    );
}
