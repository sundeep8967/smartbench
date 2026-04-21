export const fetcher = (url: string) => fetch(url).then(res => {
    // 401 = session not hydrated yet during polling — return null silently
    if (res.status === 401) return null;
    if (!res.ok) throw new Error("Fetch failed");
    return res.json();
});
