'use client'

export default function GlobalError({
    error,
    reset,
}: {
    error: Error & { digest?: string }
    reset: () => void
}) {
    return (
        <html lang="en">
            <body style={{ fontFamily: 'system-ui, sans-serif', padding: '2rem', textAlign: 'center' }}>
                <h2>Internal Server Error</h2>
                <p style={{ color: '#666' }}>{error?.message || "An unexpected error occurred."}</p>
                {error?.digest && <p style={{ fontSize: '12px', color: '#999' }}>Digest: {error.digest}</p>}
                <button
                    onClick={() => reset()}
                    style={{ padding: '8px 16px', background: '#000', color: '#fff', borderRadius: '4px', border: 'none', cursor: 'pointer' }}
                >
                    Try again
                </button>
            </body>
        </html>
    )
}
