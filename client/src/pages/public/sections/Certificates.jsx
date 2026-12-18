import { FiAward, FiExternalLink } from 'react-icons/fi';
import Reveal from '../../../components/Reveal.jsx';
import { formatMonthYear } from '../../../lib/format.js';
import { thumbnailImage } from '../../../lib/images.js';
import SectionHeading from '../components/SectionHeading.jsx';

export default function Certificates({ certificates }) {
  return (
    <section id="certificates" className="container-page py-20 sm:py-24">
      <SectionHeading eyebrow="Certificates" title="Courses and achievements" />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {certificates.map((certificate, index) => (
          <Reveal key={certificate._id} variant="zoom" delay={(index % 3) * 80} className="glass flex flex-col overflow-hidden" data-spotlight>
            {certificate.image?.url && (
              <img src={thumbnailImage(certificate.image.url)} alt="" loading="lazy" className="aspect-[16/10] w-full object-cover" />
            )}
            <div className="flex flex-1 flex-col p-5">
              {!certificate.image?.url && <FiAward className="size-7 text-accent" aria-hidden="true" />}
              <h3 className="mt-3 font-display font-semibold text-ink-100">{certificate.title}</h3>
              <p className="mt-1 text-sm text-ink-300">
                {certificate.issuer}
                {certificate.date && ` · ${formatMonthYear(certificate.date)}`}
              </p>
              {certificate.credentialUrl && (
                <a
                  href={certificate.credentialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-auto inline-flex items-center gap-1.5 pt-4 text-sm font-medium text-accent hover:text-accent-soft"
                >
                  View credential <FiExternalLink />
                </a>
              )}
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
