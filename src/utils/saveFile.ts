/** Saves something made in the browser to the person's downloads. */
export function saveFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  // Safari reads the link after the click returns, so let it finish first.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Phones can hand a file straight to Messages or Instagram; most computers cannot. */
export function canShareFile(filename: string, type: string): boolean {
  try {
    return Boolean(navigator.canShare?.({ files: [new File([], filename, { type })] }));
  } catch {
    return false;
  }
}

/** Opens the share sheet. Backing out of it is not an error. */
export async function shareFile(blob: Blob, filename: string): Promise<void> {
  try {
    await navigator.share({ files: [new File([blob], filename, { type: blob.type })] });
  } catch (err) {
    if (!(err instanceof Error && err.name === 'AbortError')) throw err;
  }
}
