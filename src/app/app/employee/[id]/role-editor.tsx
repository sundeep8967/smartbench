"use client";

import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Plus, X, Trash2, Briefcase } from "lucide-react";

interface TradeItem { id: string; name: string; }
interface RoleItem { id: string; name: string; trade_id: string; }
interface SpecialtyItem { id: string; name: string; role_id: string; trade_id: string; }

export interface RoleState {
    id?: string;
    trade_id: string;
    role_id: string;
    years_of_experience: number;
    specialty_ids: string[];
}

interface RoleEditorProps {
    role: RoleState;
    trades: TradeItem[];
    rolesForTrade: (tradeId: string) => RoleItem[];
    specialtiesForRole: (tradeId: string, roleId: string) => SpecialtyItem[];
    onChange: (r: RoleState) => void;
    onDelete?: () => void;
    showDelete?: boolean;
    isPrimaryRole?: boolean;
}

export function RoleEditor({
    role, trades, rolesForTrade, specialtiesForRole,
    onChange, onDelete, showDelete,
}: RoleEditorProps) {
    const availableRoles = rolesForTrade(role.trade_id);
    const availableSpecialties = specialtiesForRole(role.trade_id, role.role_id);

    return (
        <div className="space-y-4 p-dynamic">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                    <Label className="text-xs text-text-secondary">Trade</Label>
                    <Select
                        value={role.trade_id || ""}
                        onValueChange={v => onChange({ ...role, trade_id: v, role_id: "", specialty_ids: [] })}
                    >
                        <SelectTrigger className="bg-white">
                            <SelectValue placeholder="Select trade..." />
                        </SelectTrigger>
                        <SelectContent>
                            {trades.map(t => (
                                <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                <div className="space-y-1.5">
                    <Label className="text-xs text-text-secondary">Role</Label>
                    <Select
                        value={role.role_id || ""}
                        disabled={!role.trade_id}
                        onValueChange={v => onChange({ ...role, role_id: v, specialty_ids: [] })}
                    >
                        <SelectTrigger className="bg-white">
                            <SelectValue placeholder={role.trade_id ? "Select role..." : "Select trade first"} />
                        </SelectTrigger>
                        <SelectContent>
                            {availableRoles.map(r => (
                                <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                {role.role_id && (
                    <div className="space-y-1.5">
                        <Label className="text-xs text-text-secondary">Specialties</Label>
                        <div className="flex flex-wrap items-center gap-1.5 border border-input rounded-md p-2 min-h-[40px] bg-white">
                            {role.specialty_ids.map(id => {
                                const s = availableSpecialties.find(x => x.id === id);
                                if (!s) return null;
                                return (
                                    <span key={s.id} className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-full text-[11px] font-semibold bg-primary/5 text-primary border border-primary/20">
                                        {s.name}
                                        <button
                                            type="button"
                                            onClick={() => onChange({ ...role, specialty_ids: role.specialty_ids.filter(x => x !== s.id) })}
                                            className="hover:bg-primary/20 text-primary hover:text-primary rounded-full h-4 w-4 flex items-center justify-center transition-colors"
                                        >
                                            <X size={10} strokeWidth={3} />
                                        </button>
                                    </span>
                                );
                            })}

                            {availableSpecialties.length > 0 && role.specialty_ids.length < availableSpecialties.length && (
                                <Select value="" onValueChange={v => {
                                    if (v && !role.specialty_ids.includes(v)) {
                                        onChange({ ...role, specialty_ids: [...role.specialty_ids, v] });
                                    }
                                }}>
                                    <SelectTrigger className="w-auto h-7 text-xs border border-dashed border-table-border text-text-secondary py-0 px-3 rounded-full hover:border-primary hover:text-primary focus:ring-0 shadow-none transition-colors">
                                        <div className="flex items-center gap-1">
                                            <Plus size={12} strokeWidth={2.5} />
                                            <span>Add Specialty</span>
                                        </div>
                                    </SelectTrigger>
                                    <SelectContent>
                                        {availableSpecialties.filter(s => !role.specialty_ids.includes(s.id)).map(s => (
                                            <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}

                            {availableSpecialties.length === 0 && role.specialty_ids.length === 0 && (
                                <span className="text-xs text-text-tertiary italic">No specialties for this role</span>
                            )}
                        </div>
                    </div>
                )}
            </div>

            <div className="flex items-end gap-4">
                <div className="space-y-1.5 w-40">
                    <Label className="text-xs text-text-secondary">Years of Experience</Label>
                    <Input
                        type="number"
                        min={0}
                        max={50}
                        value={role.years_of_experience === 0 ? "" : role.years_of_experience}
                        placeholder="0"
                        onChange={e => {
                            const raw = e.target.value;
                            const parsed = raw === "" ? 0 : parseInt(raw, 10);
                            onChange({ ...role, years_of_experience: isNaN(parsed) ? 0 : parsed });
                        }}
                        className="bg-white"
                    />
                </div>
                {showDelete && onDelete && (
                    <Button variant="ghost" size="sm" onClick={onDelete} className="text-red-400 hover:text-red-600 hover:bg-red-50 mb-0.5 ml-auto">
                        <Trash2 size={16} className="mr-1" /> Remove
                    </Button>
                )}
            </div>
        </div>
    );
}

export function SecondaryRoleRow({ tradeName, roleName, yearsExp, onDelete }: {
    tradeName: string;
    roleName: string;
    yearsExp: number;
    onDelete: () => void;
}) {
    return (
        <div className="flex items-center justify-between bg-gray-50 border border-card-border rounded-lg px-4 py-3">
            <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                    <Briefcase size={14} className="text-primary" />
                </div>
                <div>
                    <p className="text-sm font-medium text-gray-900">{roleName || "(Select role)"}</p>
                    <p className="text-xs text-text-secondary">
                        {tradeName}{yearsExp > 0 ? ` · ${yearsExp} YRS EXP` : ""}
                    </p>
                </div>
            </div>
            <Button variant="ghost" size="sm" onClick={onDelete} className="hover:text-red-500 hover:bg-red-50 h-8 w-8 p-0">
                <Trash2 size={14} />
            </Button>
        </div>
    );
}
