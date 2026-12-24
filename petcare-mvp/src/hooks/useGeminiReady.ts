import { useEffect, useState } from 'react';
import { checkGeminiReady, geminiReadyCached } from '../services/GeminiService';

/** True once the AI service is known to work; false while unknown, offline or not set up. */
export function useGeminiReady(): boolean {
  const [ready, setReady] = useState<boolean>(geminiReadyCached() === true);
  useEffect(() => {
    let alive = true;
    checkGeminiReady().then((ok) => { if (alive) setReady(ok); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  return ready;
}
