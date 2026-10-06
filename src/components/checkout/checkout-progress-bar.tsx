"use client";

import { Check } from "lucide-react";

interface CheckoutProgressBarProps {
    currentStep: number;
}

const STEPS = [
    { number: 1, title: "Projects" },
    { number: 2, title: "Insurance" },
    { number: 3, title: "Credentials" },
    { number: 4, title: "Legal & Payment" },
];

export function CheckoutProgressBar({ currentStep }: CheckoutProgressBarProps) {
    // Percentage ratio strictly spanning between step 1 center (12.5%) and step 4 center (87.5%)
    const progressRatio = Math.min(1, Math.max(0, (currentStep - 1) / (STEPS.length - 1)));

    return (
        <div className="bg-white border border-gray-200 rounded-2xl p-4 sm:p-5 shadow-xs mb-8">
            <div className="relative max-w-3xl mx-auto">
                {/* Background Connecting Line - starts and ends exactly at step 1 and step 4 circle centers */}
                {/* In a 4-column grid, column centers are at 12.5%, 37.5%, 62.5%, 87.5% */}
                <div className="absolute left-[12.5%] right-[12.5%] top-4 -translate-y-1/2 h-0.5 bg-gray-200 z-0" />
                
                {/* Active Progress Line - runs from center of step 1 (12.5%) across the 75% span to step 4 */}
                <div
                    className="absolute left-[12.5%] top-4 -translate-y-1/2 h-0.5 bg-[#1e3a8a] transition-all duration-300 z-0"
                    style={{
                        width: `${progressRatio * 75}%`,
                    }}
                />

                <div className="grid grid-cols-4">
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
                                        {s.title}
                                    </p>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
