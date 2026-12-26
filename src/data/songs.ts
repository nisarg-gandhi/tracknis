/** The two playlists of the music garage. The songs play whole, from YouTube. `id` is the part after "watch?v=" in a video's address: use the artist's own upload, and one that is only the song. */
export const LISTS = [
  { name: 'Formula 1', songs: [
    { id: 'whbczRUgYQw', name: 'Lose My Mind', by: 'Don Toliver and Doja Cat', time: '3:30' },
    { id: '5f3sMmdG2sg', name: 'Sunshine', by: 'Jungle', time: '4:01' },
    { id: 'Y9oQFpblqzM', name: 'Mother Never Told You', by: 'Royal Blood', time: '3:00' },
    { id: 'lWNxWy012Ro', name: 'Marianne', by: 'Fontaines D.C.', time: '3:43' },
    { id: 'luotSpkyCVU', name: 'I Just Might', by: 'Bruno Mars', time: '3:33' },
    { id: 'DPEodkHzH-s', name: 'Housewife', by: 'Tate McRae', time: '3:30' },
    { id: 'KllnaNOxe0I', name: 'Mr. Know It All', by: 'Teddy Swims', time: '3:19' },
    { id: 'DcGVFWm5zsk', name: 'American Girls', by: 'Harry Styles', time: '3:34' },
    { id: 'SOJpE1KMUbo', name: 'Raindance', by: 'Dave and Tems', time: '3:41' },
    { id: 'IXA6bQsVNjs', name: 'Nicole Kidman', by: 'ADÉLA', time: '3:02' },
  ] },
  { name: 'My favourites', songs: [
    { id: 'hmoKkjG7gmw', name: '7', by: 'Arctic Monkeys', time: '2:09' },
    { id: 'pAgnJDJN4VA', name: 'Back In Black', by: 'AC/DC', time: '4:14' },
    { id: 'x47TgeRJtH0', name: 'Reflections', by: 'The Neighbourhood', time: '4:06' },
    { id: '9leAwpph-xs', name: 'Last Thing You Need', by: 'Morgan Wallen', time: '3:16' },
    { id: '5dPwBWvmcbQ', name: 'Flower In A Hurricane', by: 'Justice, Tame Impala, SZA and King Gizzard', time: '3:44' },
    { id: 'EzQaxoevE-Q', name: 'Une seule vie', by: 'Angèle', time: '4:05' },
    { id: 'tGv7CUutzqU', name: 'About You', by: 'The 1975', time: '5:27' },
    { id: '_G0WKkjgNU4', name: 'It’s Not Living (If It’s Not With You)', by: 'The 1975', time: '4:14' },
    { id: 'jUj5h_IdPJI', name: 'Somebody Else', by: 'The 1975', time: '5:47' },
    { id: 'My5lL0_sURw', name: '10 Feet Down', by: 'NF and Ruelle', time: '3:37' },
    { id: 'DSXQqo0Hoi4', name: 'The Search', by: 'NF', time: '4:08' },
    { id: '_9bw_VtMUGA', name: 'New Person, Same Old Mistakes', by: 'Tame Impala', time: '6:05' },
    { id: 'oEUKx6fIZBE', name: 'Green Eyes :: Siena', by: 'Nothing But Thieves', time: '3:50' },
    { id: 'jFy03i_LRO8', name: 'Hush', by: 'The Marías', time: '3:00' },
    { id: 'gEHK00H_PxQ', name: 'La Perla', by: 'ROSALÍA and Yahritza Y Su Esencia', time: '3:19' },
    { id: '3mwiO5st-us', name: 'Stronger', by: 'Kanye West', time: '5:12' },
  ] },
];
export const SONGS = LISTS.flatMap((l) => l.songs);
