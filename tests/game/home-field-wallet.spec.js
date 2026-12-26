import { test, expect } from '@playwright/test';
import { api, createSession, resetDevDb } from './e2e-helpers.js';
import { captureScreenshot, assertImagesLoaded, assertNoHorizontalOverflow } from './screenshot-capture.js';

async function openPilot(page) {
  await page.goto('/home');
  await expect(page).toHaveURL(/\/home$/);
}

const wallet = '[data-page=wallet]';
const bundle = '.home-wallet-bundle';
const intent = '**/api/wallet/purchase-intents';
async function setup(page, request, lang = 'en', telegram = false, profile = null) {
  await page.route('**/api/bootstrap', async route => {
    const response = await route.fetch();
    const json = await response.json();
    json.data.homeField.enabled = true;
    profile?.(json.data);
    await route.fulfill({ response, json });
  });
  page.setDefaultTimeout(8000);
  await resetDevDb(request);
  const { sessionKey, player } = await createSession(request, { username: 'grove', lang });
  await api(request, sessionKey, '/api/active-character', 'PUT', { mushroomId: 'thalla' });
  await page.addInitScript(({ sessionKey, lang, telegram }) => {
    localStorage.setItem('sessionKey', sessionKey);
    localStorage.setItem('mushroomPreferredLang', lang);
    window.open = (...args) => { window.checkout = args; };
    if (telegram) window.Telegram = { WebApp: {
      BackButton: { onClick(fn) { window.back = fn; }, offClick() {}, show() {}, hide() {} },
      openInvoice(url, callback) { window.invoice = { url, callback }; }
    } };
  }, { sessionKey, lang, telegram });
  return { get: () => api(request, sessionKey, '/api/bootstrap'), player };
}
async function enter(page) {
  await openPilot(page);
  await expect(page.getByTestId('home-field-stage')).toHaveAttribute('aria-busy','false');
  await page.addStyleTag({ content: ':root { --tg-content-safe-area-inset-top: 24px; --tg-safe-area-inset-bottom: 12px; --tg-content-safe-area-inset-left: 4px; --tg-safe-area-inset-right: 4px; }' });
  await page.getByTestId('field-wallet').click();
}
async function shot(page, name) {
  const dialog = page.getByRole('dialog');
  await expect(dialog).toHaveCount(1);
  await expect(dialog.locator('header button')).toHaveCount(1);
  await dialog.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
  await assertImagesLoaded(page);
  await assertNoHorizontalOverflow(page);
  const layout = await dialog.evaluate(el => {
    const r = el.getBoundingClientRect();
    const back = el.querySelector("header button").getBoundingClientRect();
    if (back.right > r.right || back.left < r.left) throw Error("Back clipped");
    const panel = el.querySelector('.field-panel:not([style*="display: none"])');
    const blocked = [...el.querySelectorAll('button,a,select')].filter(b => {
      const q = b.getBoundingClientRect();
      if (!q.width || q.top < r.top || q.bottom > r.bottom) return false;
      return q.height < 44 || !b.contains(document.elementFromPoint(q.x+q.width/2,q.y+q.height/2));
    }).map(b => b.textContent);
    return { top:r.top, edge:Math.min(innerWidth-r.right,r.left,innerHeight-r.bottom),
      blocked, excess:panel.scrollWidth-panel.clientWidth, scrollY };
  });
  console.log(name,layout);
  await captureScreenshot(page,process.env.FIELD_WALLET_OUTPUT || '.agent/tasks/home-field-h8/raw/frames',name+'.png',{description:'H8 '+name,fullPage:false});
  expect(layout.top).toBeGreaterThanOrEqual(34);
  expect(layout.edge).toBeGreaterThanOrEqual(14);
  expect(layout.blocked).toEqual([]);
  expect(layout.excess).toBe(0);
  expect(layout.scrollY).toBe(0);
}
for (const [width,height] of [[348,620],[390,844],[375,667],[1280,800],[1440,900]]) {
  test.describe(String(width), () => {
    test.use({ viewport:{ width,height }, hasTouch:width<720 });
    for (const lang of ['ru','en']) test('[Req 4-X/Y/Z, 14-F, 15-J] H8 '+lang+' preview and cancel', async ({ page, request }) => {
      await setup(page,request,lang,true);
      if (width===375) await page.emulateMedia({ reducedMotion:'reduce' });
      const writes=[];
      page.on('request',r=>{ if (r.method()==='POST' && /api\/(assets|wallet)/.test(r.url())) writes.push(r.url()); });
      await page.route(intent, r=>r.abort());
      await enter(page);
      const activate = l=>width<720 ? l.tap() : l.click();
      const first=page.locator(bundle).first();
      const save=label=>shot(page,width+'-'+lang+'-'+label);
      await expect(page.locator(bundle)).toHaveCount(3);
      await expect(page.locator('.purse-links a')).toHaveCount(2);
      await expect(page.locator('dialog header button')).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(page.locator('.purse-tabs button').first()).toBeFocused();
      await save('wallet');
      await activate(first);
      await expect(page.getByTestId('wallet-confirm')).toBeInViewport({ratio:1});
      await save('confirm');
      await page.keyboard.press('Escape');
      await expect(first).toBeFocused();
      await activate(page.getByTestId('wallet-skins'));
      const skin=page.getByTestId('skin-action');
      await expect(skin).toBeVisible();
      await expect(page.locator('.catalog article .forest-portrait').first()).toHaveCSS('background-color','rgb(250, 244, 223)');
      await save('skins');
      const preview=page.locator('.catalog-view').first();
      await activate(preview);
      await expect(page.locator('.catalog-preview .forest-portrait')).toBeVisible();
      await save('preview');
      await page.goBack();
      await expect(preview).toBeFocused();
      await activate(skin);
      await expect(page.getByTestId('wallet-confirm')).toHaveCount(0);
      await expect(page.getByTestId('wallet-topup')).toBeEnabled();
      await save('low');
      await page.evaluate(()=>window.back());
      await expect(skin).toBeFocused();
      await page.locator('dialog select:visible').selectOption('kirt');
      if(width===375){
        await page.setViewportSize({width:667,height:375});
        await expect(page.locator('dialog header button')).toBeInViewport({ratio:1});
        await expect(page.locator('dialog')).toHaveCSS('animation-name','none');
        await page.setViewportSize({width,height});
      }
      await page.goBack();
      await expect(page.getByTestId('wallet-skins')).toBeFocused();
      await page.goBack();
      await expect(page.getByTestId('field-wallet')).toBeFocused();
      expect(writes).toEqual([]);
    });
  });
}

