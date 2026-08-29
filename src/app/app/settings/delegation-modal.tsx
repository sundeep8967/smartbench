"use client";

import { useState } from "react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { AlertTriangle, UserCheck, Shield } from "lucide-react";

interface DelegationModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    designeeName: string;
    designeeIsAlsoWorker: boolean;
    onConfirm: (typedName: string) => Promise<void>;
}

export function DelegationModal({
    open,
    onOpenChange,
    designeeName,
    designeeIsAlsoWorker,
    onConfirm,
}: DelegationModalProps) {
    const [step, setStep] = useState<"poa" | "dual_capacity">("poa");
    const [typedName, setTypedName] = useState("");
    const [poaAgreed, setPoaAgreed] = useState(false);
    const [dualAgreed, setDualAgreed] = useState(false);
    const [saving, setSaving] = useState(false);

    const resetAndClose = () => {
        setStep("poa");
        setTypedName("");
        setPoaAgreed(false);
        setDualAgreed(false);
        setSaving(false);
        onOpenChange(false);
    };

    const handlePoaContinue = () => {
        if (designeeIsAlsoWorker) {
            setStep("dual_capacity");
        } else {
            handleFinalConfirm();
        }
    };

    const handleFinalConfirm = async () => {
        setSaving(true);
        try {
            await onConfirm(typedName);
            resetAndClose();
        } finally {
            setSaving(false);
        }
    };

    const poaNameMatch = typedName.trim().toLowerCase() === designeeName.trim().toLowerCase();
    const poaCanContinue = poaAgreed && poaNameMatch;
    const dualCanConfirm = dualAgreed;

    return (
        <Dialog open={open} onOpenChange={(v) => { if (!v) resetAndClose(); }}>
            <DialogContent className="sm:max-w-lg bg-white p-6">
                {step === "poa" && (
                    <>
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-2 text-base font-bold text-gray-900">
                                <Shield className="h-5 w-5 text-primary shrink-0" />
                                Delegation of Authority — Power of Attorney
                            </DialogTitle>
                            <DialogDescription className="text-xs text-text-secondary">
                                Read the following mandatory legal disclaimer before designating your Company Representative.
                            </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-4 pt-2">
                            {/* PoA Agreement Text — Legal.md §4 verbatim text */}
                            <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-4 space-y-3 text-sm text-gray-800 leading-relaxed italic">
                                <p>
                                    &ldquo;By enabling this setting, you designate and authorize <strong className="text-primary not-italic font-semibold">{designeeName}</strong> as your company&apos;s authorized representative to inspect, verify, and accept the counterparty&apos;s insurance and compliance documentation, and to accept or decline bookings, on your company&apos;s behalf. Your company assumes full legal and vicarious responsibility for any action taken by this representative under this delegation.&rdquo;
                                </p>
                            </div>

                            {/* Typed-name e-signature */}
                            <div className="space-y-1.5">
                                <Label className="text-xs font-semibold text-gray-700">
                                    To confirm, type <strong>{designeeName}</strong>&apos;s full name below:
                                </Label>
                                <Input
                                    value={typedName}
                                    onChange={(e) => setTypedName(e.target.value)}
                                    placeholder={designeeName}
                                    className="h-9 text-sm bg-white"
                                />
                                {typedName.length > 0 && !poaNameMatch && (
                                    <p className="text-xs text-red-600">Name does not match. Please type exactly: {designeeName}</p>
                                )}
                            </div>

                            {/* Agreement checkbox */}
                            <div className="flex items-start gap-2.5">
                                <Checkbox
                                    id="poa-agree"
                                    checked={poaAgreed}
                                    onCheckedChange={(v) => setPoaAgreed(v === true)}
                                    className="mt-0.5"
                                />
                                <Label htmlFor="poa-agree" className="text-xs text-gray-700 leading-relaxed cursor-pointer">
                                    I have read and agree to the Delegation of Authority terms above. I understand this
                                    designates <strong>{designeeName}</strong> as my company&apos;s authorized representative.
                                </Label>
                            </div>

                            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                                <Button type="button" variant="outline" size="sm" onClick={resetAndClose} className="cursor-pointer text-xs">
                                    Cancel
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    disabled={!poaCanContinue || saving}
                                    onClick={handlePoaContinue}
                                    className="cursor-pointer text-xs"
                                >
                                    {designeeIsAlsoWorker ? "Continue" : saving ? "Saving..." : "Confirm Designation"}
                                </Button>
                            </div>
                        </div>
                    </>
                )}

                {step === "dual_capacity" && (
                    <>
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-2 text-base font-bold text-gray-900">
                                <UserCheck className="h-5 w-5 text-amber-600 shrink-0" />
                                Dual-Capacity Acknowledgment
                            </DialogTitle>
                            <DialogDescription className="text-xs text-text-secondary">
                                {designeeName} is also eligible for dispatch as a Worker.
                            </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-4 pt-2">
                            {/* Dual-Capacity Agreement Text — Legal.md §4 verbatim text */}
                            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-3 text-sm text-gray-800 leading-relaxed italic">
                                <div className="flex items-start gap-2 not-italic">
                                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                                    <p className="font-semibold text-amber-900">
                                        Mandatory Dual-Capacity Disclosure
                                    </p>
                                </div>
                                <p>
                                    &ldquo;By designating this individual as your Company&apos;s Designated Company Representative while they remain eligible for dispatch as a Worker, you acknowledge that this same individual may provide both your Company&apos;s booking-acceptance approval and their own personal Dispatch Acceptance on the same booking. You confirm this is a deliberate business decision, and your Company assumes full responsibility for consolidating these two approval roles in one individual.&rdquo;
                                </p>
                            </div>

                            <div className="flex items-start gap-2.5">
                                <Checkbox
                                    id="dual-agree"
                                    checked={dualAgreed}
                                    onCheckedChange={(v) => setDualAgreed(v === true)}
                                    className="mt-0.5"
                                />
                                <Label htmlFor="dual-agree" className="text-xs text-gray-700 leading-relaxed cursor-pointer">
                                    I acknowledge the dual-capacity arrangement for <strong>{designeeName}</strong> and
                                    confirm this deliberate business decision on behalf of my company.
                                </Label>
                            </div>

                            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                                <Button type="button" variant="outline" size="sm" onClick={() => setStep("poa")} className="cursor-pointer text-xs">
                                    Back
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    disabled={!dualCanConfirm || saving}
                                    onClick={handleFinalConfirm}
                                    className="cursor-pointer text-xs"
                                >
                                    {saving ? "Saving..." : "Confirm Designation"}
                                </Button>
                            </div>
                        </div>
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}
