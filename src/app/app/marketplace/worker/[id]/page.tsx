"use client";

import { useEffect, useState, use } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, MessageSquare, Heart, Shield, CheckCircle2, Building2, Loader2, Calendar, BadgeCheck, Briefcase } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { ToastAction } from "@/components/ui/toast";
import { useCart } from "@/lib/contexts/CartContext";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { PixelatedImage } from "@/components/ui/pixelated-image";

export default function PublicWorkerProfilePage({ params }: { params: Promise<{ id: string }> }) {
    const router = useRouter();
    const { toast } = useToast();
    const { id: workerId } = use(params);
    const { cartItems, refreshCart } = useCart();
    const [worker, setWorker] = useState<any>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isAdding, setIsAdding] = useState(false);
    const [isFavorite, setIsFavorite] = useState(false);



    const handleAddToCart = async () => {
        if (!worker) return;
        setIsAdding(true);
        try {
            const start = new Date();
            const end = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); 
            
            const res = await fetch("/api/cart", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    employee_id: worker.user_id,
                    hourly_rate: worker.hourly_rate,
                    start_date: start.toISOString(),
                    end_date: end.toISOString()
                }),
            });
            if (!res.ok) throw new Error((await res.json()).error || "Failed to add to cart");
            
            await refreshCart();
            
            toast({ 
                title: "Added to cart", 
                description: `${worker.display_name} has been added to your cart!`,
                action: <ToastAction altText="Go to cart" onClick={() => router.push('/app/cart')}>Go to cart</ToastAction>
            });

        } catch (error: any) {
             toast({ title: "Error", description: error.message, variant: "destructive" });
        } finally {
            setIsAdding(false);
        }
    };

    useEffect(() => {
        async function fetchWorker() {
            try {
                const res = await fetch(`/api/marketplace/workers/${workerId}`);
                if (!res.ok) {
                    throw new Error("Worker not found or unavailable.");
                }
                const data = await res.json();
                setWorker(data.worker);
            } catch (err: any) {
                toast({ title: "Error", description: err.message, variant: "destructive" });
                router.push("/app/marketplace");
            } finally {
                setIsLoading(false);
            }
        }
        fetchWorker();
    }, [workerId, router, toast]);

    if (isLoading) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center min-h-[50vh]">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-slate-900 mb-4"></div>
            </div>
        );
    }

    if (!worker) return null;

    const initials = worker.display_name.split(" ").map((n: string) => n[0]).join("").substring(0, 2).toUpperCase();
    const isInCart = cartItems.some(item => item.employee_id === worker.user_id);
    const otherSkills = [...(worker.secondary_roles || [])];
    const primitiveSkills = [...(worker.skills || [])];
    if (worker.other_skills && worker.other_skills.trim() !== "") {
        primitiveSkills.push(worker.other_skills);
    }

    return (
        <div className="w-full bg-white min-h-screen px-4 pb-16">
            <div className="w-full mx-auto" style={{ maxWidth: '100%', padding: '16px' }}>
                
                {/* ── TOP NAV ── */}
                <div className="flex justify-between items-center mb-[14px]">
                    <button onClick={() => router.back()} className="flex items-center gap-[6px] text-[14px] font-medium text-slate-500 hover:text-slate-900 transition-colors py-[6px] px-[8px] -ml-[8px] rounded-lg hover:bg-slate-100">
                        <ChevronLeft size={18} className="stroke-[2.5px]" />
                        Back to Marketplace
                    </button>
                    <div className="flex gap-[10px]">
                        <button onClick={() => setIsFavorite(!isFavorite)} className={`w-[34px] h-[34px] rounded-lg flex items-center justify-center transition-colors ${isFavorite ? 'text-[#c0812a] hover:bg-slate-100' : 'text-slate-500 hover:bg-slate-100'}`}>
                            <Heart size={18} className={isFavorite ? "fill-[#c0812a] stroke-[#c0812a]" : "stroke-slate-500"} />
                        </button>
                    </div>
                </div>

                {/* ── HEADER BLOCK ── */}
                {/* Row 1: Avatar + Name/Rate — always horizontal */}
                <div className="flex gap-[14px] items-start mb-[16px]">
                    <div className="w-[82px] h-[82px] rounded-full bg-slate-200 shrink-0 text-[26px] font-semibold text-slate-400 overflow-hidden relative">
                        {worker.photo_url ? (
                            <PixelatedImage src={worker.photo_url} alt={worker.display_name} sampleSize={14} className="w-full h-full" />
                        ) : (
                            <div className="w-full h-full flex items-center justify-center">{initials}</div>
                        )}
                    </div>
                    <div className="flex-1 min-w-0">
                        <h2 className="text-[20px] font-semibold text-slate-900 mb-[2px]">{worker.display_name}</h2>
                        <div className="text-[10px] text-slate-400 tracking-[0.6px] mb-[2px]">Hourly Rate</div>
                        <div className="text-[22px] font-semibold text-primary">
                            ${(worker.hourly_rate * 1.30).toFixed(0)} <span className="text-[16px] font-normal text-slate-400">/ hr</span>
                        </div>
                        {worker.long_term_eligible && (
                            <div className="inline-block mt-[7px] px-[10px] py-[3px] border border-slate-300 rounded-[20px] text-[10px] tracking-[0.6px] text-slate-500">
                                LONG-TERM ELIGIBLE
                            </div>
                        )}
                    </div>
                </div>

                {/* Row 2: Stats + Add to Cart — always on one row, stats on left, button on right */}
                <div className="flex items-center justify-between mb-[20px] gap-[12px]">
                    <div className="flex items-end gap-[20px]">
                        <div>
                            <div className="text-[10px] text-slate-400 tracking-[0.5px] whitespace-nowrap">Total Shifts</div>
                            <div className="text-[20px] font-semibold text-slate-900 leading-none mt-[2px]">{worker.shifts_worked || 0}</div>
                        </div>
                        <div>
                            <div className="text-[10px] text-slate-400 tracking-[0.5px] whitespace-nowrap">On-Time</div>
                            <div className="text-[20px] font-semibold text-[#1D9E75] leading-none mt-[2px]">{worker.on_time_pct ? `${Math.round(worker.on_time_pct)}%` : '--'}</div>
                        </div>
                    </div>
                    <Button onClick={handleAddToCart} disabled={isAdding || isInCart} className={`shrink-0 min-w-[140px] justify-center rounded-lg px-[16px] py-[10px] text-[13px] font-medium flex items-center gap-[8px] transition-colors whitespace-nowrap h-auto ${ isInCart ? "bg-green-600 hover:bg-green-700 " : " " }`}>
                        {isAdding ? (
                            <><Loader2 size={16} className="shrink-0 animate-spin" /> Adding...</>
                        ) : isInCart ? (
                            <><BadgeCheck size={16} className="shrink-0" /> Already in Cart</>
                        ) : (
                            <>
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4 shrink-0">
                                    <circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/>
                                    <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>
                                </svg>
                                Add to Cart
                            </>
                        )}
                    </Button>
                </div>

                {/* ── ROLES & EXPERIENCE ── */}
                <div className="mb-[20px] space-y-3">
                    <div className="text-[11px] font-medium text-slate-400 tracking-[0.8px]">Roles & Experience</div>

                    {/* Primary Role Card */}
                    {worker.primary_role ? (
                        <div className="bg-white border border-primary/20 rounded-[10px] p-[16px] shadow-sm relative overflow-hidden">
                            <div className="flex justify-between items-start gap-[8px]">
                                <div>
                                    <div className="flex items-center gap-2 mb-1">
                                        <span className="bg-primary/10 text-primary text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded">
                                            {worker.primary_role.trade_name ? `${worker.primary_role.trade_name} • Primary Role` : "Primary Role"}
                                        </span>
                                    </div>
                                    <div className="text-[16px] font-semibold text-slate-900 mt-1">{worker.primary_role.role_name}</div>
                                    {worker.primary_role.specialties && worker.primary_role.specialties.length > 0 && (
                                        <div className="flex flex-wrap items-center gap-1.5 my-2">
                                            {worker.primary_role.specialties.map((s: any, i: number) => (
                                                <span
                                                    key={i}
                                                    className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200"
                                                >
                                                    {s.name || s}
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                    <div className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-800 mt-2.5">
                                        <Briefcase className="w-4 h-4 text-primary shrink-0" />
                                        <span>{worker.primary_role.years_of_experience} Years Experience</span>
                                    </div>
                                </div>
                                <div className="text-[12px] text-slate-500 whitespace-nowrap">
                                    Rating: <strong className="text-slate-900 font-semibold">{worker.overall_rating || 'New'}</strong>
                                </div>
                            </div>
                        </div>
                    ) : worker.trade ? (
                        <div className="bg-white border border-primary/20 rounded-[10px] p-[16px] shadow-sm">
                            <div className="flex justify-between items-start gap-[8px]">
                                <div>
                                    <span className="bg-primary/10 text-primary text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded">Primary Role</span>
                                    <div className="text-[16px] font-semibold text-slate-900 mt-1">{worker.trade}</div>
                                </div>
                                <div className="text-[12px] text-slate-500 whitespace-nowrap">
                                    Rating: <strong className="text-slate-900 font-semibold">{worker.overall_rating || 'New'}</strong>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="text-[13px] text-slate-400 italic">No primary role listed.</div>
                    )}

                    {/* Secondary Roles Cards */}
                    {otherSkills.filter(r => Boolean(r.role_name)).map((role, idx) => (
                        <div key={idx} className="bg-white border border-slate-200 rounded-[10px] p-[16px] shadow-sm">
                            <div className="flex justify-between items-start gap-[8px]">
                                <div>
                                    <div className="flex items-center gap-2 mb-1">
                                        <span className="bg-slate-100 text-slate-600 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded">
                                            {role.trade_name ? `${role.trade_name} • Secondary Role` : "Secondary Role"}
                                        </span>
                                    </div>
                                    <div className="text-[16px] font-semibold text-slate-900 mt-1">{role.role_name}</div>
                                    {role.specialties && role.specialties.length > 0 && (
                                        <div className="flex flex-wrap items-center gap-1.5 my-2">
                                            {role.specialties.map((s: any, i: number) => (
                                                <span
                                                    key={i}
                                                    className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200"
                                                >
                                                    {s.name || s}
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                    <div className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-800 mt-2.5">
                                        <Briefcase className="w-4 h-4 text-slate-500 shrink-0" />
                                        <span>{role.years_of_experience} Years Experience</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>

                {/* ── CERTIFICATIONS ── */}
                <div className="mb-[20px]">
                    <div className="text-[11px] font-medium text-slate-400 tracking-[0.8px] mb-[10px]">Certifications & Licenses</div>
                    <div className="flex flex-wrap gap-2">
                        {worker.certifications && worker.certifications.length > 0 ? (
                            worker.certifications.map((cert: any, idx: number) => (
                                <div key={idx} className="flex items-center gap-2 px-3 py-1.5 border border-primary/20 rounded-lg text-xs font-semibold text-primary bg-primary/5 shadow-xs">
                                    <Shield className="w-3.5 h-3.5 text-primary shrink-0" />
                                    <span>{cert.name}</span>
                                </div>
                            ))
                        ) : (
                            <div className="text-[13px] text-slate-400 italic">No certifications on file.</div>
                        )}
                    </div>
                </div>


                {/* ── LENDING COMPANY HEADER ── */}
                <div className="bg-slate-900 rounded-[12px] p-[16px] text-white overflow-hidden">
                    <div className="flex justify-between items-start mb-[4px]">
                        <div>
                            <div className="text-[10px] text-slate-400 tracking-[0.8px] mb-[4px]">Lending Company</div>
                            <div className="flex items-center gap-2 text-[20px] font-semibold text-white">
                                <span
                                    style={{ filter: 'blur(6px)', userSelect: 'none', pointerEvents: 'none' }}
                                    title="Company name revealed at checkout"
                                    aria-label="Company name hidden until checkout"
                                >
                                    Verified Company
                                </span>
                                <span className="text-[10px] font-normal text-slate-400 bg-slate-800 px-2 py-0.5 rounded-full ml-1 normal-case tracking-normal" style={{filter:'none'}}>
                                    🔒 Revealed at checkout
                                </span>
                            </div>
                        </div>
                        <div className="w-[36px] h-[36px] bg-slate-800 rounded-lg flex items-center justify-center shrink-0">
                            <svg viewBox="0 0 24 24" className="w-[20px] h-[20px] stroke-slate-400 fill-none" strokeLinecap="round" strokeLinejoin="round">
                                <rect x="2" y="7" width="20" height="14" rx="2"/>
                                <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>
                            </svg>
                        </div>
                    </div>
                    
                    <hr className="border-t-[0.5px] border-slate-700 my-[12px]" />
                    
                    <div className="flex items-center gap-[6px] text-[11px] text-slate-400 tracking-[0.5px] mb-[6px]">
                        <svg viewBox="0 0 24 24" className="w-[14px] h-[14px] stroke-slate-400 fill-none" strokeLinecap="round" strokeLinejoin="round">
                            <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
                            <line x1="16" y1="2" x2="16" y2="6"/>
                            <line x1="8" y1="2" x2="8" y2="6"/>
                            <line x1="3" y1="10" x2="21" y2="10"/>
                        </svg>
                        Break Policy
                    </div>
                    <div className="text-[13px] text-slate-200">
                        {worker.lender_break_policy_details ? (
                            worker.lender_break_policy_details
                        ) : (
                            [
                                worker.lender_break_policy && worker.lender_break_policy !== 'None'
                                    ? `${worker.lender_break_duration_minutes || 15}-min ${worker.lender_break_policy.toLowerCase()} break after ${worker.lender_break_required_after_hours || 4}h`
                                    : worker.lender_break_policy === 'None' ? 'No breaks' : null,
                                worker.lender_lunch_policy && worker.lender_lunch_policy !== 'None'
                                    ? `${worker.lender_lunch_duration_minutes || 30}-min ${worker.lender_lunch_policy.toLowerCase()} lunch after ${worker.lender_lunch_required_after_hours || 6}h`
                                    : worker.lender_lunch_policy === 'None' ? 'No lunch break' : null,
                            ].filter(Boolean).join(" · ") || "Standard Company Policy"
                        )}
                    </div>

                    <div className="text-[11px] text-slate-400 tracking-[0.8px] mt-[14px] mb-[10px]">Insurance Compliance</div>
                    
                    {(worker.lender_insurances || []).length > 0 ? worker.lender_insurances.map((ins: any, idx: number) => (
                        <div key={`ins-${idx}`} className="flex justify-between items-center mb-[10px] last:mb-0">
                            <div className="flex items-center gap-[8px] text-[14px] text-slate-200">
                                <div className="w-[22px] h-[22px] rounded-full border-2 border-[#1D9E75] flex items-center justify-center shrink-0">
                                    <svg viewBox="0 0 24 24" className="w-[11px] h-[11px] stroke-[#1D9E75] fill-none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                        <polyline points="20 6 9 17 4 12"/>
                                    </svg>
                                </div>
                                <span className="capitalize">{(ins.name || ins.type || '').replace(/_/g, ' ').toLowerCase()}</span>
                            </div>
                            {ins.self_insured ? (
                                <div className="bg-slate-800 rounded-[4px] px-[10px] py-[3px] text-[11px] text-slate-400 tracking-widest font-bold">Self-Insured</div>
                            ) : ins.expiration_date ? (
                                <div className="text-[12px] text-slate-400 font-bold">Exp: {new Date(ins.expiration_date).toLocaleDateString()}</div>
                            ) : null}
                        </div>
                    )) : (
                        <div className="text-[13px] text-slate-400 italic">No insurance records on file.</div>
                    )}
                </div>

            </div>
        </div>
    );
}
