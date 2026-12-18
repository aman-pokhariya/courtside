// The profile form, split into sections. Same field format as resources.js.
// Names with a dot, like "socials.github", are saved inside the socials object.

export const PROFILE_SECTIONS = [
  {
    title: 'Basics',
    fields: [
      { name: 'name', label: 'Full name', type: 'text', required: true },
      { name: 'headline', label: 'Headline', type: 'text', placeholder: 'Aspiring Full Stack Developer', hint: 'One line under your name.' },
      {
        name: 'pronouns',
        label: 'Pronouns',
        type: 'text',
        placeholder: 'she/her, he/him, they/them…',
        hint: 'Optional. Shown on your About photo, and the AI chat uses them when it talks about you.',
      },
      {
        name: 'roles',
        label: 'Typing animation',
        type: 'list',
        rows: 4,
        hint: 'One per line. They take turns being typed out in the hero.',
      },
      { name: 'location', label: 'Location', type: 'text', placeholder: 'City, Country' },
      { name: 'email', label: 'Public email', type: 'email', hint: 'Shown on the site. Leave empty to hide it.' },
      {
        name: 'openToWork',
        label: 'Open to opportunities',
        type: 'checkbox',
        hint: 'Shows a green "Open to opportunities" badge at the top of your page.',
      },
    ],
  },
  {
    title: 'About me',
    fields: [{ name: 'bio', label: 'Bio', type: 'markdown', rows: 10, hint: 'Markdown works. Blank lines start new paragraphs.' }],
  },
  {
    title: 'Photo and resume',
    fields: [
      { name: 'avatar', label: 'Profile photo', type: 'image', hint: 'A square or portrait photo. Your face is centred automatically.' },
      { name: 'resume', label: 'Resume (PDF)', type: 'file', hint: 'Adds a "Resume" button to your hero section.' },
    ],
  },
  {
    title: 'Social links',
    fields: [
      { name: 'socials.github', label: 'GitHub', type: 'url', placeholder: 'https://github.com/...' },
      { name: 'socials.linkedin', label: 'LinkedIn', type: 'url', placeholder: 'https://www.linkedin.com/in/...' },
      { name: 'socials.leetcode', label: 'LeetCode', type: 'url', placeholder: 'https://leetcode.com/u/...' },
      { name: 'socials.x', label: 'X (Twitter)', type: 'url', placeholder: 'https://x.com/...' },
      { name: 'socials.instagram', label: 'Instagram', type: 'url', placeholder: 'https://www.instagram.com/...' },
      { name: 'socials.website', label: 'Other website', type: 'url', placeholder: 'https://...' },
    ],
  },
];

export const PROFILE_FIELDS = PROFILE_SECTIONS.flatMap((section) => section.fields);
