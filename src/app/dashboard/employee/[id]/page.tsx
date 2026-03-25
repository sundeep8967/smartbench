"use client";

import { useParams, useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { BadgeCheck, MapPin, Briefcase, ChevronLeft, Loader2, Mail, Shield } from "lucide-react";
import { useState } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/swr-fetcher";

export default function WorkerProfilePage() {
    const params = useParams();
    const router = useRouter();
    const [activeTab, setActiveTab] = useState("overview");

    const userId = typeof params.id === "string" ? params.id : "";
    const { data, isLoading, error } = useSWR(
        userId ? `/api/employees/${userId}` : null,
        fetcher
    );

    const employee = data?.employee;

    const getInitials = (name: string) =>
        name.split(" ").map((n: string) => n[0]).join("").toUpperCase().slice(0, 2);

    if (isLoading) {
        return (
            <div className="flex items-center justify-center py-24">
                <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
                <span className="ml-3 text-gray-500">Loading profile...</span>
            </div>
        );
    }

    if (error || !employee) {
        return (
            <div className="flex flex-col items-center justify-center py-24 gap-4">
                <p className="text-gray-500">Employee not found.</p>
                <Button variant="outline" onClick={() => router.back()}>Go Back</Button>
            </div>
        );
    }

    const statusColors: Record<string, string> = {
        "Hired": "bg-green-50 text-green-600 border-green-100",
        "Listed": "bg-blue-50 text-blue-600 border-blue-100",
        "Invite Sent": "bg-yellow-50 text-yellow-600 border-yellow-100",
        "Available": "bg-orange-50 text-orange-500 border-orange-100",
    };

    return (
        <div className="space-y-6 max-w-5xl mx-auto">
            {/* Back Button */}
            <button
                onClick={() => router.back()}
                className="flex items-center text-sm text-gray-500 hover:text-gray-900 transition-colors"
            >
                <ChevronLeft size={16} className="mr-1" />
                Back to Employees
            </button>

            {/* Header Card */}
            <Card className="p-6 md:p-8 border-gray-200 shadow-sm bg-white">
                <div className="flex flex-col md:flex-row items-center md:items-start gap-6">
                    {/* Avatar */}
                    <div className="h-24 w-24 rounded-full bg-gray-900 text-white flex items-center justify-center font-bold text-3xl border-4 border-white shadow-lg shrink-0 overflow-hidden">
                        {employee.photo_url ? (
                            <img src={employee.photo_url} alt={employee.name} className="h-full w-full object-cover" />
                        ) : (
                            getInitials(employee.name)
                        )}
                    </div>

                    {/* Info */}
                    <div className="flex-1 text-center md:text-left space-y-2">
                        <div className="flex flex-col md:flex-row items-center md:items-center gap-2">
                            <h1 className="text-3xl font-bold text-gray-900">{employee.name}</h1>
                            {employee.user_state === "Active" && (
                                <BadgeCheck size={24} className="text-blue-500" />
                            )}
                        </div>

                        <div className="flex flex-wrap justify-center md:justify-start gap-3 text-sm text-gray-500 mt-1">
                            <div className="flex items-center">
                                <Mail size={14} className="mr-1 text-gray-400" />
                                {employee.email}
                            </div>
                            {employee.home_zip_code && (
                                <div className="flex items-center">
                                    <MapPin size={14} className="mr-1 text-gray-400" />
                                    {employee.home_zip_code}
                                </div>
                            )}
                            {employee.trade && (
                                <div className="flex items-center">
                                    <Briefcase size={14} className="mr-1 text-gray-400" />
                                    {employee.trade}
                                </div>
                            )}
                        </div>

                        {/* Status + Role badges */}
                        <div className="flex flex-wrap justify-center md:justify-start gap-2 mt-3">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${statusColors[employee.deployment_status] || statusColors["Available"]}`}>
                                {employee.deployment_status}
                            </span>
                            {(employee.roles as string[]).map((role: string) => (
                                <span key={role} className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600 border border-gray-200">
                                    {role === "worker" ? "Field Worker" : role.charAt(0).toUpperCase() + role.slice(1)}
                                </span>
                            ))}
                        </div>

                        {/* Skills */}
                        {employee.skills?.length > 0 && (
                            <div className="flex flex-wrap justify-center md:justify-start gap-2 mt-3">
                                {(employee.skills as string[]).map((skill: string) => (
                                    <span key={skill} className="px-3 py-1 bg-blue-50 text-blue-700 text-xs rounded-full font-medium border border-blue-100">
                                        {skill}
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Rate */}
                    {employee.hourly_rate && (
                        <div className="flex flex-col items-center md:items-end border-t md:border-t-0 md:border-l border-gray-100 pt-4 md:pt-0 md:pl-8 shrink-0">
                            <span className="text-3xl font-bold text-gray-900">${Number(employee.hourly_rate).toFixed(2)}</span>
                            <span className="text-gray-500 text-sm">/hr lending rate</span>
                        </div>
                    )}
                </div>
            </Card>

            {/* Tabs */}
            <Card className="border-gray-200 shadow-sm overflow-hidden">
                <div className="flex border-b border-gray-200 bg-white px-4 pt-4">
                    {["overview"].map(tab => (
                        <button
                            key={tab}
                            onClick={() => setActiveTab(tab)}
                            className={`pb-4 px-4 text-sm font-medium border-b-2 transition-colors capitalize ${activeTab === tab ? "border-blue-900 text-blue-900" : "border-transparent text-gray-500 hover:text-gray-700"}`}
                        >
                            {tab}
                        </button>
                    ))}
                </div>

                <div className="p-6">
                    {activeTab === "overview" && (
                        <div className="space-y-4">
                            <h3 className="font-bold text-gray-900">About {employee.name}</h3>
                            <p className="text-gray-400 italic">No additional details available.</p>
                        </div>
                    )}
                </div>
            </Card>
        </div>
    );
}
