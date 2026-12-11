import { Info } from 'lucide-react';
import { isApiConfigured } from '@/services/apiClient';
import { Badge } from './Badge';

interface MockModeNoticeProps {
  contextNote?: string;
}

export function MockModeNotice({ contextNote }: MockModeNoticeProps) {
  if (isApiConfigured()) {
    return null;
  }

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-light-aqua bg-light-aqua-soft px-4 py-2.5 text-xs text-deep-teal sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-2.5 sm:items-center">
        <Info className="mt-0.5 h-4 w-4 shrink-0 sm:mt-0" />
        <p>
          <strong className="font-semibold text-primary-navy">
            Development Mock Service Active:
          </strong>{' '}
          {contextNote ||
            'Actions update local session state for workflow verification and are not committed to PostgreSQL until the backend API URL is configured.'}
        </p>
      </div>
      <Badge tone="navy" className="self-start sm:self-auto">
        Session Demo Mode
      </Badge>
    </div>
  );
}
