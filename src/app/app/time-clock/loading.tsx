import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardHeader, CardContent } from "@/components/ui/card";

export default function TimeClockLoading() {
    return (
        <div className="space-y-6 animate-in fade-in duration-300">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <Skeleton className="h-8 w-48 mb-2" />
                    <Skeleton className="h-5 w-72" />
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="md:col-span-2 space-y-6">
                    {/* Active Shift Card Skeleton */}
                    <Card>
                        <CardHeader className="pb-4 border-b">
                            <Skeleton className="h-6 w-32" />
                        </CardHeader>
                        <CardContent className="pt-6">
                            <div className="flex flex-col items-center justify-center space-y-4 py-8">
                                <Skeleton className="h-24 w-24 rounded-full" />
                                <Skeleton className="h-10 w-48" />
                                <Skeleton className="h-5 w-64" />
                            </div>
                            <div className="grid grid-cols-2 gap-4 mt-8 pt-6 border-t">
                                <div>
                                    <Skeleton className="h-4 w-24 mb-2" />
                                    <Skeleton className="h-6 w-32" />
                                </div>
                                <div className="text-right">
                                    <Skeleton className="h-4 w-24 mb-2 ml-auto" />
                                    <Skeleton className="h-6 w-32 ml-auto" />
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    );
}
