import { useEffect, useState } from 'react';
import { useServer, wakeTimeout } from './server';
import { askServer, useStart } from './start';

// Asks the server what it holds when a first page opens, and again when its address changes.
//   server  the answer, or null;  slow  none after a few seconds;  failed  no answer;  again()  one more try
export function useAskServer() {
  const address = useServer((s) => s.url);
  const server = useStart((s) => s.server);
  const [state, setState] = useState('asking');
  const [round, setRound] = useState(0);
  useEffect(() => {
    let current = true;
    const say = (next) => current && setState(next);
    say('asking');
    const timer = setTimeout(() => say('slow'), 4000);
    askServer(wakeTimeout())
      .then(() => say('answered'), () => say('failed'))
      .finally(() => clearTimeout(timer));
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [address, round]);
  return { server, slow: state === 'slow', failed: state === 'failed', again: () => setRound((n) => n + 1) };
}
