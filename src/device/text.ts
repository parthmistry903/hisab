import { say } from '../kit/toast.tsx';

/** Opens the share sheet with a text that he can still change in the app he chooses. Where there is none, it copies it. */
export const giveText = async (text: string): Promise<void> => {
  if (matchMedia('(pointer: coarse)').matches && navigator.share) {
    await navigator.share({ text }).catch(() => {});
    return;
  }
  await navigator.clipboard.writeText(text).then(
    () => say('Copied. Paste it into a message.'),
    () => say(text),
  );
};
