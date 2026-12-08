import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      "flex h-10 w-full rounded-lg border border-[#E2DDD0] bg-white px-3.5 py-2 text-sm text-[#151515] placeholder:text-[#8A8D8A] transition-colors focus-visible:border-[#0F3E2E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF57]/40 disabled:cursor-not-allowed disabled:opacity-50",
      className,
    )}
    {...props}
  />
));
Input.displayName = "Input";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      "flex min-h-[96px] w-full rounded-lg border border-[#E2DDD0] bg-white px-3.5 py-2.5 text-sm text-[#151515] placeholder:text-[#8A8D8A] transition-colors focus-visible:border-[#0F3E2E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF57]/40 disabled:cursor-not-allowed disabled:opacity-50",
      className,
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      "flex h-10 w-full rounded-lg border border-[#E2DDD0] bg-white px-3 py-2 text-sm text-[#151515] transition-colors focus-visible:border-[#0F3E2E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF57]/40 disabled:cursor-not-allowed disabled:opacity-50",
      className,
    )}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = "Select";

export function Label({
  className,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn("block text-xs font-semibold text-[#151515] mb-1.5", className)}
      {...props}
    />
  );
}
