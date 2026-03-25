"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { useDebounce } from "@/lib/hooks/use-debounce";
import { fetcher } from "@/lib/swr-fetcher";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Search, BadgeCheck, Loader2, Users, Bookmark, Clock, Play, Edit2, Trash2, Save, Shield, MapPin, Star, LayoutGrid, List, X, ChevronRight } from "lucide-react";
import { useCart } from "@/lib/contexts/CartContext";
import { useAuth } from "@/lib/contexts/AuthContext";
import { useToast } from "@/components/ui/use-toast";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
    DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ViewReviewsDialog } from "@/components/employees/view-employee-reviews-dialog";
import { DatePicker } from "@/components/ui/date-picker";

type SavedSearch = {
    id: string;
    name: string;
    search_criteria: any;
    alert_preference: string;
    timezone: string;
    is_active: boolean;
    last_checked_at: string | null;
    created_at: string;
};

interface EmployeeData {
    id: string;
    user_id: string;
    trade: string | null;
    skills: string[] | null;
    years_of_experience?: Record<string, number> | null;
    certifications?: { name: string; url?: string }[] | null;
    languages?: { code: string; level: string }[] | null;
    tools_equipment?: string | null;
    home_zip_code: string | null;
    photo_url: string | null;
    hourly_rate: number;
    on_time_pct: number | null;
    fulfillment_score: number | null;
    reliable_partner: boolean;
    user: { full_name: string; email: string } | null;
    distance?: number | null;
    average_rating?: string | null;
    review_count?: number;
    start_date?: string | null;
    end_date?: string | null;
    blocked_dates?: string[] | null;
}

