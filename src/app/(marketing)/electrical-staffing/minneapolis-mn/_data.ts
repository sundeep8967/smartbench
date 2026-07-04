/* Shared data for the Electrical Staffing Minneapolis page.
   This file has NO "use client" directive — safe to import from
   both server components (page.tsx) and client components (_client.tsx). */

export type FaqItem = { q: string; a: string };

export const faqs: FaqItem[] = [
  {
    q: "How is booking an electrician on SmartBench different from using a Minneapolis electrical temp agency?",
    a: "Traditional temp agencies pool unemployed generalists and add heavy markups. SmartBench is a peer-to-peer marketplace where you book active, W-2 electricians directly from the benches of other active local electrical contractors who have temporary schedule gaps.",
  },
  {
    q: "Who handles W-2 payroll, taxes, and workers' compensation for the electricians?",
    a: "The lending contractor (the worker's employer of record) remains responsible for all W-2 payroll, payroll taxes, benefits, and workers' compensation insurance. SmartBench handles the secure B2B escrow and provides you with a single invoice.",
  },
  {
    q: "How does the 4-Hour Trial Period protect my project?",
    a: "If a booked electrician arrives at your Minneapolis job site and does not have the skills or certifications promised, you can notify us within the first 4 hours of their shift. We will cancel the booking immediately, and you will not be charged for those hours.",
  },
  {
    q: "Is there a risk that a local contractor will poach my electricians?",
    a: "No. Every contractor in the SmartBench network signs a legally binding B2B non-solicitation agreement. This allows peer-to-peer labor sharing with zero poaching risk, protecting your core team.",
  },
  {
    q: "What certifications do the Journeyman and Apprentice electricians hold?",
    a: "Electricians listed on the platform are active professionals. Journeyman electricians are state-licensed and compliant with local regulations, while Apprentices are state-registered. Lenders verify licensing, OSHA training, and certifications like NFPA 70E prior to listing.",
  },
  {
    q: "How quickly can an electrician deploy to my job site in the Twin Cities?",
    a: "Since the electricians are already employed and vetted, they can often be booked and deployed in a matter of hours, avoiding the typical recruiting delays of traditional staffing agencies.",
  },
];
