import { NextResponse, type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/session'

/**
 * Proxy (Next.js middleware equivalent).
 *
 * Responsibility: Session refresh + route guards.
 * Session refresh is delegated to lib/supabase/middleware.ts
 * so it can be independently upgraded (e.g. to getClaims()).
 */
export async function proxy(request: NextRequest) {
    // 1. Refresh session & get authenticated user
    const { user, supabaseResponse } = await updateSession(request)

    // 2. Route classification
    const { pathname } = request.nextUrl
    const isLoginPage = pathname.startsWith('/login')
    const isOnboardingPage = pathname.startsWith('/onboarding')
    const isDashboardPage = pathname.startsWith('/dashboard')
    const isAppPage = pathname.startsWith('/app')
    const isAuthRoute = pathname.startsWith('/auth')
    const isApiRoute = pathname.startsWith('/api')
    const isRootPage = pathname === '/'
    const isLegalPage = pathname.startsWith('/terms') || pathname.startsWith('/privacy')
    const isBetaAccessPage = pathname.startsWith('/beta-access')
    const isDeactivatedPage = pathname.startsWith('/deactivated')
    const isReactivatePage = pathname.startsWith('/reactivate')

    // Redirect /log-in to /login
    if (pathname.startsWith('/log-in')) {
        const url = request.nextUrl.clone()
        url.pathname = pathname.replace(/^\/log-in/, '/login')
        return NextResponse.redirect(url)
    }

    // Redirect legacy /dashboard paths to /app
    if (isDashboardPage) {
        const url = request.nextUrl.clone()
        url.pathname = pathname.replace(/^\/dashboard/, '/app')
        return NextResponse.redirect(url)
    }

    // 2.5 God Mode (Impersonation) Read-Only Guard
    const isImpersonating = request.cookies.get('sb-impersonation-mode')?.value === 'true'
    if (isImpersonating) {
        // Block all mutative requests except auth (to allow logout/exit)
        const isMutative = !['GET', 'HEAD', 'OPTIONS'].includes(request.method)
        if (isMutative && !isAuthRoute && !isLoginPage) {
            return new NextResponse(
                JSON.stringify({
                    error: "Forbidden",
                    message: "You are currently in God Mode (Read-Only). Writing or saving data is disabled."
                }),
                { status: 403, headers: { 'content-type': 'application/json' } }
            )
        }
    }

    // 3. Route guards
    if (isAppPage && request.nextUrl.searchParams.has('error')) {
        const url = request.nextUrl.clone()
        url.pathname = '/login'
        return NextResponse.redirect(url)
    }

    // Unauthenticated → protected routes → redirect to login
    if (!user && (isAppPage || isOnboardingPage)) {
        const url = request.nextUrl.clone()
        url.pathname = '/login'
        return NextResponse.redirect(url)
    }

    // Authenticated route guards
    if (user) {
        // --- Beta Access Guard ---
        // If user metadata has been flagged as beta_rejected, kick them out.
        // This flag is set at auth/callback time when beta is enabled.
        // For already-logged-in users we redirect to /api/auth/beta-signout 
        // (Node runtime) which can call supabase.auth.signOut().
        const isBetaRejected = user.user_metadata?.beta_rejected === true;
        const isBetaSignoutRoute = pathname === '/api/auth/beta-signout';
        if (isBetaRejected && !isBetaSignoutRoute && !isAuthRoute && !isLoginPage) {
            const url = request.nextUrl.clone();
            url.pathname = '/api/auth/beta-signout';
            return NextResponse.redirect(url);
        }

        const isDeleted = user.user_metadata?.is_deleted === true;

        // Force deleted/deactivated users to /reactivate so they can restore or start a new company
        if (isDeleted) {
            if (!isReactivatePage && !isDeactivatedPage && !isAuthRoute && !isApiRoute) {
                const url = request.nextUrl.clone()
                url.pathname = '/reactivate'
                return NextResponse.redirect(url)
            }
        } else {
            const isOnboarded = user.user_metadata?.is_onboarded === true

            if (!isOnboarded) {
                // Not onboarded → force to onboarding (except auth/api/legal routes)
                if (!isOnboardingPage && !isAuthRoute && !isApiRoute && !isLegalPage) {
                    const url = request.nextUrl.clone()
                    url.pathname = '/onboarding/step-1'
                    return NextResponse.redirect(url)
                }
            } else {
            // Onboarded → redirect away from login/onboarding/root to app
            if (isOnboardingPage || isLoginPage || isRootPage || isBetaAccessPage) {
                const url = request.nextUrl.clone()
                url.pathname = '/app'
                return NextResponse.redirect(url)
            }
        }
        }
    }

    return supabaseResponse
}

export const config = {
    matcher: [
        /*
         * Match all request paths except:
         * - _next/static (static files)
         * - _next/image (image optimization files)
         * - favicon.ico (favicon file)
         * - Static assets (svg, png, jpg, etc.)
         */
        '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
    ],
}
