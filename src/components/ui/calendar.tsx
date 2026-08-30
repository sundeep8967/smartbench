"use client"

import * as React from "react"
import { ChevronLeft, ChevronRight, ChevronDown } from "lucide-react"
import { DayPicker } from "react-day-picker"

import { cn } from "@/lib/utils"
import { buttonVariants } from "@/components/ui/button"

export type CalendarProps = React.ComponentProps<typeof DayPicker> & {
    modifiers?: Record<string, (date: Date) => boolean>;
    modifiersStyles?: Record<string, React.CSSProperties>;
}

function Calendar({
    className,
    classNames,
    showOutsideDays = true,
    modifiers,
    modifiersStyles,
    ...props
}: CalendarProps) {
    return (
        <DayPicker
            showOutsideDays={showOutsideDays}
            className={cn("p-3", className)}
            modifiers={{
                available: [],
                ...modifiers
            }}
            modifiersStyles={{
                available: {
                    backgroundColor: "#f0fdf4",
                    color: "#15803d",
                    fontWeight: "600",
                    borderRadius: "6px"
                },
                ...modifiersStyles
            }}
            classNames={{
                months: "flex flex-col sm:flex-row space-y-4 sm:space-x-4 sm:space-y-0",
                month: "space-y-4 w-full",
                // Caption is a flex row — all children (nav buttons + dropdowns) line up inline
                month_caption: "flex items-center justify-center gap-1 mb-4",
                caption_label: "text-sm font-medium inline-flex items-center gap-1",
                // display:contents removes nav's own box — its children become direct flex children of caption
                nav: "contents",
                // Pinned to leftmost position in the flex row
                button_previous: cn(
                    buttonVariants({ variant: "ghost" }),
                    "h-7 w-7 bg-transparent p-0 opacity-70 hover:opacity-100 order-first"
                ),
                // Pinned to rightmost position in the flex row
                button_next: cn(
                    buttonVariants({ variant: "ghost" }),
                    "h-7 w-7 bg-transparent p-0 opacity-70 hover:opacity-100 order-last"
                ),
                month_grid: "w-full border-collapse space-y-1",
                weekdays: "flex border-b border-neutral-200 pb-2 mb-2",
                weekday:
                    "text-neutral-500 rounded-md w-9 font-normal text-[0.8rem] dark:text-neutral-400 flex-1 text-center",
                week: "flex w-full mt-2 justify-between",
                day: "group h-9 w-9 text-center text-sm p-0 relative [&:has([aria-selected].day-range-end)]:rounded-r-md focus-within:relative focus-within:z-20",
                day_button: cn(
                    buttonVariants({ variant: "ghost" }),
                    "h-9 w-9 p-0 font-semibold rounded-md hover:bg-primary/5 hover:text-primary group-aria-selected:hover:!bg-primary group-aria-selected:!text-primary-foreground group-aria-selected:hover:!text-primary-foreground transition-colors"
                ),
                range_end: "day-range-end",
                selected:
                    "!bg-primary !text-primary-foreground !font-bold rounded-md shadow-md",
                today: "text-primary font-bold ring-2 ring-primary ring-offset-2 ring-inset",
                outside:
                    "day-outside text-neutral-400 opacity-60 hover:opacity-100 aria-selected:bg-neutral-100/50 aria-selected:text-neutral-500 aria-selected:opacity-30 dark:text-neutral-400 dark:aria-selected:bg-neutral-800/50",
                disabled: "text-neutral-300 opacity-40 pointer-events-none cursor-not-allowed dark:text-neutral-600",
                range_middle:
                    "aria-selected:bg-neutral-100 aria-selected:text-neutral-900 dark:aria-selected:bg-neutral-800 dark:aria-selected:text-neutral-50",
                hidden: "invisible",
                dropdowns: "flex justify-center gap-2 items-center",
                dropdown: "absolute inset-0 w-full h-full opacity-0 cursor-pointer",
                dropdown_root: "relative inline-flex items-center gap-1 bg-white border border-neutral-200 rounded-md shadow-sm px-3 py-1 text-sm font-medium hover:bg-neutral-50 cursor-pointer",
                chevron: "h-4 w-4",
                ...classNames,
            }}
            components={{
                Chevron: ({ orientation, ...rest }) => {
                    if (orientation === 'left') {
                        return <ChevronLeft className="h-4 w-4" />
                    }
                    if (orientation === 'right') {
                        return <ChevronRight className="h-4 w-4" />
                    }
                    return <ChevronDown className="h-3.5 w-3.5" />
                }
            }}
            {...props}
        />
    )
}
Calendar.displayName = "Calendar"

export { Calendar }