export default function MarketplacePage() {
    const { toast } = useToast();
    const router = useRouter();
    const [searchTerm, setSearchTerm] = useState("");
    const debouncedSearchTerm = useDebounce(searchTerm, 500);
    const [selectedTrade, setSelectedTrade] = useState("All");
    const [addingToCart, setAddingToCart] = useState<string | null>(null);
    const { refreshCart, cartItems } = useCart();
    const { user, companyId } = useAuth();
    const [activeTab, setActiveTab] = useState<"search" | "saved">("search");
    const [selectedProjectId, setSelectedProjectId] = useState<string>("All");
    const [reviewTarget, setReviewTarget] = useState<EmployeeData | null>(null);
    const [view, setView] = useState<"card" | "table">("card");
    const [selectedEmployee, setSelectedEmployee] = useState<EmployeeData | null>(null);

    useEffect(() => {
        const savedView = localStorage.getItem("marketplace_view_preference");
        if (savedView === "card" || savedView === "table") {
            setView(savedView);
        }
    }, []);

    const handleViewChange = (newView: "card" | "table") => {
        setView(newView);
        localStorage.setItem("marketplace_view_preference", newView);
    };

    const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
    const [newSearchName, setNewSearchName] = useState("");
    const [alertPref, setAlertPref] = useState("daily");
    const [isSaving, setIsSaving] = useState(false);
    const [shiftHours, setShiftHours] = useState("Any");

    // Booking Date Selection State
    const [employeeToBook, setEmployeeToBook] = useState<EmployeeData | null>(null);
    const [bookingStartDate, setBookingStartDate] = useState<Date>(new Date());
    const [bookingEndDate, setBookingEndDate] = useState<Date>(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));

    // Build SWR key from search params
    const params = new URLSearchParams();
    if (debouncedSearchTerm) params.set("q", debouncedSearchTerm);
    if (selectedTrade !== "All") params.set("trade", selectedTrade);
    if (selectedProjectId !== "All") params.set("projectId", selectedProjectId);
    if (shiftHours !== "Any") params.set("shift_hours", shiftHours);
    const swrKey = `/api/employees/available?${params.toString()}`;

    const { data: searchData, isLoading: loading } = useSWR(swrKey, fetcher, {
        revalidateOnFocus: false,
        dedupingInterval: 120000, // 2 minutes
    });

    const { data: savedSearchesData, mutate: mutateSavedSearches } = useSWR(
        companyId ? `/api/marketplace/saved-searches?companyId=${companyId}` : null,
        fetcher
    );
    const savedSearches: SavedSearch[] = savedSearchesData || [];

    const { data: projectsData } = useSWR(
        companyId ? `/api/projects/list?companyId=${companyId}` : null,
        fetcher
    );
    const companyProjects = projectsData || [];
    const employees: EmployeeData[] = searchData?.employees || [];

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault();
    };

    const handleAddToCartClick = (employee: EmployeeData) => {
        setEmployeeToBook(employee);
        setBookingStartDate(new Date());
        setBookingEndDate(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));
    };

    const confirmAddToCart = async () => {
        if (!employeeToBook || !bookingStartDate || !bookingEndDate) return;
        setAddingToCart(employeeToBook.user_id);
        try {
            const payload = {
                employee_id: employeeToBook.user_id,
                hourly_rate: employeeToBook.hourly_rate,
                start_date: bookingStartDate.toISOString(),
                end_date: bookingEndDate.toISOString(),
            };

            const res = await fetch("/api/cart", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });

            if (!res.ok) {
                const errorData = await res.json();
                throw new Error(errorData.error || "Failed to add to cart");
            }

            await refreshCart();

            toast({
                title: "Added to cart",
                description: `${employeeToBook.user?.full_name} has been added to your cart.`,
                variant: "success",
            });
            setEmployeeToBook(null);
        } catch (f) {
            toast({
                title: "Error",
                description: f instanceof Error ? f.message : "Could not add to cart",
                variant: "destructive",
            });
        } finally {
            setAddingToCart(null);
        }
    };

    const getInitials = (name: string) => {
        return name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
    };

    const handleSaveSearch = async () => {
        if (!newSearchName.trim()) {
            toast({ title: "Name required", description: "Please enter a name for your saved search.", variant: "destructive" });
            return;
        }
        if (!companyId) {
            toast({ title: "Error", description: "Company context not loaded.", variant: "destructive" });
            return;
        }
        setIsSaving(true);
        try {
            const criteria = {
                trade: selectedTrade !== "All" ? selectedTrade : null,
                searchTerm: searchTerm || null
            };
            const payload = {
                borrower_company_id: companyId,
                name: newSearchName,
                search_criteria: criteria,
                alert_preference: alertPref === "daily" ? "Daily_Digest" : "Instant"
            };
            const response = await fetch('/api/marketplace/saved-searches', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error || 'Failed to save search');
            }
            await mutateSavedSearches();
            setIsSaveModalOpen(false);
            setNewSearchName("");
            toast({ title: "Search Saved", description: "Your search criteria has been saved.", variant: "success" });
        } catch (error: any) {
            toast({ title: "Error", description: error.message || "Could not save search", variant: "destructive" });
        } finally {
            setIsSaving(false);
        }
    };

    const renderOnTimeBadge = (employee: EmployeeData) => {
        const pct = employee.on_time_pct;
        if (pct === null || pct === undefined) {
            return (
                <div className="flex items-center bg-gray-50 border border-gray-200 px-2 py-0.5 rounded text-gray-400 font-medium text-xs gap-1">
                    <Clock size={11} /> New
                </div>
            );
        }
        const pctNum = Math.round(pct);
        const colorClass = pctNum >= 90 ? "bg-green-50 border-green-200 text-green-700"
            : pctNum >= 75 ? "bg-amber-50 border-amber-200 text-amber-700"
            : "bg-red-50 border-red-200 text-red-700";
        return (
            <div className={`flex items-center border px-2 py-0.5 rounded font-bold text-xs gap-1 ${colorClass}`}>
                <Clock size={11} className="shrink-0" />{pctNum}%
            </div>
        );
    };

    const trades = ["All", "Electrician", "Plumber", "HVAC Technician", "General Contractor", "Project Manager", "Carpenter"];

    return (
        <div className="space-y-6">
            {/* View Reviews Dialog */}
            {reviewTarget && (
                <ViewReviewsDialog
                    open={!!reviewTarget}
                    onOpenChange={(open) => !open && setReviewTarget(null)}
                    workerId={reviewTarget.user_id}
                    workerName={reviewTarget.user?.full_name || "Unknown Employee"}
                />
            )}

            {/* Worker Profile Side Panel */}
            {selectedEmployee && (
                <div className="fixed inset-0 z-50 flex">
                    <div className="flex-1 bg-black/40 backdrop-blur-sm" onClick={() => setSelectedEmployee(null)} />
                    <div className="w-full max-w-md bg-white shadow-2xl flex flex-col overflow-y-auto animate-in slide-in-from-right">
                        {/* Panel Header */}
                        <div className="flex items-center justify-between p-6 border-b border-gray-100 sticky top-0 bg-white z-10">
                            <h2 className="text-lg font-bold text-gray-900">Employee Profile</h2>
                            <button onClick={() => setSelectedEmployee(null)} className="p-2 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors">
                                <X size={18} />
                            </button>
                        </div>

                        <div className="p-6 space-y-6">
                            {/* Top identity */}
                            <div className="flex items-center gap-4">
                                <div className="h-16 w-16 rounded-full bg-gray-900 text-white flex items-center justify-center font-bold text-lg border-2 border-white shadow-md overflow-hidden shrink-0">
                                    {selectedEmployee.photo_url ? (
                                        <img src={selectedEmployee.photo_url} alt={selectedEmployee.user?.full_name || ""} className="h-full w-full object-cover" />
                                    ) : (
                                        getInitials(selectedEmployee.user?.full_name || "W")
                                    )}
                                </div>
                                <div>
                                    <div className="flex items-center gap-2">
                                        <h3 className="text-xl font-bold text-gray-900">{selectedEmployee.user?.full_name || "Unknown"}</h3>
                                        <BadgeCheck size={18} className="text-green-500 fill-green-100" />
                                    </div>
                                    <p className="text-sm text-gray-500">{selectedEmployee.trade || "General"}</p>
                                    {selectedEmployee.distance != null && (
                                        <p className="text-xs text-gray-400 flex items-center mt-1">
                                            <MapPin size={12} className="mr-1" />
                                            {selectedEmployee.distance} {selectedEmployee.distance === 1 ? "mile" : "miles"} away
                                        </p>
                                    )}
                                </div>
                            </div>

                            {/* Rating */}
                            {selectedEmployee.review_count ? (
                                <button
                                    onClick={() => { setSelectedEmployee(null); setReviewTarget(selectedEmployee); }}
                                    className="flex items-center gap-2 bg-yellow-50 text-yellow-700 hover:bg-yellow-100 px-3 py-2 rounded-lg text-sm font-bold transition-colors border border-yellow-200 w-full"
                                >
                                    <Star size={14} className="fill-yellow-500 text-yellow-500" />
                                    {selectedEmployee.average_rating} rating ({selectedEmployee.review_count} reviews) — tap to view
                                    <ChevronRight size={14} className="ml-auto" />
                                </button>
                            ) : null}

                            {/* Stats */}
                            <div className="grid grid-cols-2 gap-3">
                                <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
                                    <p className="text-xs text-gray-500 font-medium mb-1">Hourly Rate</p>
                                    <p className="text-2xl font-bold text-gray-900">${(selectedEmployee.hourly_rate * 1.30).toFixed(2)}</p>
                                    <p className="text-[10px] text-gray-400">All-inclusive</p>
                                </div>
                                <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
                                    <p className="text-xs text-gray-500 font-medium mb-1">On-Time Rate</p>
                                    <div className="mt-1">{renderOnTimeBadge(selectedEmployee)}</div>
                                </div>
                            </div>

                            {/* Experience Summary */}
                            {selectedEmployee.years_of_experience && Object.keys(selectedEmployee.years_of_experience).length > 0 && (
                                <div>
                                    <p className="text-xs text-gray-500 font-semibold uppercase tracking-wider mb-2">Experience</p>
                                    <div className="space-y-1.5">
                                        {Object.entries(selectedEmployee.years_of_experience).map(([skill, years]) => (
                                            <div key={skill} className="flex justify-between items-center text-sm border-b border-gray-50 pb-1 last:border-0 last:pb-0">
                                                <span className="text-gray-700">{skill}</span>
                                                <span className="font-semibold text-gray-900 bg-gray-100 px-2 py-0.5 rounded text-xs">{years} {years === 1 ? 'yr' : 'yrs'}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Skills */}
                            {Array.isArray(selectedEmployee.skills) && selectedEmployee.skills.length > 0 && (
                                <div>
                                    <p className="text-xs text-gray-500 font-semibold uppercase tracking-wider mb-2">Skills</p>
                                    <div className="flex flex-wrap gap-2">
                                        {selectedEmployee.skills.map((skill) => (
                                            <span key={skill} className="px-2.5 py-1 bg-blue-50 text-blue-700 text-xs rounded-full font-medium border border-blue-100">
                                                {skill}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Tools & Equipment */}
                            {selectedEmployee.tools_equipment && (
                                <div>
                                    <p className="text-xs text-gray-500 font-semibold uppercase tracking-wider mb-2">Tools & Equipment</p>
                                    <p className="text-sm text-gray-700 bg-gray-50 p-3 rounded-lg border border-gray-100">{selectedEmployee.tools_equipment}</p>
                                </div>
                            )}

                            {/* Certifications and Languages row */}
                            <div className="grid grid-cols-2 gap-4">
                                {/* Certifications */}
                                {Array.isArray(selectedEmployee.certifications) && selectedEmployee.certifications.length > 0 && (
                                    <div>
                                        <p className="text-xs text-gray-500 font-semibold uppercase tracking-wider mb-2">Certifications</p>
                                        <ul className="space-y-1.5">
                                            {selectedEmployee.certifications.map((cert, i) => (
                                                <li key={i} className="text-sm text-gray-800 flex items-start gap-1.5">
                                                    <BadgeCheck size={14} className="text-green-600 shrink-0 mt-0.5" />
                                                    <span className="leading-tight">{cert.name}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
                                
                                {/* Languages */}
                                {Array.isArray(selectedEmployee.languages) && selectedEmployee.languages.length > 0 && (
                                    <div>
                                        <p className="text-xs text-gray-500 font-semibold uppercase tracking-wider mb-2">Languages</p>
                                        <ul className="space-y-1.5">
                                            {selectedEmployee.languages.map((lang, i) => (
                                                <li key={i} className="text-sm border-l-2 border-gray-200 pl-2">
                                                    <span className="text-gray-900 font-medium block leading-tight">{lang.code === 'en' ? 'English' : lang.code === 'es' ? 'Spanish' : lang.code}</span>
                                                    <span className="text-xs text-gray-500">{lang.level}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
                            </div>

                            {/* Fulfillment */}
                            {selectedEmployee.fulfillment_score !== null && (
                                <div className="flex items-center gap-3">
                                    {selectedEmployee.reliable_partner && (
                                        <div className="flex items-center text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg font-bold text-xs gap-1.5">
                                            <Shield size={13} className="fill-current" /> Reliable Partner
                                        </div>
                                    )}
                                    <div className="text-xs text-gray-600 flex items-center bg-gray-50 border border-gray-200 px-3 py-1.5 rounded-lg">
                                        Fulfillment: <span className="font-semibold text-gray-900 ml-1">{Math.round(selectedEmployee.fulfillment_score)}%</span>
                                    </div>
                                </div>
                            )}

                            {/* Availability window */}
                            {selectedEmployee.start_date && selectedEmployee.end_date && (
                                <div className="bg-green-50 border border-green-100 rounded-xl p-4">
                                    <p className="text-xs font-semibold text-green-700 mb-1 uppercase tracking-wider">Availability Window</p>
                                    <p className="text-sm font-medium text-green-900">
                                        {new Date(selectedEmployee.start_date).toLocaleDateString()} – {new Date(selectedEmployee.end_date).toLocaleDateString()}
                                    </p>
                                </div>
                            )}
                        </div>

                        {/* CTA Footer */}
                        <div className="mt-auto p-6 border-t border-gray-100 sticky bottom-0 bg-white">
                            {(() => {
                                const isInCart = cartItems.some((item) => item.employee_id === selectedEmployee.user_id);
                                return (
                                    <Button
                                        className="w-full bg-blue-900 hover:bg-blue-800 h-11 text-base font-semibold"
                                        onClick={() => { setSelectedEmployee(null); handleAddToCartClick(selectedEmployee); }}
                                        disabled={isInCart}
                                    >
                                        {isInCart ? (
                                            <><BadgeCheck className="mr-2 h-4 w-4" /> Already in Cart</>
                                        ) : (
                                            "Add to Cart"
                                        )}
                                    </Button>
                                );
                            })()}
                        </div>
                    </div>
                </div>
            )}

            {/* Tabs */}
            <div className="flex border-b border-gray-200 gap-6">
                <button
                    onClick={() => setActiveTab("search")}
                    className={`pb-4 text-sm font-medium transition-colors border-b-2 ${activeTab === "search" ? "border-blue-600 text-blue-600" : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"}`}
                >
                    Find Professionals
                </button>
                <button
                    onClick={() => setActiveTab("saved")}
                    className={`pb-4 text-sm font-medium transition-colors border-b-2 flex items-center gap-2 ${activeTab === "saved" ? "border-blue-600 text-blue-600" : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"}`}
                >
                    <Bookmark size={16} />
                    Saved Searches
                </button>
            </div>

            {activeTab === "search" ? (
                <>
                    {/* Unified Search & Filter Bar — same style as Employees page */}
                    <div className="flex flex-wrap items-stretch bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
                        {/* Search */}
                        <div className="flex items-center flex-1 min-w-[200px] px-3">
                            <Search className="h-4 w-4 text-gray-400 flex-shrink-0" />
                            <input
                                type="text"
                                placeholder="Search by name, trade, or skill..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full px-3 py-2.5 text-sm bg-transparent focus:outline-none"
                            />
                        </div>

                        {/* Divider */}
                        <div className="w-px bg-gray-200 self-stretch" />

                        {/* Trade Filter */}
                        <div className="flex items-center">
                            <select
                                value={selectedTrade}
                                onChange={(e) => setSelectedTrade(e.target.value)}
                                className="h-full px-4 py-2.5 text-sm text-gray-600 bg-transparent border-none focus:outline-none focus:ring-0 cursor-pointer appearance-none"
                                style={{ backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e")`, backgroundPosition: 'right 0.5rem center', backgroundRepeat: 'no-repeat', backgroundSize: '1.25em 1.25em', paddingRight: '2rem' }}
                            >
                                {trades.map((t) => (
                                    <option key={t} value={t}>{t === "All" ? "All Trades" : t}</option>
                                ))}
                            </select>
                        </div>

                        {/* Divider */}
                        <div className="w-px bg-gray-200 self-stretch" />

                        {/* Project Filter */}
                        <div className="flex items-center">
                            <select
                                value={selectedProjectId}
                                onChange={(e) => setSelectedProjectId(e.target.value)}
                                className="h-full px-4 py-2.5 text-sm text-gray-600 bg-transparent border-none focus:outline-none focus:ring-0 cursor-pointer appearance-none"
                                style={{ backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e")`, backgroundPosition: 'right 0.5rem center', backgroundRepeat: 'no-repeat', backgroundSize: '1.25em 1.25em', paddingRight: '2rem' }}
                            >
                                <option value="All">All Projects</option>
                                {companyProjects.map((p: any) => (
                                    <option key={p.id} value={p.id}>{p.name}</option>
                                ))}
                            </select>
                        </div>

                        {/* Divider */}
                        <div className="w-px bg-gray-200 self-stretch" />

                        {/* Shift Hours Filter */}
                        <div className="flex items-center">
                            <select
                                value={shiftHours}
                                onChange={(e) => setShiftHours(e.target.value)}
                                className="h-full px-4 py-2.5 text-sm text-gray-600 bg-transparent border-none focus:outline-none focus:ring-0 cursor-pointer appearance-none"
                                style={{ backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e")`, backgroundPosition: 'right 0.5rem center', backgroundRepeat: 'no-repeat', backgroundSize: '1.25em 1.25em', paddingRight: '2rem' }}
                            >
                                <option value="Any">Any Shift Length</option>
                                {["2","3","4","5","6","7","8"].map(h => (
                                    <option key={h} value={h}>{h} Hours</option>
                                ))}
                            </select>
                        </div>

                        {/* Divider */}
                        <div className="w-px bg-gray-200 self-stretch" />

                        {/* View Toggle */}
                        <div className="flex items-center">
                            <button
                                onClick={() => handleViewChange("card")}
                                className={`p-2.5 transition-colors ${view === "card" ? "text-blue-600 bg-blue-50" : "text-gray-400 hover:text-gray-600"}`}
                                title="Card view"
                            >
                                <LayoutGrid className="h-4 w-4" />
                            </button>
                            <div className="w-px bg-gray-200 self-stretch" />
                            <button
                                onClick={() => handleViewChange("table")}
                                className={`p-2.5 transition-colors ${view === "table" ? "text-blue-600 bg-blue-50" : "text-gray-400 hover:text-gray-600"}`}
                                title="Table view"
                            >
                                <List className="h-4 w-4" />
                            </button>
                        </div>

                        {/* Divider */}
                        <div className="w-px bg-gray-200 self-stretch" />

                        {/* Save Search Button */}
                        <div className="flex items-center px-3 py-2">
                            <Dialog open={isSaveModalOpen} onOpenChange={setIsSaveModalOpen}>
                                <DialogTrigger asChild>
                                    <Button type="button" variant="outline" className="border-gray-300 text-gray-700 hover:bg-gray-50 h-9 px-3 flex items-center gap-2">
                                        <Save size={16} />
                                        <span className="hidden sm:inline">Save Search</span>
                                    </Button>
                                </DialogTrigger>
                                <DialogContent className="sm:max-w-[425px]">
                                    <DialogHeader>
                                        <DialogTitle>Save Search Criteria</DialogTitle>
                                        <DialogDescription>
                                            Save these filters to quickly run the search later and receive automated alerts for new matching workers.
                                        </DialogDescription>
                                    </DialogHeader>
                                    <div className="grid gap-4 py-4">
                                        <div className="grid gap-2">
                                            <Label htmlFor="search-name">Search Name *</Label>
                                            <Input
                                                id="search-name"
                                                placeholder="e.g., Austin Electricians"
                                                value={newSearchName}
                                                onChange={(e) => setNewSearchName(e.target.value)}
                                            />
                                        </div>
                                        <div className="grid gap-2 pt-2">
                                            <Label className="text-sm font-semibold text-gray-900 border-b pb-1">Alert Preferences</Label>
                                            <RadioGroup value={alertPref} onValueChange={setAlertPref} className="gap-0">
                                                <div className="flex items-center space-x-2 py-2">
                                                    <RadioGroupItem value="instant" id="alert-instant" />
                                                    <Label htmlFor="alert-instant" className="font-normal cursor-pointer text-gray-700">Instant Alerts</Label>
                                                </div>
                                                <div className="flex items-center space-x-2 py-2">
                                                    <RadioGroupItem value="daily" id="alert-daily" />
                                                    <Label htmlFor="alert-daily" className="font-normal cursor-pointer text-gray-700">Daily Digest (5:00 AM)</Label>
                                                </div>
                                            </RadioGroup>
                                        </div>
                                    </div>
                                    <DialogFooter>
                                        <Button type="button" variant="outline" onClick={() => setIsSaveModalOpen(false)}>Cancel</Button>
                                        <Button type="button" onClick={handleSaveSearch} className="bg-blue-600 hover:bg-blue-700" disabled={isSaving}>
                                            {isSaving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Saving...</> : "Save Search"}
                                        </Button>
                                    </DialogFooter>
                                </DialogContent>
                            </Dialog>
                        </div>
                    </div>

                    {/* Loading State */}
                    {loading && (
                        <div className="flex items-center justify-center py-16">
                            <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
                            <span className="ml-3 text-gray-500">Loading employees...</span>
                        </div>
                    )}

                    {/* Empty State */}
                    {!loading && employees.length === 0 && (
                        <div className="text-center py-16 bg-gray-50 rounded-lg border border-dashed">
                            <Users className="mx-auto h-12 w-12 text-gray-300 mb-4" />
                            <p className="text-gray-500 mb-2">No employees found matching your criteria.</p>
                            <p className="text-gray-400 text-sm">Try adjusting your search or filters.</p>
                        </div>
                    )}

                    {/* --- CARD VIEW --- */}
                    {!loading && employees.length > 0 && view === "card" && (
                        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                            {employees.map((worker) => {
                                const name = worker.user?.full_name || "Unknown Worker";
                                const initials = getInitials(name);
                                const skills = Array.isArray(worker.skills) ? worker.skills : [];
                                const isInCart = cartItems.some((item) => item.employee_id === worker.user_id);

                                return (
                                    <Card
                                        key={worker.id}
                                        className="p-5 shadow-sm border-gray-200 hover:shadow-md transition-shadow relative group cursor-pointer"
                                        onClick={() => setSelectedEmployee(worker)}
                                    >
                                        {/* Header */}
                                        <div className="flex items-start justify-between mb-2">
                                            <div className="flex items-center space-x-3">
                                                <div className="h-12 w-12 rounded-full bg-gray-900 text-white flex items-center justify-center font-bold text-sm border border-gray-100 overflow-hidden shrink-0">
                                                    {worker.photo_url ? (
                                                        <img src={worker.photo_url} alt={name} className="h-full w-full object-cover" />
                                                    ) : (
                                                        initials
                                                    )}
                                                </div>
                                                <div>
                                                    <div className="flex items-center">
                                                        <h3 className="font-bold text-gray-900 mr-2 group-hover:text-blue-900 transition-colors">{name}</h3>
                                                        <BadgeCheck size={16} className="text-green-500 fill-green-100" />
                                                        {worker.review_count ? (
                                                            <button
                                                                onClick={(e) => { e.stopPropagation(); setReviewTarget(worker); }}
                                                                className="ml-3 flex items-center gap-1 bg-yellow-50 text-yellow-700 hover:bg-yellow-100 px-1.5 py-0.5 rounded text-xs font-bold transition-colors border border-yellow-200"
                                                            >
                                                                <Star size={12} className="fill-yellow-500 text-yellow-500" />
                                                                {worker.average_rating} <span className="text-yellow-600/70 font-medium">({worker.review_count})</span>
                                                            </button>
                                                        ) : null}
                                                    </div>
                                                    <div className="flex items-center text-xs text-gray-500 mt-1">
                                                        <span>{worker.trade || "General"}</span>
                                                        {worker.distance != null && (
                                                            <>
                                                                <span className="mx-1.5 text-gray-300">•</span>
                                                                <span className="flex items-center text-gray-600">
                                                                    <MapPin size={12} className="mr-0.5" />
                                                                    {worker.distance} {worker.distance === 1 ? 'mile' : 'miles'} away
                                                                </span>
                                                            </>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                            {renderOnTimeBadge(worker)}
                                        </div>

                                        {/* Skills */}
                                        <div className="flex flex-wrap gap-2 mt-4 mb-4">
                                            {skills.slice(0, 4).map((skill) => (
                                                <span key={skill} className="px-2 py-1 bg-gray-100 text-gray-600 text-xs rounded-md font-medium border border-gray-200">
                                                    {skill}
                                                </span>
                                            ))}
                                            {skills.length > 4 && (
                                                <span className="px-2 py-1 text-gray-400 text-xs">+{skills.length - 4} more</span>
                                            )}
                                        </div>

                                        {/* Fulfillment metrics */}
                                        {worker.fulfillment_score !== null && (
                                            <div className="flex items-center gap-3 mb-6 mt-2">
                                                {worker.reliable_partner && (
                                                    <div className="flex items-center text-amber-700 bg-amber-50 border border-amber-200 px-2 py-1 rounded font-bold text-xs gap-1 shadow-sm">
                                                        <Shield size={12} className="fill-current" /> Reliable Partner
                                                    </div>
                                                )}
                                                <div className="text-xs text-gray-600 flex items-center bg-gray-50 border border-gray-200 px-2 py-1 rounded">
                                                    Fulfillment: <span className="font-semibold text-gray-900 ml-1">{Math.round(worker.fulfillment_score)}%</span>
                                                </div>
                                            </div>
                                        )}

                                        {/* Footer */}
                                        <div className="flex items-center justify-between pt-4 border-t border-gray-100">
                                            <div>
                                                <span className="text-xl font-bold text-gray-900">${(worker.hourly_rate * 1.30).toFixed(2)}</span>
                                                <span className="text-xs text-gray-500">/hr</span>
                                                <p className="text-[10px] text-gray-400 font-medium">All-inclusive rate</p>
                                            </div>
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                className="text-blue-900 border-blue-200 hover:bg-blue-50"
                                                onClick={(e) => { e.stopPropagation(); handleAddToCartClick(worker); }}
                                                disabled={addingToCart === worker.user_id || isInCart}
                                            >
                                                {addingToCart === worker.user_id ? (
                                                    <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Adding...</>
                                                ) : isInCart ? (
                                                    <><BadgeCheck className="mr-2 h-4 w-4" />Added</>
                                                ) : (
                                                    "Add to Cart"
                                                )}
                                            </Button>
                                        </div>
                                    </Card>
                                );
                            })}
                        </div>
                    )}

                    {/* --- TABLE VIEW --- */}
                    {!loading && employees.length > 0 && view === "table" && (
                        <Card className="border border-gray-200 shadow-sm overflow-hidden">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead className="bg-white border-b border-gray-100 text-xs uppercase font-semibold text-gray-500">
                                        <tr>
                                            <th className="px-6 py-4 w-1/4">Professional</th>
                                            <th className="px-6 py-4 text-center">Trade</th>
                                            <th className="px-6 py-4 text-center">Rate</th>
                                            <th className="px-6 py-4 text-center">On-Time</th>
                                            <th className="px-6 py-4 text-center">Distance</th>
                                            <th className="px-6 py-4 text-right">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100 bg-white">
                                        {employees.map((worker) => {
                                            const name = worker.user?.full_name || "Unknown Worker";
                                            const isInCart = cartItems.some((item) => item.employee_id === worker.user_id);
                                            return (
                                                <tr
                                                    key={worker.id}
                                                    className="hover:bg-blue-50/30 transition-colors cursor-pointer"
                                                    onClick={() => setSelectedEmployee(worker)}
                                                >
                                                    <td className="px-6 py-4">
                                                        <div className="flex items-center space-x-3">
                                                            <div className="h-10 w-10 rounded-full bg-gray-900 text-white flex items-center justify-center font-bold text-sm shrink-0 overflow-hidden">
                                                                {worker.photo_url ? (
                                                                    <img src={worker.photo_url} alt={name} className="h-full w-full object-cover" />
                                                                ) : (
                                                                    getInitials(name)
                                                                )}
                                                            </div>
                                                            <div>
                                                                <div className="flex items-center gap-2">
                                                                    <p className="font-bold text-gray-900">{name}</p>
                                                                    <BadgeCheck size={14} className="text-green-500 fill-green-100" />
                                                                </div>
                                                                {worker.review_count ? (
                                                                    <span className="text-xs text-yellow-600 flex items-center gap-1 mt-0.5">
                                                                        <Star size={11} className="fill-yellow-500 text-yellow-500" />
                                                                        {worker.average_rating} ({worker.review_count})
                                                                    </span>
                                                                ) : (
                                                                    <p className="text-xs text-gray-400">No reviews yet</p>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-4 text-center">
                                                        {worker.trade ? (
                                                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-100">{worker.trade}</span>
                                                        ) : <span className="text-gray-400">—</span>}
                                                    </td>
                                                    <td className="px-6 py-4 text-center">
                                                        <p className="font-bold text-gray-900">${(worker.hourly_rate * 1.30).toFixed(2)}/hr</p>
                                                        <p className="text-[10px] text-gray-400">All-inclusive</p>
                                                    </td>
                                                    <td className="px-6 py-4 text-center">
                                                        <div className="flex justify-center">{renderOnTimeBadge(worker)}</div>
                                                    </td>
                                                    <td className="px-6 py-4 text-center text-sm text-gray-600">
                                                        {worker.distance != null ? `${worker.distance} mi` : "—"}
                                                    </td>
                                                    <td className="px-6 py-4 text-right">
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            className="text-blue-900 border-blue-200 hover:bg-blue-50"
                                                            onClick={(e) => { e.stopPropagation(); handleAddToCartClick(worker); }}
                                                            disabled={addingToCart === worker.user_id || isInCart}
                                                        >
                                                            {isInCart ? <><BadgeCheck className="mr-1.5 h-3.5 w-3.5" />Added</> : "Add to Cart"}
                                                        </Button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                            <div className="border-t border-gray-100 p-4">
                                <p className="text-sm text-gray-400">Showing {employees.length} professional{employees.length !== 1 ? "s" : ""}</p>
                            </div>
                        </Card>
                    )}
                </>
            ) : (
                /* Saved Searches Tab Content */
                <div className="space-y-6">
                    {savedSearches.length === 0 ? (
                        <div className="text-center py-16 bg-gray-50 rounded-lg border border-dashed">
                            <Bookmark className="mx-auto h-12 w-12 text-gray-300 mb-4" />
                            <p className="font-medium text-gray-900 mb-1">No saved searches yet</p>
                            <p className="text-gray-500 mb-6 text-sm">Save your frequent search queries to get automated alerts when matching professionals become available.</p>
                            <Button 
                                variant="outline" 
                                className="border-blue-200 text-blue-700 hover:bg-blue-50"
                                onClick={() => setActiveTab("search")}
                            >
                                Start Searching
                            </Button>
                        </div>
                    ) : (
                        <div className="grid gap-4">
                            {savedSearches.map((search) => (
                                <Card key={search.id} className="shadow-sm border border-gray-200 p-4 hover:shadow-md transition-shadow">
                                    <div className="flex flex-col md:flex-row items-center justify-between gap-4">
                                        <div className="flex items-start space-x-4 flex-1">
                                            <div className={`p-3 rounded-lg ${search.search_criteria?.trade ? "bg-blue-50 text-blue-600" : "bg-orange-50 text-orange-600"}`}>
                                                <Bookmark size={20} />
                                            </div>
                                            <div>
                                                <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                                                    {search.name}
                                                    <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-gray-100 text-gray-500">
                                                        {search.search_criteria?.trade ? "Employee" : "General"}
                                                    </span>
                                                </h3>
                                                <p className="text-sm text-gray-500 mt-1">
                                                    {search.search_criteria?.trade ? `Role: ${search.search_criteria.trade}` : "All Trades"}
                                                    {search.search_criteria?.searchTerm ? ` • Query: ${search.search_criteria.searchTerm}` : ""}
                                                </p>
                                                <div className="flex items-center text-xs text-gray-400 mt-2 space-x-4">
                                                    <span className="flex items-center">
                                                        <Clock size={12} className="mr-1" />Created: {new Date(search.created_at).toLocaleDateString()}
                                                    </span>
                                                    <span className="font-medium text-gray-500">
                                                        {search.alert_preference === 'Daily_Digest' ? 'Daily Alerts' : 'Instant Alerts'}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="flex items-center space-x-2 w-full md:w-auto justify-end">
                                            <Button
                                                size="sm"
                                                className="bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 shadow-sm"
                                                onClick={() => {
                                                    const role = search.search_criteria?.trade || "";
                                                    setSearchTerm(role);
                                                    setActiveTab("search");
                                                }}
                                            >
                                                <Play size={14} className="mr-2 text-green-600" /> Run Search
                                            </Button>
                                            <Button variant="ghost" size="sm" className="h-9 w-9 p-0 text-gray-400 hover:text-blue-600">
                                                <Edit2 size={16} />
                                            </Button>
                                            <Button variant="ghost" size="sm" className="h-9 w-9 p-0 text-gray-400 hover:text-red-600">
                                                <Trash2 size={16} />
                                            </Button>
                                        </div>
                                    </div>
                                </Card>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* Booking Date Selection Modal */}
            <Dialog open={!!employeeToBook} onOpenChange={(open) => !open && setEmployeeToBook(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Select Booking Dates</DialogTitle>
                        <DialogDescription>
                            Please select the expected start and end dates for {employeeToBook?.user?.full_name}.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        {(() => {
                            const disabledDays: any[] = [];
                            if (employeeToBook?.start_date) disabledDays.push({ before: new Date(employeeToBook.start_date) });
                            if (employeeToBook?.end_date) disabledDays.push({ after: new Date(employeeToBook.end_date) });
                            if (employeeToBook?.blocked_dates && Array.isArray(employeeToBook.blocked_dates)) {
                                employeeToBook.blocked_dates.forEach(d => disabledDays.push(new Date(d)));
                            }
                            const isDateAvailable = (date: Date) => {
                                if (!employeeToBook) return false;
                                const d = new Date(date); d.setHours(0, 0, 0, 0);
                                const start = employeeToBook.start_date ? new Date(employeeToBook.start_date) : null;
                                if (start) start.setHours(0, 0, 0, 0);
                                const end = employeeToBook.end_date ? new Date(employeeToBook.end_date) : null;
                                if (end) end.setHours(0, 0, 0, 0);
                                if (start && d < start) return false;
                                if (end && d > end) return false;
                                if (employeeToBook.blocked_dates && Array.isArray(employeeToBook.blocked_dates)) {
                                    const dateStr = d.toLocaleDateString('en-CA');
                                    if (employeeToBook.blocked_dates.includes(dateStr)) return false;
                                }
                                return true;
                            };
                            return (
                                <>
                                    <div className="space-y-2">
                                        <Label>Start Date</Label>
                                        <DatePicker value={bookingStartDate} onChange={(date) => date && setBookingStartDate(date)} disabled={disabledDays} modifiers={{ available: isDateAvailable }} />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>End Date</Label>
                                        <DatePicker value={bookingEndDate} onChange={(date) => date && setBookingEndDate(date)} disabled={disabledDays} modifiers={{ available: isDateAvailable }} />
                                    </div>
                                </>
                            );
                        })()}
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setEmployeeToBook(null)}>Cancel</Button>
                        <Button onClick={confirmAddToCart} disabled={!!addingToCart}>
                            {addingToCart ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                            Confirm & Add to Cart
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
