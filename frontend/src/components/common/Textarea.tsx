import { useId, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/utils/cn';

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export function Textarea({
  label,
  hint,
  error,
  id,
  required,
  className,
  rows = 3,
  ...props
}: TextareaProps) {
  const generatedId = useId();
  const textareaId = id || props.name || generatedId;
  const feedbackId = `${textareaId}-feedback`;

  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label
          htmlFor={textareaId}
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
      <textarea
        id={textareaId}
        rows={rows}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={error || hint ? feedbackId : undefined}
        className={cn(
          'te-input resize-y',
          error
            ? 'border-[#B91C1C] focus:border-[#B91C1C] focus:shadow-[0_0_0_3px_rgba(185,28,28,0.12)]'
            : '',
          props.disabled ? 'bg-surface-muted text-text-secondary cursor-not-allowed' : '',
          className,
        )}
        {...props}
      />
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
