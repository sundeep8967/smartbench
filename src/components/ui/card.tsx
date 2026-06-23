import React from "react";

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
    noPadding?: boolean;
}

export const Card = React.forwardRef<HTMLDivElement, CardProps>(
    ({ className = "", noPadding = false, children, ...props }, ref) => {
        return (
            <div
                ref={ref}
                className={`rounded-xl border border-card-border bg-white shadow-sm ${className}`}
                style={{ position: "relative" }}
                {...props}
            >
                {/* DEBUG: 25px ruler — top side */}
                <div style={{ position: "absolute", top: 0, left: "50%", transform: "translateX(-50%)", width: 2, height: 25, background: "rgba(255,0,0,0.3)", pointerEvents: "none", zIndex: 9999 }} />
                <div style={{ position: "absolute", top: 0, left: "50%", transform: "translateX(-50%)", width: 10, height: 1, background: "red", pointerEvents: "none", zIndex: 9999 }} />
                <div style={{ position: "absolute", top: 25, left: "50%", transform: "translateX(-50%)", width: 10, height: 1, background: "red", pointerEvents: "none", zIndex: 9999 }} />
                <div style={{ position: "absolute", top: 6, left: "calc(50% + 7px)", fontSize: 9, fontWeight: "bold", color: "red", pointerEvents: "none", zIndex: 9999, whiteSpace: "nowrap", background: "white", padding: "0 2px" }}>25px</div>
                {/* DEBUG: 25px ruler — left side */}
                <div style={{ position: "absolute", left: 0, top: "50%", transform: "translateY(-50%)", height: 2, width: 25, background: "rgba(255,0,0,0.3)", pointerEvents: "none", zIndex: 9999 }} />
                <div style={{ position: "absolute", left: 0, top: "50%", transform: "translateY(-50%)", height: 10, width: 1, background: "red", pointerEvents: "none", zIndex: 9999 }} />
                <div style={{ position: "absolute", left: 25, top: "50%", transform: "translateY(-50%)", height: 10, width: 1, background: "red", pointerEvents: "none", zIndex: 9999 }} />
                <div style={{ position: "absolute", left: 4, top: "calc(50% - 16px)", fontSize: 9, fontWeight: "bold", color: "red", pointerEvents: "none", zIndex: 9999, whiteSpace: "nowrap", background: "white", padding: "0 2px", writingMode: "vertical-lr" }}>25px</div>
                <div className="flex flex-col">{children}</div>
            </div>
        );
    }
);
Card.displayName = "Card";

export const CardHeader = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
    ({ className = "", children, ...props }, ref) => (
        <div ref={ref} className={`flex flex-col space-y-1.5 p-dynamic ${className}`} {...props}>
            {children}
        </div>
    )
);
CardHeader.displayName = "CardHeader";

export const CardTitle = React.forwardRef<HTMLParagraphElement, React.HTMLAttributes<HTMLHeadingElement>>(
    ({ className = "", children, ...props }, ref) => (
        <h3 ref={ref} className={`font-semibold leading-none tracking-tight ${className}`} {...props}>
            {children}
        </h3>
    )
);
CardTitle.displayName = "CardTitle";


export const CardContent = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
    ({ className = "", children, ...props }, ref) => (
        <div ref={ref} className={`px-dynamic pb-dynamic pt-0 ${className}`} {...props}>
            {children}
        </div>
    )
);
CardContent.displayName = "CardContent";

export const CardDescription = React.forwardRef<HTMLParagraphElement, React.HTMLAttributes<HTMLParagraphElement>>(
    ({ className = "", children, ...props }, ref) => (
        <p
            ref={ref}
            className={`text-sm text-neutral-500 ${className}`}
            {...props}
        >
            {children}
        </p>
    )
);
CardDescription.displayName = "CardDescription";

export const CardFooter = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
    ({ className = "", children, ...props }, ref) => (
        <div ref={ref} className={`flex items-center px-dynamic pb-dynamic pt-0 ${className}`} {...props}>
            {children}
        </div>
    )
);
CardFooter.displayName = "CardFooter";
