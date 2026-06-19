"use client";

import { useState, useEffect, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Mail, CheckCircle2, XCircle, AlertTriangle, RefreshCw, Loader2, Zap,
} from "lucide-react";

type Provider = "sendgrid" | "resend";

interface EmailProviderState {
  provider: Provider;
  lastError: string | null;
  lastErrorAt: string | null;
}

const PROVIDERS: { id: Provider; name: string; logo: string; description: string; color: string; activeColor: string }[] = [
  {
    id: "sendgrid",
    name: "SendGrid",
    logo: "SG",
    description: "Twilio SendGrid — reliable transactional email delivery with detailed analytics.",
    color: "bg-primary/5 text-primary border-primary/20",
    activeColor: "bg-primary text-primary-foreground",
  },
  {
    id: "resend",
    name: "Resend",
    logo: "RE",
    description: "Resend — modern email API built for developers, with React Email support.",
    color: "bg-violet-50 text-violet-700 border-violet-100",
    activeColor: "bg-violet-700 text-white",
  },
];

export function EmailProviderManager() {
  const [state, setState] = useState<EmailProviderState | null>(null);
  const [loading, setLoading] = useState(true);
  const [switching, setSwitching] = useState<Provider | null>(null);
  const [clearing, setClearing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const supabase = createClient();

  const fetchState = useCallback(async () => {
    setLoading(true);
    setActionError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch("/api/admin/email-provider", {
        headers: { Authorization: `Bearer ${session?.access_token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setState(data);
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => { fetchState(); }, [fetchState]);

  const switchProvider = async (provider: Provider) => {
    if (provider === state?.provider) return;
    setSwitching(provider);
    setActionError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch("/api/admin/email-provider", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session?.access_token}`,
        },
        body: JSON.stringify({ action: "switch", provider }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setState({ provider, lastError: null, lastErrorAt: null });
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setSwitching(null);
    }
  };

  const clearError = async () => {
    setClearing(true);
    setActionError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch("/api/admin/email-provider", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session?.access_token}`,
        },
        body: JSON.stringify({ action: "clear_error" }),
      });
      if (!res.ok) throw new Error("Failed to clear error");
      setState(prev => prev ? { ...prev, lastError: null, lastErrorAt: null } : prev);
    } catch (err: any) {
      setActionError(err.message);
    } finally {
      setClearing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-3 py-10 justify-center text-text-tertiary">
        <Loader2 size={18} className="animate-spin" />
        <span className="text-sm">Loading email provider settings...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Mail size={16} className="text-primary" />
            <span className="text-xs font-bold text-primary uppercase tracking-wider">Email Provider</span>
          </div>
          <h2 className="text-xl font-extrabold text-gray-900">Transactional Email</h2>
          <p className="text-sm text-text-secondary mt-0.5">
            Only one provider can be active at a time. Switching clears any recorded errors.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={fetchState} className="flex items-center gap-1.5">
          <RefreshCw size={13} />
          Refresh
        </Button>
      </div>

      {/* Action Error */}
      {actionError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 flex items-center gap-3 text-sm text-red-700">
          <XCircle size={15} className="flex-shrink-0" />
          {actionError}
          <button onClick={() => setActionError(null)} className="ml-auto text-red-400 hover:text-red-600">
            <XCircle size={14} />
          </button>
        </div>
      )}

      {/* Last Error Banner */}
      {state?.lastError && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-4 flex items-start gap-3">
          <AlertTriangle size={16} className="text-amber-600 flex-shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-amber-800">Email Delivery Error Detected</p>
            <p className="text-xs text-amber-700 mt-1 font-mono break-all">{state.lastError}</p>
            {state.lastErrorAt && (
              <p className="text-xs text-amber-500 mt-1">
                Occurred: {new Date(state.lastErrorAt).toLocaleString("en-US", {
                  month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
                })}
              </p>
            )}
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={clearError}
            disabled={clearing}
            className="flex-shrink-0 text-xs border-amber-300 text-amber-700 hover:bg-amber-100"
          >
            {clearing ? <Loader2 size={12} className="animate-spin" /> : "Dismiss"}
          </Button>
        </div>
      )}

      {/* Provider Cards */}
      <div className="grid gap-4 sm:grid-cols-2">
        {PROVIDERS.map((p) => {
          const isActive = state?.provider === p.id;
          const isSwitching = switching === p.id;
          return (
            <Card
              key={p.id}
              className={`transition-all border-2 shadow-none ${
                isActive
                  ? "border-primary ring-1 ring-primary/10 shadow-sm"
                  : "border-gray-100 hover:border-card-border"
              }`}
            >
              <CardContent className="p-5">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className={`h-10 w-10 rounded-lg flex items-center justify-center text-sm font-black ${
                      isActive ? p.activeColor : p.color
                    }`}>
                      {p.logo}
                    </div>
                    <div>
                      <p className="font-bold text-gray-900 text-sm">{p.name}</p>
                      {isActive && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-green-700 bg-green-50 border border-green-100 px-2 py-0.5 rounded-full">
                          <Zap size={9} />
                          ACTIVE
                        </span>
                      )}
                    </div>
                  </div>
                  {isActive ? (
                    <CheckCircle2 size={18} className="text-green-500 flex-shrink-0" />
                  ) : (
                    <div className="h-4.5 w-4.5 rounded-full border-2 border-card-border flex-shrink-0" />
                  )}
                </div>

                <p className="text-xs text-text-secondary mb-4 leading-relaxed">{p.description}</p>

                <Button
                  size="sm"
                  variant={isActive ? "outline" : "default"}
                  disabled={isActive || switching !== null}
                  onClick={() => switchProvider(p.id)}
                  className={`w-full text-xs ${
                    isActive
                      ? "border-green-200 text-green-700 bg-green-50 cursor-default"
                      : "bg-primary hover:bg-primary/90 text-primary-foreground"
                  }`}
                >
                  {isSwitching ? (
                    <><Loader2 size={12} className="animate-spin mr-1.5" /> Switching...</>
                  ) : isActive ? (
                    <><CheckCircle2 size={12} className="mr-1.5" /> Currently Active</>
                  ) : (
                    `Activate ${p.name}`
                  )}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Env variable hint */}
      <div className="rounded-lg border border-gray-100 bg-gray-50 px-4 py-3 text-xs text-text-secondary space-y-1">
        <p className="font-semibold text-text-secondary">Required Environment Variables</p>
        <p><code className="bg-white border border-card-border rounded px-1">SENDGRID_API_KEY</code> + <code className="bg-white border border-card-border rounded px-1">SENDGRID_FROM_EMAIL</code> for SendGrid</p>
        <p><code className="bg-white border border-card-border rounded px-1">RESEND_API_KEY</code> + <code className="bg-white border border-card-border rounded px-1">RESEND_FROM_EMAIL</code> (optional, falls back to SendGrid from) for Resend</p>
      </div>
    </div>
  );
}
