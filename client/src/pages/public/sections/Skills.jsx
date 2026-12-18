import Reveal from '../../../components/Reveal.jsx';
import TechIcon from '../../../components/TechIcon.jsx';
import { SKILL_CATEGORIES } from '../../../lib/constants.js';
import SectionHeading from '../components/SectionHeading.jsx';

// Groups the flat list of skills by category, in the order of SKILL_CATEGORIES.
function groupSkills(skills) {
  const groups = SKILL_CATEGORIES.map((category) => ({
    category,
    items: skills.filter((skill) => skill.category === category),
  }));
  const unknown = skills.filter((skill) => !SKILL_CATEGORIES.includes(skill.category));
  if (unknown.length > 0) groups.push({ category: 'More', items: unknown });
  return groups.filter((group) => group.items.length > 0);
}

export default function Skills({ skills }) {
  const groups = groupSkills(skills);

  return (
    <section id="skills" className="container-page py-20 sm:py-24">
      <SectionHeading eyebrow="Skills" title="Tools I work with" />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {groups.map((group, index) => (
          <Reveal key={group.category} variant="flip" delay={(index % 3) * 100} className="glass p-6" data-spotlight>
            <h3 className="font-display text-lg font-semibold text-ink-100">{group.category}</h3>
            <ul className="mt-4 flex flex-wrap gap-2">
              {group.items.map((skill) => (
                <li key={skill._id} className="chip px-3.5 py-1.5 text-sm">
                  <TechIcon name={skill.name} className="size-4 text-accent" />
                  {skill.name}
                </li>
              ))}
            </ul>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
