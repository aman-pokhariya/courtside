// Dashboard > Security (Part 18): turn two-factor login on or off.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { FiAlertTriangle, FiCheckCircle, FiCopy, FiDownload, FiLoader, FiShield } from 'react-icons/fi';
import { adminApi } from '../../api/admin.js';
import { getErrorMessage } from '../../api/client.js';
import { usePageTitle } from '../../hooks/usePageTitle.js';
import AdminPageHeader from './components/AdminPageHeader.jsx';
import { ErrorBox, ListSkeleton } from './components/AdminStates.jsx';

// Shown once, right after they're made. Only their hashes are kept on the server.
function RecoveryCodes({ codes, onDone }) {
  const text = `Portfolio dashboard recovery codes\nEach code works once.\n\n${codes.join('\n')}\n`;
  const download = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    link.download = 'portfolio-recovery-codes.txt';
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <section className="glass p-6 sm:p-8">
      <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-ink-100">
        <FiAlertTriangle className="text-accent" /> Save your recovery codes now
      </h2>
      <p className="mt-2 text-sm text-ink-300">
        If you lose your phone, each of these lets you log in once. They won&apos;t be shown again. Keep them somewhere safe, like a password manager.
      </p>
      <ul className="mt-5 grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-ink-850 p-4 font-mono text-sm text-ink-100 sm:grid-cols-4">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigator.clipboard?.writeText(text).then(() => toast.success('Copied'))}>
          <FiCopy /> Copy
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={download}>
          <FiDownload /> Download .txt
        </button>
        <button type="button" className="btn btn-primary btn-sm" onClick={onDone}>
          I&apos;ve saved them
        </button>
      </div>
    </section>
  );
}

function SetupFlow({ onEnabled }) {
  const [code, setCode] = useState('');
  const setup = useMutation({ mutationFn: adminApi.startTwoFactor });
  const enable = useMutation({ mutationFn: adminApi.enableTwoFactor, onSuccess: onEnabled });

  if (!setup.data) {
    return (
      <div className="mt-6">
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink-300">
          <li>Install an authenticator app, like Google Authenticator, Microsoft Authenticator or 2FAS.</li>
          <li>Scan the QR code you get next.</li>
          <li>Type the 6-digit code the app shows, to prove it works.</li>
        </ol>
        {setup.isError && <p className="field-error">{getErrorMessage(setup.error)}</p>}
        <button type="button" className="btn btn-primary mt-6" onClick={() => setup.mutate()} disabled={setup.isPending}>
          {setup.isPending ? <FiLoader className="animate-spin" /> : <FiShield />} Set up two-factor login
        </button>
      </div>
    );
  }

  return (
    <div className="mt-6 grid gap-6 sm:grid-cols-[auto_1fr]">
      <img src={setup.data.qrCode} alt="QR code to scan with your authenticator app" width="200" height="200" className="rounded-xl bg-white p-2" />
      <div>
        <p className="text-sm text-ink-300">Scan this with your app. Can&apos;t scan? Type this key into the app instead:</p>
        <p className="mt-2 rounded-lg border border-white/10 bg-ink-850 px-3 py-2 font-mono text-sm break-all text-ink-100">{setup.data.secret}</p>
        <form
          className="mt-5"
          onSubmit={(event) => {
            event.preventDefault();
            enable.mutate(code.trim());
          }}
        >
          <label htmlFor="enable-code" className="label">
            The 6-digit code from the app
          </label>
          <div className="flex gap-2">
            <input
              id="enable-code"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="123456"
              className="input max-w-40 text-center font-mono tracking-[0.3em]"
            />
            <button type="submit" className="btn btn-primary" disabled={enable.isPending || code.trim().length !== 6}>
              {enable.isPending && <FiLoader className="animate-spin" />} Turn on
            </button>
          </div>
          {enable.isError && <p className="field-error">{getErrorMessage(enable.error)}</p>}
        </form>
      </div>
    </div>
  );
}

// A small form that asks for your password before a risky change.
function PasswordAction({ label, buttonClass, mutationFn, onSuccess }) {
  const [password, setPassword] = useState('');
  const action = useMutation({ mutationFn, onSuccess });
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        action.mutate(password, { onSettled: () => setPassword('') });
      }}
    >
      <div className="min-w-56 flex-1">
        <label className="label" htmlFor={`password-${label}`}>
          Your password, to confirm
        </label>
        <input id={`password-${label}`} type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="input" />
      </div>
      <button type="submit" className={`btn ${buttonClass}`} disabled={action.isPending || !password}>
        {action.isPending && <FiLoader className="animate-spin" />} {label}
      </button>
      {action.isError && <p className="field-error w-full">{getErrorMessage(action.error)}</p>}
    </form>
  );
}

export default function SecurityPage() {
  usePageTitle('Security | Dashboard');
  const queryClient = useQueryClient();
  const security = useQuery({ queryKey: ['admin', 'security'], queryFn: adminApi.security });
  const [freshCodes, setFreshCodes] = useState(null);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['admin', 'security'] });
    queryClient.invalidateQueries({ queryKey: ['admin', 'stats'] });
  };

  return (
    <div className="max-w-3xl">
      <AdminPageHeader title="Security" description="Two-factor login asks for a code from your phone after your password, so a stolen password alone can't get in." />

      {security.isPending && <ListSkeleton rows={2} />}
      {security.isError && <ErrorBox error={security.error} onRetry={security.refetch} />}

      {freshCodes && (
        <RecoveryCodes
          codes={freshCodes}
          onDone={() => {
            setFreshCodes(null);
            refresh();
          }}
        />
      )}

      {security.isSuccess && !freshCodes && (
        <section className="glass p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold text-ink-100">Two-factor login</h2>
            {security.data.twoFactorEnabled ? (
              <span className="chip border-sea/40 bg-sea/10 text-sea">
                <FiCheckCircle /> On
              </span>
            ) : (
              <span className="chip">Off</span>
            )}
          </div>

          {security.data.twoFactorEnabled ? (
            <div className="mt-6 space-y-8">
              <p className="text-sm text-ink-300">
                Logging in now needs your password and a code from your app. You have <strong className="text-ink-100">{security.data.recoveryCodesLeft}</strong> unused recovery codes.
              </p>
              <div>
                <h3 className="mb-3 text-sm font-semibold text-ink-100">Get new recovery codes</h3>
                <PasswordAction label="Make new codes" buttonClass="btn-ghost" mutationFn={adminApi.newRecoveryCodes} onSuccess={(data) => setFreshCodes(data.recoveryCodes)} />
              </div>
              <div className="border-t border-white/10 pt-6">
                <h3 className="mb-3 text-sm font-semibold text-ink-100">Turn off two-factor login</h3>
                <PasswordAction
                  label="Turn off"
                  buttonClass="btn-danger"
                  mutationFn={adminApi.disableTwoFactor}
                  onSuccess={() => {
                    toast.success('Two-factor login is off');
                    refresh();
                  }}
                />
              </div>
            </div>
          ) : (
            <SetupFlow
              onEnabled={(data) => {
                toast.success('Two-factor login is on');
                setFreshCodes(data.recoveryCodes);
              }}
            />
          )}
        </section>
      )}
    </div>
  );
}