test('[Req 4-Z] H8 web retry, unavailable setup, rejection and checkout', async ({page,request})=>{
  const { get }=await setup(page,request);
  const before=await get();
  let release;
  const hold=new Promise(resolve=>{ release=resolve; });
  await page.route('**/api/wallet/bundles*',async r=>{
    await hold;
    await r.fulfill({json:{success:true,data:[]}});
  },{times:1});
  const calls=[];
  await page.route(intent,async r=>{
    const body=r.request().postDataJSON();
    calls.push(body);
    expect(body.surface).toBe('web');
    const checkout=body.provider==='btcpay' ? {checkoutUrl:'https://checkout.example/mock'} : {setupRequired:true};
    if(calls.length===2) return r.fulfill({status:400,json:{success:false,error:'rejected'}});
    await r.fulfill({json:{success:true,data:{status:'pending',checkout}}});
  });
  await enter(page);
  await expect(page.locator(wallet+' [role=status]').first()).toContainText(/Loading/i);
  release();
  await expect(page.locator(wallet)).toContainText('Bundles are unavailable');
  await shot(page,'empty');
  await page.locator(wallet+' > button').first().click();
  for (const [provider,result] of [['nowpayments','method unavailable'],['nowpayments','unsuccessful'],['btcpay','Checkout opened']]){
    await page.locator('dialog select').selectOption(provider);
    await page.locator(bundle).first().click();
    await expect(page.locator('.purse-review')).toContainText('$1.00');
    await page.getByTestId('wallet-confirm').click();
    await expect(page.locator('.purse-result')).toContainText(result);
    await expect(page.locator('.purse-result')).toBeFocused();
    await shot(page,'web-'+calls.length);
    await page.goBack();
    await expect(page.locator(bundle).first()).toBeFocused();
  }
  expect(calls.map(c=>c.provider)).toEqual(['nowpayments','nowpayments','btcpay']);
  expect(await page.evaluate(()=>window.checkout)).toEqual(['https://checkout.example/mock','_blank','noopener,noreferrer']);
  expect((await get()).wallet.balances).toEqual(before.wallet.balances);
});

