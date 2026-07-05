export type FaqItem = { q: string; a: string };

export const faqs: FaqItem[] = [
  { q: "Can I list the same worker under multiple listing types at once?", a: "No. A worker can only have one active booking at a time. However, you can create listings in advance and set availability windows to queue them up." },
  { q: "What happens if my project picks back up before the booking ends?", a: "You can recall your worker with the notice period agreed at booking. For long-term bookings this is typically 7–14 days. For short-term, it may be shorter." },
  { q: "Who handles payroll taxes and workers' comp during the lending period?", a: "You (the lender) remain the employer of record. You continue to handle payroll, payroll taxes, benefits, and workers' compensation. The borrower pays you a B2B invoice rate." },
  { q: "Is there a minimum booking length?", a: "Same-day bookings have a 4-hour minimum. Short-term bookings have a 2-day minimum. Long-term bookings have a minimum of 4 consecutive weeks." },
];
