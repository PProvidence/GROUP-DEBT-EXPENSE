import * as React from 'react';
import { cn } from '../../lib/utils';

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
};

export function Button({ className, variant = 'primary', ...props }: ButtonProps) {
  return (
    <button
      className={cn(
        'inline-flex h-10 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-60',
        variant === 'primary' && 'bg-primary text-primary-foreground hover:brightness-95',
        variant === 'secondary' && 'border border-border bg-white text-foreground hover:bg-muted',
        variant === 'danger' && 'bg-danger text-white hover:brightness-95',
        variant === 'ghost' && 'text-foreground hover:bg-muted',
        className
      )}
      {...props}
    />
  );
}
