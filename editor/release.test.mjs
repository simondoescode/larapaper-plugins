import {test} from 'node:test';
import assert from 'node:assert/strict';
import {availableExamples,version,onboardingKey} from './release.mjs';
test('release version and onboarding key are consistent',()=>{assert.equal(version,'1.0.0');assert.ok(onboardingKey.endsWith('-v1'));});
test('examples only link to available plugins with fixture states',()=>{
    const catalog=[{key:'example-daily-brief',states:[{sample:'example-daily-brief/busy'}]},{key:'example-energy-dashboard',states:[]}];
    assert.equal(availableExamples(catalog).length,1);
    assert.equal(availableExamples(catalog)[0].plugin,catalog[0]);
    assert.deepEqual(availableExamples([]),[]);
});