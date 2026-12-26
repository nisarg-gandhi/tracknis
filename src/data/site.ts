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
export const PIT_LINE = 'Who I am, some music, and a few smaller things I’ve built.';
/** Width and height of the picture shown beside a shared link. */
export const SHARE = [1200, 630] as const;
export const START_ALT = 'A Formula 1 car on a dark road at night, seen from behind, with a huge moon ahead.';
export const PIT_ALT = 'A Formula 1 car stopped in a pit lane at night, beside a row of open garages under a lit roof.';

export const HEADLINE = 'I’m looking for an AI and machine learning internship for summer 2027.';
export const SUBLINE = 'I study computer science at Nirma University and like making models small, fast and easy to use.';

/** The first garage in the pit lane. Word for word from nisarg-gandhi.github.io, as Nisarg asked; only the words about the picture on that page are left out. */
export const ABOUT = [
  'I’m a <b>B.Tech CSE</b> student at <b>Nirma University</b>, and I’m looking for an <b>AI/ML internship</b> for summer 2027.',
  'I like understanding how ML works under the hood, so I built an <a href="https://github.com/nisarg-gandhi/micrograd-cpp">autograd engine in C++</a> and a <a href="https://github.com/nisarg-gandhi/cifar-diffusion-scratch">diffusion model</a> without the diffusers library.',
  'Lately I care more about what happens after training: how a model behaves under real load, and what quantization or batching actually buys you. I answer those questions with experiments and keep a log of every run, like in <a href="https://github.com/nisarg-gandhi/serving-labs">serving-labs</a>.',
  'Outside ML, I build small tools I use myself, like <a href="https://github.com/nisarg-gandhi/desk-widgets">widgets and a habit tracker</a> for my Ubuntu desktop.',
];
/** What the garages are called, on the page and in the 3D. */
export const GARAGE_NAMES = { about: 'About me', music: 'Music', photos: 'Photos', workshop: 'Workshop' } as const;

export const MORE = [
  { name: 'micrograd-cpp', href: 'https://github.com/nisarg-gandhi/micrograd-cpp', about: 'Works out gradients in C++, usable from Python' },
  { name: 'triage', href: 'https://triage-lilac.vercel.app', about: 'Sends support tickets to the right team' },
  { name: 'desk-widgets', href: 'https://github.com/nisarg-gandhi/desk-widgets', about: 'Desktop widgets and a habit tracker for Linux' },
];

/** An address inside the site, whatever folder the site is served from. */
export const url = (path = '') => `${import.meta.env.BASE_URL.replace(/\/$/, '')}/${path}`;
