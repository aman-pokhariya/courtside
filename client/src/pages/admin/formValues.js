// Forms and the API store some values differently. For example, the tech stack
// is the text "React, Node.js" in the form but the array ["React", "Node.js"]
// in the API. These helpers convert in both directions.
import { getFieldErrors } from '../../api/client.js';
import { getIn, setIn } from '../../lib/objectPath.js';

function defaultValue(field) {
  if ('default' in field) return field.default;
  if (field.type === 'checkbox') return false;
  if (field.type === 'image' || field.type === 'file') return null;
  if (field.type === 'select') {
    const first = field.options[0];
    return typeof first === 'object' ? first.value : first;
  }
  return '';
}

// API value -> form value
function toFormValue(field, value) {
  if (value === undefined || value === null) return defaultValue(field);
  switch (field.type) {
    case 'tags':
      return value.join(', ');
    case 'list':
      return value.join('\n');
    case 'month':
      return String(value).slice(0, 7); // "2024-05-01T00:00:00.000Z" becomes "2024-05"
    case 'date':
      return String(value).slice(0, 10); // "2024-05-14T00:00:00.000Z" becomes "2024-05-14"
    case 'number':
      return String(value);
    case 'select':
      return field.valueType === 'number' ? String(value) : value;
    default:
      return value;
  }
}

// form value -> API value
function toPayloadValue(field, value) {
  switch (field.type) {
    case 'tags':
      return String(value ?? '')
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
    case 'list':
      return String(value ?? '')
        .split('\n')
        .map((item) => item.trim())
        .filter(Boolean);
    case 'number':
      return value === '' || value === null || value === undefined ? null : Number(value);
    case 'select':
      return field.valueType === 'number' ? Number(value) : (value ?? '');
    case 'checkbox':
      return Boolean(value);
    case 'image':
    case 'file':
    case 'month':
    case 'date':
      return value || null;
    default:
      return typeof value === 'string' ? value.trim() : (value ?? '');
  }
}

// Builds the form's starting values from a saved document (or from defaults for a new one).
export function buildFormValues(fields, doc) {
  const values = {};
  for (const field of fields) {
    setIn(values, field.name, doc ? toFormValue(field, getIn(doc, field.name)) : defaultValue(field));
  }
  return values;
}

// Builds the JSON body to send to the API from the form's values.
export function buildPayload(fields, values) {
  const payload = {};
  for (const field of fields) {
    setIn(payload, field.name, toPayloadValue(field, getIn(values, field.name)));
  }
  return payload;
}

// Puts the server's validation messages next to the right fields.
export function applyServerErrors(error, setError, fields) {
  const names = fields.map((field) => field.name);
  for (const { field, message } of getFieldErrors(error)) {
    const target = names.includes(field) ? field : names.find((name) => field.startsWith(`${name}.`));
    if (target) setError(target, { type: 'server', message });
  }
}
