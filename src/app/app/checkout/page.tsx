"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/use-toast";
import { Loader2 } from "lucide-react";
import { CheckoutProgressBar } from "@/components/checkout/checkout-progress-bar";
import { CheckoutOrderSummary } from "@/components/checkout/checkout-order-summary";
import { CheckoutStep1Company } from "@/components/checkout/checkout-step-1-company";
import { CheckoutStep2Insurance } from "@/components/checkout/checkout-step-2-insurance";
import { CheckoutStep3WorkerIntro } from "@/components/checkout/checkout-step-3-worker-intro";
import { CheckoutStep3Credentials } from "@/components/checkout/checkout-step-3-credentials";
import { CheckoutStep1Projects, SupervisorOption } from "@/components/checkout/checkout-step-1-projects";
import { CheckoutStep6Cancellation } from "@/components/checkout/checkout-step-6-cancellation";
import { CheckoutStep4LegalPayment } from "@/components/checkout/checkout-step-4-legal-payment";
import { CheckoutStep5Success } from "@/components/checkout/checkout-step-5-success";
import { EditScheduleModal } from "@/components/cart/edit-schedule-modal";
import { fetchCompanySettingsDataAction } from "@/app/app/settings/actions";
import { formatPhoneNumber } from "@/components/profile/general-profile-tab";