test('[Req 4-Y/Z] H8 Telegram cancelled, pending, duplicate webhook and reload', async ({page,request})=>{
  const {get}=await setup(page,request,'en',true);
  const before=(await get()).wallet.balances.soft_coin;
  const calls=[];
  let purchase;
  await page.route(intent,async r=>{
    const req=r.request();
    expect(req.postDataJSON()).toMatchObject({provider:'telegram_stars',surface:'telegram_mini_app'});
    calls.push(req.headers()['idempotency-key']);
    // Local SQLite intent, no payment credentials. Replace the checkout before it reaches the client.
    const response=await r.fetch();
    const json=await response.json();
    purchase=json.data;
    purchase.checkout={invoiceLink:'https://example.invalid/mock'};
    await r.fulfill({response,json});
  });
  await enter(page);
  for (const [status,label] of [['cancelled','Payment cancelled'],['pending','waiting for confirmation']]){
    await page.locator(bundle).first().click();
    await page.getByTestId('wallet-confirm').evaluate(b=>{b.click();b.click();});
    await expect(page.locator('.purse-result')).toContainText('Checkout opened');
    expect(await page.evaluate(()=>window.invoice.url)).toBe('https://example.invalid/mock');
    await page.evaluate(s=>window.invoice.callback(s),status);
    await expect(page.locator('.purse-result')).toContainText(label);
    expect((await get()).wallet.balances.soft_coin).toBe(before);
    await shot(page,status);
    if(status==='cancelled') {
      await page.keyboard.press('Escape');
      await expect(page.locator(bundle).first()).toBeFocused();
    }
  }
  expect(calls).toHaveLength(2);
  expect(new Set(calls).size).toBe(2);
  for(const key of calls) expect(key).toMatch(/^wallet-purchase:/);
  for(let n=0;n<2;n++){
    const res=await request.post('/api/bot/webhook',{data:{update_id:8100+n,message:{
      message_id:1,date:Math.floor(Date.now()/1000),successful_payment:{
        currency:purchase.priceCurrency,total_amount:purchase.priceAmount,invoice_payload:purchase.id,
        telegram_payment_charge_id:'tg-h8-mock'
      }
    }}});
    expect(res.ok()).toBeTruthy();
  }
  await page.route('**/api/bootstrap',r=>r.abort(),{times:1});
  await page.evaluate(async()=>{await window.invoice.callback('paid');await window.invoice.callback('paid');});
  await expect(page.locator('[data-page=checkout] [role=alert]')).toContainText('Unable to refresh');
  await page.getByRole('button',{name:'Refresh balance'}).click();
  const balance=String(before+purchase.walletAmount);
  await expect(page.locator('.purse-result')).toContainText('Payment confirmed');
  await expect(page.locator('[data-page=checkout] > p').first()).toContainText(balance);
  await shot(page,'paid');
  await page.goBack();
  await expect(page.getByTestId('wallet-balance')).toHaveText(balance);
  await page.reload();
  await expect(page.getByTestId('field-wallet')).toContainText(balance);
  expect((await get()).wallet.balances.soft_coin).toBe(Number(balance));
});

