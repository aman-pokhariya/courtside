import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { FiCheck, FiLoader } from 'react-icons/fi';
import { adminApi } from '../../api/admin.js';
import { getErrorMessage } from '../../api/client.js';
import { markContentChanged } from '../../api/public.js';
import { usePageTitle } from '../../hooks/usePageTitle.js';
import AdminPageHeader from './components/AdminPageHeader.jsx';
import { ErrorBox, ListSkeleton } from './components/AdminStates.jsx';
import FormField from './components/FormField.jsx';
import { applyServerErrors, buildFormValues, buildPayload } from './formValues.js';
import { PROFILE_FIELDS, PROFILE_SECTIONS } from './profileFields.js';

export default function ProfilePage() {
  usePageTitle('Profile | Dashboard');
  const queryClient = useQueryClient();
  const profileQuery = useQuery({ queryKey: ['admin', 'profile'], queryFn: adminApi.getProfile });

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty },
  } = useForm({ defaultValues: buildFormValues(PROFILE_FIELDS, null) });

  // Fill the form once the saved profile arrives (and again after each save).
  useEffect(() => {
    if (profileQuery.isSuccess) reset(buildFormValues(PROFILE_FIELDS, profileQuery.data));
  }, [profileQuery.isSuccess, profileQuery.data, reset]);

  const save = useMutation({
    mutationFn: adminApi.updateProfile,
    onSuccess: (saved) => {
      markContentChanged();
      queryClient.setQueryData(['admin', 'profile'], saved);
      queryClient.invalidateQueries({ queryKey: ['admin', 'stats'] });
      queryClient.invalidateQueries({ queryKey: ['portfolio'] });
      toast.success('Profile saved');
    },
    onError: (error) => {
      applyServerErrors(error, setError, PROFILE_FIELDS);
      toast.error(getErrorMessage(error));
    },
  });

  return (
    <div>
      <AdminPageHeader title="Profile" description="Your name, bio, photo, resume and social links. These power the hero, about and contact sections." />

      {profileQuery.isPending && <ListSkeleton rows={6} />}
      {profileQuery.isError && <ErrorBox error={profileQuery.error} onRetry={profileQuery.refetch} />}

      {profileQuery.isSuccess && (
        <form onSubmit={handleSubmit((values) => save.mutate(buildPayload(PROFILE_FIELDS, values)))} noValidate className="space-y-6">
          {PROFILE_SECTIONS.map((section) => (
            <section key={section.title} className="glass space-y-5 p-6 sm:p-8">
              <h2 className="font-display text-lg font-semibold text-ink-100">{section.title}</h2>
              {section.fields.map((field) => (
                <FormField key={field.name} field={field} register={register} control={control} errors={errors} />
              ))}
            </section>
          ))}

          <div className="sticky bottom-4 z-10 flex items-center gap-3 rounded-2xl border border-white/10 bg-ink-900/90 p-3 backdrop-blur">
            <button type="submit" className="btn btn-primary" disabled={save.isPending}>
              {save.isPending ? <FiLoader className="animate-spin" /> : <FiCheck />}
              {save.isPending ? 'Saving…' : 'Save profile'}
            </button>
            <span className="text-sm text-ink-400">{isDirty ? 'You have unsaved changes.' : 'All changes saved.'}</span>
          </div>
        </form>
      )}
    </div>
  );
}