function CheckoutContent() {
    const router = useRouter();
    const { toast } = useToast();

    const [step, setStep] = useState<number>(1); // 1=Company, 2=Insurance, 3=Worker Intro, 4=Credentials, 5=Supervisor, 6=Cancellation, 7=Legal & Payment, 8=Success
    const [loading, setLoading] = useState(true);
    const [processing, setProcessing] = useState(false);
    const [cartItems, setCartItems] = useState<any[]>([]);
    const [projects, setProjects] = useState<any[]>([]);
    const [supervisors, setSupervisors] = useState<SupervisorOption[]>([]);
    const [editingCartItem, setEditingCartItem] = useState<any | null>(null);

    // Step 5: Project assignments per cart item { [itemId]: { projectId, projectName, siteAddress, supervisorId, supervisorName, supervisorPhone } }
    const [projectAssignments, setProjectAssignments] = useState<Record<string, {
        projectId: string;
        projectName: string;
        siteAddress: string;
        supervisorId?: string;
        supervisorName: string;
        supervisorPhone: string;
    }>>({});

    // Step 2: Insurance review
    const [lenderInsurance, setLenderInsurance] = useState<any[]>([]);
    const [borrowerInsurance, setBorrowerInsurance] = useState<any | null>(null);
    const [insuranceApproved, setInsuranceApproved] = useState(false);

    // Step 4: Credentials review
    const [credsApproved, setCredsApproved] = useState(false);

    // Step 6: Cancellation policy review
    const [cancellationAgreed, setCancellationAgreed] = useState(false);

    // Step 7: Payment
    const [savedPaymentMethods, setSavedPaymentMethods] = useState<any[]>([]);
    const [paymentMethodId, setPaymentMethodId] = useState<string | null>(null);
    const [bookingResults, setBookingResults] = useState<any[]>([]);

    useEffect(() => {
        initCheckout();
    }, []);

    const initCheckout = async () => {
        setLoading(true);
        try {
            // 1. Fetch Cart Items
            const cartRes = await fetch("/api/cart");
            if (!cartRes.ok) throw new Error("Failed to load cart");
            const items = await cartRes.json();
            setCartItems(items);

            if (items.length === 0) {
                router.push("/app/cart");
                return;
            }

            // 2. Fetch Borrower Projects & Company Team Members for Supervisors
            const borrowerCompId = items[0]?.borrower_company_id;
            let loadedSupervisors: SupervisorOption[] = [];
            try {
                const settingsData = await fetchCompanySettingsDataAction(borrowerCompId);
                if (settingsData?.members && settingsData.members.length > 0) {
                    // Only users assigned to Admin, Manager, or Supervisor roles may be assigned as Field Supervisors
                    const allowedRoles = ["admin", "superadmin", "manager", "supervisor"];
                    const eligibleMembers = settingsData.members.filter((m: any) => {
                        const roles: string[] = Array.isArray(m.roles)
                            ? m.roles.map((r: string) => String(r).toLowerCase())
                            : typeof m.roles === "string"
                            ? [m.roles.toLowerCase()]
                            : [];
                        return roles.some((r: string) => allowedRoles.includes(r));
                    });

                    loadedSupervisors = eligibleMembers.map((m: any) => {
                        const roles: string[] = Array.isArray(m.roles)
                            ? m.roles.map((r: string) => String(r).toLowerCase())
                            : typeof m.roles === "string"
                            ? [m.roles.toLowerCase()]
                            : [];
                        const roleLabel = roles.includes("supervisor") 
                            ? "Field Supervisor" 
                            : roles.includes("manager") 
                            ? "Office Manager" 
                            : roles.includes("admin") 
                            ? "Admin" 
                            : roles.includes("superadmin") 
                            ? "Super Admin" 
                            : "Supervisor";

                        const rawPhone = m.users?.mobile_number || "";
                        const formattedPhone = formatPhoneNumber(rawPhone);
                        return {
                            id: m.user_id,
                            name: m.users?.full_name || "Supervisor",
                            phone: formattedPhone,
                            email: m.users?.email || "",
                            role: roleLabel,
                        };
                    });
                    setSupervisors(loadedSupervisors);
                }
            } catch (err) {
                console.warn("Could not fetch company members for supervisor selection:", err);
            }

            if (borrowerCompId) {
                const projRes = await fetch(`/api/projects/list?companyId=${borrowerCompId}`);
                if (projRes.ok) {
                    const pData = await projRes.json();
                    const projs = Array.isArray(pData) ? pData : (pData.projects || []);
                    setProjects(projs);

                    // Initialize assignments with worker assigned project & default supervisor (if available)
                    const defaultSup = loadedSupervisors[0] || null;
                    const initAssignments: Record<string, any> = {};
                    items.forEach((item: any) => {
                        const assignedProjId = item.project_id || item.project?.id;
                        const workerProj = projs.find((p: any) => p.id === assignedProjId) || (item.project?.name ? item.project : projs[0]);
                        const addressStr = workerProj
                            ? `${workerProj.address_line1 || workerProj.address || ''}${workerProj.city ? `, ${workerProj.city}` : ''}${workerProj.state ? `, ${workerProj.state}` : ''}${workerProj.postal_code || workerProj.zip ? ` ${workerProj.postal_code || workerProj.zip}` : ''}`
                            : '';
                        initAssignments[item.id] = {
                            projectId: workerProj?.id || '',
                            projectName: workerProj?.name || '',
                            siteAddress: addressStr,
                            supervisorId: defaultSup?.id || '',
                            supervisorName: defaultSup?.name || '',
                            supervisorPhone: defaultSup?.phone || '',
                        };
                    });
                    setProjectAssignments(initAssignments);
                }
            }

            // 3. Fetch Insurance Policies
            const insRes = await fetch("/api/cart/lender-insurance");
            if (insRes.ok) {
                const insData = await insRes.json();
                setLenderInsurance(insData.lenderInsurance || []);
                setBorrowerInsurance(insData.borrowerInsurance || null);
            }

            // 4. Fetch Payment Methods
            const pmRes = await fetch("/api/stripe/payment-methods");
            if (pmRes.ok) {
                const pmData = await pmRes.json();
                const methods = pmData.paymentMethods || [];
                setSavedPaymentMethods(methods);
                if (methods.length > 0) {
                    setPaymentMethodId(methods[0].id);
                }
            }
        } catch (error: any) {
            toast({ title: "Error", description: error.message || "Failed to initialize checkout", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    };

    const handleUpdateAssignment = (itemId: string, updates: Partial<{ projectId: string; projectName: string; siteAddress: string; supervisorId: string; supervisorName: string; supervisorPhone: string }>) => {
        setProjectAssignments(prev => ({
            ...prev,
            [itemId]: { ...prev[itemId], ...updates },
        }));
    };

    // Calculate labor subtotal and total pre-authorization across all cart items
    const laborSubtotal = cartItems.reduce((sum, item: any) => {
        const isOngoing = item.booking_type === 'Long-Term' || item.booking_type === 'long';
        const rate = (item.hourly_rate || 0) * 1.30;

        let billableHours = item.shift_hours ? Number(item.shift_hours) : 8;
        if (item.shift_start_time && item.shift_end_time) {
            const [sh, sm] = item.shift_start_time.split(':').map(Number);
            const [eh, em] = item.shift_end_time.split(':').map(Number);
            if (!isNaN(sh) && !isNaN(eh)) {
                let elapsed = (eh * 60 + (em || 0)) - (sh * 60 + (sm || 0));
                if (elapsed <= 0) {
                    elapsed += 24 * 60; // Overnight shift spanning midnight
                }
                const unpaid = elapsed > 5 * 60 ? (elapsed >= 9 * 60 ? 60 : 30) : 0;
                billableHours = Math.max(0, elapsed - unpaid) / 60 || (item.shift_hours ? Number(item.shift_hours) : 8);
            }
        }

        if (isOngoing) {
            return sum + (5 * billableHours * rate);
        }

        const dates = Array.isArray(item.selected_dates) && item.selected_dates.length > 0 ? item.selected_dates : [];
        if (dates.length > 0) {
            const itemTotalHours = dates.reduce((hSum: number, dStr: string) => {
                const custom = item.shift_schedules?.[dStr];
                return hSum + (custom?.hours != null ? Number(custom.hours) : billableHours);
            }, 0);
            return sum + (itemTotalHours * rate);
        }

        const diffDays = Math.max(1, Math.ceil(Math.abs(new Date(item.end_date).getTime() - new Date(item.start_date).getTime()) / (1000 * 60 * 60 * 24)) + 1);
        return sum + (diffDays * billableHours * rate);
    }, 0);

    const paymentProcessingFee = Math.round(laborSubtotal * 0.03 * 100) / 100;
    const totalAmount = laborSubtotal + paymentProcessingFee;

    // Final Booking Execution
    const handleConfirmBooking = async () => {
        if (!paymentMethodId) {
            toast({ title: "Payment Method Required", description: "Please select or add a payment card.", variant: "destructive" });
            return;
        }

        setProcessing(true);
        try {
            const res = await fetch("/api/bookings/checkout", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    paymentMethodId,
                    bookingType: cartItems[0]?.booking_type || 'Short-Term',
                    projectAssignments,
                }),
            });

            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || "Failed to authorize booking");
            }

            setBookingResults(data.bookings || []);
            setStep(8);
            toast({
                title: "Pre-Authorization Successful",
                description: `Authorized $${totalAmount.toFixed(2)}. Booking requests dispatched.`,
                variant: "success",
            });
        } catch (error: any) {
            toast({
                title: "Booking Failed",
                description: error.message || "Failed to authorize card",
                variant: "destructive",
            });
        } finally {
            setProcessing(false);
        }
    };

    if (loading) {
        return (
            <div className="p-16 flex justify-center items-center">
                <Loader2 className="animate-spin h-8 w-8 text-primary" />
            </div>
        );
    }

    return (
        <div className="w-full max-w-6xl mx-auto py-2 space-y-6">
            {/* Top 7-Step Progress Bar with Click-to-Revisit support */}
            {step < 8 && (
                <CheckoutProgressBar
                    currentStep={step}
                    onStepClick={(targetStep) => setStep(targetStep)}
                />
            )}

            {/* Step 8: Success Confirmation Screen */}
            {step === 8 ? (
                <CheckoutStep5Success bookingResults={bookingResults} />
            ) : (
                /* Steps 1 to 7 with Sticky Right Order Summary Rail */
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                    {/* Left Column (8 cols): Step View */}
                    <div className="lg:col-span-8 space-y-6">
                        {/* STEP 1: LENDING COMPANY */}
                        {step === 1 && (
                            <CheckoutStep1Company
                                cartItems={cartItems}
                                onNext={() => setStep(2)}
                            />
                        )}

                        {/* STEP 2: INSURANCE POLICIES */}
                        {step === 2 && (
                            <CheckoutStep2Insurance
                                cartItems={cartItems}
                                lenderInsurance={lenderInsurance}
                                borrowerInsurance={borrowerInsurance}
                                insuranceApproved={insuranceApproved}
                                onToggleApproval={setInsuranceApproved}
                                onNext={() => setStep(3)}
                                onBack={() => setStep(1)}
                            />
                        )}

                        {/* STEP 3: WORKER INTRO */}
                        {step === 3 && (
                            <CheckoutStep3WorkerIntro
                                cartItems={cartItems}
                                onNext={() => setStep(4)}
                                onBack={() => setStep(2)}
                            />
                        )}

                        {/* STEP 4: WORKER CREDENTIALS */}
                        {step === 4 && (
                            <CheckoutStep3Credentials
                                cartItems={cartItems}
                                credsApproved={credsApproved}
                                onToggleApproval={setCredsApproved}
                                onNext={() => setStep(5)}
                                onBack={() => setStep(3)}
                            />
                        )}

                        {/* STEP 5: ASSIGN SUPERVISOR */}
                        {step === 5 && (
                            <CheckoutStep1Projects
                                cartItems={cartItems}
                                projects={projects}
                                supervisors={supervisors}
                                assignments={projectAssignments}
                                onUpdateAssignment={handleUpdateAssignment}
                                onNext={() => setStep(6)}
                                onBack={() => setStep(4)}
                                onEditSchedule={(item) => setEditingCartItem(item)}
                            />
                        )}

                        {/* STEP 6: CANCELLATION POLICY */}
                        {step === 6 && (
                            <CheckoutStep6Cancellation
                                cartItems={cartItems}
                                cancellationAgreed={cancellationAgreed}
                                onToggleAgreement={setCancellationAgreed}
                                onNext={() => setStep(7)}
                                onBack={() => setStep(5)}
                            />
                        )}

                        {/* STEP 7: LEGAL & PAYMENT */}
                        {step === 7 && (
                            <CheckoutStep4LegalPayment
                                cartItems={cartItems}
                                projectAssignments={projectAssignments}
                                totalAmount={totalAmount}
                                paymentMethodId={paymentMethodId}
                                onSelectPaymentMethod={setPaymentMethodId}
                                savedPaymentMethods={savedPaymentMethods}
                                onConfirmBooking={handleConfirmBooking}
                                processing={processing}
                                onBack={() => setStep(6)}
                            />
                        )}
                    </div>

                    {/* Right Column (4 cols): Sticky Order Summary Rail */}
                    <div className="lg:col-span-4">
                        <CheckoutOrderSummary
                            cartItems={cartItems}
                            projectAssignments={projectAssignments}
                            step={step}
                            totalAmount={totalAmount}
                        />
                    </div>
                </div>
            )}

            {/* Edit Schedule Modal (VIEW PROFILE > RIGHT PANEL Details) */}
            <EditScheduleModal
                open={!!editingCartItem}
                onClose={() => setEditingCartItem(null)}
                cartItem={editingCartItem}
                onSaveSuccess={async () => {
                    await initCheckout();
                    toast({
                        title: "Schedule & Scope Updated",
                        description: "Worker schedule and scope changes have been saved.",
                    });
                }}
            />
        </div>
    );
}

export default function CheckoutPage() {
    return (
        <Suspense fallback={<div className="p-16 flex justify-center"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>}>
            <CheckoutContent />
        </Suspense>
    );
}
