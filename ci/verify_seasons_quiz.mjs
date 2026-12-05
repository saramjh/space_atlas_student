import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync('assets/js/seasons.js','utf8');
const html=readFileSync('public/earth/seasons/index.html','utf8');
assert.match(source,/import\s*\{\s*initQuiz\s*\}\s*from '\.\/quiz-widget\.js'/);
assert.equal((source.match(/initQuiz\(\[/g)||[]).length,1,'initialize seasons quiz once');
assert.equal((source.match(/correct:\s*true/g)||[]).length,2,'two correct answer keys');
assert.match(source,/axial tilt of about 23\.5/);
assert.match(source,/zero axial tilt/);
for(const id of ['quizQuestion','quizOptions','quizFeedback','quizRetry']){
 assert.match(html,new RegExp('id="'+id+'"'),'missing '+id);
}
assert.match(html,/\/assets\/js\/seasons\.js/);
assert.ok(html.includes('opposite seasons are mainly caused'),'rendered season explanation missing');
console.log('SEASONS_QUIZ_STATIC_CONTRACT_PASS');
