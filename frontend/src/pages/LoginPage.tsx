import { zodResolver } from '@hookform/resolvers/zod';
import axios from 'axios';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Lock,
  Mail,
  MailCheck,
  RefreshCw,
  Shield,
  Sparkles,
  TrendingUp,
  User as UserIcon,
} from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { extractErrorMessage } from '../api/client';
import { erpApi } from '../api/endpoints';
import { useAuthStore } from '../store/authStore';
import { useToastStore } from '../store/toastStore';

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(100),
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  role: z.enum(['VIEWER', 'MANAGER', 'ADMIN']),
});

type LoginValues = z.infer<typeof loginSchema>;
type RegisterValues = z.infer<typeof registerSchema>;

export function LoginPage({ initialMode = 'login' }: { initialMode?: 'login' | 'register' }) {
  const login = useAuthStore((s) => s.login);
  const registerUser = useAuthStore((s) => s.register);
  const showNotification = useToastStore((s) => s.showNotification);
  const clearNotification = useToastStore((s) => s.clearNotification);
  const navigate = useNavigate();

  const [isRegister, setIsRegister] = useState(initialMode === 'register');
  const [slideCycle, setSlideCycle] = useState(0);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [needsVerifyEmail, setNeedsVerifyEmail] = useState<string | null>(null);
  const [registerError, setRegisterError] = useState<string | null>(null);
  const [registeredNotice, setRegisteredNotice] = useState<{
    email: string;
    message: string;
    emailSent: boolean;
  } | null>(null);
  const [resending, setResending] = useState(false);
  const [resendStatus, setResendStatus] = useState<string | null>(null);

  const loginForm = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: 'admin@erp.local',
      password: 'Admin@123',
    },
  });

  const registerForm = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
      role: 'VIEWER',
    },
  });

  async function onLoginSubmit(values: LoginValues) {
    setLoginError(null);
    setNeedsVerifyEmail(null);
    setResendStatus(null);
    try {
      await login(values.email, values.password);
      showNotification({
        variant: 'success',
        title: 'Login successfully!',
        message: 'Welcome back to PulseERP workspace.',
        durationMs: 4000,
      });
      navigate('/');
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.data?.error?.code === 'EMAIL_NOT_VERIFIED') {
        setNeedsVerifyEmail(values.email);
      }
      setLoginError(extractErrorMessage(err));
    }
  }

  async function onRegisterSubmit(values: RegisterValues) {
    setRegisterError(null);
    setResendStatus(null);
    try {
      const res = await registerUser(values.name, values.email, values.password, values.role);
      setRegisteredNotice({ email: res.email, message: res.message, emailSent: res.emailSent });
      registerForm.reset({ name: '', email: '', password: '', role: 'VIEWER' });
      showNotification({
        variant: 'success',
        title: 'Creating account successfully!',
        message: res.verificationRequired
          ? 'Verify your Gmail link, then you can log in now.'
          : 'You can log in now.',
        actionLabel: 'Log In Now',
        durationMs: 6500,
        onAction: () => {
          loginForm.setValue('email', res.email);
          loginForm.setValue('password', '');
          clearNotification();
          setRegisteredNotice(null);
          setIsRegister(false);
          setSlideCycle((prev) => prev + 1);
        },
      });
    } catch (err) {
      setRegisterError(extractErrorMessage(err));
    }
  }

  async function handleResend(email: string) {
    setResending(true);
    setResendStatus(null);
    try {
      const res = await erpApi.resendVerification(email);
      setResendStatus(res.message);
    } catch (err) {
      setResendStatus(extractErrorMessage(err));
    } finally {
      setResending(false);
    }
  }

  const isLoggingIn = loginForm.formState.isSubmitting;
  const isRegistering = registerForm.formState.isSubmitting;
  const isAuthBusy = isLoggingIn || isRegistering;

  function slideTo(nextIsRegister: boolean) {
    if (isAuthBusy) return;
    setIsRegister(nextIsRegister);
    setSlideCycle((prev) => prev + 1);
    setLoginError(null);
    setNeedsVerifyEmail(null);
    setRegisterError(null);
    setResendStatus(null);
  }

  function fillDemo(demoEmail: string, demoPass: string) {
    if (isAuthBusy) return;
    if (isRegister) {
      slideTo(false);
    }
    loginForm.setValue('email', demoEmail, { shouldValidate: true });
    loginForm.setValue('password', demoPass, { shouldValidate: true });
  }

  const labelHighlightClass =
    'fieldset-legend text-xs font-semibold tracking-wide text-white drop-shadow-[0_1px_6px_rgba(56,189,248,0.4)]';

  const inputGlassClass = `input relative flex w-full items-center gap-2.5 rounded-2xl border border-white/25 bg-white/[0.08] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.24),inset_0_2px_6px_rgba(2,6,23,0.2)] backdrop-blur-md transition-all duration-300 focus-within:border-sky-300/85 focus-within:bg-white/[0.13] focus-within:shadow-[0_0_20px_rgba(56,189,248,0.28),inset_0_1px_0_rgba(255,255,255,0.4)] ${
    isAuthBusy ? 'cursor-not-allowed opacity-60' : ''
  }`;

  const liquidButtonClass =
    'liquid-shine-btn btn mt-1 w-full rounded-2xl border border-white/40 bg-gradient-to-r from-sky-400/90 via-indigo-500/90 to-cyan-400/90 font-semibold text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.7),0_10px_30px_rgba(56,189,248,0.35)] backdrop-blur-xl transition-all duration-300 hover:scale-[1.015] hover:border-white/70 hover:shadow-[inset_0_1px_1px_rgba(255,255,255,0.85),0_14px_38px_rgba(56,189,248,0.5)] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-75 disabled:hover:scale-100';

  const signInFormBlock = (
    <div className="flex h-full flex-col justify-center">
      <div className="mb-5 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/40 bg-gradient-to-br from-sky-400/35 to-indigo-500/30 text-sky-100 shadow-[inset_0_1px_1px_rgba(255,255,255,0.6),0_8px_20px_rgba(56,189,248,0.28)] backdrop-blur-xl">
          <Activity className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-xl font-bold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(255,255,255,0.25)]">
            Welcome Back
          </h2>
          <p className="text-xs font-medium text-white/90">Sign in to PulseERP workspace</p>
        </div>
      </div>

      {loginError && (
        <div
          role="alert"
          className="alert alert-error alert-soft mb-4 flex flex-col items-start gap-2 border border-error/40 bg-error/15 py-2.5 text-xs backdrop-blur-md"
        >
          <span>{loginError}</span>
          {needsVerifyEmail && (
            <button
              type="button"
              disabled={resending}
              onClick={() => handleResend(needsVerifyEmail)}
              className="btn btn-xs border border-white/25 bg-white/10 text-white hover:bg-white/20"
            >
              <RefreshCw className={`h-3 w-3 ${resending ? 'animate-spin' : ''}`} />
              {resending ? 'Sending...' : 'Resend Verification Email'}
            </button>
          )}
        </div>
      )}

      {resendStatus && !isRegister && (
        <div
          role="status"
          className="alert alert-info alert-soft mb-3 border border-info/40 bg-info/15 py-2 text-xs backdrop-blur-md"
        >
          <span>{resendStatus}</span>
        </div>
      )}

      <form onSubmit={loginForm.handleSubmit(onLoginSubmit)} className="space-y-3.5">
        <fieldset disabled={isAuthBusy} className="fieldset">
          <legend className={labelHighlightClass}>Email</legend>
          <label className={inputGlassClass}>
            <span
              key={`login-email-${slideCycle}`}
              aria-hidden="true"
              className="liquid-field-ring"
              style={{ animationDelay: '0.4s' }}
            />
            <Mail className="h-4 w-4 text-sky-200" />
            <input
              type="email"
              disabled={isAuthBusy}
              className="grow bg-transparent text-sm font-medium text-white placeholder:text-white/60 focus:outline-none disabled:cursor-not-allowed"
              {...loginForm.register('email')}
            />
          </label>
          {loginForm.formState.errors.email && (
            <p className="text-xs font-medium text-rose-300">{loginForm.formState.errors.email.message}</p>
          )}
        </fieldset>

        <fieldset disabled={isAuthBusy} className="fieldset">
          <legend className={labelHighlightClass}>Password</legend>
          <label className={inputGlassClass}>
            <span
              key={`login-pass-${slideCycle}`}
              aria-hidden="true"
              className="liquid-field-ring"
              style={{ animationDelay: '0.52s' }}
            />
            <Lock className="h-4 w-4 text-sky-200" />
            <input
              type="password"
              disabled={isAuthBusy}
              className="grow bg-transparent text-sm font-medium text-white placeholder:text-white/60 focus:outline-none disabled:cursor-not-allowed"
              {...loginForm.register('password')}
            />
          </label>
          {loginForm.formState.errors.password && (
            <p className="text-xs font-medium text-rose-300">{loginForm.formState.errors.password.message}</p>
          )}
        </fieldset>

        <button
          type="submit"
          disabled={isAuthBusy}
          className={liquidButtonClass}
        >
          {isLoggingIn && <span className="loading loading-spinner loading-xs" />}
          {isLoggingIn ? 'Loading.....' : 'Sign In to ERP'}
        </button>
      </form>

      <div className="divider my-4 text-[11px] font-semibold uppercase tracking-wider text-white/85 before:bg-white/25 after:bg-white/25">
        Quick Demo Credentials
      </div>

      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          disabled={isAuthBusy}
          onClick={() => fillDemo('admin@erp.local', 'Admin@123')}
          className="liquid-shine-btn btn btn-xs rounded-xl border border-white/30 bg-white/[0.1] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] backdrop-blur-xl transition hover:border-sky-300/80 hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-50"
        >
          ADMIN
        </button>
        <button
          type="button"
          disabled={isAuthBusy}
          onClick={() => fillDemo('manager@erp.local', 'Manager@123')}
          className="liquid-shine-btn btn btn-xs rounded-xl border border-white/30 bg-white/[0.1] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] backdrop-blur-xl transition hover:border-sky-300/80 hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-50"
        >
          MANAGER
        </button>
        <button
          type="button"
          disabled={isAuthBusy}
          onClick={() => fillDemo('viewer@erp.local', 'Viewer@123')}
          className="liquid-shine-btn btn btn-xs rounded-xl border border-white/30 bg-white/[0.1] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] backdrop-blur-xl transition hover:border-sky-300/80 hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-50"
        >
          VIEWER
        </button>
      </div>
    </div>
  );

  const registerFormBlock = (
    <div className="flex h-full flex-col justify-center">
      <div className="mb-5 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/40 bg-gradient-to-br from-indigo-400/35 to-cyan-400/30 text-indigo-100 shadow-[inset_0_1px_1px_rgba(255,255,255,0.6),0_8px_20px_rgba(99,102,241,0.28)] backdrop-blur-xl">
          <Sparkles className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-xl font-bold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(255,255,255,0.25)]">
            Create Account
          </h2>
          <p className="text-xs font-medium text-white/90">Choose your role &amp; register in PulseERP</p>
        </div>
      </div>

      {registerError && (
        <div
          role="alert"
          className="alert alert-error alert-soft mb-4 border border-error/40 bg-error/15 py-2 text-xs backdrop-blur-md"
        >
          <span>{registerError}</span>
        </div>
      )}

      {registeredNotice ? (
        <div
          className={`space-y-4 rounded-2xl border p-5 text-center backdrop-blur-md ${registeredNotice.emailSent
            ? 'border-emerald-400/30 bg-emerald-500/10'
            : 'border-amber-400/35 bg-amber-500/10'
            }`}
        >
          <div
            className={`mx-auto flex h-12 w-12 items-center justify-center rounded-full border ${registeredNotice.emailSent
              ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-300'
              : 'border-amber-400/40 bg-amber-500/20 text-amber-300'
              }`}
          >
            {registeredNotice.emailSent ? (
              <MailCheck className="h-6 w-6" />
            ) : (
              <AlertTriangle className="h-6 w-6" />
            )}
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-white">
              {registeredNotice.emailSent
                ? 'Check Your Gmail Inbox'
                : 'Account Created — Email Not Delivered'}
            </h3>
            <p className="text-xs leading-relaxed text-slate-200/85">
              {registeredNotice.message}
            </p>
          </div>
          {resendStatus && (
            <p className="text-[11px] text-sky-300">{resendStatus}</p>
          )}
          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                loginForm.setValue('email', registeredNotice.email);
                loginForm.setValue('password', '');
                setRegisteredNotice(null);
                slideTo(false);
              }}
              className="btn btn-primary btn-sm w-full"
            >
              Go to Sign In
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={resending}
              onClick={() => handleResend(registeredNotice.email)}
              className="btn btn-xs border border-white/20 bg-white/10 text-slate-100 hover:bg-white/20"
            >
              <RefreshCw className={`h-3 w-3 ${resending ? 'animate-spin' : ''}`} />
              {resending ? 'Resending...' : 'Resend Verification Email'}
            </button>
            <button
              type="button"
              onClick={() => {
                setRegisteredNotice(null);
                setResendStatus(null);
              }}
              className="btn btn-ghost btn-xs text-slate-300/75"
            >
              Register Another Account
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={registerForm.handleSubmit(onRegisterSubmit)} className="space-y-3">
          <fieldset disabled={isAuthBusy} className="fieldset">
            <legend className={labelHighlightClass}>Full Name</legend>
            <label className={inputGlassClass}>
              <span
                key={`reg-name-${slideCycle}`}
                aria-hidden="true"
                className="liquid-field-ring"
                style={{ animationDelay: '0.4s' }}
              />
              <UserIcon className="h-4 w-4 text-sky-200" />
              <input
                type="text"
                disabled={isAuthBusy}
                placeholder="Suman Bera"
                className="grow bg-transparent text-sm font-medium text-white placeholder:text-white/60 focus:outline-none disabled:cursor-not-allowed"
                {...registerForm.register('name')}
              />
            </label>
            {registerForm.formState.errors.name && (
              <p className="text-xs font-medium text-rose-300">{registerForm.formState.errors.name.message}</p>
            )}
          </fieldset>

          <fieldset disabled={isAuthBusy} className="fieldset">
            <legend className={labelHighlightClass}>Email</legend>
            <label className={inputGlassClass}>
              <span
                key={`reg-email-${slideCycle}`}
                aria-hidden="true"
                className="liquid-field-ring"
                style={{ animationDelay: '0.5s' }}
              />
              <Mail className="h-4 w-4 text-sky-200" />
              <input
                type="email"
                disabled={isAuthBusy}
                placeholder="analyst@gmail.com"
                className="grow bg-transparent text-sm font-medium text-white placeholder:text-white/60 focus:outline-none disabled:cursor-not-allowed"
                {...registerForm.register('email')}
              />
            </label>
            {registerForm.formState.errors.email && (
              <p className="text-xs font-medium text-rose-300">{registerForm.formState.errors.email.message}</p>
            )}
          </fieldset>

          <div className="grid gap-3 sm:grid-cols-2">
            <fieldset disabled={isAuthBusy} className="fieldset">
              <legend className={labelHighlightClass}>Password</legend>
              <label className={inputGlassClass}>
                <span
                  key={`reg-pass-${slideCycle}`}
                  aria-hidden="true"
                  className="liquid-field-ring"
                  style={{ animationDelay: '0.6s' }}
                />
                <Lock className="h-4 w-4 text-sky-200" />
                <input
                  type="password"
                  disabled={isAuthBusy}
                  placeholder="Min. 6 chars"
                  className="grow bg-transparent text-sm font-medium text-white placeholder:text-white/60 focus:outline-none disabled:cursor-not-allowed"
                  {...registerForm.register('password')}
                />
              </label>
              {registerForm.formState.errors.password && (
                <p className="text-xs font-medium text-rose-300">
                  {registerForm.formState.errors.password.message}
                </p>
              )}
            </fieldset>

            <fieldset disabled={isAuthBusy} className="fieldset">
              <legend className={labelHighlightClass}>Role</legend>
              <label className={inputGlassClass}>
                <span
                  key={`reg-role-${slideCycle}`}
                  aria-hidden="true"
                  className="liquid-field-ring"
                  style={{ animationDelay: '0.7s' }}
                />
                <Shield className="h-4 w-4 shrink-0 text-sky-200" />
                <select
                  disabled={isAuthBusy}
                  className="w-full grow bg-transparent text-sm font-medium text-white focus:outline-none disabled:cursor-not-allowed [&>option]:bg-slate-900 [&>option]:text-white"
                  {...registerForm.register('role')}
                >
                  <option value="VIEWER">VIEWER (Read-Only)</option>
                  <option value="MANAGER">MANAGER (Operations)</option>
                  <option value="ADMIN">ADMIN (Full Access)</option>
                </select>
              </label>
            </fieldset>
          </div>

          <button
            type="submit"
            disabled={isAuthBusy}
            className={liquidButtonClass}
          >
            {isRegistering && (
              <span className="loading loading-spinner loading-xs" />
            )}
            {isRegistering ? 'Loading.....' : 'Create Account'}
          </button>
        </form>
      )}
    </div>
  );

  return (
    <div
      className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 bg-cover bg-center bg-no-repeat px-4 py-10"
      style={{ backgroundImage: "url('/login-bg.jpg')" }}
    >
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-slate-950/50 via-slate-900/28 to-indigo-950/48" />

      {/* Subtle Morphing Liquid Orbs & Soft Glass Droplets */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="animate-liquid-float absolute -top-24 -left-16 h-80 w-80 bg-gradient-to-br from-sky-400/30 via-cyan-300/20 to-transparent blur-3xl" />
        <div className="animate-liquid-float-reverse absolute -right-20 -bottom-24 h-88 w-88 bg-gradient-to-tl from-indigo-500/30 via-fuchsia-400/15 to-transparent blur-3xl" />

        {/* Subtle Liquid Glass Droplets */}
        <div className="animate-liquid-float liquid-droplet absolute top-14 left-[9%] hidden h-24 w-24 border border-white/25 md:block" />
        <div className="animate-liquid-float-reverse liquid-droplet absolute right-[10%] bottom-16 hidden h-28 w-28 border border-white/25 md:block" />
      </div>

      {/* Liquid Glass Sliding Auth Container */}
      <div className="liquid-glass-shell relative z-10 w-full max-w-4xl overflow-hidden rounded-3xl border border-white/25 text-white ring-1 ring-inset ring-white/15">
        {/* Top specular rim */}
        <div className="pointer-events-none absolute inset-x-12 top-0 h-px bg-gradient-to-r from-transparent via-white/55 to-transparent" />

        {/* Mobile Mode Switcher + Horizontal Slide */}
        <div className="relative z-10 p-6 md:hidden">
          <div
            role="tablist"
            className="tabs tabs-box mb-6 grid grid-cols-2 rounded-2xl border border-white/25 bg-white/[0.08] p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.25)] backdrop-blur-xl"
          >
            <button
              type="button"
              role="tab"
              disabled={isAuthBusy}
              onClick={() => slideTo(false)}
              className={`liquid-shine-btn tab rounded-xl text-xs font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-60 ${
                !isRegister
                  ? 'tab-active bg-gradient-to-r from-sky-400/85 to-indigo-500/85 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]'
                  : 'text-white/85'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              disabled={isAuthBusy}
              onClick={() => slideTo(true)}
              className={`liquid-shine-btn tab rounded-xl text-xs font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-60 ${
                isRegister
                  ? 'tab-active bg-gradient-to-r from-sky-400/85 to-indigo-500/85 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]'
                  : 'text-white/85'
              }`}
            >
              Register
            </button>
          </div>

          <div className="overflow-hidden">
            <div
              className={`flex w-[200%] transition-transform duration-500 ease-in-out ${
                isRegister ? '-translate-x-1/2' : 'translate-x-0'
              }`}
            >
              <div className="w-1/2 pr-2">{signInFormBlock}</div>
              <div className="w-1/2 pl-2">{registerFormBlock}</div>
            </div>
          </div>
        </div>

        {/* Desktop Dual-Panel Sliding Liquid Glass Layout */}
        <div className="relative z-10 hidden min-h-[550px] md:grid md:grid-cols-2">
          {/* Left Panel: Sign In Form */}
          <div
            className={`p-10 transition-all duration-500 ease-in-out ${
              isRegister
                ? 'pointer-events-none translate-x-6 opacity-0'
                : 'translate-x-0 opacity-100'
            }`}
          >
            {signInFormBlock}
          </div>

          {/* Right Panel: Register Form */}
          <div
            className={`p-10 transition-all duration-500 ease-in-out ${
              isRegister
                ? 'translate-x-0 opacity-100'
                : 'pointer-events-none -translate-x-6 opacity-0'
            }`}
          >
            {registerFormBlock}
          </div>

          {/* Sliding Frosted Liquid Glass Curtain */}
          <div
            className={`liquid-glass-curtain absolute inset-y-0 left-0 z-20 flex w-1/2 flex-col justify-between overflow-hidden border-white/25 p-10 text-white transition-transform duration-700 ease-in-out ${
              isRegister
                ? 'translate-x-0 border-r'
                : 'translate-x-full border-l'
            }`}
          >
            {/* Internal liquid droplet reflections on curtain */}
            <div className="animate-liquid-float pointer-events-none absolute -top-14 -right-12 h-44 w-44 rounded-full bg-sky-300/20 blur-2xl" />
            <div className="animate-liquid-float-reverse pointer-events-none absolute -bottom-16 -left-10 h-48 w-48 rounded-full bg-indigo-400/20 blur-2xl" />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-white/[0.04] to-white/10" />

            <div className="relative z-10 flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/40 bg-white/15 shadow-[inset_0_1px_1px_rgba(255,255,255,0.6)] backdrop-blur-xl">
                <TrendingUp className="h-5 w-5 text-sky-100" />
              </div>
              <span className="text-sm font-bold tracking-wide uppercase text-white drop-shadow-[0_1px_8px_rgba(255,255,255,0.3)]">
                PulseERP Intelligence
              </span>
            </div>

            <div className="relative z-10 my-auto min-h-[200px]">
              {/* Overlay Content when Sign In is active (curtain on right) */}
              <div
                className={`absolute inset-0 flex flex-col justify-center transition-all duration-500 ${
                  isRegister
                    ? 'pointer-events-none translate-x-8 opacity-0'
                    : 'translate-x-0 opacity-100'
                }`}
              >
                <h3 className="text-2xl font-bold leading-tight text-white drop-shadow-[0_2px_12px_rgba(255,255,255,0.28)]">
                  New to the Market Forecasting ERP?
                </h3>
                <p className="mt-3 text-sm font-medium leading-relaxed text-white/95">
                  Create an account and select your ERP role (Viewer, Manager, or Admin) to monitor stock availability, compare vendor quotes, and run ML price forecasts.
                </p>
                <div className="mt-6">
                  <button
                    type="button"
                    disabled={isAuthBusy}
                    onClick={() => slideTo(true)}
                    className="liquid-shine-btn btn rounded-2xl border border-white/45 bg-white/20 font-semibold text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.6),0_8px_24px_rgba(15,23,42,0.35)] backdrop-blur-xl transition-all hover:scale-[1.02] hover:border-white/75 hover:bg-white/25 hover:shadow-[0_0_24px_rgba(125,211,252,0.45)] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:scale-100"
                  >
                    Create Account
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Overlay Content when Register is active (curtain on left) */}
              <div
                className={`absolute inset-0 flex flex-col justify-center transition-all duration-500 ${
                  isRegister
                    ? 'translate-x-0 opacity-100'
                    : 'pointer-events-none -translate-x-8 opacity-0'
                }`}
              >
                <h3 className="text-2xl font-bold leading-tight text-white drop-shadow-[0_2px_12px_rgba(255,255,255,0.28)]">
                  Already Have an ERP Account?
                </h3>
                <p className="mt-3 text-sm font-medium leading-relaxed text-white/95">
                  Sign back in to manage stock movements, log supplier price feeds, train ML models, and export procurement reports.
                </p>
                <div className="mt-6">
                  <button
                    type="button"
                    disabled={isAuthBusy}
                    onClick={() => slideTo(false)}
                    className="liquid-shine-btn btn rounded-2xl border border-white/45 bg-white/20 font-semibold text-white shadow-[inset_0_1px_1px_rgba(255,255,255,0.6),0_8px_24px_rgba(15,23,42,0.35)] backdrop-blur-xl transition-all hover:scale-[1.02] hover:border-white/75 hover:bg-white/25 hover:shadow-[0_0_24px_rgba(125,211,252,0.45)] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:scale-100"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Sign In Instead
                  </button>
                </div>
              </div>
            </div>

            <p className="relative z-10 text-[11px] font-medium text-white/85">
              MongoDB Atlas · Express.js · FastAPI ML · React
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
