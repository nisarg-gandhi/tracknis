export const NAME = 'Nisarg Gandhi';
export const EMAIL = 'nisarggandhi.me@gmail.com';
export const RESUME = 'https://nisarg-gandhi.github.io/resume.pdf';
export const GITHUB = 'https://github.com/nisarg-gandhi';
export const LINKEDIN = 'https://www.linkedin.com/in/gandhi-nisarg';
export const TRACK_SOURCE = 'https://github.com/bacinger/f1-circuits';

/** Formula 1's playlist on Spotify, where the later songs in songs.ts come from. The music garage links to it. Empty: no link. */
export const PLAYLIST: string = import.meta.env.PUBLIC_PLAYLIST ?? 'https://open.spotify.com/playlist/1gH4FFUMWSI98MKPeBaa8x';
/** Where lap times are shared, with a slash at the end. Empty: every visitor only sees their own. While the site runs on this computer it keeps them itself. */
export const BOARD: string = import.meta.env.PUBLIC_BOARD ?? (import.meta.env.DEV ? '/api/laps/' : '');
export const PIT_LINE = 'Who I am, some music and side projects.';
/** Width and height of the picture shown beside a shared link. */
export const SHARE = [1200, 630] as const;
export const START_ALT = 'A Formula 1 car on a dark road at night, seen from behind, with a huge moon ahead.';
export const PIT_ALT = 'A Formula 1 car stopped in a pit lane at night, beside a row of open garages under a lit roof.';

export const HEADLINE = 'I’m Nisarg Gandhi. I like to build things.';
export const SUBLINE = 'I study computer science at Nirma University. I’m interested in AI/ML.';

/** The first garage in the pit lane: who Nisarg is, and what they are interested in. Nothing else, as they asked. */
export const ABOUT = [
  'I’m <b>Nisarg Gandhi</b>, a B.Tech CSE student at Nirma University. I like to build things.',
  'In tech, I’m interested in <b>AI and machine learning</b>. I like understanding how ML works under the hood, so I built an <a href="https://github.com/nisarg-gandhi/micrograd-cpp">autograd engine</a> and a <a href="https://github.com/nisarg-gandhi/cifar-diffusion-scratch">diffusion model</a> from scratch. Lately I’m more into what happens after training: model serving, quantization and making models run fast on ordinary hardware.',
  '<b>Interests:</b> Formula 1',
];
/** What the garages are called, on the page and in the 3D. */
export const GARAGE_NAMES = { about: 'About me', music: 'Music', projects: 'Side projects' } as const;

export const MORE = [
  { name: 'micrograd-cpp', href: 'https://github.com/nisarg-gandhi/micrograd-cpp', about: 'Autograd engine in C++14 with Python bindings' },
  { name: 'triage', href: 'https://triage-lilac.vercel.app', about: 'Support ticket app where an LLM sorts tickets and drafts replies' },
  { name: 'desk-widgets', href: 'https://github.com/nisarg-gandhi/desk-widgets', about: 'Desktop widgets and a habit tracker for GNOME Shell' },
];

/** An address inside the site, whatever folder the site is served from. */
export const url = (path = '') => `${import.meta.env.BASE_URL.replace(/\/$/, '')}/${path}`;
