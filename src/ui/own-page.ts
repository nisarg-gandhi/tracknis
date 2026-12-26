import { ownPlace } from './dom';
import './pit';
// A write-up or the pit lane as a page of its own, also after a refresh of one that lay over the lap.
const home = import.meta.env.BASE_URL.replace(/\/?$/, '/'), here = location.pathname, from = (history.state as { from?: string } | null)?.from;
// The browser may then come back to this document for an address that belongs to the lap. Load the right page for it, at the stop the visitor left.
addEventListener('popstate', () => {
  if (location.pathname === here) return;
  history.scrollRestoration = 'manual';
  if (from && location.pathname === home) history.replaceState(null, '', from === 'landing' ? home : `${home}#${from}`);
  location.reload();
});
// Refreshed there, the browser does not go to the #part by itself.
if (history.scrollRestoration === 'manual') document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
ownPlace();
