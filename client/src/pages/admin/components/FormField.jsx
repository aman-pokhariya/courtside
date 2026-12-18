// Draws one form field (label, input, hint and error) from its config entry.
// register() connects simple inputs to React Hook Form. <Controller> is used
// for custom inputs, like the image uploader, that aren't plain <input>s.
import { Controller } from 'react-hook-form';
import { getIn } from '../../../lib/objectPath.js';
import ImageUpload from './ImageUpload.jsx';
import MarkdownEditor from './MarkdownEditor.jsx';

const INPUT_TYPES = { text: 'text', email: 'email', url: 'text', number: 'number', month: 'month', date: 'date', tags: 'text' };

export default function FormField({ field, register, control, errors }) {
  const id = `field-${field.name.replace(/\./g, '-')}`;
  const error = getIn(errors, field.name)?.message;
  const hintId = field.hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  const inputClass = `input ${error ? 'input-error' : ''}`;
  const rules = field.required ? { required: `${field.label} is required` } : {};
  const a11y = { id, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy };

  if (field.type === 'checkbox') {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-ink-850/60 p-4">
        <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-accent" {...a11y} {...register(field.name)} />
        <div>
          <label htmlFor={id} className="text-sm font-medium text-ink-100">
            {field.label}
          </label>
          {field.hint && (
            <p id={hintId} className="field-hint mt-0.5">
              {field.hint}
            </p>
          )}
        </div>
      </div>
    );
  }

  let input;
  switch (field.type) {
    case 'textarea':
    case 'list':
      input = (
        <textarea
          rows={field.rows ?? 4}
          placeholder={field.placeholder}
          className={inputClass}
          {...a11y}
          {...register(field.name, rules)}
        />
      );
      break;
    case 'markdown':
      input = (
        <Controller
          name={field.name}
          control={control}
          rules={rules}
          render={({ field: controlled }) => (
            <MarkdownEditor
              id={id}
              value={controlled.value}
              onChange={controlled.onChange}
              onBlur={controlled.onBlur}
              rows={field.rows}
              className={inputClass}
              describedBy={describedBy}
            />
          )}
        />
      );
      break;
    case 'select':
      input = (
        <select className={inputClass} {...a11y} {...register(field.name, rules)}>
          {field.options.map((option) => {
            const val = typeof option === 'object' ? option.value : option;
            const text = typeof option === 'object' ? option.label : option;
            return (
              <option key={val} value={val}>
                {text}
              </option>
            );
          })}
        </select>
      );
      break;
    case 'image':
    case 'file':
      input = (
        <Controller
          name={field.name}
          control={control}
          render={({ field: controlled }) => (
            <ImageUpload id={id} kind={field.type} value={controlled.value} onChange={controlled.onChange} />
          )}
        />
      );
      break;
    default:
      input = (
        <input
          type={INPUT_TYPES[field.type] ?? 'text'}
          inputMode={field.type === 'url' ? 'url' : undefined}
          placeholder={field.placeholder ?? (field.type === 'month' ? 'YYYY-MM' : undefined)}
          className={inputClass}
          {...a11y}
          {...register(field.name, rules)}
        />
      );
  }

  return (
    <div>
      <label htmlFor={id} className="label">
        {field.label}
        {field.required && <span className="text-accent"> *</span>}
      </label>
      {input}
      {field.hint && (
        <p id={hintId} className="field-hint">
          {field.hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}
