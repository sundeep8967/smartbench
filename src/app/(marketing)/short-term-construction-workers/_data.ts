export type FaqItem = { q: string; a: string };

export const faqs: FaqItem[] = [
  { q: "What counts as a 'short-term' booking on SmartBench?", a: "Short-term bookings are typically anything from a few days up to about a month. They're designed for predictable gaps — covering PTO, a project spike, or a weather delay — where you need consistent help but not a permanent hire." },
  { q: "Can I extend a short-term booking into a longer one?", a: "Yes. If the project extends or you want to keep the worker longer, you can upgrade to a long-term booking from within the platform. Availability is subject to the lending contractor's schedule." },
  { q: "Who pays the worker during a short-term booking?", a: "The lending contractor (the worker's employer of record) continues to handle payroll, taxes, benefits, and workers' compensation. You receive a single invoice from SmartBench." },
  { q: "Is there a cancellation policy for short-term bookings?", a: "Yes. Canceling with adequate notice incurs no fee. Canceling inside the notice window triggers a partial penalty. This protects the lending contractor who may have turned down other bookings." },
  { q: "What happens if the worker has a weather-related cancellation?", a: "Weather policies are defined at the time of booking. Both parties agree to a weather cancellation threshold upfront, so there are no surprises." },
];
