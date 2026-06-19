import Link from "next/link";

export default function PrivacyPolicyPage() {
    return (
        <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
            <div className="max-w-4xl mx-auto bg-white p-8 rounded-xl shadow-sm border border-gray-100 prose prose-blue max-w-none">
                <div className="mb-8 border-b pb-4">
                    <h1 className="text-3xl font-bold tracking-tight text-gray-900 mb-2">Privacy Policy</h1>
                    <p className="text-text-secondary">Last Updated: {new Date().toLocaleDateString()}</p>
                </div>

                <h2>1. Information We Collect</h2>
                <p>
                    We collect information you provide directly to us when you create an account, fill out your worker profile, verify your identity, set up payment details via Stripe, or communicate with us.
                </p>

                <h2>2. How We Use Your Information</h2>
                <p>
                    We use your information to operate our marketplace, process transactions, facilitate bookings between lenders and workers, verify insurance compliance, and communicate important service updates.
                </p>

                <h2>3. Information Sharing</h2>
                <p>
                    We share relevant portions of your profile (such as skills, trade, and availability) with prospective lenders on the platform to facilitate bookings. Payment details are shared securely with Stripe for processing.
                </p>

                <h2>4. Data Retention</h2>
                <p>
                    We retain personal data as long as necessary to fulfill the purposes outlined in this policy. If you choose to delete your account, financial transaction records and associated identity details are retained for up to 7 years to comply with tax and legal requirements.
                </p>

                <h2>5. Security</h2>
                <p>
                    We use appropriate technical and organizational security measures to protect your personal data against accidental or unlawful destruction, loss, alteration, and unauthorized disclosure.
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
