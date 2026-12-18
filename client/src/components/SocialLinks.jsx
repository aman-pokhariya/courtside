import { FaGithub, FaGlobe, FaInstagram, FaLinkedin, FaXTwitter } from 'react-icons/fa6';
import { FiMail } from 'react-icons/fi';
import { SiLeetcode } from 'react-icons/si';

const PLATFORMS = [
  { key: 'github', label: 'GitHub', Icon: FaGithub },
  { key: 'linkedin', label: 'LinkedIn', Icon: FaLinkedin },
  { key: 'leetcode', label: 'LeetCode', Icon: SiLeetcode },
  { key: 'x', label: 'X (Twitter)', Icon: FaXTwitter },
  { key: 'instagram', label: 'Instagram', Icon: FaInstagram },
  { key: 'website', label: 'Website', Icon: FaGlobe },
];

const linkClass =
  'grid size-10 place-items-center rounded-xl border border-white/10 bg-white/5 text-ink-200 transition hover:-translate-y-0.5 hover:border-accent/60 hover:text-accent';

// Shows an icon button for every social link that is filled in on your profile.
export default function SocialLinks({ socials, email, className = '' }) {
  const links = PLATFORMS.filter(({ key }) => socials?.[key]);
  if (links.length === 0 && !email) return null;

  return (
    <ul className={`flex flex-wrap items-center gap-2 ${className}`}>
      {links.map(({ key, label, Icon }) => (
        <li key={key}>
          <a href={socials[key]} target="_blank" rel="noopener noreferrer" aria-label={label} title={label} className={linkClass} data-magnetic="0.4">
            <Icon className="size-[18px]" />
          </a>
        </li>
      ))}
      {email && (
        <li>
          <a href={`mailto:${email}`} aria-label="Email" title="Email" className={linkClass} data-magnetic="0.4">
            <FiMail className="size-[18px]" />
          </a>
        </li>
      )}
    </ul>
  );
}
