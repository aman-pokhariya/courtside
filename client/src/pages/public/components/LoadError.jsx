import { FiAlertTriangle, FiRefreshCw } from 'react-icons/fi';
import { getErrorMessage } from '../../../api/client.js';

export default function LoadError({ error, onRetry, title = "Couldn't load the portfolio" }) {
  return (
    <div className="container-page grid min-h-[75vh] place-items-center pt-16">
      <div className="glass max-w-md p-8 text-center">
        <FiAlertTriangle className="mx-auto size-8 text-coral" />
        <h1 className="mt-4 font-display text-xl font-semibold text-ink-100">{title}</h1>
        <p className="mt-2 text-sm text-ink-300">{getErrorMessage(error)}</p>
        {onRetry && (
          <button type="button" className="btn btn-primary mt-6" onClick={() => onRetry()}>
            <FiRefreshCw /> Try again
          </button>
        )}
      </div>
    </div>
  );
}
