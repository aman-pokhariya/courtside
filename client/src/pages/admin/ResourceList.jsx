// One page that lists any collection: /admin/projects, /admin/skills, and so on.
// The ":resource" part of the URL picks the config from resources.js.
//
// Part 12: projects and skills can be dragged into order with dnd-kit. It works
// with a mouse, a finger, or the keyboard (Tab to a handle, Space to pick up,
// arrow keys to move, Space to drop), and it announces moves to screen readers.
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { FiEdit2, FiImage, FiMenu, FiPlus, FiTrash2 } from 'react-icons/fi';
import { Link, useParams } from 'react-router';
import { adminApi } from '../../api/admin.js';
import { getErrorMessage } from '../../api/client.js';
import { markContentChanged } from '../../api/public.js';
import { usePageTitle } from '../../hooks/usePageTitle.js';
import { tinyImage } from '../../lib/images.js';
import AdminPageHeader from './components/AdminPageHeader.jsx';
import { AdminNotFound, EmptyBox, ErrorBox, ListSkeleton } from './components/AdminStates.jsx';
import { RESOURCES } from './resources.js';

const BADGE_TONES = {
  accent: 'border-accent/40 bg-accent/10 text-accent',
  muted: 'border-white/10 bg-white/5 text-ink-300',
};

function Row({ item, config, onDelete, deleting, handle }) {
  const imageUrl = config.image?.(item);
  const badges = (config.badges?.(item) ?? []).filter(Boolean);
  return (
    <>
      {handle}
      {config.image && (
        <div className="grid h-12 w-20 shrink-0 place-items-center overflow-hidden rounded-lg border border-white/10 bg-ink-850">
          {imageUrl ? <img src={tinyImage(imageUrl)} alt="" className="size-full object-cover" /> : <FiImage className="text-ink-500" />}
        </div>
      )}
      <div className="min-w-0 flex-1">
        <Link to={item._id} className="block truncate font-medium text-ink-100 hover:text-accent">
          {config.primary(item)}
        </Link>
        <p className="truncate text-sm text-ink-400">{config.secondary(item)}</p>
      </div>
      {badges.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {badges.map((badge) => (
            <span key={badge.text} className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${BADGE_TONES[badge.tone]}`}>
              {badge.text}
            </span>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <Link to={item._id} className="btn btn-ghost btn-sm">
          <FiEdit2 /> Edit
        </Link>
        <button type="button" className="btn btn-danger btn-sm" onClick={() => onDelete(item)} disabled={deleting}>
          <FiTrash2 /> Delete
        </button>
      </div>
    </>
  );
}

// A row that can be dragged by its handle.
function SortableRow(props) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: props.item._id });
  const handle = (
    <button
      type="button"
      ref={setActivatorNodeRef}
      {...attributes}
      {...listeners}
      aria-label={`Drag to reorder ${props.config.primary(props.item)}`}
      className="grid size-9 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-ink-500 hover:bg-white/5 hover:text-ink-100 active:cursor-grabbing"
    >
      <FiMenu />
    </button>
  );
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`relative flex flex-wrap items-center gap-4 p-4 sm:flex-nowrap ${isDragging ? 'z-10 rounded-xl bg-ink-800 shadow-2xl ring-1 ring-accent/50' : ''}`}
    >
      <Row {...props} handle={handle} />
    </li>
  );
}

export default function ResourceList() {
  const { resource } = useParams();
  const config = RESOURCES[resource];
  const queryClient = useQueryClient();
  usePageTitle(config ? `${config.label} | Dashboard` : 'Dashboard');

  const listKey = ['admin', resource];
  const list = useQuery({
    queryKey: listKey,
    queryFn: () => adminApi.list(resource),
    enabled: Boolean(config),
  });

  const contentChanged = () => {
    markContentChanged();
    queryClient.invalidateQueries({ queryKey: ['portfolio'] });
  };

  const remove = useMutation({
    mutationFn: (id) => adminApi.remove(resource, id),
    onSuccess: () => {
      contentChanged();
      queryClient.invalidateQueries({ queryKey: ['admin'] });
      toast.success('Deleted');
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const reorder = useMutation({
    mutationFn: (ids) => adminApi.reorder(resource, ids),
    onSuccess: (saved) => {
      queryClient.setQueryData(listKey, saved);
      contentChanged();
      toast.success('New order saved');
    },
    onError: (error) => {
      queryClient.invalidateQueries({ queryKey: listKey }); // put the real order back
      toast.error(getErrorMessage(error));
    },
  });

  // A small move is needed before a drag starts, so clicking the handle doesn't count as a drag.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  if (!config) return <AdminNotFound />;

  const handleDelete = (item) => {
    if (window.confirm(`Delete "${config.primary(item)}"? This can't be undone.`)) remove.mutate(item._id);
  };

  // Show the new order straight away ("optimistic"), then save it.
  const handleDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id) return;
    const items = list.data;
    const moved = arrayMove(
      items,
      items.findIndex((item) => item._id === active.id),
      items.findIndex((item) => item._id === over.id),
    );
    queryClient.setQueryData(listKey, moved);
    reorder.mutate(moved.map((item) => item._id));
  };

  const newButton = (
    <Link to="new" className="btn btn-primary">
      <FiPlus /> New {config.singular}
    </Link>
  );

  const rowProps = (item) => ({ item, config, onDelete: handleDelete, deleting: remove.isPending });

  return (
    <div>
      <AdminPageHeader title={config.label} description={config.description} action={newButton} />

      {list.isPending && <ListSkeleton />}
      {list.isError && <ErrorBox error={list.error} onRetry={list.refetch} />}
      {list.isSuccess && list.data.length === 0 && <EmptyBox title={`No ${config.label.toLowerCase()} yet.`} action={newButton} />}

      {list.isSuccess && list.data.length > 0 && config.reorderable && (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={list.data.map((item) => item._id)} strategy={verticalListSortingStrategy}>
            <ul className="glass divide-y divide-white/10">
              {list.data.map((item) => (
                <SortableRow key={item._id} {...rowProps(item)} />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}

      {list.isSuccess && list.data.length > 0 && !config.reorderable && (
        <ul className="glass divide-y divide-white/10">
          {list.data.map((item) => (
            <li key={item._id} className="flex flex-wrap items-center gap-4 p-4 sm:flex-nowrap">
              <Row {...rowProps(item)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
