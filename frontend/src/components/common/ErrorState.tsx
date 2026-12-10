import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from './Button';
import { Card } from './Card';

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = 'Unable to Load Data',
  message,
  onRetry,
}: ErrorStateProps) {
  return (
    <Card>
      <div className="flex flex-col items-center justify-center py-8 text-center">
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--te-status-danger-bg)] text-[var(--te-status-danger-text)]">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <h3 className="text-sm font-semibold text-primary-navy">{title}</h3>
        <p className="mt-1 max-w-md text-xs text-text-secondary">{message}</p>
        {onRetry && (
          <div className="mt-4">
            <Button
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={onRetry}
            >
              Retry
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
