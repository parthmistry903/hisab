/** Gives a file to the share sheet of the phone. A laptop downloads it. */
export const canShare = (file: File): boolean => matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] }) === true;
/** False when he closed the share sheet without choosing anything. */
export const giveFile = async (file: File): Promise<boolean> => {
  if (canShare(file)) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (e) {
      // He closed the share sheet himself. Anything else, and the file is simply downloaded
      if ((e as Error).name === 'AbortError') return false;
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  return true;
};
