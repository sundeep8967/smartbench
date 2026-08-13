import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
    return (
        <div className="space-y-6">
            {/* Profile header */}
            <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-6 flex items-center gap-5">
                <Skeleton className="h-20 w-20 rounded-full shrink-0" />
                <div className="space-y-2 flex-1">
                    <Skeleton className="h-6 w-48" />
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-4 w-56" />
                </div>
                <Skeleton className="h-9 w-28 rounded-lg shrink-0" />
            </div>
            {/* Details form */}
            <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-6 space-y-4">
                <Skeleton className="h-5 w-32" />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {[1, 2, 3, 4, 5, 6].map(i => (
                        <div key={i} className="space-y-1.5">
                            <Skeleton className="h-3 w-24" />
                            <Skeleton className="h-10 w-full rounded-lg" />
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
