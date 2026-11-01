import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { DeleteProjectButton } from "@/components/projects/delete-project-button";
import { EditProjectDialog } from "@/components/projects/edit-project-dialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { MapPin, Calendar as CalendarIcon, Clock, ArrowLeft, Users, Navigation2 } from "lucide-react";
import { format } from "date-fns";
import type { Project } from "@/types";
import { StaticMap } from "@/components/ui/static-map";

export default async function ProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
    const { id: projectId } = await params;
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
        redirect("/login");
    }

    const { data: member } = await supabase
        .from('company_members')
        .select('company_id')
        .eq('user_id', user.id)
        .eq('status', 'Active')
        .maybeSingle();

    if (!member) {
        return <div className="p-8">Unauthorized. No active company.</div>;
    }

    // Parallel Fetching
    const [projectRes, companyRes] = await Promise.all([
        supabase
            .from('projects')
            .select('*')
            .eq('id', projectId)
            .eq('company_id', member.company_id)
            .single(),
        supabase
            .from('companies')
            .select('minimum_shift_length_hours')
            .eq('id', member.company_id)
            .single()
    ]);

    const project = projectRes.data as Project | null;
    const company = companyRes.data;

    if (!project) {
        return (
            <div className="w-full space-y-dynamic">
                <Button variant="ghost" size="sm" asChild className="-ml-2 mb-4">
                    <Link href="/app/projects"><ArrowLeft className="mr-2 h-4 w-4" /> Back to Projects</Link>
                </Button>
                <div className="p-8 text-center bg-gray-50 rounded-lg border border-dashed">
                    Project not found or you do not have permission to view it.
                </div>
            </div>
        );
    }

    return (
        <div className="w-full space-y-dynamic">
            {/* Header */}
            <div className="flex items-center gap-4">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{project.name}</h1>
                <Button variant="ghost" size="sm" asChild className="group transition-all duration-300 h-8 px-2 hover:text-gray-900">
                    <Link href="/app/projects">
                        <ArrowLeft className="mr-1.5 h-4 w-4 transition-transform duration-300 group-hover:-translate-x-1" />
                        Back
                    </Link>
                </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500 fill-mode-both">
                <div className="md:col-span-2 space-y-6">
                    <Card noPadding>
                        <CardHeader className="px-dynamic py-4 border-b border-card-border bg-white">
                            <CardTitle>Project Details</CardTitle>
                        </CardHeader>
                        <CardContent className="p-dynamic space-y-4">
                            <div>
                                <h4 className="text-sm font-medium text-muted-foreground mb-1">Address</h4>
                                <a
                                    href={project.lat && project.lng
                                        ? `https://www.google.com/maps/search/?api=1&query=${project.lat},${project.lng}`
                                        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(project.address)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center text-sm font-medium text-gray-900 hover:text-primary transition-colors"
                                >
                                    <MapPin className="h-4 w-4 mr-2 flex-shrink-0 text-text-secondary" />
                                    <span className="underline underline-offset-2 break-words">{project.address}</span>
                                </a>
                            </div>
                            {project.project_description && (
                                <div>
                                    <h4 className="text-sm font-medium text-muted-foreground mb-1">Project Description</h4>
                                    <p className="text-sm">{project.project_description}</p>
                                </div>
                            )}
                            <div className="pt-4 border-t space-y-4">
                                <div>
                                    <h4 className="text-sm font-medium text-muted-foreground mb-1">Project Working Hours</h4>
                                    <div className="flex items-center text-sm font-medium">
                                        <Clock className="w-4 h-4 mr-2 text-primary flex-shrink-0" />
                                        {project.daily_start_time ? (() => {
                                            const [h, m] = project.daily_start_time.slice(0, 5).split(":");
                                            let hr = parseInt(h, 10);
                                            if (hr === 0 && (m === "00" || !m)) {
                                                return (
                                                    <span className="flex items-center gap-2">
                                                        <span>24-Hour Site Access (Round-the-Clock &amp; Overnight)</span>
                                                        <Badge variant="outline" className="text-emerald-700 bg-emerald-50 border-emerald-200 text-xs">
                                                            24/7 Enabled
                                                        </Badge>
                                                    </span>
                                                );
                                            }
                                            const suffix = hr >= 12 ? "pm" : "am";
                                            const displayHr = hr === 0 ? 12 : hr > 12 ? hr - 12 : hr;
                                            return <span>Earliest Start Time: {displayHr}:{m}{suffix}</span>;
                                        })() : 'Not specified'}
                                    </div>
                                </div>
                            </div>
                            {project.meeting_instructions && (
                                <div className="pt-2">
                                    <h4 className="text-sm font-medium text-muted-foreground mb-1">Specific Instructions</h4>
                                    <p className="text-sm bg-amber-50 text-amber-900 p-3 rounded-md border border-amber-200 whitespace-pre-wrap">
                                        {project.meeting_instructions}
                                    </p>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>

                <div className="space-y-6">
                    <Card className="overflow-hidden shadow-sm h-full flex flex-col" noPadding>
                        <CardHeader className="px-dynamic py-4 border-b border-card-border bg-white z-10 relative">
                            <CardTitle>
                                Site Location
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-dynamic flex-1 flex flex-col">
                            {/* Map taking full container but padded */}
                            <div className="w-full flex-1 bg-gray-100 flex-shrink-0 min-h-[200px] max-h-[260px] rounded-md overflow-hidden relative">
                                {project.lat && project.lng ? (
                                    <StaticMap lat={project.lat} lng={project.lng} zoom={18} />
                                ) : (
                                    <div className="w-full h-full flex items-center justify-center text-text-tertiary text-sm p-4 text-center">
                                        No coordinates available for this location.
                                    </div>
                                )}
                            </div>
                            {project.lat && project.lng && (
                                <div className="pt-4 flex justify-center">
                                    <a
                                        href={`https://www.google.com/maps/search/?api=1&query=${project.lat},${project.lng}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="flex items-center gap-1.5 text-sm font-semibold text-primary hover:text-primary transition-colors"
                                    >
                                        <MapPin className="h-4 w-4" />
                                        Open in Google Maps
                                    </a>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    );
}
