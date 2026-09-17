"use client";

import { Check } from "lucide-react";

interface CheckoutProgressBarProps {
    currentStep: number;
}

const STEPS = [
    { number: 1, title: "Projects", subtitle: "Site Assigned" },
    { number: 2, title: "Insurance", subtitle: "COI Verified" },
    { number: 3, title: "Credentials", subtitle: "Licenses & Badges" },
    { number: 4, title: "Legal & Payment", subtitle: "Labor Contract & Hold" },
];

export function CheckoutProgressBar({ currentStep }: CheckoutProgressBarProps) {
    return (
        <div className="bg-white border border-gray-200 rounded-2xl p-4 sm:p-5 shadow-xs mb-8">
            <div className="relative flex items-center justify-between max-w-3xl mx-auto px-4 sm:px-8">
                {/* Background Connecting Line */}
                <div className="absolute left-8 right-8 top-4 -translate-y-1/2 h-0.5 bg-gray-200 -z-0" />
                
                {/* Active Progress Line */}
                <div
                    className="absolute left-8 top-4 -translate-y-1/2 h-0.5 bg-[#1e3a8a] transition-all duration-300 -z-0"
                    style={{
                        width: `${Math.min(100, Math.max(0, ((currentStep - 1) / (STEPS.length - 1)) * 100))}%`,
                    }}
                />

                {STEPS.map((s) => {
                    const isCompleted = currentStep > s.number;
                    const isCurrent = currentStep === s.number;

                    return (
                        <div key={s.number} className="relative z-10 flex flex-col items-center text-center">
                            {/* Circle Indicator */}
                            <div
                                className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs transition-all duration-200 ${
                                    isCompleted
                                        ? "bg-[#0a6c42] text-white shadow-xs"
                                        : isCurrent
                                        ? "bg-[#1e3a8a] text-white ring-4 ring-blue-100 shadow-sm"
                                        : "bg-white text-gray-400 border border-gray-300"
                                }`}
                            >
                                {isCompleted ? <Check size={14} className="stroke-[3]" /> : s.number}
                            </div>

                            {/* Label */}
                            <div className="mt-2 text-center">
                                <p className={`text-xs font-bold ${isCurrent ? "text-gray-900" : isCompleted ? "text-gray-800" : "text-gray-400"}`}>
                                    {isCompleted ? `[✓] ${s.title}` : isCurrent ? `(${s.number}) ${s.title}` : s.title}
                                </p>
                                <p className="text-[10px] text-gray-500 font-medium hidden sm:block">
                                    {s.subtitle}
                                </p>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
