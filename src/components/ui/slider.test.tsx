import { describe, it, expect, beforeAll } from "vitest";
import { render, screen } from "@testing-library/react";
import React from "react";
import { Slider } from "./slider";

beforeAll(() => {
    global.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
    };
});

describe("Slider Component", () => {
    it("renders 2 thumbs for a range value array [20, 80]", () => {
        render(<Slider value={[20, 80]} min={20} max={80} step={1} />);
        const thumbs = screen.getAllByRole("slider");
        expect(thumbs).toHaveLength(2);
        expect(thumbs[0]).toHaveAttribute("aria-valuenow", "20");
        expect(thumbs[1]).toHaveAttribute("aria-valuenow", "80");
    });

    it("renders 1 thumb for a single value array [50]", () => {
        render(<Slider value={[50]} min={0} max={100} step={1} />);
        const thumbs = screen.getAllByRole("slider");
        expect(thumbs).toHaveLength(1);
        expect(thumbs[0]).toHaveAttribute("aria-valuenow", "50");
    });
});