test('[Req 4-X/Y, 14-F] H8 direct buy, pack and ownership', async ({page,request})=>{
  const {player,get}=await setup(page,request);
  const grant=await request.post('/api/admin/support/actions/wallet-grant',{
    headers:{authorization:'Bearer e2e-support','x-support-actor-id':'e2e-wallet'},
    data:{playerId:player.id,amount:5000,reason:'wallet_test',note:'isolated wallet test'}
  });
  expect(grant.ok()).toBeTruthy();
  const before=await get();
  const [direct,random]=before.progression.thalla.portraits.filter(p=>!p.unlocked && p.purchaseAvailable);
  await enter(page);
  const canvas=await page.locator('canvas').elementHandle();
  await page.getByTestId('wallet-skins').click();
  await expect(page.locator('.purse-pack')).toHaveCount(0);
  const card=page.locator('[data-skin="'+direct.id+'"]');
  await card.click();
  const action=page.getByTestId('skin-action');
  await action.click();
  const confirm=page.getByTestId('wallet-confirm');
  await expect(confirm).toHaveText('Buy and equip');
  await shot(page,'purchase');
  await confirm.click();
  await expect(page.locator('.purse-result')).toHaveText('Skin purchased and equipped.');
  await page.keyboard.press('Escape');
  await expect(action).toBeFocused();
  await expect(card).toContainText('Equipped');
  await expect(card).toHaveAttribute('aria-current','true');
  const after=await get();
  expect(after.progression.thalla.activePortrait).toBe(direct.id);
  expect(after.progression.thalla.mycelium).toBe(before.progression.thalla.mycelium);
  expect(after.activeMushroomId).toBe(before.activeMushroomId);
  expect(after.wallet.balances.soft_coin).toBe(5000-direct.price);
  expect(await canvas.evaluate(node=>node.isConnected)).toBeTruthy();
  await shot(page,'equipped');

  let rolls=0;
  await page.route('**/api/bootstrap',async r=>{
    const response=await r.fetch();
    const json=await response.json();
    const b=json.data;
    b.homeField.enabled=true;
    b.assetAcquisition.gachaEnabled=true;
    Object.assign(b.progression.thalla.portraits.find(p=>p.id===random.id),{
      rollAvailable:!rolls, purchaseAvailable:false, packId:'sample', owned:!!rolls, unlocked:!!rolls
    });
    b.wallet.balances.soft_coin-=rolls*10;
    const pack={id:'sample',name:'Forest',status:'active',rollPriceAmount:10,items:[
      {assetId:random.assetId,rarity:'rare',dropWeight:100}
    ]};
    b.assetPacks=[pack,{...pack,id:'extra',name:'Extra',duplicatePolicy:{enabled:true},duplicateCopies:5,
      burn:{rules:[{id:'exchange',sourceRarity:'rare',sourceCount:5,ready:true}]}}];
    await r.fulfill({response,json});
  });
  await page.route('**/api/assets/packs/sample/roll',async r=>{
    rolls++;
    expect(r.request().headers()['idempotency-key']).toMatch(/^asset-roll:/);
    await r.fulfill({json:{success:true,data:{roll:{id:'mock'},rollResult:{assetName:random.name,rarity:'rare'}}}});
  });
  // Use a short viewport so the compact storefront still exercises scroll restoration.
  await page.setViewportSize({width:390,height:667});
  await enter(page);
  await page.getByTestId('wallet-skins').click();
  const roll=page.locator('[data-pack-id=sample] button');
  await page.locator('[data-page=shop]').evaluate(el=>{el.scrollTop=el.scrollHeight;});
  await roll.evaluate(el=>el.scrollIntoView({block:"center"}));
  const scroll=()=>page.locator('[data-page=shop]').evaluate(el=>el.scrollTop);
  const y=await scroll();
  expect(y).toBeGreaterThan(0);
  await shot(page,'packs');
  await roll.click();
  await page.goBack();
  await expect(roll).toBeFocused();
  expect(await scroll()).toBe(y);
  expect(rolls).toBe(0);
  await roll.click();
  await expect(page.locator('.purse-review')).toContainText('10 Spore');
  await confirm.click();
  await expect(page.locator('.purse-result')).toContainText(random.name.en);
  await shot(page,'rolled');
  await page.goBack();
  await expect(roll).toHaveCount(0);
  await expect(page.locator('[data-pack-id=extra] button')).toHaveCount(2);
  await expect(page.getByTestId('wallet-balance')).toHaveText(String(4990-direct.price));
  expect(rolls).toBe(1);
  await page.locator('[data-pack-action=burn]').click();
  await expect(page.locator('.purse-review')).toContainText('Burn 5');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-pack-action=burn]')).toBeFocused();
});

