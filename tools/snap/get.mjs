// node tools/snap/get.mjs <empty folder> : downloads the recordings the snap net is trained on (1.3 GB).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
process.chdir(process.argv[2])
const FSD = 'https://huggingface.co/datasets/Fhrozen/FSD50k/resolve/main'
for (const s of ['dev', 'eval']) {
  writeFileSync(s + '.csv', Buffer.from(await (await fetch(`${FSD}/labels/${s}.csv`)).arrayBuffer()))
  writeFileSync(s + '.json', Buffer.from(await (await fetch(`${FSD}/metadata/${s}_clips_info_FSD50K.json`)).arrayBuffer()))
}
const every=[]
for(const s of ['dev','eval']){const info=JSON.parse(readFileSync(s+'.json'));for(const l of readFileSync(s+'.csv','utf8').trim().split('\n').slice(1)){const m=l.match(/^(\d+),"?([^"]*?)"?,"?\/m/)||l.match(/^(\d+),"?([^",]*)/);if(!m)continue;const i=info[m[1]];every.push({id:m[1],set:s,labels:m[2].split(','),lic:(i?.license||'').replace(/https?:\/\/creativecommons.org\//,''),user:i?.uploader,title:i?.title,tags:i?.tags})}}
mkdirSync('wav',{recursive:true});mkdirSync('esc',{recursive:true})
const all=every.filter(a=>/zero|\/by\//.test(a.lic))
const want={Finger_snapping:999,Computer_keyboard:198,Typing:120,Tick:70,Typewriter:50,Tap:110,Knock:60,Clapping:90,Speech:150,'Coin_(dropping)':50,Drawer_open_or_close:40,Cutlery_and_silverware:45,Dishes_and_pots_and_pans:45,Door:50,Keys_jangling:40,Camera:70,Cough:40,Laughter:40,Chewing_and_mastication:40,'Zipper_(clothing)':25,Crumpling_and_crinkling:40,Scissors:40,'Hi-hat':30,Snare_drum:40,Thump_and_thud:40,Crack:50,Writing:40,Glass:40,Wood:40,Percussion:50}
let s=5;const r=()=>(s=s*16807%2147483647)/2147483647
const pick=new Map();for(const a of all)if(/mouse.?click|computer mouse|mouse button/i.test(a.title+' '+a.tags))pick.set(a.id,a)
for(const [k,n] of Object.entries(want)){let x=all.filter(a=>a.labels.includes(k)&&!pick.has(a.id)).map(a=>[r(),a]).sort((a,b)=>a[0]-b[0]).map(a=>a[1]);x.slice(0,n).forEach(a=>pick.set(a.id,a))}
const L=[...pick.values()];writeFileSync('list.json',JSON.stringify(L));console.log(L.length,'clips')
const jobs=L.map(a=>[`https://huggingface.co/datasets/Fhrozen/FSD50k/resolve/main/clips/${a.set}/${a.id}.wav`,`wav/${a.id}.wav`])
const csv=await(await fetch('https://raw.githubusercontent.com/karolpiczak/ESC-50/master/meta/esc50.csv')).text()
for(const l of csv.trim().split('\n').slice(1)){const c=l.split(',');if(['mouse_click','keyboard_typing','door_wood_knock','clapping','can_opening','footsteps','clock_tick','coughing','drinking_sipping'].includes(c[3]))jobs.push(['https://raw.githubusercontent.com/karolpiczak/ESC-50/master/audio/'+c[0],'esc/'+c[3]+'-'+c[0]])}
let bytes=0,bad=0,i=0;const t=Date.now();await Promise.all(Array.from({length:24},async()=>{while(i<jobs.length){const [u,f]=jobs[i++];if(existsSync(f))continue;for(let k=0;k<4;k++){try{const q=await fetch(u);if(!q.ok)throw q.status;const b=Buffer.from(await q.arrayBuffer());writeFileSync(f,b);bytes+=b.length;break}catch(e){if(k===3){bad++;if(bad<4)console.log(u,e)}else await new Promise(r=>setTimeout(r,1500*(k+1)))}}}}))
console.log((bytes/1e6)|0,'MB bad',bad,(Date.now()-t)/1000|0,'s')
