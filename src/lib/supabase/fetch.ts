
/**
 * Retry-aware fetch wrapper.
 * On UND_ERR_CONNECT_TIMEOUT or network failures, retries up to `maxRetries`
 * times with exponential backoff. This handles intermittent ISP-level TCP
 * connectivity issues to Supabase without crashing the request.
 */
export async function fetchWithRetry(
    input: RequestInfo | URL,
    init?: RequestInit,
    maxRetries = 3,
    delayMs = 500,
): Promise<Response> {
    let lastError: unknown;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            return await fetch(input, init);
        } catch (err: any) {
            lastError = err;
            
            // If explicitly aborted by client navigation/unmount, don't retry and rethrow cleanly
            if (err?.name === 'AbortError') {
                throw err;
            }

            // Check for various connection/timeout errors in Node.js (undici) or browser
            const isTimeout =
                err?.cause?.code === 'UND_ERR_CONNECT_TIMEOUT' ||
                err?.cause?.code === 'UND_ERR_SOCKET' ||
                err?.code === 'ETIMEDOUT' ||
                err?.code === 'ECONNRESET' ||
                err?.message?.includes('timeout') ||
                err?.message === 'fetch failed' ||
                err?.message === 'Failed to fetch';

            if (isTimeout && attempt < maxRetries) {
                if (typeof window === 'undefined') {
                    console.warn(
                        `[Supabase] fetch attempt ${attempt + 1} failed (${err?.cause?.code ?? err?.code ?? err?.message}), retrying in ${delayMs}ms...`
                    );
                }
                await new Promise(r => setTimeout(r, delayMs));
                delayMs *= 2; // exponential backoff
            } else {
                break;
            }
        }
    }
    throw lastError;
}
