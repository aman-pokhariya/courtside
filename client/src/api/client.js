// One Axios instance for every request. "/api" works in both places:
// in development Vite forwards it to Express, and on Vercel a rewrite forwards it to Render.
import axios from 'axios';

export const api = axios.create({
  baseURL: '/api',
  timeout: 70_000, // a sleeping free Render server can take about a minute to wake up
  headers: { Accept: 'application/json' },
});

// Turns any failed request into one friendly sentence to show the user.
export function getErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  const message = error?.response?.data?.message;
  if (typeof message === 'string' && message) return message;
  if (error?.code === 'ECONNABORTED') return 'The server took too long to answer. Please try again.';
  if (error?.response?.status >= 500) return 'The server is not available right now. Please try again in a moment.';
  if (error?.message === 'Network Error') return 'Could not reach the server. Check your internet connection.';
  return fallback;
}

// The list of { field, message } that the API sends back with a 400 error.
export function getFieldErrors(error) {
  const errors = error?.response?.data?.errors;
  return Array.isArray(errors) ? errors : [];
}
