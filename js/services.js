/* The places where outside services plug in later. Nothing here talks to the internet. */

/* Friends and Explore need accounts and a server. Until then these are sample posts. */
export const feed = {
  connected: false,
  friends: () => [
    { who: 'sample quester', text: 'drew my first tree by the roadside.', tag: 'drawing', tint: 'pink' },
    { who: 'sample quester', text: 'read three chapters on a park bench.', tag: 'reading', tint: 'beige' },
  ],
  explore: () => [
    { who: 'sample quester', text: 'tried Afghani food for the first time.', tag: 'food exploration', tint: 'beige' },
    { who: 'sample quester', text: '5 km, very slowly, very happy.', tag: 'running', tint: 'pink' },
    { who: 'sample quester', text: 'a whole afternoon making one silly video.', tag: 'videography', tint: 'rose' },
    { who: 'sample quester', text: 'painted the sky from my terrace.', tag: 'painting', tint: 'pink' },
  ],
};

/* The planning chat asks set questions today. An AI would replace these lines.
   It needs a small server: an API key must never be put in website code. */
export const planner = {
  connected: false,
  questions: {
    title: 'hey! what do you wanna do?',
    where: 'love that. where do you wanna do it?',
    around: 'wanna pair it with something around there?',
    location: 'should this one use your location, so you can check in when you are there?',
    when: 'when should we do it?',
    hobby: 'is this part of a hobby? name it and i will track it.',
  },
};
