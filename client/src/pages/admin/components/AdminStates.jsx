// Small "state" boxes the dashboard pages share: loading, error, empty and not found.
import { FiAlertTriangle, FiInbox, FiRefreshCw } from 'react-icons/fi';
import { Link } from 'react-router';
import { getErrorMessage } from '../../../api/client.js';

export function ListSkeleton({ rows = 4 }) {
  return (
    <div className="glass divide-y divide-white/10" aria-label="Loading">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-4 p-4">
          <div className="h-10 flex-1 animate-pulse rounded-lg bg-white/5" />
          <div className="h-8 w-28 animate-pulse rounded-lg bg-white/5" />
        </div>
      ))}
    </div>
  );
}

export function ErrorBox({ error, onRetry }) {
  return (
    <div className="glass flex flex-col items-center gap-3 p-8 text-center" role="alert">
      <FiAlertTriangle className="size-7 text-coral" />
      <p className="text-sm text-ink-200">{getErrorMessage(error)}</p>
      {onRetry && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onRetry()}>
          <FiRefreshCw /> Try again
        </button>
      )}
    </div>
  );
}

export function EmptyBox({ title, action }) {
  return (
    <div className="glass flex flex-col items-center gap-3 p-10 text-center">
      <FiInbox className="size-8 text-ink-400" />
      <p className="text-ink-200">{title}</p>
      {action}
    </div>
  );
}

export function AdminNotFound() {
  return (
    <EmptyBox
      title="This dashboard page doesn't exist."
      action={
        <Link to="/admin" className="btn btn-ghost btn-sm">
          Back to the overview
        </Link>
      }
    />
  );
}
