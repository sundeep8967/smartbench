"use client";

import { createContext, useContext, useEffect, useState, ReactNode, useRef } from "react";
import { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { useRouter, usePathname } from "next/navigation";

interface AuthContextType {
    user: User | null;
    companyId: string | null;
    roles: string[];
    isSuperAdmin: boolean;
    isAdmin: boolean;
    isManager: boolean;
    isSupervisor: boolean;
    isWorker: boolean;
    loading: boolean;
    hasCompletedOnboarding: boolean;
    signInWithGoogle: () => Promise<void>;
    logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [companyId, setCompanyId] = useState<string | null>(null);
    const [roles, setRoles] = useState<string[]>([]);
    const [isSuperAdmin, setIsSuperAdmin] = useState<boolean>(false);
    const [isAdmin, setIsAdmin] = useState<boolean>(false);
    const [isManager, setIsManager] = useState<boolean>(false);
    const [isSupervisor, setIsSupervisor] = useState<boolean>(false);
    const [isWorker, setIsWorker] = useState<boolean>(false);
    const [loading, setLoading] = useState(true);
    const hasCompletedOnboarding = user?.user_metadata?.is_onboarded === true;
    const router = useRouter();
    const pathname = usePathname();

    // Memoize the client so it doesn't change on every render
    const [supabase] = useState(() => createClient());

    const fetchCompanyData = async (userId: string, userEmail?: string) => {
        try {
            const { data: members, error } = await supabase
                .from('company_members')
                .select('company_id, roles')
                .eq('user_id', userId)
                .eq('status', 'Active');

            if (members && members.length > 0 && !error) {
                // If user has multiple memberships, prioritize admin/manager role
                const activeMember = members.find(m => {
                    const r = ((m as any).roles || []).map((x: string) => String(x).toLowerCase());
                    return r.includes('superadmin') || r.includes('admin') || r.includes('manager');
                }) || members[0];

                setCompanyId(activeMember.company_id);
                const rawRoles: string[] = (activeMember as any).roles || [];
                const lowerRoles = rawRoles.map(r => String(r).toLowerCase());
                setRoles(lowerRoles);
                
                const superAdmin = lowerRoles.some(r => r === "superadmin");
                const admin = superAdmin || lowerRoles.some(r => r === "admin");
                const manager = lowerRoles.some(r => r === "manager");
                const supervisor = lowerRoles.some(r => r === "supervisor");
                const worker = lowerRoles.length > 0 && lowerRoles.every(r => r === "worker" || r === "employee");

                setIsSuperAdmin(superAdmin);
                setIsAdmin(admin);
                setIsManager(manager);
                setIsSupervisor(supervisor);
                setIsWorker(worker);
            } else {
                setCompanyId(null);
                setRoles([]);
                setIsSuperAdmin(false);
                setIsAdmin(false);
                setIsManager(false);
                setIsSupervisor(false);
                setIsWorker(false);
            }
        } catch (error) {
            console.error("AuthContext: Error fetching company data", error);
            setCompanyId(null);
            setRoles([]);
            setIsSuperAdmin(false);
            setIsAdmin(false);
            setIsManager(false);
            setIsSupervisor(false);
            setIsWorker(false);
        }
    };

    useEffect(() => {
        // Get initial session
        supabase.auth.getSession().then(({ data: { session } }) => {
            console.log("AuthContext: Initial session retrieved", session);
            const currentUser = session?.user ?? null;
            setUser(currentUser);
            if (currentUser) {
                fetchCompanyData(currentUser.id, currentUser.email).finally(() => setLoading(false));
            } else {
                setCompanyId(null);
                setIsSuperAdmin(false);
                setLoading(false);
            }
        });

        // Listen for auth changes
        const {
            data: { subscription },
        } = supabase.auth.onAuthStateChange((_event, session) => {
            console.log(`AuthContext: Auth event ${_event}`, session);
            const currentUser = session?.user ?? null;
            setUser(currentUser);

            if (currentUser) {
                fetchCompanyData(currentUser.id, currentUser.email);
            } else {
                setCompanyId(null);
                setIsSuperAdmin(false);
            }

            // Session is handled generically
            if (_event === "SIGNED_OUT") {
                // Keep minimal cleanups if needed
            }
        });

        return () => {
            subscription.unsubscribe();
        };
    }, []); // Empty dependency array forces this to only run once on mount!

    // User activity heartbeat to keep presence & last seen accurate
    const lastHeartbeatSentRef = useRef<number>(0);

    const sendHeartbeat = async () => {
        if (!user || typeof window === "undefined") return;
        // Do not send heartbeat if currently impersonating another user in God Mode
        if (localStorage.getItem("godmode_impersonation")) return;

        const now = Date.now();
        // Send at most once every 60 seconds
        if (now - lastHeartbeatSentRef.current < 60000) return;
        lastHeartbeatSentRef.current = now;

        try {
            const origin = typeof window !== "undefined" && window.location?.origin ? window.location.origin : "";
            const url = origin ? `${origin}/api/account/heartbeat` : "/api/account/heartbeat";
            await fetch(url, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
            });
        } catch (err) {
            // Heartbeat failure should never disrupt the user UI
            console.warn("Heartbeat ping failed silently:", err);
        }
    };

    // Heartbeat triggers:
    // 1. When user or pathname changes (navigation)
    useEffect(() => {
        if (user && pathname) {
            sendHeartbeat();
        }
    }, [user, pathname]);

    // 2. Periodic interval (every 2.5 minutes) while tab is visible and focused
    // 3. When tab becomes visible again after being hidden
    useEffect(() => {
        if (!user) return;

        const interval = setInterval(() => {
            if (document.visibilityState === "visible") {
                sendHeartbeat();
            }
        }, 150000); // 2.5 minutes

        const onVisibilityChange = () => {
            if (document.visibilityState === "visible") {
                sendHeartbeat();
            }
        };

        const onFocus = () => {
            sendHeartbeat();
        };

        window.addEventListener("visibilitychange", onVisibilityChange);
        window.addEventListener("focus", onFocus);

        return () => {
            clearInterval(interval);
            window.removeEventListener("visibilitychange", onVisibilityChange);
            window.removeEventListener("focus", onFocus);
        };
    }, [user]);


    const signInWithGoogle = async () => {
        try {
            const { error } = await supabase.auth.signInWithOAuth({
                provider: "google",
                options: {
                    redirectTo: `${window.location.origin}/auth/callback`,
                },
            });
            if (error) throw error;
        } catch (error) {
            console.error("Error signing in with Google", error);
        }
    };

    const logout = async () => {
        try {
            // Clear onboarding status and godmode impersonation on logout
            if (typeof window !== "undefined") {
                localStorage.removeItem("godmode_impersonation");
                localStorage.removeItem("godmode_admin_token");
                localStorage.removeItem("godmode_admin_ticket");
                localStorage.removeItem("godmode_original_admin_id");
                localStorage.removeItem("godmode_original_admin_email");
            }
            // Explicitly notify server to clear active presence immediately
            try {
                await fetch("/api/account/logout", { method: "POST" });
            } catch (_) {}
            await supabase.auth.signOut();
            router.push("/login");
        } catch (error) {
            console.error("Error signing out", error);
        }
    };

    return (
        <AuthContext.Provider value={{ user, companyId, roles, isSuperAdmin, isAdmin, isManager, isSupervisor, isWorker, loading, hasCompletedOnboarding, signInWithGoogle, logout }}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error("useAuth must be used within an AuthProvider");
    }
    return context;
}
