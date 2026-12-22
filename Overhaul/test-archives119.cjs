'use strict';
const assert=require('node:assert/strict');
const {staffArchiveIndex,coachArchiveKey:key}=require('./src/coach-social.cjs');
const rows=Array.from({length:3000},(_,id)=>id%6===0?{id,rlcCoachId:'c'+id%41}:id%5===0?{id,kind:'creator',authorId:id%29}:{id});
const read=staffArchiveIndex(key);
function check(){
 for(const id of ['c0','c1','c2']){
 const expected=rows.filter(p=>p.rlcCoachId===id);
 assert.deepEqual(read(rows,key(id)),expected);
 assert.deepEqual(read(rows,'rlcCoach:'+id),expected);
 }
 assert.deepEqual(read(rows,'k1'),rows.filter(p=>p.kind==='creator'&&p.authorId===1));
}
check();rows.unshift({id:3100,rlcCoachId:'c0'});rows.pop();check();
rows[456]={id:4500,kind:'creator',authorId:1};check();rows[456].authorId=2;check();
rows[456].rlcCoachId='c2';check();rows.reverse();check();assert.deepEqual(read([],'k1'),[]);
const k=key('c0');
function time(fn){let start=performance.now(),n=0;for(let i=0;i<1000;i++)n+=fn().length;return [n,Math.round(performance.now()-start)]}
const a=time(()=>rows.filter(p=>p.rlcCoachId&&key(p.rlcCoachId)===k));
const b=time(()=>read(rows,k).filter(p=>p.rlcCoachId&&key(p.rlcCoachId)===k));
assert.equal(a[0],b[0]);console.log('ARCHIVE119_OK old / indexed ms',a[1],b[1]);
