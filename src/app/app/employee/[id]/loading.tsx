import { Skeleton } from "@/components/ui/skeleton";
import { ChevronLeft } from "lucide-react";

export default function WorkerProfileLoading() {
    return (
        <div className="w-full flex flex-col space-y-6 max-w-4xl mx-auto pb-16 animate-in fade-in duration-200">
            {/* Top Bar */}
            <div className="flex items-center justify-between">
                <div className="flex items-center text-sm text-text-secondary font-semibold">
                    <ChevronLeft size={16} className="mr-1" />
                    <span>Back to Employees</span>
                </div>
                <div className="flex gap-2">
                    <Skeleton className="h-6 w-20 rounded-full" />
                    <Skeleton className="h-6 w-24 rounded-full" />
                </div>
            </div>

            {/* Tab Navigation Skeleton */}
            <div className="flex items-center p-1 bg-gray-100 rounded-xl w-full sm:w-fit border border-gray-200/80 gap-2">
                <Skeleton className="h-8 w-24 rounded-lg bg-white shadow-xs" />
                <Skeleton className="h-8 w-24 rounded-lg bg-gray-200/50" />
                <Skeleton className="h-8 w-36 rounded-lg bg-gray-200/50" />
                <Skeleton className="h-8 w-28 rounded-lg bg-gray-200/50" />
            </div>

            {/* Main Card Skeleton */}
            <div className="bg-white rounded-xl border border-card-border shadow-xs p-6 space-y-6">
                <div className="flex items-center gap-4 pb-4 border-b border-gray-100">
                    <Skeleton className="h-20 w-20 rounded-full shrink-0" />
                    <div className="space-y-2 flex-1">
                        <Skeleton className="h-6 w-48" />
                        <Skeleton className="h-4 w-32" />
                    </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <Skeleton className="h-4 w-20" />
                        <Skeleton className="h-10 w-full rounded-md" />
                    </div>
                    <div className="space-y-2">
                        <Skeleton className="h-4 w-24" />
                        <Skeleton className="h-10 w-full rounded-md" />
                    </div>
                </div>
            </div>
        </div>
    );
}