test('[Req 4-X, 14-F] buy from the shop preview and return to the same tile', async ({page, request}) => {
  await page.setViewportSize({width:348,height:620});
  const {player,get}=await setup(page,request,'ru');
  const grant=await request.post('/api/admin/support/actions/wallet-grant',{
    headers:{authorization:'Bearer e2e-support','x-support-actor-id':'e2e-wallet'},
    data:{playerId:player.id,amount:5000,reason:'wallet_test',note:'isolated preview test'}
  });
  expect(grant.ok()).toBeTruthy();
  const before=await get();
  await openPilot(page);
  await page.getByTestId('field-menu').click();
  await page.getByTestId('field-shop').click();
  const balance=page.getByTestId('catalog-balance');
  await expect(balance).toHaveText('5000');
  const tiles=page.locator('[data-page=shop] article');
  const first=tiles.first();
  const second=tiles.nth(1);
  const buy=page.getByTestId('skin-action');
  const id=await first.locator('[data-skin]').getAttribute('data-skin');
  const item=before.progression.thalla.portraits.find(p=>p.id===id);
  const rect=await first.boundingBox();
  const next=await second.boundingBox();
  expect(next.y).toBe(rect.y);
  expect(next.x).toBeGreaterThan(rect.x+rect.width);
  await expect(buy).toBeInViewport({ratio:1});
  await expect(buy).toContainText(String(item.price));
  const view=page.locator('.skin-line .catalog-view');
  await view.click();
  await expect(balance).toHaveCount(0);
  const fitting=page.locator('.catalog-preview');
  await expect(fitting.locator('.skin-tile')).toHaveCount(3);
  await fitting.locator('[aria-current=true]').click();
  await expect(fitting.getByTestId('skin-action')).toHaveText('Надет');
  await fitting.locator('.skin-tile').nth(1).click();
  await expect(fitting.locator('[aria-current=true]')).toHaveAttribute('data-skin','default');
  await expect(fitting.locator('.skin-stage img')).toHaveAttribute('src',before.progression.thalla.portraits.find(p=>p.id==='2').path);
  await fitting.locator('.skin-tile').first().click();
  const submit=page.locator('.catalog-preview .squad-gold');
  await submit.click();
  expect((await get()).wallet.balances.soft_coin).toBe(5000);
  await page.getByTestId('wallet-confirm').click();
  await expect(page.locator('.purse-result')).toContainText('Облик куплен и надет');
  const back=page.locator('dialog > header button');
  await back.click();
  await expect(page.locator('.catalog-preview [aria-current=true]')).toHaveAttribute('data-skin',id);
  await back.click();
  await expect(view).toBeFocused();
  await expect(balance).toHaveText(String(5000-item.price));
  await expect(view).toBeInViewport({ratio:1});
  await expect(first.locator('[data-skin]')).toHaveAttribute('data-skin',id);
  await expect(first.locator('.skin-active')).toHaveText('Надет');
  expect((await get()).wallet.balances.soft_coin).toBe(5000-item.price);
});

for (const [width,height,lang] of [[375,667,'ru'],[1280,800,'en']]) {
  test('[Req 4-X/Y, 14-F] top-up keeps the selected skin from both entries '+lang, async ({page,request}) => {
    await page.setViewportSize({width,height});
    const {get}=await setup(page,request,lang,true);
    const before=await get();
    const writes=[];
    page.on('request',req=>{ if (req.method()==='POST' && /assets|purchase-intents/.test(req.url())) writes.push(req.url()); });
    await enter(page);
    const back=page.locator('dialog > header button');
    for (const via of ['wallet','menu']) {
      if (via==='wallet') await page.getByTestId('wallet-skins').click();
      else {
        await page.getByTestId('field-menu').click();
        await page.getByTestId('field-shop').click();
      }
      const shop=page.locator('[data-page=shop]');
      const buy=shop.getByTestId('skin-action');
      const selected=shop.locator('[data-skin][aria-pressed=true]');
      await expect(buy).toContainText(lang==='ru'?'Проверить цену':'Check price');
      const id=await selected.getAttribute('data-skin');
      const name=await selected.locator('strong').innerText();
      const position=await shop.evaluate(el=>el.scrollTop);
      await buy.click();
      await page.getByTestId('wallet-topup').click();
      const panel=page.locator(wallet+':visible');
      const choices=panel.locator(bundle);
      await expect(panel.locator('.purse-review')).toContainText(name);
      await expect(panel.locator('.purse-estimate')).toContainText('500');
      await expect(choices).toHaveCount(3);
      await expect(choices.nth(0)).toContainText(lang==='ru'?'Не хватит 400':'Short by 400');
      await expect(choices.nth(1)).toContainText(lang==='ru'?'Останется 50':'Left 50');
      await expect(choices.nth(2)).toContainText(lang==='ru'?'Останется 700':'Left 700');
      await expect(page.getByTestId('wallet-confirm')).toHaveCount(0);
      await shot(page,width+'-'+lang+'-topup-'+via);
      await choices.nth(1).click();
      const review=page.locator('[data-page=checkout]');
      await expect(review).toContainText(name);
      await expect(review).toContainText('550');
      await expect(review).toContainText('5 XTR');
      await expect(review).toContainText('Telegram');
      await shot(page,width+'-'+lang+'-bundle-'+via);
      await back.click();
      await expect(choices.nth(1)).toBeFocused();
      await back.click();
      await expect(buy).toBeFocused();
      expect(await shop.evaluate(el=>el.scrollTop)).toBe(position);
      await expect(selected).toHaveAttribute('data-skin',id);
      await back.click();
      await expect(page.getByTestId(via==='wallet'?'wallet-skins':'field-shop')).toBeFocused();
      await back.click();
    }
    expect(writes).toEqual([]);
    expect((await get()).wallet.balances.soft_coin).toBe(before.wallet.balances.soft_coin);
  });
}

