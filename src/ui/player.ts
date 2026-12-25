/** The official Spotify player for a playlist, album or song address. Empty for anything else. */
export const player = (address: string) => {
  const m = /^https:\/\/open\.spotify\.com\/(?:intl-\w+\/)?(playlist|album|track)\/(\w+)(?:\?.*)?$/.exec(address);
  return m ? `https://open.spotify.com/embed/${m[1]}/${m[2]}?theme=0` : '';
};
