import {test} from 'node:test';
import {offlineFrameworkAsset,offlineFrameworkVersions} from './framework-offline.mjs';
import assert from 'node:assert/strict';
import {frameworkVersion,frameworkUrl,frameworkClasses,frameworkVersions} from './framework.mjs';
test('only known immutable framework versions can request a remote stylesheet',()=>{
 assert.equal(frameworkVersion('latest'),'standalone');
 assert.equal(frameworkUrl('https://example.com'),null);
 assert.equal(frameworkUrl('3.4.7'),'https://trmnl.com/css/3.4.7/plugins.css');
 assert.equal(frameworkVersions.length,4);
});
test('modern framework context carries orientation, slot and depth; legacy uses basic classes',()=>{
 const profile={width:480,height:800,depth:2};
 assert.deepEqual(frameworkClasses('3.4.7',profile,{key:'quadrant'}),{screen:'screen screen--og screen--2bit screen--portrait',view:'view view--quadrant'});
 assert.deepEqual(frameworkClasses('1.2.0',profile,{key:'full'}),{screen:'screen',view:'view view--full'});
});

test('offline framework asset stays within a deployed PWA subdirectory',()=>{
 assert.deepEqual(offlineFrameworkVersions,['3.4.7']);
 assert.equal(offlineFrameworkAsset('3.4.7','https://example.com/studio/?sample=a/b'),'https://example.com/studio/framework/3.4.7/plugins.css.gz');
 assert.equal(offlineFrameworkAsset('1.2.0','https://example.com/'),null);
});