for (const [width,height] of [[348,620],[1440,900]]) {
  for (const lang of ['ru','en']) test('[Req 14-F] catalog portraits ' + width + ' ' + lang, async ({ page,request }) => {
    await page.setViewportSize({width,height});
    const { get } = await setup(page,request,lang);
    const { progression } = await get();
    await enter(page);
    await page.getByTestId('wallet-skins').click();
    const panel = page.locator('[data-page=shop]');
    const balance = page.locator('dialog > header .catalog-balance');
    await expect(balance).toHaveText('0');
    await expect(balance).toBeInViewport({ratio:1});
    const title = await page.locator('dialog > header h2').boundingBox();
    expect((await balance.boundingBox()).x).toBeGreaterThanOrEqual(title.x+title.width-1);
    const fighters = await panel.locator('select option').evaluateAll(nodes => nodes.map(node => node.value));
    expect(fighters).toHaveLength(6);
    for (const id of fighters) {
      await panel.locator('select').selectOption(id);
      const images = panel.locator('article .forest-portrait');
      await expect(images).toHaveCount(progression[id].portraits.length);
      await panel.evaluate(el => { el.scrollTop = 0; });
      const active = panel.locator('.skin-tile[aria-current=true]');
      await expect(active).toHaveCount(1);
      await expect(active).toHaveAttribute('data-skin',progression[id].activePortrait || 'default');
      await expect(active.locator('.skin-active')).toHaveText(lang==='ru'?'Надет':'Equipped');
      await expect(panel.locator('.skin-tile[aria-pressed=true]')).toHaveCount(1);
      await expect(panel.getByTestId('skin-action')).toHaveCount(1);
      const name = [width,lang,'catalog',id].join('-');
      await shot(page,name);
      for (const buy of await panel.locator('.squad-gold').all()) {
        const label = await buy.locator('span').first().boundingBox();
        const price = await buy.locator('.catalog-price').boundingBox();
        expect(label.x + label.width,name).toBeLessThan(price.x);
        expect(Math.abs(label.y + label.height/2 - price.y - price.height/2),name).toBeLessThan(1);
      }
      const visible = await images.evaluateAll(nodes => nodes.map(img => {
        const {width,height} = img.getBoundingClientRect();
        const scale = Math.max(width/img.naturalWidth,height/img.naturalHeight);
        return { id:img.dataset.portrait, anchor:getComputedStyle(img).objectPosition, fraction:height/(scale*img.naturalHeight) };
      }));
      for (const crop of visible) {
        expect(crop.anchor,name).toBe(crop.id === '1' ? '50% 33%' : '50% 0%');
        expect(crop.fraction,name).toBeGreaterThanOrEqual(.55);
      }
      if (width === 348 && visible.length > 2) {
        await panel.evaluate(el => { el.scrollTop = el.scrollHeight; });
        await expect(images.last()).toBeInViewport({ratio:1});
        await shot(page,name+'-last');
      }
    }
  });
}

test('[Req 14-I] Wallet opens a temporary frame and Back restores the tile without writing', async ({page,request}) => {
  await setup(page,request,'en',true);
  const writes=[];
  page.on('request',req=>{
    if(req.method()==='POST' && /assets|game-run|purchase-intents/.test(req.url())) writes.push(req.url());
  });
  await enter(page);
  const shortcut=page.getByTestId('wallet-skins');
  await shortcut.click();
  await page.getByTestId('catalog-frames').click();
  const tile=page.locator('.catalog-view').last();
  await tile.click();
  const status=page.locator('.frame-status');
  await expect(status).toContainText('Amber Leaves');
  await expect(status).toContainText('Preview only');
  await expect(page.locator('[data-choice=C]')).toContainText('✓');
  await page.locator('[data-choice=A]').click();
  await expect(status).toContainText('Mycelium');
  await expect(status).toContainText('Preview only');
  await expect(page.getByTestId('frame-action')).toHaveCount(0);
  await page.evaluate(()=>window.back());
  await expect(tile).toBeFocused();
  await page.goBack();
  await expect(shortcut).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('field-wallet')).toBeFocused();
  expect(writes).toEqual([]);
});

