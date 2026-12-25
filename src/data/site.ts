export const NAME = 'Nisarg Gandhi';
export const EMAIL = 'nisarggandhi.me@gmail.com';
export const RESUME = 'https://nisarg-gandhi.github.io/resume.pdf';
export const GITHUB = 'https://github.com/nisarg-gandhi';
export const LINKEDIN = 'https://www.linkedin.com/in/gandhi-nisarg';
export const TRACK_SOURCE = 'https://github.com/bacinger/f1-circuits';

/** A Spotify playlist, album or song address (https://open.spotify.com/playlist/...). While empty, the music garage says it is not open yet. */
export const PLAYLIST: string = import.meta.env.PUBLIC_PLAYLIST ?? '';
/** Where lap times are shared, with a slash at the end. Empty: every visitor only sees their own. While the site runs on this computer it keeps them itself. */
export const BOARD: string = import.meta.env.PUBLIC_BOARD ?? (import.meta.env.DEV ? '/api/laps/' : '');
export const PIT_LINE = 'A few smaller things I’ve built are in the workshop.';
export const PIT_ALT = 'A Formula 1 car stopped in a pit lane at night, beside a row of open garages under a lit roof.';

export const HEADLINE = 'I’m looking for an AI and machine learning internship for summer 2027.';
export const LAP_HEADLINE = 'I’m Nisarg. I’m looking for an AI and machine learning internship for summer 2027.';
export const SUBLINE = 'I study computer science at Nirma University and like making models small, fast and easy to use.';

export const MORE = [
  { name: 'micrograd-cpp', href: 'https://github.com/nisarg-gandhi/micrograd-cpp', about: 'Works out gradients in C++, usable from Python' },
  { name: 'triage', href: 'https://triage-lilac.vercel.app', about: 'Sends support tickets to the right team' },
  { name: 'desk-widgets', href: 'https://github.com/nisarg-gandhi/desk-widgets', about: 'Desktop widgets and a habit tracker for Linux' },
];

/** An address inside the site, whatever folder the site is served from. */
export const url = (path = '') => `${import.meta.env.BASE_URL.replace(/\/$/, '')}/${path}`;
