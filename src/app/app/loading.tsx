import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
    return (
        <div className="w-full space-y-dynamic">
            {/* Stats row */}
            <div className="grid gap-dynamic grid-cols-1 sm:grid-cols-2 lg:grid-cols-5">
                {[1, 2, 3, 4, 5].map(i => (
                    <div key={i} className="bg-white rounded-xl border border-gray-100 shadow-sm p-dynamic space-y-3">
                        <Skeleton className="h-4 w-24" />
                        <Skeleton className="h-8 w-16" />
                    </div>
                ))}
            </div>

            {/* Main content area */}
            <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-dynamic space-y-4">
                <div className="flex justify-between items-center">
                    <Skeleton className="h-5 w-36" />
                    <Skeleton className="h-4 w-16" />
                </div>
                {[1, 2, 3, 4, 5].map(i => (
                    <div key={i} className="flex items-center justify-between py-3 border-b border-gray-50 last:border-0">
                        <div className="flex items-center gap-4">
                            <Skeleton className="h-10 w-10 rounded-full shrink-0" />
                            <div className="space-y-2">
                                <Skeleton className="h-4 w-32" />
                                <Skeleton className="h-3 w-24" />
                            </div>
                        </div>
                        <Skeleton className="h-6 w-16 rounded-full" />
                    </div>
                ))}
            </div>
        </div>
    );
}
