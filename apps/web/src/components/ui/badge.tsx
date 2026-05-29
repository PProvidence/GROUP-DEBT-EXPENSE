import { cn } from '../../lib/utils';

export function Badge({ children, tone = 'neutral' }: { children: React.ReactNode; tone?: 'neutral' | 'credit' | 'debt' }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md px-2 py-1 text-xs font-medium',
        tone === 'neutral' && 'bg-muted text-muted-foreground',
        tone === 'credit' && 'bg-emerald-50 text-emerald-700',
        tone === 'debt' && 'bg-rose-50 text-rose-700'
      )}
    >
      {children}
    </span>
  );
}
