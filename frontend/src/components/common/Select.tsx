import { useId, type SelectHTMLAttributes } from 'react';
import { cn } from '@/utils/cn';

interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
  error?: string;
  options: SelectOption[];
  placeholderOption?: string;
}

export function Select({
  label,
  hint,
  error,
  options,
  placeholderOption,
  id,
  required,
  className,
  ...props
}: SelectProps) {
  const generatedId = useId();
  const selectId = id || props.name || generatedId;
  const feedbackId = `${selectId}-feedback`;

  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label
          htmlFor={selectId}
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
      <select
        id={selectId}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={error || hint ? feedbackId : undefined}
        className={cn(
          'te-input bg-surface',
          error
            ? 'border-[#B91C1C] focus:border-[#B91C1C] focus:shadow-[0_0_0_3px_rgba(185,28,28,0.12)]'
            : '',
          props.disabled ? 'bg-surface-muted text-text-secondary cursor-not-allowed' : '',
          className,
        )}
        {...props}
      >
        {placeholderOption && <option value="">{placeholderOption}</option>}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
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
