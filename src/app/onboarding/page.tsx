"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

export default function OnboardingPage() {
    const router = useRouter();
    const [accepted, setAccepted] = useState(false);

    const handleContinue = () => {
        router.replace("/onboarding/step-1");
    };

    return (
        <div className="min-h-screen flex items-center justify-center p-4 bg-gray-50">
            <Card className="max-w-md w-full shadow-lg border-card-border">
                <CardHeader>
                    <CardTitle className="text-2xl font-bold text-gray-900">Welcome to SmartBench!</CardTitle>
                    <CardDescription className="text-text-secondary">Before we create your profile, please review and accept our Terms.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    <div className="bg-white p-4 rounded-md border border-card-border text-sm text-text-tertiary h-32 overflow-y-auto">
                        <p className="mb-2">By using our platform, you agree to comply with our policies and guidelines.</p>
                        <p className="mb-2"><strong>Data Retention:</strong> Upon account closure, your data will be retained for 7 years to comply with financial and tax regulations.</p>
                        <p>For full details, please read our complete Terms carefully.</p>
                    </div>

                    <div className="flex items-start space-x-3 bg-white p-3 rounded-md border border-card-border">
                        <Checkbox
                            id="terms"
                            checked={accepted}
                            onCheckedChange={(checked) => setAccepted(!!checked)}
                            className="mt-0.5 border-gray-400 data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                        />
                        <label htmlFor="terms" className="text-sm font-medium leading-tight text-text-secondary cursor-pointer">
                            I have read and agree to the <Link href="/terms" className="text-primary hover:underline" target="_blank">Terms of Service</Link> and <Link href="/privacy" className="text-primary hover:underline" target="_blank">Privacy Policy</Link>.
                        </label>
                    </div>
                </CardContent>
                <CardFooter>
                    <Button 
                        className="w-full bg-primary hover:bg-primary/90 text-primary-foreground h-12 text-base font-semibold" 
                        disabled={!accepted}
                        onClick={handleContinue}
                    >
                        Continue to Setup
                    </Button>
                </CardFooter>
            </Card>
        </div>
    );
}
