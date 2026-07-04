"use client";

import { useState } from "react";

interface FaqItem {
  q: string;
  a: string | string[];
}

export function FaqAccordion({ items }: { items: FaqItem[] }) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const toggle = (i: number) =>
    setActiveIndex(activeIndex === i ? null : i);

  return (
    <div className="faq-accordion">
      {items.map((item, i) => (
        <div className={`faq-item${activeIndex === i ? " active" : ""}`} key={i}>
          <button
            className="faq-question"
            onClick={() => toggle(i)}
            aria-expanded={activeIndex === i}
          >
            <span>{item.q}</span>
            <span className="material-symbols-outlined icon">expand_more</span>
          </button>
          <div className="faq-answer">
            {Array.isArray(item.a)
              ? item.a.map((para, j) => <p key={j}>{para}</p>)
              : <p>{item.a}</p>}
          </div>
        </div>
      ))}
    </div>
  );
}
