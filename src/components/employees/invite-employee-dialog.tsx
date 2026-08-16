'use client';

import { useState, useEffect } from 'react';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { UserPlus, Mail, Loader2, Send, X } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';

export function InviteEmployeeDialog({ onInviteSent, trigger }: { onInviteSent?: () => void, trigger?: React.ReactNode }) {
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const { toast } = useToast();
    const searchParams = useSearchParams();
    const router = useRouter();
    const pathname = usePathname();

    useEffect(() => {
        if (searchParams.get("action") === "add") {
            setOpen(true);
            router.replace(pathname, { scroll: false });
        }
    }, [searchParams, pathname, router]);

    const [formData, setFormData] = useState({
        email: '',
        fullName: '',
        role: 'worker'
    });

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        try {
            const response = await fetch('/api/employees/invite', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(formData),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Failed to send invitation');
            }

            toast({
                title: 'Invitation Sent',
                description: data.inviteUrl ? (
                    <div className="flex flex-col gap-1 mt-1">
                        <span className="font-medium text-primary">Mock Mode Active: Email simulated.</span>
                        <span className="text-xs text-text-secondary">Copy this link to accept the invite:</span>
                        <a href={data.inviteUrl} target="_blank" rel="noreferrer" className="text-xs text-primary underline break-all bg-primary/5 p-2 rounded border border-primary/20 mt-1">
                            {data.inviteUrl}
                        </a>
                    </div>
                ) : `Invite sent to ${formData.email}`,
                variant: 'success'
            });

            setOpen(false);
            setFormData({ email: '', fullName: '', role: 'worker' });

            if (onInviteSent) onInviteSent();
        } catch (error: any) {
            toast({
                title: 'Error',
                description: error.message,
                variant: 'destructive',
            });
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                {trigger || (
                    <Button className="flex items-center shadow-sm">
                        <UserPlus size={16} className="mr-2" />
                        Invite Employees
                    </Button>
                )}
            </DialogTrigger>
            <DialogContent className="sm:max-w-md bg-white p-6 shadow-xl border border-card-border">
                <DialogHeader className="pb-2">
                    <DialogTitle className="text-base font-bold text-gray-900 flex items-center gap-2">
                        <UserPlus size={18} className="text-primary" />
                        Invite New Employee
                    </DialogTitle>
                    <DialogDescription className="text-xs text-text-secondary">
                        Send an invitation to join your company roster and access SmartBench.
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-4 pt-1">
                    <div className="space-y-1.5">
                        <Label htmlFor="name" className="text-xs font-semibold text-gray-700">
                            Full Name <span className="text-red-500">*</span>
                        </Label>
                        <Input
                            id="name"
                            placeholder="e.g. Mike Ross"
                            className="h-9 text-sm bg-white"
                            value={formData.fullName}
                            onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                            required
                        />
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="email" className="text-xs font-semibold text-gray-700">
                            Email Address <span className="text-red-500">*</span>
                        </Label>
                        <Input
                            id="email"
                            type="email"
                            placeholder="mike@company.com"
                            className="h-9 text-sm bg-white"
                            value={formData.email}
                            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                            required
                        />
                    </div>

                    <div className="space-y-1.5">
                        <Label htmlFor="role" className="text-xs font-semibold text-gray-700">
                            Company Dashboard Role
                        </Label>
                        <Select
                            defaultValue="worker"
                            value={formData.role}
                            onValueChange={(value) => setFormData({ ...formData, role: value })}
                        >
                            <SelectTrigger id="role" className="h-9 text-sm bg-white cursor-pointer">
                                <SelectValue placeholder="Select a role" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="worker">Field Worker — Personal dashboard &amp; time clock</SelectItem>
                                <SelectItem value="supervisor">Field Supervisor — Shift check-ins &amp; verify hours</SelectItem>
                                <SelectItem value="manager">Office Manager — Manage employees &amp; bookings</SelectItem>
                                <SelectItem value="admin">Admin — Full company administration</SelectItem>
                                <SelectItem value="member">Member — Read-only viewer</SelectItem>
                            </SelectContent>
                        </Select>
                        <p className="text-[11px] text-text-tertiary">Defines their dashboard permissions and access level.</p>
                    </div>

                    <DialogFooter className="pt-2 flex justify-end gap-2">
                        <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>
                            Cancel
                        </Button>
                        <Button type="submit" size="sm" disabled={loading || !formData.email || !formData.fullName}>
                            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-3.5 w-3.5" />}
                            Send Invitation
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
