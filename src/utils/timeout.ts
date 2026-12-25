// The scripting API cannot be cancelled. Stop waiting for an unresponsive
// renderer, while still handling any later promise rejection.
export async function withTimeout<T>(task: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      task,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Timed out')), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