test('[Req 14-F] showcase keeps the equipped tile while browsing and only equips on request', async ({page, request}) => {
  await page.setViewportSize({width:348,height:620});
  const { get, player } = await setup(page,request,'ru');
  const grant = await request.post('/api/admin/support/actions/wallet-grant', {
    headers: { authorization:'Bearer e2e-support','x-support-actor-id':'e2e-wallet' },
    data: {playerId:player.id,amount:5000,reason:'wallet_test',note:'Local showcase test'}
  });
  expect(grant.ok()).toBe(true);
  await enter(page);
  await page.getByTestId('wallet-skins').click();
  const shop = page.locator('[data-page=shop]');
  const current = shop.locator('.skin-tile[aria-current=true]');
  const selected = shop.locator('.skin-tile[aria-pressed=true]');
  await expect(current).toHaveAttribute('data-skin','default');
  const rect = await current.boundingBox();
  const other = await selected.boundingBox();
  expect(rect.width).toBeCloseTo(other.width,0);
  expect(rect.height).toBeCloseTo(other.height,0);
  const mark = await current.locator('.skin-active').boundingBox();
  expect(mark.y + mark.height).toBeLessThanOrEqual((await shop.locator('.skin-command').boundingBox()).y);
  await current.click();
  await expect(shop.getByTestId('skin-action')).toHaveAttribute('aria-disabled','true');
  await shop.locator('.catalog-view').click();
  const preview = page.locator('[data-page=preview]');
  await expect(preview.locator('.skin-tile[aria-pressed=true]')).toHaveAttribute('data-skin','default');
  await preview.locator('[data-skin="2"]').click();
  await page.goBack();
  await expect(selected).toHaveAttribute('data-skin','2');
  await expect(current).toHaveAttribute('data-skin','default');
  await shot(page,'browse');
  const before = await get();
  expect(before.wallet.balances.soft_coin).toBe(5000);
  await shop.getByTestId('skin-action').click();
  await page.getByTestId('wallet-confirm').click();
  await expect(page.locator('.purse-result')).toContainText('Облик куплен и надет');
  await page.goBack();
  await expect(current).toHaveAttribute('data-skin','2');
  await expect(selected).toHaveAttribute('data-skin','2');
  await shop.locator('[data-skin=default]').click();
  const funds = (await get()).wallet.balances.soft_coin;
  await expect(shop.getByTestId('skin-action')).toHaveText('Надеть');
  await shop.getByTestId('skin-action').click();
  await expect(current).toHaveAttribute('data-skin','default');
  await expect(shop.locator('.skin-active')).toHaveCount(1);
  const after = await get();
  expect(after.progression.thalla.activePortrait).toBe('default');
  expect(after.wallet.balances.soft_coin).toBe(funds);
});

