/**
 * Helper to generate agreement type identifiers for supervisor checkin and checkout.
 * 
 * To be robust against timezone differences between client local time, server UTC time,
 * and overnight shifts crossing UTC midnight, this helper generates agreement types
 * for current UTC date, local date, and adjacent dates (+/- 24 hours).
 */

export function getSupervisorAgreementTypes(baseDate: Date = new Date()) {
    const pad = (n: number) => String(n).padStart(2, '0');
    const toLocalDateStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

    const dateStrings = new Set<string>();

    // 1. UTC date string
    dateStrings.add(baseDate.toISOString().split('T')[0]);

    // 2. Server local date string
    dateStrings.add(toLocalDateStr(baseDate));

    // 3. Past 24 hours (yesterday in local and UTC)
    const yesterday = new Date(baseDate.getTime() - 24 * 60 * 60 * 1000);
    dateStrings.add(yesterday.toISOString().split('T')[0]);
    dateStrings.add(toLocalDateStr(yesterday));

    // 4. Next 24 hours (tomorrow in local and UTC)
    const tomorrow = new Date(baseDate.getTime() + 24 * 60 * 60 * 1000);
    dateStrings.add(tomorrow.toISOString().split('T')[0]);
    dateStrings.add(toLocalDateStr(tomorrow));

    const checkinTypes: string[] = [];
    const checkoutTypes: string[] = [];

    Array.from(dateStrings).forEach((dateStr) => {
        checkinTypes.push(`Supervisor_Jobsite_Checkin_${dateStr}`);
        checkoutTypes.push(`Supervisor_Jobsite_Checkout_${dateStr}`);
    });

    const primaryDateStr = baseDate.toISOString().split('T')[0];

    return {
        primaryDateStr,
        primaryCheckinType: `Supervisor_Jobsite_Checkin_${primaryDateStr}`,
        primaryCheckoutType: `Supervisor_Jobsite_Checkout_${primaryDateStr}`,
        allCheckinTypes: checkinTypes,
        allCheckoutTypes: checkoutTypes,
    };
}

