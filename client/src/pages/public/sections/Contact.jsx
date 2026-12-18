import { FiLock, FiMail } from 'react-icons/fi';
import Reveal from '../../../components/Reveal.jsx';
import Constellation from '../../../features/fx/Constellation.jsx';
import SocialLinks from '../../../components/SocialLinks.jsx';
import ContactForm from '../components/ContactForm.jsx';
import SectionHeading from '../components/SectionHeading.jsx';

export default function Contact({ profile }) {
  return (
    <section id="contact" className="relative isolate container-page py-20 sm:py-28">
      <Constellation />
      <SectionHeading eyebrow="Contact" title="Let's build something together" />
      <div className="grid gap-6 lg:grid-cols-[1fr_1.25fr]">
        <Reveal variant="left" className="glass flex flex-col p-6 sm:p-8" data-spotlight>
          <h3 className="font-display text-xl font-semibold text-ink-100">Say hello</h3>
          <p className="mt-3 text-ink-300">
            Have a project idea, an internship, or just want to talk tech? Send a message and it goes straight to my inbox.
          </p>
          {profile.email && (
            <a href={`mailto:${profile.email}`} className="mt-6 inline-flex items-center gap-2 break-all font-medium text-accent hover:text-accent-soft">
              <FiMail className="shrink-0" /> {profile.email}
            </a>
          )}
          <SocialLinks socials={profile.socials} className="mt-6" />
          <p className="mt-auto flex items-start gap-2 pt-8 text-xs text-ink-400">
            <FiLock className="mt-0.5 shrink-0" />
            This site has no sign-up and doesn't store your message. It's emailed to me and that's it.
          </p>
        </Reveal>

        <Reveal variant="wipe" delay={120} className="glass relative p-6 sm:p-8" data-spotlight>
          <ContactForm />
        </Reveal>
      </div>
    </section>
  );
}
