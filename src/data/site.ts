export const NAME = 'Nisarg Gandhi';
export const EMAIL = 'nisarggandhi.me@gmail.com';
export const RESUME = 'https://nisarg-gandhi.github.io/resume.pdf';
export const GITHUB = 'https://github.com/nisarg-gandhi';
export const LINKEDIN = 'https://www.linkedin.com/in/gandhi-nisarg';
export const TRACK_SOURCE = 'https://github.com/bacinger/f1-circuits';

/** What the music garage plays from Spotify: the address of a playlist, album or song. If empty, it only has the songs made for this site (see music.ts).
 *  For now this is Formula 1's own public playlist, standing in until Nisarg picks one. */
export const PLAYLIST: string = import.meta.env.PUBLIC_PLAYLIST ?? 'https://open.spotify.com/playlist/1gH4FFUMWSI98MKPeBaa8x';
/** Where lap times are shared, with a slash at the end. Empty: every visitor only sees their own. While the site runs on this computer it keeps them itself. */
export const BOARD: string = import.meta.env.PUBLIC_BOARD ?? (import.meta.env.DEV ? '/api/laps/' : '');
export const PIT_LINE = 'Who I am, some music, and a few smaller things I’ve built.';
export const PIT_ALT = 'A Formula 1 car stopped in a pit lane at night, beside a row of open garages under a lit roof.';

export const HEADLINE = 'I’m looking for an AI and machine learning internship for summer 2027.';
export const SUBLINE = 'I study computer science at Nirma University and like making models small, fast and easy to use.';

/** The first garage in the pit lane. */
export const ABOUT = {
  lead: 'I’m Nisarg. I study computer science at Nirma University, and I’m looking for an AI and machine learning internship for summer 2027.',
  more: [
    { name: 'What I like', text: 'Finding out how machine learning works underneath. That’s why I built a diffusion model and a small gradient engine from scratch.' },
    { name: 'Lately', text: 'What happens after training: how a model copes with real use, and how to make it small and fast on an ordinary laptop.' },
    { name: 'For myself', text: 'Small tools I use on my own desktop, like widgets and a habit tracker.' },
    { name: 'Off the keyboard', text: 'Formula 1, as you may have guessed. This lap follows the Singapore circuit.' },
  ],
};

export const MORE = [
  { name: 'micrograd-cpp', href: 'https://github.com/nisarg-gandhi/micrograd-cpp', about: 'Works out gradients in C++, usable from Python' },
  { name: 'triage', href: 'https://triage-lilac.vercel.app', about: 'Sends support tickets to the right team' },
  { name: 'desk-widgets', href: 'https://github.com/nisarg-gandhi/desk-widgets', about: 'Desktop widgets and a habit tracker for Linux' },
];

/** An address inside the site, whatever folder the site is served from. */
export const url = (path = '') => `${import.meta.env.BASE_URL.replace(/\/$/, '')}/${path}`;
