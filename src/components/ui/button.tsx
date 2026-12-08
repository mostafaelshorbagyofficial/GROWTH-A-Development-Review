import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-semibold transition-colors cursor-pointer disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary:
          "bg-[#0F3E2E] text-[#F8F6F0] hover:bg-[#14523D] shadow-xs",
        gold:
          "bg-[#D4AF57] text-[#151515] hover:bg-[#c69f45] shadow-xs",
        outline:
          "border border-[#E2DDD0] bg-white text-[#151515] hover:bg-[#F1EEE5]",
        subtle:
          "bg-[#E6EFE9] text-[#0F3E2E] hover:bg-[#d5e5db]",
        ghost:
          "text-[#151515] hover:bg-[#F1EEE5]",
        danger:
          "bg-[#9E2A2B] text-white hover:bg-[#822122]",
      },
      size: {
        sm: "h-8 px-3 text-xs",
        md: "h-10 px-4 text-sm",
        lg: "h-11 px-6 text-base",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  ),
);
Button.displayName = "Button";
