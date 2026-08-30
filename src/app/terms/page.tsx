import Link from "next/link";

export default function TermsOfServicePage() {
    return (
        <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
            <div className="max-w-4xl mx-auto bg-white p-8 rounded-xl shadow-sm border border-gray-100 prose prose-blue max-w-none">
                <div className="mb-8 border-b pb-4">
                    <h1 className="text-3xl font-bold tracking-tight text-gray-900 mb-2">SmartBench Legal Agreements &amp; Terms</h1>
                    <p className="text-text-secondary">Last Updated: {new Date().toLocaleDateString()}</p>
                    <div className="flex flex-wrap gap-2 pt-3 not-prose">
                        <a href="#ctou" className="text-xs px-3 py-1 bg-primary/10 text-primary font-semibold rounded-full hover:bg-primary/20 transition-colors">
                            Company Terms of Use (CToU)
                        </a>
                        <a href="#dpa" className="text-xs px-3 py-1 bg-primary/10 text-primary font-semibold rounded-full hover:bg-primary/20 transition-colors">
                            Data Processing Agreement (DPA)
                        </a>
                        <a href="#coc" className="text-xs px-3 py-1 bg-primary/10 text-primary font-semibold rounded-full hover:bg-primary/20 transition-colors">
                            Code of Conduct &amp; AUP
                        </a>
                        <a href="#wtou" className="text-xs px-3 py-1 bg-primary/10 text-primary font-semibold rounded-full hover:bg-primary/20 transition-colors">
                            Worker Terms of Use (WToU)
                        </a>
                        <Link href="/privacy" className="text-xs px-3 py-1 bg-gray-100 text-gray-700 font-semibold rounded-full hover:bg-gray-200 transition-colors">
                            Privacy Policy &rarr;
                        </Link>
                    </div>
                </div>

                {/* CToU */}
                <section id="ctou" className="mb-12 scroll-mt-6">
                    <h2 className="text-2xl font-bold text-gray-900 border-b pb-2">
                        1. Company Terms of Use (Master Secondment Agreement)
                    </h2>
                    <p>
                        These Company Terms of Use (&quot;CToU&quot;), including the Master Secondment Agreement, govern any construction company or commercial contractor (&quot;the Company&quot;) accessing or using the SmartBench platform in either a Lending Employer or Borrowing Employer capacity.
                    </p>
                    <h3>1.1 Secondment Framework</h3>
                    <p>
                        SmartBench operates as a three-party secondment marketplace. When a Company lends craft labor, the dispatched employee remains on the Lending Company&apos;s W-2 payroll while temporarily seconded under the operational supervision and site direction of the Borrowing Company.
                    </p>
                    <h3>1.2 Authority &amp; Approvals</h3>
                    <p>
                        Company Admins hold binding authority to accept Secondment Work Orders on behalf of the Company. A Company Admin may designate an authorized representative under CToU §8.1 to review Certificate of Insurance (COI) compliance and execute dispatch confirmations.
                    </p>
                    <h3>1.3 Insurance &amp; Workers&apos; Compensation</h3>
                    <p>
                        Each participating company must maintain active Commercial General Liability (CGL) and Workers&apos; Compensation insurance in good standing. Secondment arrangements adhere to statutory loaned servant doctrines (including Minn. Stat. § 176.061 and Wis. Stat. § 102.29(7) where applicable).
                    </p>
                    <h3>1.4 Data Retention Upon Closure</h3>
                    <p>
                        Upon account closure, access is deactivated immediately. Transactional, financial, and secondment agreement audit records are retained for <strong>7 years</strong> in compliance with applicable tax, commercial, and labor standards.
                    </p>
                </section>

                {/* DPA */}
                <section id="dpa" className="mb-12 scroll-mt-6 border-t pt-8">
                    <h2 className="text-2xl font-bold text-gray-900 border-b pb-2">
                        2. Data Processing Agreement (DPA)
                    </h2>
                    <p>
                        This Data Processing Agreement (&quot;DPA&quot;) governs the collection, processing, and protection of company, employee, and site data exchanged through the SmartBench marketplace.
                    </p>
                    <h3>2.1 Scope &amp; Processing Roles</h3>
                    <p>
                        SmartBench acts as a data processor facilitating labor scheduling, electronic timekeeping, geofenced clock events, and payment escrow between Lending and Borrowing contractors.
                    </p>
                    <h3>2.2 Security Safeguards</h3>
                    <p>
                        All personal and company records (including EINs, worker trade certificates, and insurance documents) are encrypted in transit and at rest using industry-standard cryptographic controls.
                    </p>
                </section>

                {/* CoC */}
                <section id="coc" className="mb-12 scroll-mt-6 border-t pt-8">
                    <h2 className="text-2xl font-bold text-gray-900 border-b pb-2">
                        3. Code of Conduct &amp; Acceptable Use Policy (AUP)
                    </h2>
                    <p>
                        All platform participants—including Company Admins, Managers, Field Supervisors, and Dispatched Workers—agree to maintain safe, non-discriminatory, and lawful jobsite standards.
                    </p>
                    <h3>3.1 Jobsite Safety &amp; Non-Discrimination</h3>
                    <p>
                        Borrowing contractors must provide safe working conditions and conduct mandatory Day 1 Safety Orientations. Discrimination, harassment, or unsafe work orders are strictly prohibited and grounds for immediate removal.
                    </p>
                    <h3>3.2 Non-Solicitation &amp; Marketplace Integrity</h3>
                    <p>
                        Companies agree not to circumvent the platform or directly solicit seconded personnel outside of agreed SmartBench transition terms during active secondment engagements.
                    </p>
                </section>

                {/* WToU */}
                <section id="wtou" className="mb-12 scroll-mt-6 border-t pt-8">
                    <h2 className="text-2xl font-bold text-gray-900 border-b pb-2">
                        4. Worker Terms of Use (WToU)
                    </h2>
                    <p>
                        These Worker Terms of Use govern craft workers dispatched through SmartBench. Workers are compensated directly by their primary W-2 employer and agree to host supervision by the Borrowing Company during active work orders pursuant to WToU §2A Special Employer terms.
                    </p>
                </section>

                <div className="mt-12 pt-8 border-t flex justify-between items-center not-prose">
                    <Link href="/login" className="text-primary hover:text-primary font-medium text-sm">
                        &larr; Return to Login
                    </Link>
                    <Link href="/privacy" className="text-primary hover:text-primary font-medium text-sm">
                        View Privacy Policy &rarr;
                    </Link>
                </div>
            </div>
        </div>
    );
}
