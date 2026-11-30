import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runtimeSupported,runtimeCsp,acceptRuntimeMessage} from './framework-runtime.mjs';
test('runtime is opt-in for the bundled release only',()=>{
 assert.equal(runtimeSupported({local:true,version:'3.4.7'}),true);
 assert.equal(runtimeSupported({local:false,version:'3.4.7'}),false);
 assert.equal(runtimeSupported({local:true,version:'3.1.7'}),false);
});
test('CSP denies network and allows only fresh nonced scripts',()=>{
 const csp=runtimeCsp('a'.repeat(32));
 assert.ok(csp.includes("default-src 'none'"));assert.ok(csp.includes("connect-src 'none'"));
 assert.ok(csp.includes("script-src 'nonce-"+'a'.repeat(32)+"'"));
 assert.ok(!csp.includes('unsafe-eval'));assert.throws(()=>runtimeCsp("'; script-src *"));
});
test('runtime messages require the frame, opaque origin, nonce and bounded payload',()=>{
 const source={},nonce='test';
 const data={type:'studio-framework-runtime',nonce,ok:true,body:'<div>Done</div>'};
 assert.ok(acceptRuntimeMessage({source,origin:'null',data},source,nonce));
 assert.equal(acceptRuntimeMessage({source:{},origin:'null',data},source,nonce),false);
 assert.equal(acceptRuntimeMessage({source,origin:'https://example.com',data},source,nonce),false);
 assert.equal(acceptRuntimeMessage({source,origin:'null',data:{...data,nonce:'wrong'}},source,nonce),false);
 assert.equal(acceptRuntimeMessage({source,origin:'null',data:{...data,body:'x'.repeat(4000001)}},source,nonce),false);
});
