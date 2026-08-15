"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/use-toast";
import { updateJobProfileAction } from "@/app/app/settings/actions";
import { Briefcase, Award, Sparkles, Plus, X, Save, Loader2 } from "lucide-react";
import useSWR from "swr";
import { fetcher } from "@/lib/swr-fetcher";

interface Skill {
    name: string;
    yearsExp: number;
}

interface Certification {
    name: string;
}

interface JobProfileTabProps {
    initialData: {
        trade?: string | null;
        skills?: Skill[];
        certifications?: Certification[];
    };
}

export function JobProfileTab({ initialData }: JobProfileTabProps) {
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);

    // Form state
    const [trade, setTrade] = useState(initialData.trade || "");
    const [skills, setSkills] = useState<Skill[]>(initialData.skills || []);
    const [selectedSkill, setSelectedSkill] = useState("");
    const [skillYears, setSkillYears] = useState<string>("");
    const [skillYearsError, setSkillYearsError] = useState(false);

    const [certifications, setCertifications] = useState<Certification[]>(initialData.certifications || []);
    const [certName, setCertName] = useState("");

    // Load trades and specialties from catalog API
    const { data: catalogData, isLoading: catalogLoading } = useSWR("/api/catalog", fetcher, { revalidateOnFocus: false });
    const catalogTrades = catalogData?.trades || [];
    const catalogSpecialties = catalogData?.specialties || [];

    const selectedTradeObj = catalogTrades.find((t: any) => t.name === trade);
    const availableSkills: string[] = selectedTradeObj
        ? Array.from(new Set(catalogSpecialties.filter((s: any) => s.trade_id === selectedTradeObj.id).map((s: any) => s.name as string)))
        : [];

    // Add skill
    const handleAddSkill = () => {
        if (!selectedSkill) return;
        const years = parseInt(skillYears, 10);
        if (isNaN(years) || years < 0) {
            setSkillYearsError(true);
            return;
        }
        setSkillYearsError(false);

        if (skills.some(s => s.name === selectedSkill)) {
            toast({ title: "Skill already added", variant: "destructive" });
            return;
        }

        setSkills([...skills, { name: selectedSkill, yearsExp: years }]);
        setSelectedSkill("");
        setSkillYears("");
    };

    // Remove skill
    const handleRemoveSkill = (skillName: string) => {
        setSkills(skills.filter(s => s.name !== skillName));
    };

    // Add certification
    const handleAddCert = () => {
        if (!certName.trim()) return;
        if (certifications.some(c => c.name.toLowerCase() === certName.trim().toLowerCase())) {
            toast({ title: "Certification already added", variant: "destructive" });
            return;
        }
        setCertifications([...certifications, { name: certName.trim() }]);
        setCertName("");
    };

    // Remove certification
    const handleRemoveCert = (name: string) => {
        setCertifications(certifications.filter(c => c.name !== name));
    };

    const isDirty = 
        trade !== (initialData.trade || "") ||
        JSON.stringify(skills) !== JSON.stringify(initialData.skills || []) ||
        JSON.stringify(certifications) !== JSON.stringify(initialData.certifications || []);

    useEffect(() => {
        if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty } }));
        }
    }, [isDirty]);

    // Save job profile
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: true } }));
        }
        try {
            await updateJobProfileAction({
                trade,
                skills,
                certifications,
            });
            toast({ title: "Job profile updated", description: "Your trade, skills, and certifications have been saved.", variant: "success" });
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileDirtyStatus", { detail: { isDirty: false } }));
            }
        } catch (err: any) {
            toast({ title: "Save failed", description: err.message, variant: "destructive" });
        } finally {
            setLoading(false);
            if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("profileSaveStatus", { detail: { isSaving: false } }));
            }
        }
    };

    return (
        <form id="profile-job-form" onSubmit={handleSubmit} className="space-y-6">
            {/* Primary Trade / Role Card */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader>
                    <CardTitle className="text-lg font-bold text-gray-900 flex items-center gap-2">
                        <Briefcase className="h-5 w-5 text-primary" />
                        Primary Trade / Role
                    </CardTitle>
                    <CardDescription>
                        Select the primary trade classification that best represents your role.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="space-y-1.5">
                        <Label htmlFor="trade" className="text-xs font-bold text-gray-700">
                            Primary Trade
                        </Label>
                        <Select value={trade} onValueChange={(val) => { setTrade(val); setSelectedSkill(""); }}>
                            <SelectTrigger className="w-full font-medium">
                                <SelectValue placeholder={catalogLoading ? "Loading trades..." : "Select your primary trade"} />
                            </SelectTrigger>
                            <SelectContent>
                                {catalogTrades.map((t: any) => (
                                    <SelectItem key={t.id || t.name} value={t.name}>
                                        {t.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </CardContent>
            </Card>

            {/* Skills & Specialties Card */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader>
                    <CardTitle className="text-lg font-bold text-gray-900 flex items-center gap-2">
                        <Sparkles className="h-5 w-5 text-primary" />
                        Skills & Specialties
                    </CardTitle>
                    <CardDescription>
                        Add technical specialties and indicate your years of hands-on experience.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                        <div className="sm:col-span-6 space-y-1.5">
                            <Label className="text-xs font-bold text-gray-700">Specialty / Skill</Label>
                            {availableSkills.length > 0 ? (
                                <Select value={selectedSkill} onValueChange={setSelectedSkill}>
                                    <SelectTrigger className="w-full">
                                        <SelectValue placeholder="Select specialty..." />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {availableSkills.map(skill => (
                                            <SelectItem key={skill} value={skill}>{skill}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            ) : (
                                <Input
                                    value={selectedSkill}
                                    onChange={(e) => setSelectedSkill(e.target.value)}
                                    placeholder="Type a skill or specialty..."
                                />
                            )}
                        </div>

                        <div className="sm:col-span-3 space-y-1.5">
                            <Label className="text-xs font-bold text-gray-700">Years of Exp.</Label>
                            <Input
                                type="number"
                                min="0"
                                max="50"
                                value={skillYears}
                                onChange={(e) => { setSkillYears(e.target.value); setSkillYearsError(false); }}
                                placeholder="e.g. 5"
                                className={skillYearsError ? "border-red-500" : ""}
                            />
                        </div>

                        <div className="sm:col-span-3">
                            <Button
                                type="button"
                                onClick={handleAddSkill}
                                disabled={!selectedSkill || !skillYears}
                                className={`w-full font-bold h-10 transition-all duration-200 ${
                                    selectedSkill && skillYears
                                        ? "bg-primary text-white hover:bg-primary/90 shadow-sm cursor-pointer"
                                        : "bg-gray-100 text-gray-400 border border-gray-200 cursor-not-allowed hover:bg-gray-100"
                                }`}
                            >
                                <Plus className="h-4 w-4 mr-1" />
                                Add
                            </Button>
                        </div>
                    </div>

                    {/* Skill Badges */}
                    <div className="pt-2 border-t border-gray-100">
                        <p className="text-xs font-semibold text-gray-600 mb-2">Selected Skills & Specialties:</p>
                        <div className="flex flex-wrap gap-2">
                            {skills.map((skill) => (
                                <Badge
                                    key={skill.name}
                                    variant="secondary"
                                    className="px-3 py-1.5 text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-2 rounded-lg shadow-sm"
                                >
                                    <span>{skill.name}</span>
                                    <span className="bg-emerald-200/60 text-emerald-900 text-[10px] px-1.5 py-0.5 rounded font-bold">
                                        {skill.yearsExp} {skill.yearsExp === 1 ? 'yr' : 'yrs'}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => handleRemoveSkill(skill.name)}
                                        className="text-emerald-500 hover:text-red-600 transition-colors ml-0.5 cursor-pointer"
                                        aria-label={`Remove ${skill.name}`}
                                    >
                                        <X size={13} />
                                    </button>
                                </Badge>
                            ))}
                            {skills.length === 0 && (
                                <p className="text-xs text-text-tertiary italic">No skills added yet. Select a specialty above and click "Add".</p>
                            )}
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Certifications Card */}
            <Card className="border border-card-border shadow-sm">
                <CardHeader>
                    <CardTitle className="text-lg font-bold text-gray-900 flex items-center gap-2">
                        <Award className="h-5 w-5 text-primary" />
                        Certifications & Licenses
                    </CardTitle>
                    <CardDescription>
                        List your professional credentials (e.g. OSHA 30, Master Electrician, Forklift Certified).
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="flex flex-col sm:flex-row gap-2.5 items-end">
                        <div className="flex-1 space-y-1.5 w-full">
                            <Label className="text-xs font-bold text-gray-700">Certification Name</Label>
                            <Input
                                value={certName}
                                onChange={(e) => setCertName(e.target.value)}
                                placeholder="e.g. OSHA 10, EPA 608 Universal, Journeyman License"
                                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleAddCert(); } }}
                            />
                        </div>
                        <Button
                            type="button"
                            onClick={handleAddCert}
                            disabled={!certName.trim()}
                            className={`font-bold h-10 shrink-0 w-full sm:w-auto px-5 transition-all duration-200 ${
                                certName.trim()
                                    ? "bg-primary text-white hover:bg-primary/90 shadow-sm cursor-pointer"
                                    : "bg-gray-100 text-gray-400 border border-gray-200 cursor-not-allowed hover:bg-gray-100"
                            }`}
                        >
                            <Plus className="h-4 w-4 mr-1" />
                            Add
                        </Button>
                    </div>

                    {/* Certification Badges */}
                    <div className="pt-2 border-t border-gray-100">
                        <p className="text-xs font-semibold text-gray-600 mb-2">Selected Certifications:</p>
                        <div className="flex flex-wrap gap-2">
                            {certifications.map((cert) => (
                                <Badge
                                    key={cert.name}
                                    variant="secondary"
                                    className="px-3 py-1.5 text-xs font-semibold bg-amber-50 text-amber-900 border border-amber-200 flex items-center gap-2 rounded-lg shadow-sm"
                                >
                                    <span>{cert.name}</span>
                                    <button
                                        type="button"
                                        onClick={() => handleRemoveCert(cert.name)}
                                        className="text-amber-500 hover:text-red-600 transition-colors ml-0.5 cursor-pointer"
                                        aria-label={`Remove ${cert.name}`}
                                    >
                                        <X size={13} />
                                    </button>
                                </Badge>
                            ))}
                            {certifications.length === 0 && (
                                <p className="text-xs text-text-tertiary italic">No certifications added yet. Enter a certification above and click "Add Certification".</p>
                            )}
                        </div>
                    </div>
                </CardContent>
            </Card>
        </form>
    );
}
