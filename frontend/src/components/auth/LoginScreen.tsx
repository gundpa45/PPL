import { useState, type FormEvent } from 'react';
import { Lock, LogIn, ShieldCheck } from 'lucide-react';
import { BrandMark, Button, Card, Input } from '@/components/common';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';

const DEV_ACCOUNTS = [
  {
    label: 'Production Manager',
    email: 'r.deshmukh@talentedge-erp.local',
    name: 'Rohan Deshmukh',
  },
  {
    label: 'Production Supervisor',
    email: 'm.kulkarni@talentedge-erp.local',
    name: 'Meera Kulkarni',
  },
  {
    label: 'Operator',
    email: 'v.pawar@talentedge-erp.local',
    name: 'Vikram Pawar',
  },
  {
    label: 'Quality Inspector',
    email: 'a.joshi@talentedge-erp.local',
    name: 'Ananya Joshi',
  },
];

export function LoginScreen() {
  const { login } = useAuth();
  const { showToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      showToast({
        tone: 'success',
        title: 'Signed In to TalentEdge ERP',
        description: 'Authenticated session started.',
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Invalid email or password.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-app-bg px-4 py-10">
      <div className="w-full max-w-md space-y-5">
        <div className="flex flex-col items-center text-center">
          <div className="rounded-xl bg-primary-navy px-4 py-2.5 shadow-sm">
            <BrandMark variant="light" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-primary-navy">
            Production Module Sign-In
          </h1>
          <p className="mt-1 text-xs text-text-secondary">
            Authenticate with your PostgreSQL-backed ERP operator or supervisor account.
          </p>
        </div>

        <Card>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-[#FECACA] bg-[#FEE2E2]/50 px-3 py-2 text-xs font-medium text-[#991B1B]"
              >
                {error}
              </div>
            )}

            <Input
              label="ERP Email Address"
              type="email"
              placeholder="name@talentedge-erp.local"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="username"
            />

            <Input
              label="Password"
              type="password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />

            <Button
              type="submit"
              variant="primary"
              className="w-full"
              leftIcon={<LogIn className="h-4 w-4" />}
              disabled={submitting}
            >
              {submitting ? 'Signing In...' : 'Sign In'}
            </Button>
          </form>

          {import.meta.env.DEV && (
            <div className="mt-5 border-t border-border-subtle pt-4">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-primary-navy">
                <ShieldCheck className="h-3.5 w-3.5 text-deep-teal" />
                <span>Seeded Dev Accounts (Click to Fill Email)</span>
              </div>
              <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {DEV_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setError(null);
                    }}
                    className="rounded-lg border border-border-subtle bg-surface-muted/60 px-2.5 py-2 text-left text-xs transition-colors hover:border-brand-teal hover:bg-light-aqua-soft/50 cursor-pointer"
                  >
                    <p className="font-semibold text-primary-navy">{acc.label}</p>
                    <p className="truncate text-[11px] text-text-secondary">
                      {acc.name}
                    </p>
                  </button>
                ))}
              </div>
              <p className="mt-2 flex items-center gap-1 text-[11px] text-text-muted">
                <Lock className="h-3 w-3 shrink-0" />
                <span>Default seeded password is set via SEED_USER_PASSWORD.</span>
              </p>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
