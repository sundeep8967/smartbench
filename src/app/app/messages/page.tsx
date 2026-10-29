"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Send, MessageSquare, BellOff, ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface Message {
    id: string;
    message: string;
    is_read: boolean;
    is_mine: boolean;
    created_at: string;
    sender_user_name: string;
    worker_name: string | null;
    other_company_id: string;
}

interface Conversation {
    other_company_id: string;
    other_company_name: string;
    last_message: string;
    last_message_at: string;
    unread_count: number;
    messages: Message[];
}

function cleanName(name: string) {
    return name.replace(/\s*\([0-9a-f\-]{4,}\)$/i, "").trim();
}

function timeAgo(ds: string) {
    const date = new Date(ds.endsWith("Z") || ds.includes("+") ? ds : ds + "Z");
    const diff = Math.floor((Date.now() - date.getTime()) / 1000);
    if (diff < 60) return "Just now";
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function formatTime(ds: string) {
    const date = new Date(ds.endsWith("Z") || ds.includes("+") ? ds : ds + "Z");
    return date.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true });
}

function getInitial(name: string) {
    return cleanName(name).charAt(0).toUpperCase();
}

export default function MessagesPage() {
    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [selected, setSelected] = useState<Conversation | null>(null);
    const [loading, setLoading] = useState(true);
    const [reply, setReply] = useState("");
    const [sending, setSending] = useState(false);
    const [myCompanyId, setMyCompanyId] = useState<string>("");
    const [showList, setShowList] = useState(true);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const supabase = createClient();

    // Stable ref so Realtime callback always has latest selected without re-subscribing
    const selectedRef = useRef<Conversation | null>(null);
    selectedRef.current = selected;

    // Request browser notification permission on first open
    useEffect(() => {
        if (typeof window !== "undefined" && "Notification" in window) {
            if (Notification.permission === "default") {
                Notification.requestPermission();
            }
        }
    }, []);

    // ─── Fetch all conversations (called once on mount + by Realtime) ──────────
    const refresh = useCallback(async () => {
        const res = await fetch("/api/messages");
        const data = await res.json();
        const myId = data.my_company_id || "";
        setMyCompanyId(myId);
        const convs: Conversation[] = data.conversations || [];
        setConversations(convs);
        setLoading(false);
        // Keep selected conversation in sync without closing it
        const currentId = selectedRef.current?.other_company_id;
        if (currentId) {
            const updated = convs.find(c => c.other_company_id === currentId);
            if (updated) {
                setSelected(updated);
                // Auto-mark as read if this conversation has new unread messages
                if (updated.unread_count > 0) {
                    fetch("/api/messages", {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ other_company_id: currentId }),
                    });
                    setConversations(prev => prev.map(c =>
                        c.other_company_id === currentId ? { ...c, unread_count: 0 } : c
                    ));
                }
            }
        } else {
            // Check if URL specifies a target company or booking
            const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
            const targetCompany = params?.get("other_company_id");
            const targetWorker = params?.get("worker_id");
            const targetBooking = params?.get("booking_id");

            if (targetCompany) {
                const matchedConv = convs.find(c => c.other_company_id === targetCompany);
                if (matchedConv) {
                    setSelected(matchedConv);
                    if (matchedConv.unread_count > 0) {
                        fetch("/api/messages", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ other_company_id: matchedConv.other_company_id }),
                        });
                        setConversations(prev => prev.map(c =>
                            c.other_company_id === matchedConv.other_company_id
                                ? { ...c, unread_count: 0, messages: c.messages.map(m => ({ ...m, is_read: true })) }
                                : c
                        ));
                    }
                } else {
                    // Create an empty pending conversation so the user can chat right away
                    const newConv: Conversation = {
                        other_company_id: targetCompany,
                        other_company_name: targetBooking ? `Booking #${targetBooking.slice(0, 8)} Discussion` : "Company Discussion",
                        last_message: "Start the conversation...",
                        last_message_at: new Date().toISOString(),
                        unread_count: 0,
                        messages: [],
                    };
                    setSelected(newConv);
                    setConversations(prev => [newConv, ...prev]);
                }
            } else if (convs.length > 0) {
                const targetConv = convs[0];
                setSelected(targetConv);
                if (targetConv.unread_count > 0) {
                    fetch("/api/messages", {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ other_company_id: targetConv.other_company_id }),
                    });
                    setConversations(prev => prev.map(c =>
                        c.other_company_id === targetConv.other_company_id
                            ? { ...c, unread_count: 0, messages: c.messages.map(m => ({ ...m, is_read: true })) }
                            : c
                    ));
                }
            }
        }
    }, []); // stable — no deps

    // Mount: initial load
    useEffect(() => { refresh(); }, [refresh]);

    // ─── Supabase Realtime — ONE subscription for the lifetime of the page ─────
    useEffect(() => {
        const channel = supabase
            .channel("dm-realtime", { config: { broadcast: { self: false } } })
            .on(
                "postgres_changes",
                { event: "INSERT", schema: "public", table: "direct_messages" },
                (payload) => {
                    refresh();
                    // Browser push notification if message is NOT in the current open conversation
                    const incoming = payload.new as any;
                    const openConvId = selectedRef.current?.other_company_id;
                    const isForMe = incoming?.recipient_company_id; // we'll check in refresh
                    if (incoming?.sender_company_id !== openConvId && Notification.permission === "granted") {
                        new Notification("New message on SmartBench", {
                            body: incoming?.message?.slice(0, 80) || "You have a new message",
                            icon: "/Logo.png",
                        });
                    }
                }
            )
            .subscribe();
        return () => { supabase.removeChannel(channel); };
    }, []); // empty deps — stable forever, refresh is a stable ref

    // ─── Scroll chat to bottom when messages arrive ────────────────────────────
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [selected?.messages?.length]);


    const openConversation = async (conv: Conversation) => {
        setSelected(conv);
        setShowList(false);
        // Mark unread as read
        if (conv.unread_count > 0) {
            await fetch("/api/messages", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ other_company_id: conv.other_company_id }),
            });
            setConversations(prev => prev.map(c =>
                c.other_company_id === conv.other_company_id
                    ? { ...c, unread_count: 0, messages: c.messages.map(m => ({ ...m, is_read: true })) }
                    : c
            ));
        }
    };

    const sendReply = async () => {
        if (!reply.trim() || !selected || sending) return;
        
        const text = reply.trim();
        const currentConvId = selected.other_company_id;
        setReply("");
        
        // Optimistically add to conversation instantly
        const fake: Message = {
            id: `tmp-${Date.now()}`,
            message: text,
            is_read: true,
            is_mine: true,
            created_at: new Date().toISOString(),
            sender_user_name: "You",
            worker_name: null,
            other_company_id: currentConvId,
        };
        
        setSelected(prev => prev ? { ...prev, messages: [...prev.messages, fake] } : prev);
        
        // Fire API call in background
        setSending(true);
        const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
        const workerId = params?.get("worker_id") || undefined;

        const res = await fetch("/api/marketplace/dm", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                recipient_company_id: currentConvId,
                worker_id: workerId,
                message: text,
            }),
        });
        setSending(false);
        
        if (res.ok) {
            refresh(); // sync with DB to get real message IDs
        } else {
            // Un-do optimistically added message by refreshing state
            refresh();
        }
    };

    const totalUnread = conversations.reduce((sum, c) => sum + c.unread_count, 0);

    return (
        <div className="h-[calc(100vh-5rem)] flex flex-col">
            {/* Mobile back button — only needed when in a chat on small screens */}
            {!showList && (
                <div className="mb-2 lg:hidden shrink-0">
                    <button onClick={() => setShowList(true)} className="flex items-center gap-1.5 text-sm text-text-tertiary hover:text-gray-900 px-1 py-1 rounded-lg hover:bg-gray-100">
                        <ArrowLeft size={16} />
                        Back
                    </button>
                </div>
            )}

            {/* Messenger layout */}

            <div className="flex-1 flex overflow-hidden rounded-2xl border border-card-border bg-white shadow-sm min-h-0">
                {/* Conversation list */}
                <div className={`w-full lg:w-[300px] flex-col border-r border-gray-100 shrink-0 ${showList ? "flex" : "hidden"} lg:flex`}>
                    <div className="px-4 py-3 border-b border-card-border">
                        <p className="text-xs font-semibold text-text-tertiary tracking-wider">Conversations</p>
                    </div>
                    <div className="flex-1 overflow-y-auto">
                        {loading ? (
                            <div className="space-y-1 p-2">
                                {[1, 2, 3].map(i => (
                                    <div key={i} className="h-16 bg-gray-100 rounded-xl animate-pulse" />
                                ))}
                            </div>
                        ) : conversations.length === 0 ? (
                            <div className="flex flex-col items-center justify-center h-full py-12 text-center px-4">
                                <BellOff className="h-10 w-10 text-gray-200 mb-3" />
                                <p className="text-sm font-medium text-text-secondary">No messages yet</p>
                                <p className="text-xs text-text-tertiary mt-1">Send an inquiry from the Marketplace</p>
                            </div>
                        ) : (
                            <div className="p-2 space-y-1">
                                {conversations.map(conv => (
                                    <button
                                        key={conv.other_company_id}
                                        onClick={() => openConversation(conv)}
                                        className={`w-full text-left px-3 py-3 rounded-xl transition-all flex items-center gap-3 ${
                                            selected?.other_company_id === conv.other_company_id
                                                ? "bg-primary/5 text-primary"
                                                : "hover:bg-gray-50"
                                        }`}
                                    >
                                        {/* Avatar */}
                                        <div className={`h-10 w-10 rounded-full flex items-center justify-center font-bold text-sm shrink-0 ${
                                            selected?.other_company_id === conv.other_company_id ? "bg-primary text-primary-foreground" : "bg-gray-200 text-text-secondary"
                                        }`}>
                                            {getInitial(conv.other_company_name)}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center justify-between">
                                                <span className={`text-sm font-semibold truncate ${conv.unread_count > 0 ? "text-gray-900" : "text-text-secondary"}`}>
                                                    {cleanName(conv.other_company_name)}
                                                </span>
                                                <span className="text-[10px] text-text-tertiary shrink-0 ml-1">{timeAgo(conv.last_message_at)}</span>
                                            </div>
                                            <div className="flex items-center justify-between mt-0.5">
                                                <p className="text-xs text-text-secondary truncate">{conv.last_message}</p>
                                                {conv.unread_count > 0 && (
                                                    <span className="h-4 min-w-[16px] px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center shrink-0 ml-1">
                                                        {conv.unread_count}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* Chat window */}
                <div className={`flex-1 flex-col min-w-0 ${!showList ? "flex" : "hidden"} lg:flex`}>
                    {!selected ? (
                        <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
                            <MessageSquare className="h-14 w-14 text-gray-200 mb-4" />
                            <h3 className="text-base font-semibold text-text-tertiary">Select a conversation</h3>
                            <p className="text-sm text-text-tertiary mt-1">Choose a conversation from the left to start chatting</p>
                        </div>
                    ) : (
                        <>
                            {/* Chat header */}
                            <div className="px-5 py-3.5 border-b border-card-border flex items-center gap-3 shrink-0 bg-white">
                                <div className="h-9 w-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold text-sm">
                                    {getInitial(selected.other_company_name)}
                                </div>
                                <div>
                                    <div className="font-semibold text-gray-900 text-sm">{cleanName(selected.other_company_name)}</div>
                                    <div className="text-xs text-text-tertiary">Company</div>
                                </div>
                            </div>

                            {/* Messages */}
                            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2 bg-gray-50/50">
                                {[...selected.messages]
                                    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
                                    .map((msg, i, arr) => {
                                        const showTime = i === 0 || (new Date(msg.created_at).getTime() - new Date(arr[i - 1].created_at).getTime()) > 5 * 60 * 1000;
                                        return (
                                            <div key={msg.id}>
                                                {showTime && (
                                                    <div className="text-center text-[10px] text-text-tertiary my-2">{formatTime(msg.created_at)}</div>
                                                )}
                                                <div className={`flex ${msg.is_mine ? "justify-end" : "justify-start"}`}>
                                                    <div className={`max-w-[70%] ${msg.is_mine ? "items-end" : "items-start"} flex flex-col`}>
                                                        {!msg.is_mine && (
                                                            <span className="text-[10px] text-text-tertiary mb-0.5 ml-1">{msg.sender_user_name}</span>
                                                        )}
                                                        <div className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed transition-opacity duration-300 ${
                                                            msg.id.startsWith('tmp-') ? "opacity-70" : "opacity-100"
                                                        } ${
                                                            msg.is_mine
                                                                ? "bg-primary text-primary-foreground rounded-br-md"
                                                                : "bg-white text-gray-800 border border-card-border rounded-bl-md shadow-sm"
                                                        }`}>
                                                            {msg.message}
                                                        </div>
                                                        {msg.id.startsWith('tmp-') && (
                                                            <span className="text-[10px] text-text-tertiary mt-1 mr-1 self-end animate-pulse">Sending...</span>
                                                        )}
                                                        {msg.worker_name && (
                                                            <span className="text-[10px] text-text-tertiary mt-0.5 ml-1">re: {msg.worker_name}</span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                <div ref={messagesEndRef} />
                            </div>

                            {/* Reply box */}
                            <div className="px-4 py-3 border-t border-gray-100 bg-white shrink-0">
                                <div className="flex items-end gap-2 bg-gray-100 rounded-2xl px-4 py-2">
                                    <textarea
                                        value={reply}
                                        onChange={e => setReply(e.target.value)}
                                        onKeyDown={e => {
                                            if (e.key === "Enter" && !e.shiftKey) {
                                                e.preventDefault();
                                                sendReply();
                                            }
                                        }}
                                        placeholder="Type a message…"
                                        rows={1}
                                        className="flex-1 bg-transparent text-sm text-gray-800 placeholder-gray-400 resize-none focus:outline-none max-h-32"
                                        style={{ lineHeight: "1.5" }}
                                    />
                                    <button
                                        onClick={sendReply}
                                        disabled={!reply.trim() || sending}
                                        className="h-8 w-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0 disabled:opacity-40 hover:bg-primary/90 transition-colors"
                                    >
                                        <Send size={14} />
                                    </button>
                                </div>
                                <p className="text-[10px] text-text-tertiary mt-1.5 text-center">Press Enter to send · Shift+Enter for new line</p>
                            </div>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
