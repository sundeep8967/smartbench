"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/use-toast";
import { Plus, X, Check } from "lucide-react";
import { AddressInput } from "@/components/ui/address-input";
import { LocationPickerMap } from "@/components/ui/location-picker-map";
import { createProjectAction } from "@/app/app/projects/actions";
import tzlookup from "tz-lookup";
import * as SliderPrimitive from "@radix-ui/react-slider";
import { Checkbox } from "@/components/ui/checkbox";

// Time helpers for working hours slider (matching Marketplace preferences)
function timeStringToNumber(timeStr: string | null | undefined): number {
    if (!timeStr) return 7;
    const parts = timeStr.split(":");
    const hours = parseInt(parts[0], 10) || 0;
    const minutes = parseInt(parts[1], 10) || 0;
    return hours + minutes / 60;
}

function numberToTimeString(num: number): string {
    const hours = Math.floor(num);
    const minutes = Math.round((num - hours) * 60);
    return `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}`;
}

function formatTimeDisplay12h(num: number): string {
    const totalMinutes = Math.round(num * 60);
    const hours24 = Math.floor(totalMinutes / 60) % 24;
    const minutes = totalMinutes % 60;
    const period = hours24 < 12 ? "AM" : "PM";
    const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
    return `${hours12}:${minutes.toString().padStart(2, "0")} ${period}`;
}

