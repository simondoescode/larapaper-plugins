import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRenderQueue} from './render-queue.mjs';
function harness(options={}){
    const workers=[];
    const render=createRenderQueue(()=>{
        const w={posts:[],terminated:false,postMessage(data){this.posts.push(data);},terminate(){this.terminated=true;},reply(data){this.onmessage({data:{id:this.posts.at(-1).id,...data}});}};
        workers.push(w);return w;
    },{idle:5,timeout:100,...options});
    return {workers,render};
}
test('reuses the worker and processes requests in sequence',async()=>{
    const {workers,render}=harness();
    const a=render({value:'a'}),b=render({value:'b'});
    assert.equal(workers.length,1);assert.equal(workers[0].posts.length,1);
    workers[0].reply({png:'A'});assert.equal(await a,'A');
    assert.equal(workers[0].posts.length,2);workers[0].reply({png:'B'});assert.equal(await b,'B');
});
test('cancelled queued work is never posted',async()=>{
    const {workers,render}=harness();
    const a=render({}),c=new AbortController(),b=render({},[],c.signal);
    c.abort();await assert.rejects(b);workers[0].reply({png:'A'});await a;assert.equal(workers[0].posts.length,1);
});
test('active cancellation does not kill worker or confuse later replies',async()=>{
    const {workers,render}=harness();
    const c=new AbortController(),a=render({},[],c.signal),b=render({});
    c.abort();await assert.rejects(a);workers[0].reply({png:'old'});workers[0].reply({png:'new'});assert.equal(await b,'new');
});
test('restarts after worker failure or job limit',async()=>{
    const {workers,render}=harness({maxJobs:1});
    const a=render({});workers[0].reply({error:'bad'});await assert.rejects(a,/bad/);
    const b=render({});workers[1].reply({png:'B'});assert.equal(await b,'B');assert.ok(workers[1].terminated);
});