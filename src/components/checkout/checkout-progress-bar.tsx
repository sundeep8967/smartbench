"use client";

import { useState } from "react";
import { Check, ChevronDown, ChevronUp } from "lucide-react";

export interface CheckoutStepConfig {
    number: number;
    title: string;
    shortTitle?: string;
}

export const CHECKOUT_STEPS: CheckoutStepConfig[] = [
    { number: 1, title: "Lending Company", shortTitle: "Company" },
    { number: 2, title: "Insurance Policies", shortTitle: "Insurance" },
    { number: 3, title: "Worker Intro", shortTitle: "Worker" },
    { number: 4, title: "Worker Credentials", shortTitle: "Credentials" },
    { number: 5, title: "Assign Supervisor", shortTitle: "Supervisor" },
    { number: 6, title: "Cancellation Policy", shortTitle: "Cancellation" },
    { number: 7, title: "Legal & Payment", shortTitle: "Legal & Payment" },
];

interface CheckoutProgressBarProps {
    currentStep: number;
    onStepClick?: (stepNumber: number) => void;
}

export function CheckoutProgressBar({ currentStep, onStepClick }: CheckoutProgressBarProps) {
    const [mobileExpanded, setMobileExpanded] = useState(false);

    const totalSteps = CHECKOUT_STEPS.length;
    const currentStepConfig = CHECKOUT_STEPS.find(s => s.number === currentStep) || CHECKOUT_STEPS[0];

    // Progress percentage: 0 to 100%
    const progressPercent = Math.min(100, Math.max(0, ((currentStep - 1) / (totalSteps - 1)) * 100));

    // For desktop grid connecting line spanning between first circle center (100 / (2 * 7) ≈ 7.14%)
    // and last circle center (100 - 7.14% ≈ 92.86%)
    const spanPercent = 100 - (100 / totalSteps);
    const activeLineWidthPercent = (progressPercent / 100) * spanPercent;

    const handleSelectStep = (stepNumber: number) => {
        // Users can navigate back to any completed step or the current step
        if (stepNumber <= currentStep && onStepClick) {
            onStepClick(stepNumber);
            setMobileExpanded(false);
        }
    };

    return (
        <div className="bg-white border border-gray-200 rounded-2xl p-4 sm:p-5 shadow-xs mb-8">
            {/* ─── MOBILE VIEW (< sm) ─── */}
            <div className="block sm:hidden">
                <div className="flex items-center justify-between">
                    <div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                            Step {currentStep} of {totalSteps}
                        </span>
                        <h3 className="text-sm font-bold text-gray-900 mt-0.5">
                            {currentStepConfig.title}
                        </h3>
                    </div>
                    <button
                        type="button"
                        onClick={() => setMobileExpanded(!mobileExpanded)}
                        className="text-xs font-semibold text-gray-600 hover:text-gray-900 p-1.5 rounded-lg border border-gray-200 flex items-center gap-1 bg-gray-50 transition-colors"
                        aria-expanded={mobileExpanded}
                    >
                        <span>{mobileExpanded ? "Hide Steps" : "View Steps"}</span>
                        {mobileExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </button>
                </div>

                {/* Thin Mobile Progress Bar */}
                <div className="w-full bg-gray-200 h-1.5 rounded-full mt-3 overflow-hidden">
                    <div
                        className="bg-primary h-full transition-all duration-300 rounded-full"
                        style={{ width: `${((currentStep) / totalSteps) * 100}%` }}
                    />
                </div>

                {/* Expandable Step List on Mobile */}
                {mobileExpanded && (
                    <div className="mt-4 pt-3 border-t border-gray-100 space-y-2">
                        {CHECKOUT_STEPS.map((s) => {
                            const isCompleted = currentStep > s.number;
                            const isCurrent = currentStep === s.number;
                            const isClickable = s.number <= currentStep;

                            return (
                                <button
                                    key={s.number}
                                    type="button"
                                    onClick={() => handleSelectStep(s.number)}
                                    disabled={!isClickable}
                                    className={`w-full flex items-center justify-between p-2 rounded-lg text-left transition-colors ${
                                        isCurrent
                                            ? "bg-blue-50 text-primary font-bold"
                                            : isCompleted
                                            ? "hover:bg-gray-50 text-gray-800"
                                            : "text-gray-400 opacity-60 cursor-not-allowed"
                                    }`}
                                >
                                    <div className="flex items-center gap-2.5">
                                        <div
                                            className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold ${
                                                isCompleted
                                                    ? "bg-[#0a6c42] text-white"
                                                    : isCurrent
                                                    ? "bg-primary text-white"
                                                    : "bg-gray-100 text-gray-400 border border-gray-200"
                                            }`}
                                        >
                                            {isCompleted ? <Check size={12} className="stroke-[3]" /> : s.number}
                                        </div>
                                        <span className="text-xs">{s.title}</span>
                                    </div>
                                    {isCompleted && (
                                        <span className="text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded font-semibold">
                                            Completed
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* ─── DESKTOP VIEW (>= sm) ─── */}
            <div className="hidden sm:block relative max-w-4xl mx-auto">
                {/* Background Connecting Line */}
                <div
                    className="absolute top-4 -translate-y-1/2 h-0.5 bg-gray-200 z-0"
                    style={{
                        left: `${100 / (2 * totalSteps)}%`,
                        right: `${100 / (2 * totalSteps)}%`,
                    }}
                />

                {/* Active Progress Line */}
                <div
                    className="absolute top-4 -translate-y-1/2 h-0.5 bg-primary transition-all duration-300 z-0"
                    style={{
                        left: `${100 / (2 * totalSteps)}%`,
                        width: `${activeLineWidthPercent}%`,
                    }}
                />

                <div className={`grid grid-cols-7`}>
                    {CHECKOUT_STEPS.map((s) => {
                        const isCompleted = currentStep > s.number;
                        const isCurrent = currentStep === s.number;
                        const isClickable = s.number <= currentStep;

                        return (
                            <div
                                key={s.number}
                                onClick={() => isClickable && handleSelectStep(s.number)}
                                className={`relative z-10 flex flex-col items-center text-center ${
                                    isClickable ? "cursor-pointer group" : "cursor-default"
                                }`}
                                title={isClickable ? `Go back to ${s.title}` : undefined}
                            >
                                {/* Circle Indicator */}
                                <div
                                    className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs transition-all duration-200 ${
                                        isCompleted
                                            ? "bg-[#0a6c42] text-white shadow-xs group-hover:scale-105"
                                            : isCurrent
                                            ? "bg-primary text-white ring-4 ring-blue-100 shadow-sm scale-105"
                                            : "bg-white text-gray-400 border border-gray-300"
                                    }`}
                                >
                                    {isCompleted ? <Check size={14} className="stroke-[3]" /> : s.number}
                                </div>

                                {/* Label */}
                                <div className="mt-2 text-center px-1">
                                    <p
                                        className={`text-[11px] leading-tight font-bold transition-colors ${
                                            isCurrent
                                                ? "text-gray-900"
                                                : isCompleted
                                                ? "text-gray-700 group-hover:text-primary"
                                                : "text-gray-400"
                                        }`}
                                    >
                                        {s.shortTitle || s.title}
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
