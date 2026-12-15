import { Activity, ArrowRight, CheckCircle2, MailCheck, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { extractErrorMessage } from '../api/client';
import { erpApi } from '../api/endpoints';

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';

  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>(
    token ? 'verifying' : 'error'
  );
  const [message, setMessage] = useState(
    token ? 'Verifying your email address...' : 'Missing verification token in URL.'
  );
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    erpApi
      .verifyEmail(token)
      .then((res) => {
        if (!active) return;
        setStatus('success');
        setVerifiedEmail(res.email);
        setMessage(res.message);
      })
      .catch((err) => {
        if (!active) return;
        setStatus('error');
        setMessage(extractErrorMessage(err));
      });
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div
      className="relative flex min-h-screen items-center justify-center bg-slate-950 bg-cover bg-center bg-no-repeat px-4 py-12"
      style={{ backgroundImage: "url('/login-bg.jpg')" }}
    >
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-slate-950/60 via-slate-950/35 to-indigo-950/55" />

      <div className="card relative z-10 w-full max-w-md rounded-3xl border border-white/20 bg-slate-900/35 text-slate-100 shadow-[0_20px_60px_rgba(2,6,23,0.75)] ring-1 ring-inset ring-white/10 backdrop-blur-2xl">
        <div className="card-body items-center gap-4 p-8 text-center">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-400/30 bg-sky-500/15 text-sky-300 backdrop-blur-md">
              <Activity className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold tracking-tight text-white">PulseERP</span>
          </div>

          {status === 'verifying' && (
            <>
              <span className="loading loading-spinner loading-lg text-primary my-3" />
              <h1 className="text-lg font-semibold text-white">Verifying Your Email</h1>
              <p className="text-xs text-slate-200/80">{message}</p>
            </>
          )}

          {status === 'success' && (
            <>
              <div className="my-2 flex h-14 w-14 items-center justify-center rounded-full border border-emerald-400/30 bg-emerald-500/15 text-emerald-300">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <h1 className="text-xl font-bold text-white">Email Verified!</h1>
              {verifiedEmail && (
                <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs text-sky-200">
                  <MailCheck className="h-3.5 w-3.5" />
                  {verifiedEmail}
                </div>
              )}
              <p className="text-xs leading-relaxed text-slate-200/85">{message}</p>
              <Link to="/login" className="btn btn-primary mt-2 w-full shadow-lg shadow-primary/25">
                Sign In to PulseERP
                <ArrowRight className="h-4 w-4" />
              </Link>
            </>
          )}

          {status === 'error' && (
            <>
              <div className="my-2 flex h-14 w-14 items-center justify-center rounded-full border border-rose-400/30 bg-rose-500/15 text-rose-300">
                <XCircle className="h-8 w-8" />
              </div>
              <h1 className="text-xl font-bold text-white">Verification Failed</h1>
              <p className="text-xs leading-relaxed text-rose-200/90">{message}</p>
              <Link
                to="/login"
                className="btn mt-2 w-full border border-white/25 bg-white/10 text-white hover:bg-white/20"
              >
                Back to Sign In
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
