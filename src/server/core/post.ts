import { context, reddit } from '@devvit/web/server';
import { puzzleNumberForDate } from '../../shared/game.ts';

/** Create the daily post for Kata Hari Ini. */
export const createPost = async () => {
  const { subredditName } = context;
  if (!subredditName) {
    throw new Error('subredditName is required to create a post');
  }
  const puzzleNumber = puzzleNumberForDate(new Date());
  return await reddit.submitCustomPost({
    subredditName,
    title: `Kata Hari Ini #${puzzleNumber} — tebak kata Bahasa Indonesia hari ini!`,
    entry: 'default',
  });
};
