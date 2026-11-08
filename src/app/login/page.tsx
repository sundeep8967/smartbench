"use client";

import { useState, useEffect } from "react";
import { motion, Variants } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/contexts/AuthContext";
import { Eye, EyeOff, Mail, ArrowLeft, RefreshCw } from "lucide-react";


export default function LoginPage() {
    const { signInWithGoogle, loading, user } = useAuth();
    const router = useRouter();

    // Redirect authenticated users
    useEffect(() => {
        // Clear any stale impersonation sessions when navigating to login
        if (typeof window !== "undefined") {
            localStorage.removeItem("godmode_impersonation");
            localStorage.removeItem("godmode_admin_token");
            localStorage.removeItem("godmode_admin_ticket");
            localStorage.removeItem("godmode_original_admin_id");
            localStorage.removeItem("godmode_original_admin_email");
        }
        if (user && !loading) {
            if (user.user_metadata?.is_deleted === true) {
                router.push("/reactivate");
            } else {
                router.push("/app/marketplace");
            }
        }
    }, [user, loading, router]);

    const [authMode, setAuthMode] = useState<"login" | "register">("login");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [fullName, setFullName] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [emailLoading, setEmailLoading] = useState(false);
    const [authError, setAuthError] = useState<string | null>(null);
    const [authSuccess, setAuthSuccess] = useState<string | null>(null);

    // Email verification state
    const [awaitingVerification, setAwaitingVerification] = useState(false);
    const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
    const [resendLoading, setResendLoading] = useState(false);
    const [resendSuccess, setResendSuccess] = useState<string | null>(null);
    const [resendCooldown, setResendCooldown] = useState(0);

    useEffect(() => {
        if (resendCooldown <= 0) return;
        const timer = setInterval(() => {
            setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
        }, 1000);
        return () => clearInterval(timer);
    }, [resendCooldown]);

    const handleEmailPasswordAuth = async (e: React.FormEvent) => {
        e.preventDefault();
        setAuthError(null);
        setAuthSuccess(null);
        setEmailLoading(true);

        try {
            const res = await fetch("/api/auth/email-password", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    action: authMode,
                    email,
                    password,
                    fullName: authMode === "register" ? fullName : undefined,
                }),
            });

            const data = await res.json();
            if (!res.ok) {
                if (data.unconfirmed) {
                    setUnconfirmedEmail(email);
                }
                throw new Error(data.error || "Authentication failed.");
            }

            if (data.requiresVerification) {
                setAwaitingVerification(true);
                setUnconfirmedEmail(data.email || email);
                setAuthSuccess(data.message);
                setResendCooldown(60);
                return;
            }

            setAuthSuccess(data.message || "Success! Redirecting...");
            // Hard refresh or push to let proxy handle /onboarding or /app
            setTimeout(() => {
                window.location.href = "/app";
            }, 600);
        } catch (err: any) {
            setAuthError(err.message || "Authentication failed. Please check your credentials.");
        } finally {
            setEmailLoading(false);
        }
    };

    const handleResendVerification = async () => {
        const targetEmail = unconfirmedEmail || email;
        if (!targetEmail || resendCooldown > 0) return;

        setResendLoading(true);
        setResendSuccess(null);
        setAuthError(null);

        try {
            const res = await fetch("/api/auth/resend-verification", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: targetEmail }),
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || "Failed to resend verification email.");
            }
            setResendSuccess(data.message || "Verification email resent! Please check your inbox.");
            setResendCooldown(60);
        } catch (err: any) {
            setAuthError(err.message || "Failed to resend email.");
        } finally {
            setResendLoading(false);
        }
    };

    // Use the loading state from context or local state as fallback for the button interaction
    const handleLogin = async () => {
        await signInWithGoogle();
    };

    const containerVariants: Variants = {
        hidden: { opacity: 0 },
        visible: {
            opacity: 1,
            transition: {
                staggerChildren: 0.15,
                delayChildren: 0.2
            }
        }
    };

    const itemVariants: Variants = {
        hidden: { y: 20, opacity: 0 },
        visible: {
            y: 0,
            opacity: 1,
            transition: {
                type: "spring",
                stiffness: 100,
                damping: 10
            }
        }
    };

    return (
        <div className="min-h-screen w-full flex items-center justify-center relative overflow-hidden bg-gray-900">
            {/* Full Screen Background Image */}
            <div
                className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1541888946425-d81bb19240f5?q=80&w=2070&auto=format&fit=crop')] bg-cover bg-center"
            />

            {/* Gradient Overlay for Text Readability - Darker for better contrast */}
            <div className="absolute inset-0 bg-gradient-to-br from-black/80 via-black/60 to-blue-900/40" />

            {/* Content Container */}
            <div className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-2 gap-12 lg:gap-24 items-center">

                {/* Left Side - Visual Branding (Floating Text) */}
                <motion.div
                    className="hidden lg:block text-white"
                    variants={containerVariants}
                    initial="hidden"
                    animate="visible"
                >


                    <div className="overflow-hidden">
                        <motion.h1 variants={itemVariants} className="text-5xl lg:text-6xl font-bold tracking-tight mb-2 leading-tight drop-shadow-lg">
                            Build your workforce,
                        </motion.h1>
                    </div>

                    <div className="overflow-hidden mb-6">
                        <motion.h1 variants={itemVariants} className="text-5xl lg:text-6xl font-bold tracking-tight leading-tight drop-shadow-lg text-blue-400">
                            faster than ever.
                        </motion.h1>
                    </div>

                    <motion.p variants={itemVariants} className="text-gray-200 text-lg lg:text-xl leading-relaxed mb-10 drop-shadow-md max-w-lg">
                        SmartBench connects you with top-tier construction talent instantly.
                        Manage projects, track time, and handle payments all in one place.
                    </motion.p>

                    <motion.div variants={itemVariants} className="flex items-center space-x-5 text-sm font-medium text-white">
                        <div className="flex -space-x-4">
                            <img src="/avatars/mike_ross.png" alt="User" className="w-12 h-12 rounded-full border-2 border-gray-900 object-cover shadow-lg" />
                            <img src="/avatars/rachel_zane.png" alt="User" className="w-12 h-12 rounded-full border-2 border-gray-900 object-cover shadow-lg" />
                            <img src="/avatars/harvey_specter.png" alt="User" className="w-12 h-12 rounded-full border-2 border-gray-900 object-cover shadow-lg" />
                        </div>
                        <div className="flex flex-col">
                            <div className="flex items-center gap-1">
                                <span className="font-bold text-base">2,000+</span>
                            </div>
                            <span className="text-gray-300">Construction pros trust us</span>
                        </div>
                    </motion.div>
                </motion.div>

                {/* Right Side - Login Card */}
                <motion.div
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.8, delay: 0.5, ease: "easeOut" }}
                    className="w-full max-w-md mx-auto"
                >
                    <div className="bg-black/40 backdrop-blur-xl border border-white/10 shadow-2xl p-8 rounded-2xl ring-1 ring-white/5">
                        <div className="mb-6 text-center">
                            <img src="/Logo-wide.png" alt="SmartBench" className="h-12 mx-auto mb-6" />
                            
                            {/* Two-Option Segmented Control */}
                            <div className="flex bg-white/10 p-1 rounded-xl mb-6 border border-white/10">
                                <button
                                    type="button"
                                    onClick={() => setAuthMode("login")}
                                    className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all ${
                                        authMode === "login"
                                            ? "bg-white text-gray-900 shadow-md"
                                            : "text-gray-300 hover:text-white"
                                    }`}
                                >
                                    Log In
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setAuthMode("register")}
                                    className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all ${
                                        authMode === "register"
                                            ? "bg-white text-gray-900 shadow-md"
                                            : "text-gray-300 hover:text-white"
                                    }`}
                                >
                                    Create New Account
                                </button>
                            </div>

                            <h2 className="text-2xl font-bold text-white tracking-tight">
                                {authMode === "login" ? "Welcome back" : "Create your account"}
                            </h2>
                            <p className="mt-2 text-sm text-gray-300">
                                {authMode === "login"
                                    ? "Sign in to access your dashboard"
                                    : "Start a new company or join a team on SmartBench"}
                            </p>
                        </div>

                        <div className="space-y-5">
                            {/* Verification Awaiting Screen */}
                            {awaitingVerification ? (
                                <div className="space-y-4 text-center py-2">
                                    <div className="w-14 h-14 bg-blue-500/10 border border-blue-500/20 text-blue-400 rounded-full flex items-center justify-center mx-auto mb-2">
                                        <Mail size={28} />
                                    </div>
                                    <h3 className="text-xl font-bold text-white tracking-tight">Check your email</h3>
                                    <p className="text-sm text-gray-300 leading-relaxed max-w-sm mx-auto">
                                        We sent a confirmation link to <strong className="text-white font-medium">{unconfirmedEmail}</strong>. Please click the link in that email to activate your account and start company onboarding.
                                    </p>

                                    {resendSuccess && (
                                        <div className="p-3 rounded-lg bg-green-500/15 border border-green-500/30 text-green-200 text-xs flex items-center justify-center gap-2">
                                            <span>✅</span>
                                            <span>{resendSuccess}</span>
                                        </div>
                                    )}

                                    {authError && (
                                        <div className="p-3 rounded-lg bg-red-500/15 border border-red-500/30 text-red-200 text-xs flex items-center justify-center gap-2">
                                            <span>⚠️</span>
                                            <span>{authError}</span>
                                        </div>
                                    )}

                                    <div className="pt-2 flex flex-col gap-2">
                                        <Button
                                            type="button"
                                            onClick={handleResendVerification}
                                            disabled={resendLoading || resendCooldown > 0}
                                            className="w-full h-11 bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm shadow-md transition-all flex items-center justify-center gap-2"
                                        >
                                            {resendLoading ? (
                                                <div className="h-4 w-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                                            ) : resendCooldown > 0 ? (
                                                `Resend Email in ${resendCooldown}s`
                                            ) : (
                                                <>
                                                    <RefreshCw size={15} />
                                                    Resend Verification Email
                                                </>
                                            )}
                                        </Button>

                                        <Button
                                            type="button"
                                            variant="ghost"
                                            onClick={() => {
                                                setAwaitingVerification(false);
                                                setAuthMode("login");
                                                setAuthError(null);
                                                setAuthSuccess(null);
                                            }}
                                            className="text-gray-400 hover:text-white text-xs flex items-center justify-center gap-1.5"
                                        >
                                            <ArrowLeft size={13} /> Back to Sign In
                                        </Button>
                                    </div>
                                </div>
                            ) : authMode === "login" ? (
                                <>
                                    {/* Email & Password Form for Log In */}
                                    <form onSubmit={handleEmailPasswordAuth} className="space-y-3.5">
                                        {authError && (
                                            <div className="p-3 rounded-lg bg-red-500/15 border border-red-500/30 text-red-200 text-xs flex flex-col gap-2">
                                                <div className="flex items-start gap-2">
                                                    <span className="text-red-400 font-bold shrink-0">⚠️</span>
                                                    <span>{authError}</span>
                                                </div>
                                                {unconfirmedEmail && (
                                                    <button
                                                        type="button"
                                                        onClick={handleResendVerification}
                                                        disabled={resendLoading || resendCooldown > 0}
                                                        className="text-blue-400 hover:text-blue-300 font-semibold underline text-left text-xs cursor-pointer disabled:opacity-50"
                                                    >
                                                        {resendLoading ? "Resending..." : resendCooldown > 0 ? `Resend email in ${resendCooldown}s` : "Resend confirmation email →"}
                                                    </button>
                                                )}
                                            </div>
                                        )}

                                        {authSuccess && (
                                            <div className="p-3 rounded-lg bg-green-500/15 border border-green-500/30 text-green-200 text-xs flex items-start gap-2">
                                                <span className="text-green-400 font-bold shrink-0">✅</span>
                                                <span>{authSuccess}</span>
                                            </div>
                                        )}

                                        <div>
                                            <label className="block text-xs font-medium text-gray-300 mb-1">
                                                Work Email
                                            </label>
                                            <Input
                                                type="email"
                                                required
                                                placeholder="name@company.com"
                                                value={email}
                                                onChange={(e) => setEmail(e.target.value)}
                                                className="h-10 bg-white/5 border-white/10 text-white placeholder:text-gray-500 text-sm focus:border-blue-500 focus:bg-white/10"
                                            />
                                        </div>

                                        <div>
                                            <label className="block text-xs font-medium text-gray-300 mb-1">
                                                Password
                                            </label>
                                            <div className="relative">
                                                <Input
                                                    type={showPassword ? "text" : "password"}
                                                    required
                                                    placeholder="••••••••"
                                                    value={password}
                                                    onChange={(e) => setPassword(e.target.value)}
                                                    className="h-10 bg-white/5 border-white/10 text-white placeholder:text-gray-500 text-sm focus:border-blue-500 focus:bg-white/10 pr-10"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => setShowPassword(!showPassword)}
                                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white p-1 rounded transition-colors focus:outline-none"
                                                    tabIndex={-1}
                                                    title={showPassword ? "Hide password" : "Show password"}
                                                >
                                                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                                </button>
                                            </div>
                                        </div>

                                        <Button
                                            type="submit"
                                            className="w-full h-11 bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm shadow-lg transition-all flex items-center justify-center gap-2 border-0 disabled:opacity-50 cursor-pointer mt-1"
                                            disabled={emailLoading || loading}
                                        >
                                            {emailLoading ? (
                                                <div className="h-4 w-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                                            ) : (
                                                "Sign In"
                                            )}
                                        </Button>
                                    </form>

                                    {/* Divider */}
                                    <div className="relative my-4 flex items-center justify-center">
                                        <div className="border-t border-white/10 w-full" />
                                        <span className="bg-gray-900/80 px-2 text-[11px] font-medium text-gray-400 uppercase tracking-wider shrink-0 absolute">
                                            or continue with
                                        </span>
                                    </div>

                                    {/* Google Sign In */}
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        className="w-full h-11 bg-white hover:bg-gray-100 text-gray-900 font-semibold text-sm shadow-md transition-all flex items-center justify-center gap-3 relative border-0 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                                        onClick={handleLogin}
                                        disabled={loading || emailLoading}
                                    >
                                        {loading ? (
                                            <div className="h-4 w-4 border-2 border-gray-600 border-t-blue-600 rounded-full animate-spin" />
                                        ) : (
                                            <>
                                                <svg className="h-4 w-4" viewBox="0 0 24 24">
                                                    <path
                                                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                                                        fill="#4285F4"
                                                    />
                                                    <path
                                                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                                                        fill="#34A853"
                                                    />
                                                    <path
                                                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                                                        fill="#FBBC05"
                                                    />
                                                    <path
                                                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                                                        fill="#EA4335"
                                                    />
                                                </svg>
                                                Sign In with Google
                                            </>
                                        )}
                                    </Button>
                                </>
                            ) : (
                                /* Create New Account Tab - Email/Password Registration + Google Registration */
                                <form onSubmit={handleEmailPasswordAuth} className="space-y-3.5">
                                    {authError && (
                                        <div className="p-3 rounded-lg bg-red-500/15 border border-red-500/30 text-red-200 text-xs flex items-start gap-2">
                                            <span className="text-red-400 font-bold shrink-0">⚠️</span>
                                            <span>{authError}</span>
                                        </div>
                                    )}

                                    {authSuccess && (
                                        <div className="p-3 rounded-lg bg-green-500/15 border border-green-500/30 text-green-200 text-xs flex items-start gap-2">
                                            <span className="text-green-400 font-bold shrink-0">✅</span>
                                            <span>{authSuccess}</span>
                                        </div>
                                    )}

                                    <div>
                                        <label className="block text-xs font-medium text-gray-300 mb-1">
                                            Full Name
                                        </label>
                                        <Input
                                            type="text"
                                            required
                                            placeholder="Jane Doe"
                                            value={fullName}
                                            onChange={(e) => setFullName(e.target.value)}
                                            className="h-10 bg-white/5 border-white/10 text-white placeholder:text-gray-500 text-sm focus:border-blue-500 focus:bg-white/10"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-xs font-medium text-gray-300 mb-1">
                                            Work Email
                                        </label>
                                        <Input
                                            type="email"
                                            required
                                            placeholder="name@company.com"
                                            value={email}
                                            onChange={(e) => setEmail(e.target.value)}
                                            className="h-10 bg-white/5 border-white/10 text-white placeholder:text-gray-500 text-sm focus:border-blue-500 focus:bg-white/10"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-xs font-medium text-gray-300 mb-1">
                                            Password
                                        </label>
                                        <div className="relative">
                                            <Input
                                                type={showPassword ? "text" : "password"}
                                                required
                                                minLength={6}
                                                placeholder="At least 6 characters"
                                                value={password}
                                                onChange={(e) => setPassword(e.target.value)}
                                                className="h-10 bg-white/5 border-white/10 text-white placeholder:text-gray-500 text-sm focus:border-blue-500 focus:bg-white/10 pr-10"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setShowPassword(!showPassword)}
                                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white p-1 rounded transition-colors focus:outline-none"
                                                tabIndex={-1}
                                                title={showPassword ? "Hide password" : "Show password"}
                                            >
                                                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                            </button>
                                        </div>
                                    </div>

                                    <Button
                                        type="submit"
                                        className="w-full h-11 bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm shadow-lg transition-all flex items-center justify-center gap-2 border-0 disabled:opacity-50 cursor-pointer mt-1"
                                        disabled={emailLoading || loading}
                                    >
                                        {emailLoading ? (
                                            <div className="h-4 w-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                                        ) : (
                                            "Create Account"
                                        )}
                                    </Button>

                                    {/* Divider */}
                                    <div className="relative my-4 flex items-center justify-center">
                                        <div className="border-t border-white/10 w-full" />
                                        <span className="bg-gray-900/80 px-2 text-[11px] font-medium text-gray-400 uppercase tracking-wider shrink-0 absolute">
                                            or continue with
                                        </span>
                                    </div>

                                    {/* Register with Google */}
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        className="w-full h-11 bg-white hover:bg-gray-100 text-gray-900 font-semibold text-sm shadow-md transition-all flex items-center justify-center gap-3 relative border-0 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                                        onClick={handleLogin}
                                        disabled={loading || emailLoading}
                                    >
                                        {loading ? (
                                            <div className="h-4 w-4 border-2 border-gray-600 border-t-blue-600 rounded-full animate-spin" />
                                        ) : (
                                            <>
                                                <svg className="h-4 w-4" viewBox="0 0 24 24">
                                                    <path
                                                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                                                        fill="#4285F4"
                                                    />
                                                    <path
                                                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                                                        fill="#34A853"
                                                    />
                                                    <path
                                                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                                                        fill="#FBBC05"
                                                    />
                                                    <path
                                                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                                                        fill="#EA4335"
                                                    />
                                                </svg>
                                                Register with Google
                                            </>
                                        )}
                                    </Button>
                                </form>
                            )}

                            {!awaitingVerification && (
                                <div className="text-center text-xs text-gray-300 pt-1">
                                    {authMode === "login" ? (
                                        <span>
                                            Need a new account?{" "}
                                            <button
                                                type="button"
                                                onClick={() => { setAuthMode("register"); setAuthError(null); setAuthSuccess(null); }}
                                                className="text-blue-400 hover:text-blue-300 font-semibold underline ml-1 cursor-pointer"
                                            >
                                                Create one now
                                            </button>
                                        </span>
                                    ) : (
                                        <span>
                                            Already have an account?{" "}
                                            <button
                                                type="button"
                                                onClick={() => { setAuthMode("login"); setAuthError(null); setAuthSuccess(null); }}
                                                className="text-blue-400 hover:text-blue-300 font-semibold underline ml-1 cursor-pointer"
                                            >
                                                Sign in
                                            </button>
                                        </span>
                                    )}
                                </div>
                            )}

                            <p className="text-center text-xs text-text-tertiary mt-3 leading-relaxed">
                                By continuing, you agree to our{" "}
                                <Link href="/terms#wtou" className="underline hover:text-gray-300 text-text-tertiary">Worker Terms of Use</Link>,{" "}
                                <Link href="/privacy" className="underline hover:text-gray-300 text-text-tertiary">Privacy Policy</Link>, and{" "}
                                <Link href="/terms#coc" className="underline hover:text-gray-300 text-text-tertiary">Code of Conduct</Link>.
                            </p>
                        </div>
                    </div>

                    <div className="mt-8 text-center lg:hidden">
                        <p className="text-gray-300 text-sm">
                            Trusted by 2,000+ construction pros
                        </p>
                    </div>
                </motion.div>
            </div>
        </div>
    );
}
