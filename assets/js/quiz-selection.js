// Quiz-form selection is local and anonymous. Keep the complete editorial pool
// separate from the ten questions selected for the current attempt.
export const QUESTIONS_PER_RUN = 10;
export const QUESTIONS_PER_POOL = 16;

function shuffle(items, random = Math.random) {
  const copy = [...items];
  for (let i=copy.length-1; i>0; i--) {
    const j = Math.floor(random()*(i+1));
    [copy[i],copy[j]]=[copy[j],copy[i]];
  }
  return copy;
}

export function selectQuizIndices(poolLength, previous = [], random = Math.random) {
  if (!Number.isInteger(poolLength) || poolLength < QUESTIONS_PER_RUN) throw Error('Quiz question bank is too small');
  const all=Array.from({length:poolLength},(_,i)=>i);
  const prior = new Set(previous);
  const newItems = shuffle(all.filter(i=>!prior.has(i)), random);
  const repeated = shuffle(all.filter(i=>prior.has(i)), random);
  return shuffle([...newItems,...repeated].slice(0,QUESTIONS_PER_RUN),random);
}
