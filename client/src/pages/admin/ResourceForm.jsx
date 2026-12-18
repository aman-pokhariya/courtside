// One page that creates or edits any collection item:
//   /admin/projects/new   creates a project
//   /admin/projects/<id>  edits that project
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { FiArrowLeft, FiCheck, FiLoader } from 'react-icons/fi';
import { Link, useNavigate, useParams } from 'react-router';
import { adminApi } from '../../api/admin.js';
import { getErrorMessage } from '../../api/client.js';
import { markContentChanged } from '../../api/public.js';
import { usePageTitle } from '../../hooks/usePageTitle.js';
import AdminPageHeader from './components/AdminPageHeader.jsx';
import { AdminNotFound, ErrorBox, ListSkeleton } from './components/AdminStates.jsx';
import FormField from './components/FormField.jsx';
import { applyServerErrors, buildFormValues, buildPayload } from './formValues.js';
import { RESOURCES } from './resources.js';

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

// The key makes React build a brand-new form whenever the URL changes,
// so values from one item never leak into the next one.
export default function ResourceFormPage() {
  const { resource, id } = useParams();
  return <ResourceForm key={`${resource}:${id ?? 'new'}`} resource={resource} id={id} />;
}

function ResourceForm({ resource, id }) {
  const config = RESOURCES[resource];
  const fields = config?.fields ?? [];
  const isNew = !id || id === 'new';
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  usePageTitle(config ? `${isNew ? 'New' : 'Edit'} ${config.singular} | Dashboard` : 'Dashboard');

  const item = useQuery({
    queryKey: ['admin', resource, id],
    queryFn: () => adminApi.get(resource, id),
    enabled: Boolean(config) && !isNew,
  });

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm({ defaultValues: buildFormValues(fields, null) });

  // When editing, fill the form once the saved item arrives.
  useEffect(() => {
    if (item.data) reset(buildFormValues(fields, item.data));
  }, [item.data, fields, reset]);

  const save = useMutation({
    mutationFn: (payload) => (isNew ? adminApi.create(resource, payload) : adminApi.update(resource, id, payload)),
    onSuccess: () => {
      markContentChanged();
      queryClient.invalidateQueries({ queryKey: ['admin'] });
      queryClient.invalidateQueries({ queryKey: ['portfolio'] });
      queryClient.invalidateQueries({ queryKey: ['project'] });
      toast.success(isNew ? `${capitalize(config.singular)} created` : 'Changes saved');
      navigate(`/admin/${resource}`);
    },
    onError: (error) => {
      applyServerErrors(error, setError, fields);
      toast.error(getErrorMessage(error));
    },
  });

  if (!config) return <AdminNotFound />;

  const backLink = (
    <Link to={`/admin/${resource}`} className="mb-4 inline-flex items-center gap-2 text-sm text-ink-300 hover:text-accent">
      <FiArrowLeft /> Back to {config.label.toLowerCase()}
    </Link>
  );

  if (!isNew && item.isPending) return <ListSkeleton rows={5} />;
  if (!isNew && item.isError) {
    return (
      <div>
        {backLink}
        <ErrorBox error={item.error} onRetry={item.refetch} />
      </div>
    );
  }

  return (
    <div className="max-w-3xl">
      {backLink}
      <AdminPageHeader title={isNew ? `New ${config.singular}` : `Edit ${config.singular}`} />

      <form onSubmit={handleSubmit((values) => save.mutate(buildPayload(fields, values)))} noValidate className="glass space-y-6 p-6 sm:p-8">
        {fields.map((field) => (
          <FormField key={field.name} field={field} register={register} control={control} errors={errors} />
        ))}

        <div className="flex flex-wrap items-center gap-3 border-t border-white/10 pt-6">
          <button type="submit" className="btn btn-primary" disabled={save.isPending}>
            {save.isPending ? <FiLoader className="animate-spin" /> : <FiCheck />}
            {save.isPending ? 'Saving…' : isNew ? `Create ${config.singular}` : 'Save changes'}
          </button>
          <Link to={`/admin/${resource}`} className="btn btn-ghost">
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
