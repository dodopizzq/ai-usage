import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const browser=await chromium.launch({channel:'msedge',headless:true})
try {
 const page=await browser.newPage({viewport:{width:336,height:144}})
 page.setDefaultTimeout(5000)
 const url='http://127.0.0.1:4176'
 await mkdir('docs/screenshots',{recursive:true})
 const live={working:true,windows:[{minutes:300,used:22,reset:Date.now()+15240000},{minutes:10080,used:47,reset:Date.now()+349200000}]}
 let data=live
 await page.route('**/usage',r=>r.fulfill({json:data}))
 await page.goto(url)
 await page.waitForSelector('.tile')
 if(live.working)await page.waitForSelector('.working')
 data={working:false,windows:[{minutes:300,used:100,reset:Date.now()+60000},{minutes:10080,used:34,reset:Date.now()+500000000}]}
 await page.reload()
 await page.waitForSelector('[aria-label="Осталось 0%"]')
 await page.waitForSelector('[aria-label="Осталось 66%"]')
 const tips=page.locator('aside')
 assert(!await tips.first().isVisible())
 await page.locator('.tile').first().hover()
 await tips.first().waitFor()
 assert.equal(await tips.first().textContent(),'До сброса 1 мин')
 await page.locator('.tile').last().hover()
 await tips.last().waitFor()
 assert.match(await tips.last().textContent(),/До сброса 5 д/)
 await page.locator('.tile').first().hover()
 assert.equal(await page.locator('.tile .bar .on').count(),13)

 assert(await page.locator('article').isVisible())
 assert.equal(await page.locator('button').count(),1)
 assert.equal(await page.locator('.tile').count(),2)
 await page.emulateMedia({reducedMotion:'reduce'})
 for(const width of [296,320,390]){
   await page.setViewportSize({width,height:104})
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && document.documentElement.scrollHeight<=innerHeight))
 }
 data.windows[0].reset=Date.now()-1
 data.working=true
 await page.locator('.tile').first().hover()
 await page.getByText('Ждём замер').waitFor()
 await page.getByText('Думаю').waitFor()
 data={working:false,windows:[]}
 await page.locator('aside').first().filter({hasText:'Нет данных'}).waitFor()
 await page.getByText('На связи').waitFor()
 assert(await page.locator('.pet').evaluate(el=>el.clientHeight<=74))
 data={working:false,windows:live.windows}
 await page.setViewportSize({width:336,height:144})
 await page.reload()
 await page.waitForSelector('.tile .bar .on')
 await page.mouse.move(1,1)
 await page.screenshot({path:'docs/screenshots/idle.png'})
 data.working=true
 await page.reload()
 await page.waitForSelector('.working')
 await page.screenshot({path:'docs/screenshots/thinking.png'})
 await page.setViewportSize({width:376,height:208})
 await page.locator('.tile').first().hover({position:{x:52,y:61}})
 await tips.first().waitFor()
 await page.screenshot({path:'docs/screenshots/reset.png'})
 await page.setViewportSize({width:336,height:144})
 for(const mood of [1,2,3]){
   if(mood===3)await page.keyboard.press('Enter')
   else await page.locator('.pet').click()
   await page.waitForSelector('[data-mood="'+mood+'"]')
   if(mood===2)await page.screenshot({path:'docs/screenshots/hearts.png'})
 }
 await page.waitForSelector('.working[data-mood="0"]')
 await page.emulateMedia({reducedMotion:'no-preference'})
 await page.locator('.pet').click({clickCount:8,delay:35})
 await page.waitForSelector('[data-mood="4"]')
 assert.equal(await page.locator('.burst b').count(),5)
 assert(await page.locator('.turn').count())
 await page.waitForSelector('.working[data-mood="0"]')
 console.log('OK')
} finally {await browser.close()}
