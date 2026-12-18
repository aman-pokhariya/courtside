import { createElement } from 'react';
import { getTechIcon } from '../lib/techIcons.js';

// <TechIcon name="React" /> shows the React logo. Unknown names show a code icon.
export default function TechIcon({ name, className = '' }) {
  return createElement(getTechIcon(name), { 'aria-hidden': true, className });
}
