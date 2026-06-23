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
    ({ className = "", children, ...props }, ref) => {
        const hasTopPadding = /\b(p[ty]?-|!?p-dynamic|!?pt-dynamic|!?py-dynamic)/.test(className);
        return (
            <div
                ref={ref}
                className={`px-dynamic pb-dynamic ${hasTopPadding ? "" : "pt-0"} ${className}`}
                {...props}
            >
                {children}
            </div>
        );
    }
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
