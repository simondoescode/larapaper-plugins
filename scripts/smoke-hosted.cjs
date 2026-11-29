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
        assert.ok((await page.title()).includes('LaraPaper Plugin Editor'));
        console.log('Hosted smoke: onboarding, example navigation and browser Blade rendering passed.');
    } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
