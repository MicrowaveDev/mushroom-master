import puppeteer from 'puppeteer';
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { captureScreenshot,assertImagesLoaded } from '../../../tests/game/screenshot-capture.js';
const root='.agent/tasks/home-field-h3a/raw/icons';
const assets=s=>s.split(' ').map(name=>'web/public/'+name+'.png');
const items=s=>assets(s.split(' ').map(name=>'artifacts/'+name).join(' '));
const original=['journal','friends','gold','opening_bell_spore','library','axilin_blue_vinegar_flask','settings','classic'].map(name=>name==='gold'?'web/public/season-ranks/gold.png':name.includes('_')?items(name)[0]:root+'/'+name+'.svg');
const refs=items('ginger_star_compass ash_library_urn amber_satchel opening_bell_spore lomie_mirror_route_map axilin_blue_vinegar_flask soft_ash_hourglass rotlight_lantern');
const paint=name=>'web/src/home-field/woodland/'+name+'.png';
const groups=[
 ['Итог · 48 px', [paint('journal'),paint('friends'),...assets('season-ranks/gold artifacts/opening_bell_spore'),paint('library'),...items('ferment_phial'),paint('settings'),paint('classic')]],
 ['Артефакты · 48 px',refs],
 ['Первый проход · 48 px',original],
 ['Грибы поля и артефакты', [...assets('home-field/props/mushroom_cluster_small_violet home-field/props/mushroom_cluster_small_amber home-field/props/mushroom_cluster_tall_green home-field/props/mushroom_cap_red_spotted'),...items('spiral_cap flash_cap stone_cap glimmer_cap')]],
 ['Значки и награды',assets('achievements/three_caps_taken achievements/first_ring_crossed achievements/deep_run achievements/perfect_circle achievements/lomie_ancient_bastion achievements/axilin_cauldron_star achievements/season_gold_cap season-ranks/gold')],
 ['Предметы',items('portal_vinegar_lens thalla_first_host_locket moss_ring mirrorloop_knot rustbone_key ginger_spark_bottle starter_bag ferment_phial')]
];
const browser=await chromium.launch({executablePath:puppeteer.executablePath()});
try {
 const page=await browser.newPage({viewport:{width:640,height:groups.length*96+20}});
 const img=p=>'<img alt="" src="data:image/'+(p.endsWith('.svg')?'svg+xml':'png')+';base64,'+readFileSync(p).toString('base64')+'">';
 await page.setContent('<style>body{background:#113a31;color:#ffe69f;margin:10px 20px}h2{font:16px/32px Georgia;margin:0}div{display:flex;justify-content:space-between;height:64px}img{width:48px;height:48px;object-fit:contain}</style>'+groups.map(([label,urls])=>'<h2>'+label+'</h2><div>'+urls.map(img).join('')+'</div>').join(''));
 await assertImagesLoaded(page);
 await captureScreenshot(page,root,'final.png',{description:'48px woodland navigation alongside game art, development comparison only'});
} finally { await browser.close(); }
