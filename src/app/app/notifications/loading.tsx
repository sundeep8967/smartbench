import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
    return (
        <div className="space-y-6">
            <Skeleton className="h-7 w-36" />
            {/* Notification items */}
            {[1, 2, 3, 4, 5].map(i => (
                <div key={i} className="bg-white rounded-xl border border-gray-100 shadow-sm p-5 flex items-start gap-4">
                    <Skeleton className="h-10 w-10 rounded-full shrink-0" />
                    <div className="flex-1 space-y-2">
                        <div className="flex justify-between">
                            <Skeleton className="h-4 w-56" />
                            <Skeleton className="h-3 w-16" />
                        </div>
                        <Skeleton className="h-3 w-3/4" />
                    </div>
                    <Skeleton className="h-8 w-8 rounded-lg shrink-0" />
                </div>
            ))}
        </div>
    );
}
