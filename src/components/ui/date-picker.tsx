import * as React from "react"
import { format } from "date-fns"
import { Calendar as CalendarIcon, X } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover"

export interface DatePickerProps {
    value?: Date;
    onChange?: (date?: Date) => void;
    placeholder?: string;
    className?: string;
    fromYear?: number;
    toYear?: number;
    disabled?: import("react-day-picker").Matcher | import("react-day-picker").Matcher[];
    modifiers?: Record<string, any>;
    modifiersStyles?: Record<string, React.CSSProperties>;
}

export function DatePicker({
    value,
    onChange,
    placeholder = "Pick a date",
    className,
    fromYear,
    toYear,
    disabled,
    modifiers,
    modifiersStyles
}: DatePickerProps) {
    const [open, setOpen] = React.useState(false);
    const defaultFromYear = new Date().getFullYear() - 100;
    const defaultToYear = new Date().getFullYear() + 20;

    return (
        <div className="relative w-full">
            <Popover open={open} onOpenChange={setOpen}>
                <PopoverTrigger asChild>
                    <Button
                        variant={"outline"}
                        className={cn(
                            "w-full justify-start text-left font-normal pr-8",
                            !value && "text-muted-foreground",
                            className
                        )}
                    >
                        <CalendarIcon className="mr-2 h-4 w-4 shrink-0" />
                        <span className="truncate">{value ? format(value, "PPP") : <span>{placeholder}</span>}</span>
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                        mode="single"
                        selected={value}
                        onSelect={(date) => {
                            onChange?.(date);
                            if (date) {
                                setOpen(false);
                            }
                        }}
                        initialFocus
                        captionLayout="dropdown"
                        fromYear={fromYear ?? defaultFromYear}
                        toYear={toYear ?? defaultToYear}
                        disabled={disabled}
                        modifiers={modifiers}
                        modifiersStyles={modifiersStyles}
                    />
                </PopoverContent>
            </Popover>
            {value && (
                <button
                    type="button"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-text-tertiary hover:text-text-tertiary hover:bg-gray-100 transition-colors z-10"
                    onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onChange?.(undefined);
                    }}
                >
                    <X className="h-4 w-4" />
                </button>
            )}
        </div>
    )
}
