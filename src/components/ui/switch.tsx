"use client"

import * as React from "react"
import * as SwitchPrimitives from "@radix-ui/react-switch"

import { cn } from "@/lib/utils"

const Switch = React.forwardRef<
  React.ElementRef<typeof SwitchPrimitives.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitives.Root>
>(({ className, ...props }, ref) => (
  <SwitchPrimitives.Root
    className={cn(
      "peer inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary data-[state=unchecked]:bg-input",
      className
    )}
    {...props}
    ref={ref}
  >
    <SwitchPrimitives.Thumb
      className={cn(
        "pointer-events-none block h-4 w-4 rounded-full bg-background shadow-lg ring-0 transition-transform data-[state=checked]:translate-x-4 data-[state=unchecked]:translate-x-0"
      )}
    />
  </SwitchPrimitives.Root>
))
Switch.displayName = SwitchPrimitives.Root.displayName

interface YesNoSwitchProps {
  checked: boolean
  onCheckedChange?: (checked: boolean) => void
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void
  disabled?: boolean
  title?: string
  className?: string
  "aria-label"?: string
}

function YesNoSwitch({
  checked,
  onCheckedChange,
  onClick,
  disabled = false,
  title,
  className,
  "aria-label": ariaLabel,
}: YesNoSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      title={title}
      onClick={(e) => {
        onClick?.(e)
        if (!disabled) {
          onCheckedChange?.(!checked)
        }
      }}
      className={cn(
        "relative inline-flex h-7 w-16 shrink-0 items-center rounded-full transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2",
        disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer",
        checked ? "bg-blue-600" : "bg-slate-300",
        className
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute text-[11px] font-bold tracking-wider select-none uppercase transition-opacity duration-200",
          checked ? "left-2 text-white" : "right-2 text-slate-600"
        )}
      >
        {checked ? "Yes" : "No"}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition-transform duration-200 ease-in-out",
          checked ? "translate-x-10" : "translate-x-1"
        )}
      />
    </button>
  )
}

export { Switch, YesNoSwitch }