export function CreateProjectDialog({ onProjectCreated, trigger }: { onProjectCreated?: (project?: any) => void, trigger?: React.ReactNode } = {}) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const pathname = usePathname();
    const { toast } = useToast();
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);

    const [isPinMoved, setIsPinMoved] = useState(false);
    const [isPinConfirmed, setIsPinConfirmed] = useState(false);

    // Working hours range (defaults: 6:00 AM - 5:00 PM = 6 to 17)
    const [startHour, setStartHour] = useState<number>(6);
    const [endHour, setEndHour] = useState<number>(17);

    useEffect(() => {
        if (searchParams.get("action") === "create") {
            setOpen(true);
            router.replace(pathname, { scroll: false });
        }
    }, [searchParams, pathname, router]);

    useEffect(() => {
        if (open) {
            setIsPinMoved(false);
            setIsPinConfirmed(false);
        }
    }, [open]);

    const [formData, setFormData] = useState({
        name: "",
        project_description: "",
        address: "",
        city: "",
        state: "",
        zip: "",
        lat: undefined as number | undefined,
        lng: undefined as number | undefined,
        timezone: "America/Chicago",
        daily_start_time: "06:00",
        meeting_location_type: "Front of House",
        meeting_instructions: "",
        required_attire: "Street Clothes",
        required_attire_details: ""
    });

    const handleChange = (field: string, value: any) => {
        setFormData(prev => ({ ...prev, [field]: value }));
    };

    const handleSliderChange = (vals: number[]) => {
        if (vals.length === 2) {
            const [s, e] = vals;
            setStartHour(s);
            setEndHour(e);
            handleChange("daily_start_time", numberToTimeString(s));
        }
    };

    const totalHours = Math.round((endHour - startHour) * 10) / 10;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        try {
            if (formData.lat === undefined || formData.lng === undefined) {
                toast({
                    title: "Invalid Address Selection",
                    description: "Please select an address from the Google Maps dropdown to ensure accurate coordinates.",
                    variant: "destructive"
                });
                setLoading(false);
                return;
            }

            if (!formData.zip || formData.zip.trim() === "") {
                toast({
                    title: "Zip Code Required",
                    description: "A zip code is required. The selected address didn't return one automatically — please type it in the Zip Code field manually.",
                    variant: "destructive"
                });
                setLoading(false);
                return;
            }

            const createdProject = await createProjectAction({
                ...formData,
                daily_start_time: numberToTimeString(startHour),
            });

            toast({ title: "Success", description: "Project created successfully." });
            setOpen(false);
            setFormData({
                name: "",
                project_description: "",
                address: "",
                city: "",
                state: "",
                zip: "",
                lat: undefined,
                lng: undefined,
                timezone: "America/Chicago",
                daily_start_time: "06:00",
                meeting_location_type: "Front of House",
                meeting_instructions: "",
                required_attire: "Street Clothes",
                required_attire_details: ""
            });
            setStartHour(6);
            setEndHour(17);
            if (onProjectCreated) onProjectCreated(createdProject);
        } catch (error: any) {
            toast({ title: "Error", description: error.message, variant: "destructive" });
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                {trigger || <Button><Plus className="mr-2 h-4 w-4" /> Create Project</Button>}
            </DialogTrigger>
            <DialogContent
                className="sm:max-w-[480px] p-6 max-h-[90vh] overflow-y-auto"
                onInteractOutside={(e) => {
                    const target = e.target as HTMLElement;
                    if (target.closest('.pac-container')) {
                        e.preventDefault();
                    }
                }}
            >
                <DialogHeader className="pb-2">
                    <DialogTitle className="text-xl font-bold text-gray-900 text-left">Create New Project</DialogTitle>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="space-y-4">
                    {/* Project Name */}
                    <div className="space-y-1.5">
                        <Label htmlFor="name" className="text-sm font-bold text-gray-800">Project Name</Label>
                        <Input
                            id="name"
                            value={formData.name}
                            onChange={(e) => handleChange('name', e.target.value)}
                            placeholder="Wegier Kitchen"
                            className="h-10 text-sm border-gray-300 rounded-lg focus-visible:ring-primary font-medium"
                            required
                        />
                    </div>

                    {/* Site Address */}
                    <div className="space-y-1.5">
                        <Label htmlFor="address" className="text-sm font-bold text-gray-800">Site Address</Label>
                        <AddressInput
                            value={formData.address}
                            onChange={(address, components) => {
                                // MVP geo-restriction: Minnesota only
                                const state = (components?.state || "").toLowerCase();
                                if (state && state !== "minnesota" && state !== "mn") {
                                    toast({
                                        title: "📍 Currently Available in Minnesota Only",
                                        description: "SmartBench is currently available in Minnesota, USA. We're expanding soon — stay tuned!",
                                        variant: "destructive",
                                    });
                                    setFormData(prev => ({ ...prev, address: "", lat: undefined, lng: undefined }));
                                    setIsPinMoved(false);
                                    setIsPinConfirmed(false);
                                    return;
                                }
                                setIsPinMoved(false);
                                setIsPinConfirmed(false);
                                setFormData(prev => ({
                                    ...prev,
                                    address,
                                    city: components?.city || "",
                                    state: components?.state || "",
                                    zip: components?.zipCode || "",
                                    lat: components?.lat,
                                    lng: components?.lng,
                                    timezone: (components?.lat && components?.lng) ? tzlookup(components.lat, components.lng) : "America/Chicago"
                                }));
                            }}
                            required
                        />
                    </div>

                    {/* Confirm Meeting Location / Map */}
                    {formData.lat !== undefined && formData.lng !== undefined && (
                        <div className="space-y-2 pt-1">
                            <div className="flex items-center justify-between">
                                <Label className="text-sm font-bold text-gray-800">Confirm Meeting Location</Label>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant={isPinConfirmed ? "outline" : "default"}
                                    className={`h-8 px-3 rounded-lg text-xs font-semibold ${
                                        isPinConfirmed
                                            ? "border-green-500 text-green-700 bg-green-50 hover:bg-green-100 hover:text-green-800 font-bold"
                                            : "bg-primary text-white hover:bg-primary/90"
                                    }`}
                                    disabled={!isPinMoved || isPinConfirmed}
                                    onClick={() => setIsPinConfirmed(true)}
                                >
                                    {isPinConfirmed ? "Confirmed ✓" : "Confirm Pin"}
                                </Button>
                            </div>
                            <LocationPickerMap
                                lat={formData.lat}
                                lng={formData.lng}
                                onChange={(lat, lng, address, components) => {
                                    setIsPinMoved(true);
                                    setIsPinConfirmed(false);
                                    setFormData(prev => ({
                                        ...prev,
                                        lat,
                                        lng,
                                        ...(address ? { address } : {}),
                                        ...(components?.city ? { city: components.city } : {}),
                                        ...(components?.state ? { state: components.state } : {}),
                                        ...(components?.zipCode ? { zip: components.zipCode } : {}),
                                        timezone: (lat && lng) ? tzlookup(lat, lng) : "America/Chicago"
                                    }))
                                }}
                            />
                        </div>
                    )}

                    {/* Project Working Hours (Dual Range Slider) */}
                    <div className="space-y-3 pt-2">
                        <Label className="text-sm font-bold text-gray-800">Project Working Hours</Label>
                        <div className="flex items-center justify-between">
                            <span className="text-sm font-extrabold text-gray-900 tracking-tight flex items-center gap-1.5">
                                <span>{formatTimeDisplay12h(startHour)} - {formatTimeDisplay12h(endHour)}</span>
                                {endHour > 24 && (
                                    <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 rounded-full">
                                        Overnight (+1 Day)
                                    </span>
                                )}
                            </span>
                            <span className="text-xs font-bold text-primary bg-primary/10 border border-primary/20 px-2.5 py-1 rounded-full">
                                {totalHours} hours total
                            </span>
                        </div>

                        {/* Interactive 36-Hour Slider */}
                        <div className="relative px-1 py-2">
                            <SliderPrimitive.Root
                                min={0}
                                max={36}
                                step={0.5}
                                value={[startHour, endHour]}
                                onValueChange={handleSliderChange}
                                className="relative flex w-full touch-none select-none items-center h-5 cursor-pointer"
                            >
                                <SliderPrimitive.Track className="relative h-2 w-full grow overflow-hidden rounded-full bg-gray-200">
                                    <SliderPrimitive.Range className="absolute h-full rounded-full bg-primary" />
                                </SliderPrimitive.Track>
                                <SliderPrimitive.Thumb className="block h-5 w-5 rounded-full border-2 border-primary bg-white shadow-md ring-offset-white transition-all hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2" />
                                <SliderPrimitive.Thumb className="block h-5 w-5 rounded-full border-2 border-primary bg-white shadow-md ring-offset-white transition-all hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2" />
                            </SliderPrimitive.Root>

                            {/* 36-Hour Timeline labels */}
                            <div className="flex justify-between text-[10px] sm:text-[11px] font-bold text-gray-400 mt-2 px-0.5">
                                <span>12 AM</span>
                                <span>6 AM</span>
                                <span>12 PM</span>
                                <span>6 PM</span>
                                <span className="text-gray-600 font-extrabold">12 AM</span>
                                <span>6 AM</span>
                                <span>12 PM</span>
                            </div>
                        </div>

                        {/* 24-Hours Site Access Option */}
                        <div className="pt-1.5 flex items-center justify-between border-t border-gray-100">
                            <div className="flex items-center space-x-2">
                                <Checkbox
                                    id="create-24h-access"
                                    checked={startHour === 0 && endHour === 24}
                                    onCheckedChange={(checked) => {
                                        if (checked) {
                                            handleSliderChange([0, 24]);
                                        } else {
                                            handleSliderChange([6, 17]);
                                        }
                                    }}
                                />
                                <Label
                                    htmlFor="create-24h-access"
                                    className="text-xs font-semibold text-gray-700 cursor-pointer select-none"
                                >
                                    24-Hour Site Access (Round-the-Clock &amp; Overnight)
                                </Label>
                            </div>
                            {startHour === 0 && endHour === 24 && (
                                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                                    24/7 Enabled
                                </span>
                            )}
                        </div>
                    </div>

                    {/* Project Description */}
                    <div className="space-y-1.5 pt-1">
                        <Label htmlFor="project_description" className="text-sm font-bold text-gray-800">Project Description</Label>
                        <Textarea
                            id="project_description"
                            value={formData.project_description}
                            onChange={(e) => handleChange('project_description', e.target.value)}
                            placeholder={"Ex: Kitchen remodel in 1920's home\nEx: Interior tenant improvement of 3,500 SF commercial space"}
                            className="min-h-[72px] text-xs font-normal border-gray-300 rounded-lg placeholder:text-gray-400 leading-relaxed resize-y"
                        />
                    </div>

                    {/* Specific Instructions */}
                    <div className="space-y-1.5 pt-1">
                        <Label htmlFor="meeting_instructions" className="text-sm font-bold text-gray-800">Specific Instructions</Label>
                        <Textarea
                            id="meeting_instructions"
                            value={formData.meeting_instructions}
                            onChange={(e) => handleChange('meeting_instructions', e.target.value)}
                            placeholder="Help workers prepare for and locate your site: PPE, attire, tools, parking instructions, where to go if meeting inside, etc."
                            className="min-h-[72px] text-xs font-normal border-gray-300 rounded-lg placeholder:text-gray-400 leading-relaxed resize-y"
                        />
                    </div>

                    {/* Footer Buttons */}
                    <div className="flex items-center justify-end gap-3 pt-3">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setOpen(false)}
                            className="h-10 px-5 text-sm font-semibold border-gray-300 text-gray-700 hover:bg-gray-50 rounded-lg"
                        >
                            <X className="mr-1.5 h-4 w-4" /> Cancel
                        </Button>
                        <Button
                            type="submit"
                            disabled={loading || (formData.lat !== undefined && !isPinConfirmed)}
                            className="h-10 px-5 text-sm font-semibold bg-primary hover:bg-primary/90 text-white rounded-lg shadow-sm"
                        >
                            {loading ? (
                                <><Check className="mr-1.5 h-4 w-4" /> Creating...</>
                            ) : (
                                <><Check className="mr-1.5 h-4 w-4" /> Create Project</>
                            )}
                        </Button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}
