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
        .single();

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
            <div className="space-y-8">
                <Button variant="ghost" size="sm" asChild className="-ml-2 mb-4">
                    <Link href="/dashboard/projects"><ArrowLeft className="mr-2 h-4 w-4" /> Back to Projects</Link>
                </Button>
                <div className="p-8 text-center bg-gray-50 rounded-lg border border-dashed">
                    Project not found or you do not have permission to view it.
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-8">
            {/* Header */}
            <div className="space-y-4">
                <Button variant="ghost" size="sm" asChild className="-ml-2 group transition-all duration-300">
                    <Link href="/dashboard/projects">
                        <ArrowLeft className="mr-2 h-4 w-4 transition-transform duration-300 group-hover:-translate-x-1" />
                        Back to Projects
                    </Link>
                </Button>

                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-4">
                    <div className="min-w-0">
                        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mb-2">{project.name}</h1>
                    </div>
                    <div className="flex items-center gap-3 flex-shrink-0">
                        <EditProjectDialog project={project} />
                        <DeleteProjectButton projectId={projectId} />
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500 fill-mode-both">
                <div className="md:col-span-2 space-y-6">
                    <Card noPadding>
                        <CardHeader className="px-6 py-4 border-b border-gray-100 bg-white">
                            <CardTitle>Project Details</CardTitle>
                        </CardHeader>
                        <CardContent className="p-6 space-y-4">
                            <div>
                                <h4 className="text-sm font-medium text-muted-foreground mb-1">Address</h4>
                                <a
                                    href={project.lat && project.lng
                                        ? `https://www.google.com/maps/search/?api=1&query=${project.lat},${project.lng}`
                                        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(project.address)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center text-sm font-medium text-gray-900 hover:text-blue-600 transition-colors"
                                >
                                    <MapPin className="h-4 w-4 mr-2 flex-shrink-0 text-gray-500" />
                                    <span className="underline underline-offset-2 break-words">{project.address}</span>
                                </a>
                            </div>
                            {project.project_description && (
                                <div>
                                    <h4 className="text-sm font-medium text-muted-foreground mb-1">Project Description</h4>
                                    <p className="text-sm">{project.project_description}</p>
                                </div>
                            )}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t">
                                <div>
                                    <h4 className="text-sm font-medium text-muted-foreground mb-1">Earliest Start Time</h4>
                                    <p className="text-sm font-medium flex items-center">
                                        <Clock className="w-4 h-4 mr-2 text-blue-600" />
                                        {project.daily_start_time ? (() => {
                                            const [h, m] = project.daily_start_time.slice(0, 5).split(":");
                                            let hr = parseInt(h, 10);
                                            const suffix = hr >= 12 ? "pm" : "am";
                                            if (hr === 0) hr = 12;
                                            else if (hr > 12) hr -= 12;
                                            return `${hr}:${m}${suffix}`;
                                        })() : 'Not specified'}
                                    </p>
                                </div>
                                <div>
                                    <h4 className="text-sm font-medium text-muted-foreground mb-1">Meeting Point</h4>
                                    <p className="text-sm font-medium flex items-center">
                                        <Users className="w-4 h-4 mr-2 text-green-600" />
                                        {project.meeting_location_type || 'Front of House'}
                                    </p>
                                </div>
                            </div>
                            {project.meeting_instructions && (
                                <div>
                                    <h4 className="text-sm font-medium text-muted-foreground mb-1">Arrival Instructions</h4>
                                    <p className="text-sm bg-amber-50 text-amber-900 p-3 rounded-md border border-amber-200">
                                        {project.meeting_instructions}
                                    </p>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>

                <div className="space-y-6">
                    <Card className="overflow-hidden shadow-sm h-full flex flex-col" noPadding>
                        <CardHeader className="px-6 py-4 border-b border-gray-100 bg-white z-10 relative">
                            <CardTitle>
                                Site Location
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-6 pt-4 flex-1 flex flex-col">
                            {/* Map taking full container but padded */}
                            <div className="w-full flex-1 bg-gray-100 flex-shrink-0 min-h-[200px] max-h-[260px] rounded-md overflow-hidden relative">
                                {project.lat && project.lng ? (
                                    <StaticMap lat={project.lat} lng={project.lng} zoom={18} />
                                ) : (
                                    <div className="w-full h-full flex items-center justify-center text-gray-400 text-sm p-4 text-center">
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
                                        className="flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:text-blue-800 transition-colors"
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
