'use client';

import { useState } from 'react';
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
import { UserPlus, Mail, Loader2, Plus, Minus, Users, Trash2, X, Send } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';

interface InviteRow {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: string;
}

export function BulkInviteEmployeeDialog({ onInvitesSent }: { onInvitesSent?: () => void }) {
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [invites, setInvites] = useState<InviteRow[]>([
        { id: '1', email: '', firstName: '', lastName: '', role: 'Employee' }
    ]);
    const { toast } = useToast();

    const handleAddRow = () => {
        setInvites([
            ...invites,
            { id: Math.random().toString(36).substr(2, 9), email: '', firstName: '', lastName: '', role: 'Employee' }
        ]);
    };

    const handleRemoveRow = (id: string) => {
        if (invites.length === 1) return;
        setInvites(invites.filter(invite => invite.id !== id));
    };

    const handleChange = (id: string, field: keyof InviteRow, value: string) => {
        setInvites(invites.map(invite =>
            invite.id === id ? { ...invite, [field]: value } : invite
        ));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        // Filter out empty rows
        const validInvites = invites.filter(i => i.email && i.firstName);

        if (validInvites.length === 0) {
            toast({
                title: 'Error',
                description: 'Please fill out at least one complete row.',
                variant: 'destructive',
            });
            return;
        }

        setLoading(true);

        try {
            const response = await fetch('/api/company/bulk-invite', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ invites: validInvites }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Failed to send bulk invitations');
            }

            toast({
                title: 'Invitations Sent',
                description: data.results && data.results.some((r: any) => r.inviteUrl) ? (
                    <div className="flex flex-col gap-2 mt-1 max-h-40 overflow-y-auto">
                        <span className="font-medium text-primary">Mock Mode: Links generated</span>
                        {data.results.filter((r: any) => r.inviteUrl).map((r: any) => (
                            <div key={r.email} className="bg-primary/5 p-2 rounded border border-primary/20">
                                <span className="text-xs text-text-secondary block mb-1">{r.email}</span>
                                <a href={r.inviteUrl} target="_blank" rel="noreferrer" className="text-xs text-primary underline break-all">
                                    {r.inviteUrl}
                                </a>
                            </div>
                        ))}
                    </div>
                ) : data.message,
                variant: 'success'
            });

            if (onInvitesSent) {
                onInvitesSent();
            }

            setOpen(false);
            setInvites([{ id: '1', email: '', firstName: '', lastName: '', role: 'Employee' }]);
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
                <Button variant="outline" size="sm" className="hidden md:flex items-center text-text-secondary h-9 px-3 sm:px-4">
                    <Users size={16} className="mr-2" /> Bulk Invite
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[700px] max-h-[90vh] flex flex-col">
                <DialogHeader>
                    <DialogTitle>Bulk Invite Employees</DialogTitle>
                    <DialogDescription>
                        Send email invitations to multiple Employees at once. They will receive magic links to complete their onboarding.
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleSubmit} className="flex-1 flex flex-col overflow-hidden">
                    <div className="flex-1 overflow-y-auto max-h-[400px] px-1 py-4">
                        <div className="space-y-4">
                            {invites.map((invite, index) => (
                                <div key={invite.id} className="flex gap-2 items-start relative group">
                                    <div className="flex-1 grid grid-cols-12 gap-2">
                                        <div className="col-span-3">
                                            {index === 0 && <Label className="text-xs text-text-secondary mb-1 block">First Name <span className="text-red-500">*</span></Label>}
                                            <Input
                                                placeholder="First"
                                                value={invite.firstName}
                                                onChange={(e) => handleChange(invite.id, 'firstName', e.target.value)}
                                                required={!!invite.email || index === 0}
                                            />
                                        </div>
                                        <div className="col-span-3">
                                            {index === 0 && <Label className="text-xs text-text-secondary mb-1 block">Last Name</Label>}
                                            <Input
                                                placeholder="Last"
                                                value={invite.lastName}
                                                onChange={(e) => handleChange(invite.id, 'lastName', e.target.value)}
                                            />
                                        </div>
                                        <div className="col-span-4">
                                            {index === 0 && <Label className="text-xs text-text-secondary mb-1 block">Email <span className="text-red-500">*</span></Label>}
                                            <Input
                                                type="email"
                                                placeholder="email@example.com"
                                                value={invite.email}
                                                onChange={(e) => handleChange(invite.id, 'email', e.target.value)}
                                                required={!!invite.firstName || index === 0}
                                            />
                                        </div>
                                        <div className="col-span-2">
                                            {index === 0 && <Label className="text-xs text-text-secondary mb-1 block">Role</Label>}
                                            <Select
                                                value={invite.role}
                                                onValueChange={(value) => handleChange(invite.id, 'role', value)}
                                            >
                                                <SelectTrigger>
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="Employee">Employee</SelectItem>
                                                    <SelectItem value="Supervisor">Supervisor</SelectItem>
                                                    <SelectItem value="Manager">Manager</SelectItem>
                                                    <SelectItem value="Admin">Admin</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </div>
                                    <div className={`${index === 0 ? 'mt-[22px]' : ''} flex items-center`}>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            className="text-text-tertiary hover:text-red-600 h-10 w-10 shrink-0"
                                            onClick={() => handleRemoveRow(invite.id)}
                                            disabled={invites.length === 1}
                                        >
                                            <Trash2 size={16} />
                                        </Button>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div className="mt-4">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleAddRow}
                                className="border-dashed"
                            >
                                <Plus size={14} className="mr-1" /> Add Row
                            </Button>
                        </div>
                    </div>

                    <DialogFooter className="pt-4 border-t mt-auto">
                        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                            <X className="mr-2 h-4 w-4" /> Cancel
                        </Button>
                        <Button type="submit" disabled={loading} className="bg-primary hover:bg-primary/90 text-primary-foreground">
                            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                            Send {invites.filter(i => i.email && i.firstName).length || 1} Invitations
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
