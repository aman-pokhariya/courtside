import OrbitLoader from './OrbitLoader.jsx';

export default function FullPageSpinner({ label }) {
  return (
    <div className="grid min-h-[60vh] place-items-center p-6">
      <OrbitLoader label={label} />
    </div>
  );
}
