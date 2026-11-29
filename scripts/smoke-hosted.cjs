const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
    const browser=await chromium.launch({headless:true});
    try {
        const page=await browser.newPage();
        await page.goto('http://127.0.0.1:8080/?sample=example-daily-brief/busy',{waitUntil:'domcontentloaded'});
        await page.getByRole('heading',{name:'Build better e-ink plugins'}).waitFor({timeout:90000});
        await page.getByRole('button',{name:'Skip',exact:true}).click();
        await page.getByRole('heading',{name:'Widget setup'}).waitFor();
        const frame=page.locator('.screen iframe').first();
        await frame.waitFor({timeout:90000});
        await page.frameLocator('.screen iframe').first().getByText('Team catch-up',{exact:true}).waitFor({timeout:90000});
        await page.getByRole('button',{name:'Help and getting started'}).click();
        await page.getByRole('heading',{name:'Build better e-ink plugins'}).waitFor();
        await page.getByRole('button',{name:/Energy dashboard.*static energy/i}).click();
        await page.frameLocator('.screen iframe').first().getByText('Energy overview',{exact:true}).waitFor({timeout:90000});
        assert.ok((await page.title()).includes('LaraPaper Studio'));
        await page.getByRole('button',{name:'Display settings'}).click();
        await page.getByText('Device and diagnostics',{exact:true}).waitFor();
        await page.keyboard.press('Escape');
        await page.getByRole('button',{name:'Command palette'}).click();
        await page.getByRole('dialog').getByRole('textbox',{name:'Search commands'}).fill('search workspace');
        await page.keyboard.press('Enter');
        await page.getByRole('dialog').getByText('Search workspace',{exact:true}).waitFor();
        await page.getByRole('textbox',{name:'Find text'}).fill('Energy overview');
        await page.getByText(/example-energy-dashboard\/full.blade.php:/).first().waitFor({timeout:90000});
        await page.getByRole('button',{name:'Close',exact:true}).click();
        await page.getByRole('button',{name:'Code only',exact:true}).click();
        await page.locator('.preview-pane').waitFor({state:'hidden'});
        await page.getByRole('button',{name:'Workbench',exact:true}).click();
        await page.locator('.preview-pane').waitFor({state:'visible'});
        await page.getByRole('button',{name:'Open settings.yml',exact:true}).click();
        await page.getByRole('tab',{name:'settings.yml',exact:true}).waitFor();
        // A separate viewport validates the compact controls and horizontal bounds.
        await page.setViewportSize({width:390,height:844});
        await page.getByRole('button',{name:'Display settings'}).click();
        await page.getByText('Device and diagnostics',{exact:true}).waitFor();
        await page.keyboard.press('Escape');
        await page.getByRole('navigation',{name:'Mobile workspace'}).getByRole('button',{name:'Code',exact:true}).click();
        await page.locator('.source-pane').waitFor({state:'visible'});
        await page.getByRole('navigation',{name:'Mobile workspace'}).getByRole('button',{name:'Preview',exact:true}).click();
        await page.locator('.preview-pane').waitFor({state:'visible'});
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Mobile page overflows horizontally');
        // The active service worker must have completed its initial atomic cache.
        await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
        await page.waitForFunction(()=>!!navigator.serviceWorker.controller,undefined,{timeout:90000});
        await page.context().setOffline(true);
        await page.reload({waitUntil:'domcontentloaded'});
        await page.frameLocator('.screen iframe').first().getByText('Energy overview',{exact:true}).waitFor({timeout:90000});
        await page.context().setOffline(false);
        console.log('Hosted smoke: search, command palette, mobile controls and offline reload passed.');
        console.log('Hosted smoke: onboarding, example navigation and browser Blade rendering passed.');
    } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