for (const [width,height,lang,via] of [[375,667,'ru','wallet'],[1280,800,'en','menu']]) {
  test('[Req 14-I] independent frame status, preview, recovery and purchase via '+via, async ({page,request}) => {
    await page.setViewportSize({width,height});
    const edge='frame.mushroom_edge', offer='frame.mycelium', demo='frame.amber_leaves';
    const item={assetId:offer,access:'offer',canAcquire:true,price:500,currencyCode:'soft_coin',offerVersion:'initial'};
    const catalog={selectedId:edge,items:[{assetId:edge,access:'default',owned:true,canEquip:true},item]};
    let balance=0;
    const writes=[];
    await setup(page,request,lang,true,data=>{
      data.windowFrames=catalog;
      data.wallet.balances.soft_coin=balance;
    });
    const read='**/api/assets/frames';
    await page.route(read,r=>r.fulfill({json:{success:true,data:catalog}}));
    await page.route('**/api/assets/'+offer+'/purchase',r=>{
      writes.push(r.request().postDataJSON().offerVersion);
      if (writes.length===1) {
        Object.assign(item,{price:510,offerVersion:'new'});
        return r.fulfill({status:409,json:{success:false}});
      }
      Object.assign(item,{canAcquire:false,owned:true,canEquip:true});
      balance-=item.price;
      return r.abort();
    });
    await page.route('**/api/assets/'+offer+'/equip',r=>{
      writes.push('equip');
      catalog.selectedId=offer;
      return r.fulfill({json:{success:true,data:{}}});
    });
    if (via==='wallet') {
      await enter(page);
      await page.getByTestId('wallet-skins').click();
    } else {
      await openPilot(page);
      await page.getByTestId('field-menu').click();
      await page.getByTestId('field-shop').click();
    }
    await page.getByTestId('catalog-frames').click();
    await page.locator('.catalog-view').first().click();
    const status=page.locator('.frame-status:visible');
    const action=page.locator('[data-testid=frame-action]:visible');
    const saved=/Установлено|Equipped/;
    const preview=/Только примерка|Preview only/;
    await expect(status).toContainText(saved);
    await expect(status).not.toContainText(preview);
    await page.locator('[data-result=loss]').click();
    await expect(status).toContainText(saved);
    await shot(page,width+'-'+lang+'-frame-saved');
    await page.locator('[data-choice=B]').click();
    await expect(status).toContainText(/Рамка недоступна|Frame unavailable/);
    await expect(action).toHaveCount(0);
    await page.locator('[data-choice=A]').click();
    await action.click();
    await page.getByTestId('wallet-topup').click();
    const panel=page.locator(wallet+':visible');
    await expect(panel.locator('.purse-review')).toContainText(lang==='ru'?'Мицелий':'Mycelium');
    await expect(panel.locator(bundle).nth(1)).toContainText(lang==='ru'?'Останется 50':'Left 50');
    await shot(page,width+'-'+lang+'-frame-topup');
    expect(writes).toEqual([]);
    balance=550;
    await page.goBack();
    await expect(action).toBeFocused();
    await expect(page.locator('[data-choice=A]')).toHaveAttribute('aria-pressed','true');
    await expect(page.locator('[data-result=loss]')).toHaveAttribute('aria-pressed','true');
    await action.click();
    await expect(page.locator('.frame-bill')).toContainText('550');
    await action.click();
    await expect(status).toContainText(/изменилась|changed/);
    await expect(action).toContainText('510');
    expect(writes).toEqual(['initial']);
    await page.route(read,r=>r.abort(),{times:1});
    await action.click();
    await expect(status).toContainText(/проверить|verify/);
    await expect(action).toHaveCount(0);
    catalog.items.push({assetId:demo,access:'preview'});
    await page.locator('[data-page=checkout] button').click();
    await expect(status).toContainText(/Куплено|Purchased/);
    expect(balance).toBe(40);
    expect(catalog.selectedId).toBe(edge);
    await expect(action).toHaveText(/Установить|Equip/);
    await action.click();
    await expect(status).toContainText(saved);
    await expect(status).not.toContainText(/Куплено|Purchased/);
    await page.goBack();
    await page.locator('[data-choice=C]').click();
    await expect(status).toContainText(/Бесплатно|Free/);
    await page.locator('[data-choice=B]').click();
    await expect(status).toContainText(preview);
    await expect(action).toHaveCount(0);
    expect(writes).toEqual(['initial','new','equip']);
  });
}

test('[Req 4-X, 14-F] verify ownership before retry after a lost skin response',async ({page,request})=>{
  const {player,get}=await setup(page,request);
  const grant=await request.post('/api/admin/support/actions/wallet-grant',{
    headers:{authorization:'Bearer e2e-support','x-support-actor-id':'e2e-wallet'},
    data:{playerId:player.id,amount:550,reason:'wallet_test',note:'Lost response'}
  });
  expect(grant.ok()).toBe(true);
  let writes=0;
  await page.route('**/api/assets/*/purchase',async r=>{
    writes++;
    expect((await r.fetch()).ok()).toBe(true);
    await r.abort();
  });
  await enter(page);
  await page.getByTestId('wallet-skins').click();
  await page.getByTestId('skin-action').click();
  await page.getByTestId('wallet-confirm').click();
  await expect(page.locator('.purse-result')).toHaveText('Skin purchased and equipped.');
  await page.goBack();
  await expect(page.getByTestId('skin-action')).toHaveText('Equipped');
  expect((await get()).wallet.balances.soft_coin).toBe(50);
  expect(writes).toBe(1);
});
