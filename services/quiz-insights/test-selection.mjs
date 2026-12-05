import test from 'node:test';
import assert from 'node:assert/strict';
import {selectQuizIndices,QUESTIONS_PER_POOL,QUESTIONS_PER_RUN} from '../../assets/js/quiz-selection.js';

test('sixteen-item pool supplies exactly ten distinct IDs in every run',()=>{
  assert.equal(QUESTIONS_PER_POOL,16);assert.equal(QUESTIONS_PER_RUN,10);
  for(let run=0;run<100;run++){
    const indices=selectQuizIndices(QUESTIONS_PER_POOL);
    assert.equal(indices.length,10);
    assert.equal(new Set(indices).size,10);
    assert.ok(indices.every(i=>Number.isInteger(i)&&i>=0&&i<16));
  }
});
test('retake prioritizes six previously unseen questions, not just shuffled option order',()=>{
  for(let i=0;i<100;i++){
    const first=selectQuizIndices(16);
    const second=selectQuizIndices(16,first);
    const novel=second.filter(x=>!first.includes(x));
    assert.equal(novel.length,6);
    assert.equal(second.filter(x=>first.includes(x)).length,4);
    assert.notDeepEqual(second,first);
  }
});
test('randomization can be deterministically tested; pool size under ten rejects',()=>{
  assert.deepEqual(selectQuizIndices(10,[],()=>0),[2,3,4,5,6,7,8,9,0,1]);
  assert.throws(()=>selectQuizIndices(9),/too small/);
  assert.throws(()=>selectQuizIndices(2.5),/too small/);
});
