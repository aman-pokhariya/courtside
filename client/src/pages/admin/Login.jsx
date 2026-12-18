import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { FiArrowLeft, FiEye, FiEyeOff, FiLoader, FiLock, FiSmartphone } from 'react-icons/fi';
import { Link, Navigate, useLocation } from 'react-router';
import { authApi } from '../../api/admin.js';
import { getErrorMessage } from '../../api/client.js';
import Logo from '../../components/Logo.jsx';
import { useMe } from '../../hooks/useAuth.js';
import { usePageTitle } from '../../hooks/usePageTitle.js';

function ErrorNote({ error }) {
  return (
    <p className="rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-200" role="alert">
      {getErrorMessage(error)}
    </p>
  );
}

// Step 2 (Part 18): the 6-digit code from your authenticator app, or a recovery code.
function CodeStep({ onSuccess, onBack }) {
  const [useRecovery, setUseRecovery] = useState(false);
  const [code, setCode] = useState('');
  const verify = useMutation({ mutationFn: authApi.verifyTwoFactor, onSuccess });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (code.trim()) verify.mutate(code.trim());
      }}
      noValidate
      className="glass space-y-5 p-6 sm:p-8"
    >
      <div className="text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-accent/15 text-accent">
          <FiSmartphone className="size-5" />
        </span>
        <h1 className="mt-4 font-display text-xl font-semibold text-ink-100">Two-factor login</h1>
        <p className="mt-1 text-sm text-ink-400">
          {useRecovery ? 'Type one of your recovery codes. Each one works once.' : 'Open your authenticator app and type the 6-digit code for this site.'}
        </p>
      </div>

      <div>
        <label htmlFor="login-code" className="label">
          {useRecovery ? 'Recovery code' : 'Code'}
        </label>
        <input
          id="login-code"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          inputMode={useRecovery ? 'text' : 'numeric'}
          autoComplete="one-time-code"
          placeholder={useRecovery ? 'xxxx-xxxx-xxxx' : '123456'}
          maxLength={useRecovery ? 20 : 6}
          // eslint-disable-next-line jsx-a11y/no-autofocus
          autoFocus
          className={`input text-center font-mono text-lg ${useRecovery ? 'tracking-widest' : 'tracking-[0.3em]'}`}
        />
      </div>

      {verify.isError && <ErrorNote error={verify.error} />}

      <button type="submit" className="btn btn-primary w-full" disabled={verify.isPending || !code.trim()}>
        {verify.isPending && <FiLoader className="animate-spin" />}
        {verify.isPending ? 'Checking…' : 'Verify and log in'}
      </button>

      <div className="flex justify-between text-sm">
        <button type="button" onClick={onBack} className="text-ink-400 hover:text-accent">
          Use a different account
        </button>
        <button
          type="button"
          onClick={() => {
            setUseRecovery((on) => !on);
            setCode('');
          }}
          className="text-accent hover:text-accent-soft"
        >
          {useRecovery ? 'Use the app code' : 'Lost your phone?'}
        </button>
      </div>
    </form>
  );
}

export default function Login() {
  usePageTitle('Log in | Dashboard');
  const location = useLocation();
  const queryClient = useQueryClient();
  const { data: admin } = useMe();
  const [showPassword, setShowPassword] = useState(false);
  const [needsCode, setNeedsCode] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ defaultValues: { email: '', password: '' } });

  // Remember who is logged in. The <Navigate> below then opens the dashboard.
  const finishLogin = (result) => {
    queryClient.setQueryData(['me'], result.admin);
    toast.success('Welcome back!');
    if (result.recoveryCodesLeft !== undefined && result.recoveryCodesLeft < 3) {
      toast(`Only ${result.recoveryCodesLeft} recovery codes left. Make new ones in Security.`, { icon: '⚠️' });
    }
  };

  const login = useMutation({
    mutationFn: authApi.login,
    onSuccess: (result) => (result.twoFactorRequired ? setNeedsCode(true) : finishLogin(result)),
  });

  // Already logged in? Go to the page you wanted, or the overview.
  if (admin) return <Navigate to={location.state?.from ?? '/admin'} replace />;

  return (
    <div className="grid min-h-screen place-items-center bg-[radial-gradient(ellipse_at_top,rgb(240_165_0/0.12),transparent_60%)] px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Logo name="Dashboard" />
        </div>

        {needsCode ? (
          <CodeStep onSuccess={finishLogin} onBack={() => setNeedsCode(false)} />
        ) : (
          <form onSubmit={handleSubmit((values) => login.mutate(values))} noValidate className="glass space-y-5 p-6 sm:p-8">
            <div className="text-center">
              <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-accent/15 text-accent">
                <FiLock className="size-5" />
              </span>
              <h1 className="mt-4 font-display text-xl font-semibold text-ink-100">Admin login</h1>
              <p className="mt-1 text-sm text-ink-400">Only the site owner has an account.</p>
            </div>

            <div>
              <label htmlFor="login-email" className="label">
                Email
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="username"
                className={`input ${errors.email ? 'input-error' : ''}`}
                {...register('email', { required: 'Enter your email' })}
              />
              {errors.email && <p className="field-error">{errors.email.message}</p>}
            </div>

            <div>
              <label htmlFor="login-password" className="label">
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  className={`input pr-11 ${errors.password ? 'input-error' : ''}`}
                  {...register('password', { required: 'Enter your password' })}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((shown) => !shown)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 grid w-11 place-items-center text-ink-400 hover:text-ink-100"
                >
                  {showPassword ? <FiEyeOff /> : <FiEye />}
                </button>
              </div>
              {errors.password && <p className="field-error">{errors.password.message}</p>}
            </div>

            {login.isError && <ErrorNote error={login.error} />}

            <button type="submit" className="btn btn-primary w-full" disabled={login.isPending}>
              {login.isPending ? <FiLoader className="animate-spin" /> : null}
              {login.isPending ? 'Logging in…' : 'Log in'}
            </button>
          </form>
        )}

        <Link to="/" className="mt-6 flex items-center justify-center gap-2 text-sm text-ink-400 hover:text-accent">
          <FiArrowLeft /> Back to the website
        </Link>
      </div>
    </div>
  );
}
