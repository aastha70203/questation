/* The planning chat asks these set questions. The AI planner (js/ai.js, supabase/functions/plan)
   stays off until connected is true, which needs ANTHROPIC_API_KEY saved as a Supabase secret. */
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
