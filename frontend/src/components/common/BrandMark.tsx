import { cn } from '@/utils/cn';

interface BrandMarkProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
  className?: string;
}

export function BrandMark({
  variant = 'dark',
  compact = false,
  className,
}: BrandMarkProps) {
  const isLight = variant === 'light';

  return (
    <div className={cn('flex items-center gap-3', className)}>
      <div
        className={cn(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border',
          isLight
            ? 'border-white/15 bg-white/10'
            : 'border-border-subtle bg-primary-navy',
        )}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 28 20"
          fill="none"
          className="h-5 w-6"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M7 16C3.68629 16 1 13.3137 1 10C1 6.68629 3.68629 4 7 4C9.8 4 11.7 6.1 14 10C16.3 13.9 18.2 16 21 16C24.3137 16 27 13.3137 27 10C27 6.68629 24.3137 4 21 4C18.2 4 16.3 6.1 14 10C11.7 13.9 9.8 16 7 16Z"
            stroke="#12A6A0"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      {!compact && (
        <div className="min-w-0">
          <div
            className={cn(
              'truncate text-sm font-bold tracking-tight leading-tight',
              isLight ? 'text-white' : 'text-primary-navy',
            )}
          >
            TalentEdge Infinity
          </div>
          <div
            className={cn(
              'truncate text-[11px] font-medium tracking-wide uppercase',
              isLight ? 'text-light-aqua/85' : 'text-deep-teal',
            )}
          >
            ERP · Production
          </div>
        </div>
      )}
    </div>
  );
}
