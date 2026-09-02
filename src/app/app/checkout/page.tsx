"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
    CheckCircle2, ChevronLeft, Loader2, AlertCircle, AlertTriangle,
    Briefcase, Calendar, ShieldCheck, FileText, ExternalLink, ShieldAlert, CreditCard, Building2
} from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { CartItem } from "@/types";
import { CheckoutStripeProvider } from "@/components/checkout/stripe-checkout-form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// ─── Lender Insurance Review Panel ───────────────────────────────────────────
function LenderInsuranceReview({
    lenderInsurance,
    approved,
    onApprove,
}: {
    lenderInsurance: any[];
    approved: boolean;
    onApprove: (val: boolean) => void;
}) {
    const formatDate = (d: string) => new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

    const isExpired = (d: string) => {
        const exp = new Date(d);
        const ninetyNineYear = new Date('2090-01-01');
        return exp > ninetyNineYear ? false : exp < new Date();
    };

    const isExpiringSoon = (d: string) => {
        const exp = new Date(d);
        const ninetyNineYear = new Date('2090-01-01');
        if (exp > ninetyNineYear) return false;
        const thirtyDays = new Date();
        thirtyDays.setDate(thirtyDays.getDate() + 30);
        return exp < thirtyDays && exp >= new Date();
    };

    if (lenderInsurance.length === 0) {
        return (
            <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
                <AlertCircle className="text-red-500 mt-0.5 shrink-0" size={18} />
                <p className="text-sm text-red-700 font-medium">
                    Could not load lender insurance documents. Please contact support if this persists.
                </p>
            </div>
        );
    }

    return (
        <div className="space-y-5">
            <p className="text-sm text-text-tertiary">
                Before completing your payment, you must review and confirm that you have seen the Lending Company's insurance credentials. This is a Trust & Confirm process.
            </p>

            {lenderInsurance.map((lender: any) => (
                <div key={lender.company_id} className="border border-card-border rounded-lg overflow-hidden">
                    <div className="bg-gray-50 px-4 py-3 border-b border-card-border flex items-center gap-2">
                        <ShieldCheck size={16} className="text-primary" />
                        <h4 className="font-semibold text-gray-900 text-sm">{lender.company_name}</h4>
                    </div>

                    {lender.policies.length === 0 ? (
                        <div className="p-4">
                            <div className="flex items-center gap-2 text-red-600">
                                <ShieldAlert size={16} />
                                <p className="text-sm font-medium">No active insurance policies found for this company.</p>
                            </div>
                        </div>
                    ) : (
                        <div className="divide-y divide-table-border">
                            {lender.policies.map((policy: any) => {
                                const isSelfCertified = policy.is_self_certified_by_lender;
                                const expired = !isSelfCertified && isExpired(policy.expiration_date);
                                const expiringSoon = !isSelfCertified && isExpiringSoon(policy.expiration_date);

                                return (
                                    <div key={policy.id} className="p-4 space-y-2">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <FileText size={14} className="text-text-tertiary shrink-0 mt-0.5" />
                                                <span className="text-sm font-semibold text-gray-800">
                                                    {policy.insurance_type === 'General_Liability'
                                                        ? 'General Liability'
                                                        : policy.insurance_type === 'Workers_Compensation'
                                                        ? "Workers' Compensation"
                                                        : policy.insurance_type}
                                                </span>
                                            </div>
                                            {isSelfCertified ? (
                                                <span className="text-[10px] font-bold tracking-wide bg-purple-100 text-purple-700 rounded px-2 py-0.5 shrink-0">Self-Attested</span>
                                            ) : expired ? (
                                                <span className="text-[10px] font-bold tracking-wide bg-red-100 text-red-700 rounded px-2 py-0.5 shrink-0">Expired</span>
                                            ) : expiringSoon ? (
                                                <span className="text-[10px] font-bold tracking-wide bg-yellow-100 text-yellow-700 rounded px-2 py-0.5 shrink-0">Expiring Soon</span>
                                            ) : (
                                                <span className="text-[10px] font-bold tracking-wide bg-green-100 text-green-700 rounded px-2 py-0.5 shrink-0">Active</span>
                                            )}
                                        </div>

                                        {isSelfCertified ? (
                                            <div className="pl-5 space-y-1">
                                                <p className="text-xs text-text-secondary">
                                                    This company has self-attested that they qualify for a {
                                                        policy.insurance_type === 'General_Liability'
                                                            ? 'General Liability'
                                                            : policy.insurance_type === 'Workers_Compensation'
                                                            ? "Workers' Compensation"
                                                            : policy.insurance_type
                                                    } exemption in their state.
                                                </p>
                                                <p className="text-[11px] text-text-tertiary font-medium italic">
                                                    ℹ️ Exemption declared — no document upload required.
                                                </p>
                                            </div>
                                        ) : (
                                            <div className="pl-5 space-y-1">
                                                <p className="text-xs text-text-secondary">
                                                    Expires: <span className={`font-medium ${expired ? 'text-red-600' : expiringSoon ? 'text-yellow-600' : 'text-text-secondary'}`}>
                                                        {formatDate(policy.expiration_date)}
                                                    </span>
                                                </p>
                                                {policy.document_url && (
                                                    <a
                                                        href={policy.document_url}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="text-xs text-primary hover:text-primary flex items-center gap-1 underline"
                                                    >
                                                        <ExternalLink size={11} /> View Document
                                                    </a>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            ))}

            <div className="flex items-start gap-3 p-4 bg-primary/5 rounded-lg border border-primary/20 mt-2">
                <Checkbox
                    id="insurance-approval"
                    checked={approved}
                    onCheckedChange={(v) => onApprove(v as boolean)}
                    className="mt-0.5"
                />
                <label htmlFor="insurance-approval" className="text-sm text-primary font-medium cursor-pointer leading-snug">
                    I confirm that I have reviewed the Lending Company's insurance credentials above and I approve them to proceed with this booking. I understand this is a Trust & Confirm policy.
                </label>
            </div>
        </div>
    );
}

// ─── Main Checkout Content ────────────────────────────────────────────────────
function CheckoutContent() {
    const router = useRouter();
    const { toast } = useToast();
    const [step, setStep] = useState(1); // 1=Details, 2=Terms, 3=Insurance, 4=Credentials, 5=Payment, 6=Success
    const [loading, setLoading] = useState(true);
    const [processing, setProcessing] = useState(false);
    const [cartItems, setCartItems] = useState<CartItem[]>([]);
    const [projects, setProjects] = useState<any[]>([]);
    const [selectedProjectId, setSelectedProjectId] = useState<string>('');
    const [paymentMethodId, setPaymentMethodId] = useState<string | null>(null);
    const [bookingType, setBookingType] = useState('Short-Term');
    const [agreedToTerms, setAgreedToTerms] = useState(false);

    // Scope of Work State (Legal.md §6 & §7)
    const [selectedRole, setSelectedRole] = useState<string>('');
    const [selectedSector, setSelectedSector] = useState<string>('');
    const [selectedProjectType, setSelectedProjectType] = useState<string>('');
    const [availableRoles, setAvailableRoles] = useState<string[]>([]);
    const [availableSectors, setAvailableSectors] = useState<string[]>([]);
    const [availableProjectTypes, setAvailableProjectTypes] = useState<string[]>([]);

    // Insurance review state
    const [lenderInsurance, setLenderInsurance] = useState<any[]>([]);
    const [insuranceLoading, setInsuranceLoading] = useState(false);
    const [insuranceApproved, setInsuranceApproved] = useState(false);
    const [checkoutError, setCheckoutError] = useState<string | null>(null);

    // Credentials review state
    const [credsApproved, setCredsApproved] = useState(false);

    // Payment method state
    const [savedPaymentMethods, setSavedPaymentMethods] = useState<any[]>([]);
    const [cardsLoading, setCardsLoading] = useState(false);
    const [useNewCard, setUseNewCard] = useState(false);

    useEffect(() => {
        fetchCart();
        fetchPaymentMethods();
    }, []);

    const fetchPaymentMethods = async () => {
        setCardsLoading(true);
        try {
            const res = await fetch("/api/stripe/payment-methods");
            if (res.ok) {
                const data = await res.json();
                const methods = data.paymentMethods || [];
                setSavedPaymentMethods(methods);
                
                // Auto-select the first card if available
                if (methods.length > 0) {
                    setPaymentMethodId(methods[0].id);
                } else {
                    setUseNewCard(true);
                }
            }
        } catch (error) {
            console.error("Failed to load payment methods", error);
            setUseNewCard(true);
        } finally {
            setCardsLoading(false);
        }
    };

    const fetchCart = async () => {
        try {
            const res = await fetch("/api/cart");
            if (res.ok) {
                const data = await res.json();
                setCartItems(data);

                if (data.length > 0 && data[0].project_id) {
                    setSelectedProjectId(data[0].project_id);
                }

                if (data.length > 0 && data[0].start_date && data[0].end_date) {
                    const start = new Date(data[0].start_date);
                    const end = new Date(data[0].end_date);
                    const diffDays = Math.ceil(Math.abs(end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
                    setBookingType(diffDays >= 28 ? 'Long-Term' : 'Short-Term');
                }

                // Extract verified roles, sectors, and project types from worker profile (Legal.md §6)
                const allRoles: string[] = [];
                const allSectors: string[] = [];
                const allProjectTypes: string[] = [];

                data.forEach((item: any) => {
                    (item.employee_roles || []).forEach((r: any) => {
                        const roleLabel = r.role_name ? (r.trade_name ? `${r.role_name} (${r.trade_name})` : r.role_name) : (r.trade_name || 'Worker');
                        if (!allRoles.includes(roleLabel)) allRoles.push(roleLabel);
                        (r.specialties || []).forEach((spec: string) => {
                            const specLabel = `${roleLabel} - ${spec}`;
                            if (!allRoles.includes(specLabel)) allRoles.push(specLabel);
                        });
                        (r.sectors || []).forEach((sec: string) => {
                            const normalized = sec.charAt(0).toUpperCase() + sec.slice(1);
                            if (!allSectors.includes(normalized)) allSectors.push(normalized);
                        });
                        (r.project_types || []).forEach((pt: string) => {
                            const formatted = pt.split('_').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
                            if (!allProjectTypes.includes(formatted)) allProjectTypes.push(formatted);
                        });
                    });
                    if (allRoles.length === 0 && item.employee_profile?.trade) {
                        allRoles.push(item.employee_profile.trade);
                    }
                });

                const finalRoles = allRoles.length > 0 ? allRoles : ['Journeyman Electrician', 'Apprentice Electrician', 'General Construction Worker'];
                const finalSectors = allSectors.length > 0 ? allSectors : ['Commercial', 'Residential', 'Industrial'];
                const finalProjectTypes = allProjectTypes.length > 0 ? allProjectTypes : ['New Construction', 'Remodeling (Retrofit)', 'Service & Repair'];

                setAvailableRoles(finalRoles);
                setAvailableSectors(finalSectors);
                setAvailableProjectTypes(finalProjectTypes);

                setSelectedRole(prev => prev || finalRoles[0]);
                setSelectedSector(prev => prev || finalSectors[0]);
                setSelectedProjectType(prev => prev || finalProjectTypes[0]);

                if (data.length > 0) {
                    await fetchProjects((data[0] as any).borrower_company_id);
                }
            }
        } catch (error) {
            toast({ title: "Error", description: "Failed to load checkout details.", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    };

    const fetchProjects = async (companyId: string) => {
        try {
            const res = await fetch(`/api/projects/list?companyId=${companyId}`);
            if (res.ok) {
                const data = await res.json();
                setProjects(data);
            }
        } catch (error) {
            console.error("Failed to fetch projects", error);
        }
    };

    const fetchLenderInsurance = async () => {
        setInsuranceLoading(true);
        try {
            const res = await fetch("/api/cart/lender-insurance");
            if (res.ok) {
                const data = await res.json();
                setLenderInsurance(data.lenderInsurance || []);
            } else {
                toast({ title: "Error", description: "Failed to load lender insurance documents.", variant: "destructive" });
            }
        } catch (err) {
            toast({ title: "Error", description: "Failed to load lender insurance documents.", variant: "destructive" });
        } finally {
            setInsuranceLoading(false);
        }
    };

    // Step navigation with validation
    const proceedToInsuranceReview = () => {
        setCheckoutError(null);
        if (!selectedProjectId) {
            toast({ title: "Project Required", description: "Please select a project to proceed.", variant: "destructive" });
            return;
        }
        fetchLenderInsurance();
        setStep(3);
    };

    const proceedToCredentials = () => {
        setCheckoutError(null);
        if (!insuranceApproved) {
            toast({ title: "Approval Required", description: "You must review and approve the Lender's insurance before proceeding.", variant: "destructive" });
            return;
        }
        setStep(4);
    };

    const proceedToPayment = () => {
        setCheckoutError(null);
        if (!credsApproved) {
            toast({ title: "Approval Required", description: "You must review and acknowledge worker credentials before proceeding.", variant: "destructive" });
            return;
        }
        setStep(5);
    };

    const handleConfirm = async () => {
        if (!paymentMethodId) {
            toast({ title: "Payment Required", description: "Please save a payment method first.", variant: "destructive" });
            return;
        }

        if (!agreedToTerms) {
            toast({ title: "Agreement Required", description: "Please agree to the Master Service Agreement and Privacy Policy.", variant: "destructive" });
            return;
        }

        if (!insuranceApproved) {
            toast({ title: "Insurance Approval Required", description: "You must approve the Lender's insurance.", variant: "destructive" });
            return;
        }

        setCheckoutError(null);
        setProcessing(true);
        try {
            const res = await fetch("/api/bookings/checkout", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    paymentMethodId,
                    bookingType,
                    projectId: selectedProjectId,
                    roleTitle: selectedRole || null,
                    sector: selectedSector || null,
                    projectType: selectedProjectType || null,
                })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Checkout failed");

            setStep(6);
        } catch (error: any) {
            setCheckoutError(error.message);
        } finally {
            setProcessing(false);
        }
    };

    // Totals
    const totalWeeklyEst = cartItems.reduce((sum, item) => {
        const diffDays = Math.ceil(Math.abs(new Date(item.end_date).getTime() - new Date(item.start_date).getTime()) / (1000 * 60 * 60 * 24)) + 1;
        return sum + (item.hourly_rate * 1.30 * diffDays * 8);
    }, 0);

    const serviceFeeEst = cartItems.reduce((sum, item) => {
        const diffDays = Math.ceil(Math.abs(new Date(item.end_date).getTime() - new Date(item.start_date).getTime()) / (1000 * 60 * 60 * 24)) + 1;
        return sum + (item.hourly_rate * 0.30 * diffDays * 8);
    }, 0);

    // ── Step 6: Success ──
    if (step === 6) {
        return (
            <div className="w-full text-center space-y-dynamic pt-12">
                <div className="h-20 w-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-6">
                    <CheckCircle2 size={40} />
                </div>
                <h1 className="text-3xl font-bold text-gray-900">Booking Submitted!</h1>
                <p className="text-text-tertiary max-w-md mx-auto">
                    Your booking is now <strong>Pending</strong> while the Lending Company reviews and approves your credentials. You will be notified once they confirm.
                </p>
                <div className="pt-8 flex gap-4 justify-center">
                    <Button variant="outline" onClick={() => router.push('/app/marketplace')}>Browse More Employees</Button>
                    <Button  onClick={() => router.push('/app/bookings')}>View My Bookings</Button>
                </div>
            </div>
        );
    }

    if (loading) return <div className="p-12 flex justify-center"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>;

    if (cartItems.length === 0) {
        return (
            <div className="w-full text-center pt-12 space-y-dynamic">
                <AlertCircle className="h-12 w-12 text-yellow-500 mx-auto" />
                <h2 className="text-xl font-bold">Your cart is empty</h2>
                <Button variant="outline" onClick={() => router.push('/app/marketplace')}>Return to Marketplace</Button>
            </div>
        );
    }

    // Step indicator config
    const steps = [
        { num: 1, label: "Project" },
        { num: 2, label: "Terms" },
        { num: 3, label: "Insurance" },
        { num: 4, label: "Credentials" },
        { num: 5, label: "Payment" },
    ];

    return (
        <div className="w-full space-y-dynamic">
            <button 
                onClick={() => {
                    setCheckoutError(null);
                    if (step === 5) setStep(4);
                    else if (step === 4) setStep(3);
                    else if (step > 1) setStep(step - 1);
                    else router.back();
                }} 
                className="flex items-center text-sm text-text-secondary hover:text-gray-900 transition-colors"
            >
                <ChevronLeft size={16} className="mr-1" /> {step > 1 ? "Back" : "Cancel & Return"}
            </button>

            <h1 className="text-2xl font-bold text-gray-900">Complete Your Booking</h1>

            {/* Step Progress Bar */}
            <div className="flex items-center gap-0 mb-6">
                {steps.map((s, i) => (
                    <div key={s.num} className={`flex items-center ${i < steps.length - 1 ? 'flex-1' : ''}`}>
                        <div className={`flex items-center gap-2 shrink-0 ${step === s.num ? 'text-primary' : step > s.num ? 'text-green-600' : 'text-text-tertiary'}`}>
                            <div className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold border-2 transition-all
                                ${step === s.num ? 'border-primary bg-primary/5 text-primary' :
                                  step > s.num ? 'border-green-500 bg-green-50 text-green-600' :
                                  'border-table-border bg-white text-text-tertiary'}`}>
                                {step > s.num ? '✓' : s.num}
                            </div>
                            <span className="text-xs font-semibold hidden sm:inline whitespace-nowrap">{s.label}</span>
                        </div>
                        {i < steps.length - 1 && <div className={`flex-1 h-px mx-4 ${step > s.num ? 'bg-green-400' : 'bg-gray-200'}`} />}
                    </div>
                ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Left Column */}
                <div className="lg:col-span-2">

                    {/* ── STEP 1: Project Details ── */}
                    {step === 1 && (
                        <Card className="border border-card-border bg-white rounded-2xl shadow-sm p-6 sm:p-8 flex flex-col">
                            <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
                                <span className="h-6 w-6 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs mr-2">1</span>
                                Project Details
                            </h2>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label>Select Project</Label>
                                    {projects.length === 0 ? (
                                        <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-md text-sm text-yellow-800 flex flex-col space-y-2">
                                            <p className="font-medium flex items-center"><AlertCircle className="w-4 h-4 mr-2" />No projects available</p>
                                            <p className="text-xs">You must create a project before you can book employees.</p>
                                            <Button variant="outline" size="sm" className="w-full mt-2" onClick={() => router.push('/app/projects')}>
                                                Create a Project
                                            </Button>
                                        </div>
                                    ) : (
                                        <Select value={selectedProjectId} onValueChange={setSelectedProjectId}>
                                            <SelectTrigger className="w-full bg-white"><SelectValue placeholder="Select a project" /></SelectTrigger>
                                            <SelectContent>
                                                {projects.map(proj => <SelectItem key={proj.id} value={proj.id}>{proj.name}</SelectItem>)}
                                            </SelectContent>
                                        </Select>
                                    )}
                                </div>
                                <div className="space-y-2">
                                    <Label>Duration</Label>
                                    <div className="p-3 bg-gray-50 border border-card-border rounded-md text-sm font-medium text-gray-900">
                                        {cartItems[0]?.start_date ? `${new Date(cartItems[0].start_date).toLocaleDateString()} - ${new Date(cartItems[0].end_date).toLocaleDateString()}` : 'Custom Dates'}
                                    </div>
                                </div>
                                <div className="col-span-1 md:col-span-2 space-y-2">
                                    <Label>Site Address</Label>
                                    <div className="p-3 bg-gray-50 border border-card-border rounded-md text-sm text-text-secondary">
                                        {projects.find(p => p.id === selectedProjectId)?.address || "No address provided for selected project"}
                                    </div>
                                </div>
                            </div>
                            <div className="mt-auto pt-6 flex justify-end">
                                <Button onClick={() => setStep(2)} disabled={!selectedProjectId}>
                                    Next: Booking Terms →
                                </Button>
                            </div>
                        </Card>
                    )}

                    {/* ── STEP 2: Booking Terms ── */}
                    {step === 2 && (
                        <Card className="border border-card-border bg-white rounded-2xl shadow-sm p-6 sm:p-8 flex flex-col">
                            <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
                                <span className="h-6 w-6 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs mr-2">2</span>
                                Booking Terms
                            </h2>
                            <div className="space-y-4">
                                <p className="text-sm text-text-tertiary">Your booking terms have been automatically determined based on the duration of your selected dates.</p>
                                <div className="flex items-center gap-4 p-4 rounded-lg border border-primary/20 bg-blue-50/30">
                                    <div className="h-10 w-10 flex items-center justify-center rounded-full bg-primary/10 text-primary">
                                        {bookingType === 'Long-Term' ? <Briefcase size={20} /> : <Calendar size={20} />}
                                    </div>
                                    <div>
                                        <h4 className="font-bold text-primary">{bookingType} Contract</h4>
                                        <p className="text-xs text-primary">
                                            {bookingType === 'Long-Term' ? "Extended engagement (4+ weeks)." : "Short-term engagement (< 4 weeks)."}
                                        </p>
                                    </div>
                                    <div className="ml-auto">
                                        <span className="text-[10px] font-bold tracking-wider bg-primary text-primary-foreground px-2 py-1 rounded">Auto-Assigned</span>
                                    </div>
                                </div>

                                {/* Scope of Work Designation — Legal.md §6 & §7 */}
                                <div className="border border-card-border rounded-lg p-4 space-y-3 bg-white">
                                    <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider">Scope of Work Designation</h4>
                                    <p className="text-xs text-text-tertiary">Select the project scope details to be recorded in the Secondment Work Order agreement (restricted to verified worker profile selections).</p>
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        <div className="space-y-1">
                                            <Label className="text-xs font-semibold text-gray-700">Role / Specialty</Label>
                                            <Select value={selectedRole} onValueChange={setSelectedRole}>
                                                <SelectTrigger className="w-full h-8 text-xs bg-white border-card-border">
                                                    <SelectValue placeholder="Select verified role" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {availableRoles.map(r => (
                                                        <SelectItem key={r} value={r} className="text-xs">{r}</SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-xs font-semibold text-gray-700">Sector</Label>
                                            <Select value={selectedSector} onValueChange={setSelectedSector}>
                                                <SelectTrigger className="w-full h-8 text-xs bg-white border-card-border">
                                                    <SelectValue placeholder="Select sector" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {availableSectors.map(s => (
                                                        <SelectItem key={s} value={s} className="text-xs">{s}</SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-xs font-semibold text-gray-700">Project Type</Label>
                                            <Select value={selectedProjectType} onValueChange={setSelectedProjectType}>
                                                <SelectTrigger className="w-full h-8 text-xs bg-white border-card-border">
                                                    <SelectValue placeholder="Select project type" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {availableProjectTypes.map(pt => (
                                                        <SelectItem key={pt} value={pt} className="text-xs">{pt}</SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </div>
                                </div>

                                {/* Dynamic Business Hours & SLA Callout — Legal.md §2 */}
                                {(() => {
                                    const lender = (cartItems[0] as any)?.lender_company;
                                    const tz = lender?.timezone || 'America/Chicago';
                                    const bStart = lender?.business_hours_start?.slice(0, 5) || '05:00';
                                    const bEnd = lender?.business_hours_end?.slice(0, 5) || '16:00';
                                    
                                    const now = new Date();
                                    const formatter = new Intl.DateTimeFormat('en-US', {
                                        timeZone: tz,
                                        hour: 'numeric',
                                        minute: 'numeric',
                                        hour12: false,
                                    });
                                    const timeStr = formatter.format(now);
                                    const parts = timeStr.split(':');
                                    const currentHour = parseInt(parts[0], 10) || 0;
                                    const currentMinute = parseInt(parts[1], 10) || 0;
                                    const currentTimeVal = currentHour * 60 + currentMinute;
                                    
                                    const [startH, startM] = bStart.split(':').map((n: string) => parseInt(n, 10) || 0);
                                    const [endH, endM] = bEnd.split(':').map((n: string) => parseInt(n, 10) || 0);
                                    const startTimeVal = startH * 60 + startM;
                                    const endTimeVal = endH * 60 + endM;
                                    
                                    const isWithinHours = currentTimeVal >= startTimeVal && currentTimeVal < endTimeVal;
                                    const slaDurationMins = bookingType === 'SAME_DAY_EMERGENCY' ? 30 : 60;
                                    
                                    return (
                                        <div className={`p-3.5 rounded-lg space-y-1.5 border ${isWithinHours ? 'bg-blue-50/70 border-blue-200' : 'bg-amber-50/70 border-amber-200'}`}>
                                            <div className={`flex items-center gap-1.5 text-xs font-bold ${isWithinHours ? 'text-blue-900' : 'text-amber-900'}`}>
                                                {isWithinHours ? (
                                                    <>
                                                        <ShieldCheck size={14} className="shrink-0 text-blue-700" />
                                                        Lender Business Hours Active — {bStart} to {bEnd} ({tz})
                                                    </>
                                                ) : (
                                                    <>
                                                        <AlertTriangle size={14} className="shrink-0 text-amber-700" />
                                                        Notice: Lender is currently outside of Business Hours
                                                    </>
                                                )}
                                            </div>
                                            <p className={`text-xs leading-relaxed ${isWithinHours ? 'text-blue-800' : 'text-amber-800'}`}>
                                                {isWithinHours ? (
                                                    <>Lender is currently within operating hours ({bStart} – {bEnd} {tz}). SLA response countdown is active with an expected decision within <strong>{slaDurationMins} minutes</strong> of submission.</>
                                                ) : (
                                                    <>Their approval window will begin at <strong>{bStart} ({tz})</strong>. The SLA clock will start at that time, and a decision is expected within <strong>{slaDurationMins} minutes</strong> of opening.</>
                                                )}
                                            </p>
                                        </div>
                                    );
                                })()}
                            </div>
                            <div className="mt-auto pt-6 flex justify-end">
                                <Button onClick={proceedToInsuranceReview}>
                                    Next: Review Lender Insurance →
                                </Button>
                            </div>
                        </Card>
                    )}

                    {/* ── STEP 3: Lender Insurance Review ── */}
                    {step === 3 && (
                        <Card className="border border-card-border bg-white rounded-2xl shadow-sm p-6 sm:p-8 flex flex-col">
                            <h2 className="text-lg font-bold text-gray-900 mb-1 flex items-center">
                                <span className="h-6 w-6 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs mr-2">3</span>
                                Review Lender's Insurance
                            </h2>
                            <p className="text-xs text-text-tertiary mb-4 ml-8">Required before payment — Trust & Confirm policy</p>

                            {insuranceLoading ? (
                                <div className="flex items-center justify-center py-12"><Loader2 className="animate-spin h-6 w-6 text-primary" /></div>
                            ) : (
                                <LenderInsuranceReview
                                    lenderInsurance={lenderInsurance}
                                    approved={insuranceApproved}
                                    onApprove={setInsuranceApproved}
                                />
                            )}

                            <div className="mt-auto pt-6 flex justify-end">
                                <Button onClick={proceedToCredentials} disabled={!insuranceApproved || insuranceLoading} >
                                    Next: Verify Worker Credentials →
                                </Button>
                            </div>
                        </Card>
                    )}

                    {/* ── STEP 4: Worker Credentials ── */}
                    {step === 4 && (
                        <Card className="border border-card-border bg-white rounded-2xl shadow-sm p-6 sm:p-8 flex flex-col">
                            <h2 className="text-lg font-bold text-gray-900 mb-1 flex items-center">
                                <span className="h-6 w-6 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs mr-2">4</span>
                                Worker Credentials &amp; Company
                            </h2>
                            <p className="text-xs text-text-tertiary mb-5 ml-8">Review certifications and confirm the lending company before payment.</p>

                            <div className="space-y-5">
                                {cartItems.map((item: any) => {
                                    const name = item.employee_user?.full_name || "Worker";
                                    const certs = item.certifications || item.employee_profile?.certifications || [];
                                    const companyName = item.lender_company?.name || "Verified Partner";
                                    return (
                                        <div key={item.id} className="border border-card-border rounded-xl overflow-hidden">
                                            <div className="bg-gray-50 px-4 py-3 border-b border-card-border flex items-center justify-between">
                                                <div className="flex items-center gap-2">
                                                    <div className="h-8 w-8 rounded-full bg-gray-800 text-white flex items-center justify-center text-xs font-bold">
                                                        {name.charAt(0)}
                                                    </div>
                                                    <div>
                                                        <p className="font-bold text-gray-900 text-sm">{name}</p>
                                                        <p className="text-xs text-text-secondary flex items-center gap-1">
                                                            <Building2 size={10} /> {companyName}
                                                        </p>
                                                    </div>
                                                </div>
                                                <span className="text-[10px] font-bold tracking-wide bg-green-100 text-green-700 px-2 py-0.5 rounded">Company Revealed</span>
                                            </div>
                                            <div className="p-4">
                                                {certs.length === 0 ? (
                                                    <p className="text-sm text-text-tertiary">No certifications on file.</p>
                                                ) : (
                                                    <div className="space-y-2">
                                                        <p className="text-xs font-semibold text-text-secondary tracking-wide">Certifications</p>
                                                        {certs.map((cert: any, idx: number) => (
                                                            <div key={idx} className="flex items-center justify-between py-1.5 border-b border-gray-50 last:border-0">
                                                                <div className="flex items-center gap-2">
                                                                    <ShieldCheck size={13} className="text-primary shrink-0" />
                                                                    <span className="text-sm text-gray-800">{cert.name || cert.custom_name}</span>
                                                                </div>
                                                                {cert.document_url && (
                                                                    <a href={cert.document_url} target="_blank" rel="noopener noreferrer"
                                                                        className="text-xs text-primary hover:underline flex items-center gap-1">
                                                                        <ExternalLink size={11} /> View PDF
                                                                    </a>
                                                                )}
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}

                                <div className="flex items-start gap-3 p-4 bg-primary/5 rounded-lg border border-primary/20">
                                    <Checkbox
                                        id="creds-ok"
                                        checked={credsApproved}
                                        onCheckedChange={v => setCredsApproved(v as boolean)}
                                        className="mt-0.5"
                                    />
                                    <label htmlFor="creds-ok" className="text-sm text-primary font-medium cursor-pointer leading-snug">
                                        I confirm I have reviewed the worker certifications and the lending company above.
                                    </label>
                                </div>
                            </div>

                            <div className="mt-auto pt-6 flex justify-end">
                                <Button onClick={proceedToPayment} disabled={!credsApproved} >
                                    Next: Payment →
                                </Button>
                            </div>
                        </Card>
                    )}

                    {/* ── STEP 5: Payment ── */}
                    {step === 5 && (
                        <Card className="border border-card-border bg-white rounded-2xl shadow-sm p-6 sm:p-8 flex flex-col">
                            <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
                                <span className="h-6 w-6 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs mr-2">5</span>
                                Payment Method
                            </h2>

                            <p className="text-sm text-text-tertiary mb-5">
                                Your card will be authorized but <strong>not charged</strong> until the Lending Company approves the booking.
                            </p>

                            {cardsLoading ? (
                                <div className="flex items-center justify-center py-6">
                                    <Loader2 className="animate-spin h-6 w-6 text-primary" />
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {savedPaymentMethods.length > 0 && (
                                        <div className="space-y-3">
                                            {savedPaymentMethods.map((pm) => (
                                                <div 
                                                    key={pm.id} 
                                                    onClick={() => {
                                                        setPaymentMethodId(pm.id);
                                                        setUseNewCard(false);
                                                    }}
                                                    className={`border rounded-lg p-4 cursor-pointer flex items-center gap-3 transition-colors ${
                                                        paymentMethodId === pm.id && !useNewCard 
                                                            ? 'border-primary bg-primary/5 ring-1 ring-primary' 
                                                            : 'border-card-border hover:border-primary/20 bg-white'
                                                    }`}
                                                >
                                                    <div className={`h-4 w-4 rounded-full border flex items-center justify-center ${
                                                        paymentMethodId === pm.id && !useNewCard ? 'border-primary' : 'border-table-border'
                                                    }`}>
                                                        {paymentMethodId === pm.id && !useNewCard && <div className="h-2 w-2 rounded-full bg-primary" />}
                                                    </div>
                                                    <div className="bg-gray-100 p-2 rounded-md border border-card-border">
                                                        <CreditCard size={18} className="text-text-tertiary" />
                                                    </div>
                                                    <div>
                                                        <p className="text-sm font-semibold text-gray-900 capitalize">
                                                            {pm.brand} •••• {pm.last4}
                                                        </p>
                                                        <p className="text-xs text-text-secondary">Exp {pm.exp_month}/{pm.exp_year}</p>
                                                    </div>
                                                </div>
                                            ))}
                                            
                                            <div 
                                                onClick={() => setUseNewCard(true)}
                                                className={`border rounded-lg p-4 cursor-pointer flex items-center gap-3 transition-colors ${
                                                    useNewCard 
                                                        ? 'border-primary bg-primary/5 ring-1 ring-primary' 
                                                        : 'border-card-border hover:border-primary/20 bg-white'
                                                }`}
                                            >
                                                <div className={`h-4 w-4 rounded-full border flex items-center justify-center ${
                                                    useNewCard ? 'border-primary' : 'border-table-border'
                                                }`}>
                                                    {useNewCard && <div className="h-2 w-2 rounded-full bg-primary" />}
                                                </div>
                                                <div className="font-medium text-sm text-gray-900">Add a new payment method</div>
                                            </div>
                                        </div>
                                    )}

                                    {useNewCard && (
                                        <div className="pt-4 border-t border-gray-100">
                                            {paymentMethodId && !savedPaymentMethods.some(pm => pm.id === paymentMethodId) ? (
                                                <div className="bg-green-50 text-green-800 p-4 rounded-md border border-green-200 flex items-center">
                                                    <CheckCircle2 className="h-5 w-5 mr-2" />
                                                    New Payment Method Saved Successfully.
                                                </div>
                                            ) : (
                                                <CheckoutStripeProvider onSuccess={(id) => {
                                                    setPaymentMethodId(id);
                                                }} />
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Secondment Work Order (SWO) Statutory Addendum Notice (Spec Section 1 & 8) */}
                            {(() => {
                                const activeProj = projects.find(p => p.id === selectedProjectId);
                                const stateUpper = (activeProj?.state || 'MN').trim().toUpperCase();
                                const isWI = stateUpper === 'WI' || stateUpper === 'WISCONSIN';
                                return (
                                    <div className="mt-6 p-4 rounded-lg bg-blue-50/70 border border-blue-200/80 space-y-2">
                                        <div className="flex items-center justify-between">
                                            <span className="text-xs font-bold text-blue-900 flex items-center gap-1.5">
                                                📜 Secondment Work Order (SWO) — {isWI ? 'Wisconsin (WI)' : 'Minnesota (MN)'} Statutory Addendum
                                            </span>
                                            <span className="text-[10px] bg-blue-200/70 text-blue-900 font-semibold px-2 py-0.5 rounded-full">
                                                {isWI ? 'Wis. Stat. § 102.29(7)' : 'Minn. Stat. § 176.061'}
                                            </span>
                                        </div>
                                        <p className="text-[11px] text-blue-800 leading-relaxed italic">
                                            {isWI
                                                ? '"This Secondment Addendum is executed pursuant to Wis. Stat. § 102.29(7). The parties expressly agree that: (1) the Dispatched Worker has consented to work for the Borrowing Company; (2) the Dispatched Worker has entered upon the work of the Borrowing Company; (3) the Borrowing Company possesses the exclusive right to direct and control the details of the work; and (4) the work performed is primarily for the benefit of the Borrowing Company. Continuous placements are subject to a 3-business-day recall."'
                                                : '"This Secondment Addendum is executed pursuant to Minn. Stat. § 176.061 and the Minnesota Loaned Servant Doctrine (Danek v. Meldrum Mfg. Co.). Borrowing Company and Lending Company agree that the Dispatched Worker is in a dual-employment status. To the fullest extent permitted by law, Lending Company and Borrowing Company mutually waive any non-contractual third-party contribution or indemnity claims arising out of employee injury (expressly waiving non-contractual claims under Lambertson v. Cincinnati Corp.). Continuous placements are subject to a 3-business-day recall."'}
                                        </p>
                                    </div>
                                );
                            })()}

                            <div className="mt-auto pt-6 space-y-4">
                                <div className="flex items-start space-x-3">
                                    <Checkbox
                                        id="terms"
                                        checked={agreedToTerms}
                                        onCheckedChange={(checked) => setAgreedToTerms(checked as boolean)}
                                        className="mt-1"
                                    />
                                    <div className="space-y-1 leading-none">
                                        <label htmlFor="terms" className="text-sm font-medium cursor-pointer text-gray-900">
                                            I agree to the Secondment Work Order & Terms
                                        </label>
                                        <p className="text-xs text-text-secondary">
                                            By authorizing payment, I execute the <strong>Secondment Work Order (SWO)</strong> including the state statutory rider above, and adhere to the <a href="/terms" target="_blank" className="underline text-primary hover:text-primary">Master Secondment Agreement (CToU)</a> and <a href="/privacy" target="_blank" className="underline text-primary hover:text-primary">Privacy Policy</a>.
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </Card>
                    )}
                </div>

                {/* Right Column - Order Summary (always visible) */}
                <div className="h-fit">
                    <Card className="border border-card-border bg-white rounded-2xl shadow-sm p-6 flex flex-col">
                        <h3 className="font-bold text-gray-900 mb-4">Order Summary</h3>
                        <div className="space-y-4 mb-6 pb-6 border-b border-card-border max-h-60 overflow-y-auto">
                            {cartItems.map(item => {
                                const fullName = (item as any).employee_user?.full_name || 'Employee';
                                const parts = fullName.split(' ');
                                const maskedName = parts[0] + (parts[1] ? ` ${parts[1][0]}.` : '');
                                const displayName = step >= 4 ? fullName : maskedName;

                                return (
                                    <div key={item.id} className="flex items-center gap-3">
                                        <div className="h-8 w-8 rounded-full bg-gray-900 text-white flex items-center justify-center font-bold text-xs border border-white shadow-sm shrink-0">
                                            {fullName.charAt(0) || 'E'}
                                        </div>
                                        <div className="flex-grow">
                                            <h4 className="font-bold text-gray-900 text-sm">{displayName}</h4>
                                            <p className="text-xs text-text-secondary">{(item as any).employee_profile?.trade || 'General Labor'}</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-sm font-medium text-gray-900">${(item.hourly_rate * 1.30).toFixed(2)}/hr</p>
                                            <p className="text-[10px] text-text-tertiary font-medium">All-inclusive</p>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        <div className="space-y-3 text-sm mt-auto pt-4">
                            <div className="flex justify-between">
                                <span className="text-text-tertiary">Total Employees</span>
                                <span className="font-medium text-gray-900">{cartItems.length}</span>
                            </div>
                            <div className="flex justify-between text-xs text-text-secondary">
                                <span>Includes Service Fee (30%)</span>
                                <span>${serviceFeeEst.toFixed(2)}</span>
                            </div>
                            <div className="pt-3 mt-3 border-t border-card-border flex justify-between">
                                <span className="font-bold text-gray-900 text-base">Total Est. Weekly</span>
                                <span className="font-bold text-primary text-xl">${totalWeeklyEst.toFixed(2)}</span>
                            </div>
                        </div>

                        {/* Insurance approval badge in summary */}
                        {insuranceApproved && (
                            <div className="mt-4 flex items-center gap-2 text-green-700 bg-green-50 border border-green-200 rounded-md px-3 py-2">
                                <ShieldCheck size={15} />
                                <span className="text-xs font-semibold">Lender Insurance Approved</span>
                            </div>
                        )}

                        {checkoutError && (
                            <div className="mt-4 p-3 bg-red-50/80 border border-red-200 rounded-lg flex items-start gap-2.5">
                                <AlertTriangle className="text-red-600 mt-0.5 shrink-0" size={16} />
                                <div className="text-xs text-red-800 font-medium leading-relaxed">
                                    <p className="font-bold text-red-900 mb-0.5">Booking Blocked</p>
                                    <p>{checkoutError}</p>
                                </div>
                            </div>
                        )}

                        {step === 5 && (
                            <>
                                <Button className="w-full mt-6 h-12 text-lg disabled:bg-gray-300 disabled:cursor-not-allowed" onClick={handleConfirm} disabled={processing || !paymentMethodId || !agreedToTerms} >
                                    {processing ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Processing...</> : "Confirm Booking"}
                                </Button>
                                <p className="text-xs text-center text-text-tertiary mt-3">Your card is authorized now. Payment is captured only after Lender approval.</p>
                            </>
                        )}
                    </Card>
                </div>
            </div>
        </div>
    );
}

export default function CheckoutPage() {
    return (
        <Suspense fallback={<div>Loading checkout...</div>}>
            <CheckoutContent />
        </Suspense>
    );
}
