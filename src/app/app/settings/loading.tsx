import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
    return (
        <div className="space-y-6">
            <Skeleton className="h-7 w-24" />
            {/* Settings sections */}
            {[1, 2, 3].map(section => (
                <div key={section} className="bg-white rounded-xl border border-gray-100 shadow-sm p-6 space-y-5">
                    <div className="space-y-1">
                        <Skeleton className="h-5 w-40" />
                        <Skeleton className="h-3 w-64" />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {[1, 2, 3, 4].map(i => (
                            <div key={i} className="space-y-1.5">
                                <Skeleton className="h-3 w-24" />
                                <Skeleton className="h-10 w-full rounded-lg" />
                            </div>
                        ))}
                    </div>
                    <Skeleton className="h-9 w-28 rounded-lg ml-auto" />
                </div>
            ))}
        </div>
    );
}
