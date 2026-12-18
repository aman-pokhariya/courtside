// The contact form (Part 9), shared by the Contact section and AmanOS's Contact window.
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { FiCheckCircle, FiLoader, FiSend } from 'react-icons/fi';
import { getErrorMessage, getFieldErrors } from '../../../api/client.js';
import { sendContactMessage } from '../../../api/public.js';
import { launchConfetti } from '../../../features/fx/confetti.js';
import { sound } from '../../../features/fx/sound.js';

const EMPTY_FORM = { name: '', email: '', message: '', website: '' };

export default function ContactForm() {
  const [sentMessage, setSentMessage] = useState('');
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm({ defaultValues: EMPTY_FORM });

  const mutation = useMutation({
    mutationFn: sendContactMessage,
    onSuccess: (data) => {
      setSentMessage(data.message);
      reset(EMPTY_FORM);
      launchConfetti(); // Part 25: a little celebration
      sound.chime();
    },
    onError: (error) => {
      // Show the server's field errors next to the right inputs.
      for (const { field, message } of getFieldErrors(error)) setError(field, { type: 'server', message });
    },
  });

  const inputClass = (name) => `input ${errors[name] ? 'input-error' : ''}`;

  return (
    <div className="relative">
      {sentMessage ? (
        <div className="grid h-full min-h-72 place-items-center text-center" role="status">
          <div>
            <FiCheckCircle className="mx-auto size-12 text-sea" />
            <p className="mt-4 font-display text-xl font-semibold text-ink-100">{sentMessage}</p>
            <p className="mt-2 text-sm text-ink-300">I&apos;ll get back to you soon.</p>
            <button type="button" className="btn btn-ghost mt-6" onClick={() => setSentMessage('')}>
              Send another message
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit((values) => mutation.mutate(values))} noValidate className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="contact-name" className="label">
                Name
              </label>
              <input
                id="contact-name"
                autoComplete="name"
                className={inputClass('name')}
                aria-invalid={errors.name ? true : undefined}
                {...register('name', {
                  required: 'Please enter your name',
                  minLength: { value: 2, message: 'Please enter your name' },
                })}
              />
              {errors.name && <p className="field-error">{errors.name.message}</p>}
            </div>
            <div>
              <label htmlFor="contact-email" className="label">
                Email
              </label>
              <input
                id="contact-email"
                type="email"
                autoComplete="email"
                className={inputClass('email')}
                aria-invalid={errors.email ? true : undefined}
                {...register('email', {
                  required: 'Please enter your email',
                  pattern: { value: /^\S+@\S+\.\S+$/, message: 'Enter a valid email address' },
                })}
              />
              {errors.email && <p className="field-error">{errors.email.message}</p>}
            </div>
          </div>

          <div>
            <label htmlFor="contact-message" className="label">
              Message
            </label>
            <textarea
              id="contact-message"
              rows={6}
              className={inputClass('message')}
              aria-invalid={errors.message ? true : undefined}
              {...register('message', {
                required: 'Please write a message',
                minLength: { value: 10, message: 'Message should be at least 10 characters' },
              })}
            />
            {errors.message && <p className="field-error">{errors.message.message}</p>}
          </div>

          {/* Honeypot: hidden from people, but bots fill it in and get ignored by the server. */}
          <div aria-hidden="true" className="absolute -left-[9999px] size-px overflow-hidden">
            <label htmlFor="contact-website">Leave this field empty</label>
            <input id="contact-website" type="text" tabIndex={-1} autoComplete="off" {...register('website')} />
          </div>

          {mutation.isError && !getFieldErrors(mutation.error).length && (
            <p className="rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-200" role="alert">
              {getErrorMessage(mutation.error)}
            </p>
          )}

          <button type="submit" className="btn btn-primary w-full sm:w-auto" disabled={mutation.isPending}>
            {mutation.isPending ? (
              <>
                <FiLoader className="animate-spin" /> Sending…
              </>
            ) : (
              <>
                <FiSend /> Send message
              </>
            )}
          </button>
        </form>
      )}
    </div>
  );
}
