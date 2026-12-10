import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/utils/cn';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  leftIcon?: ReactNode;
}

export function Input({
  label,
  hint,
  error,
  leftIcon,
  id,
  required,
  className,
  ...props
}: InputProps) {
  const generatedId = useId();
  const inputId = id || props.name || generatedId;
  const feedbackId = `${inputId}-feedback`;

  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-text-primary"
        >
          {label}
          {required && (
            <span className="ml-0.5 text-[#B91C1C]" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      <div className="relative flex items-center">
        {leftIcon && (
          <span className="pointer-events-none absolute left-3 text-text-muted">
            {leftIcon}
          </span>
        )}
        <input
          id={inputId}
          required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={error || hint ? feedbackId : undefined}
          className={cn(
            'te-input',
            leftIcon ? 'pl-9' : '',
            error
              ? 'border-[#B91C1C] focus:border-[#B91C1C] focus:shadow-[0_0_0_3px_rgba(185,28,28,0.12)]'
              : '',
            props.disabled ? 'bg-surface-muted text-text-secondary cursor-not-allowed' : '',
            className,
          )}
          {...props}
        />
      </div>
      {error && (
        <p id={feedbackId} role="alert" className="text-xs font-medium text-[#B91C1C]">
          {error}
        </p>
      )}
      {!error && hint && (
        <p id={feedbackId} className="text-xs text-text-secondary">
          {hint}
        </p>
      )}
    </div>
  );
}
