// Capture the same clean PNGs offered by the camera button, plus the stereo
// soundtrack without engine effects. Run against the local Vite dev server.
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { DURATION } from '../src/flight.js';

const output = process.argv.slice(2).find(arg=>arg!=='--film') || 'artwork-source/flight';
const soundtrack = join(output,'moon-over-changan.wav');

// A single-camera cut of the show. Take the follow feed before the pagoda
// leaves the ground view, since the small tracking window is part of the UI.
async function exportFilm(page) {
  const fps=24;
  async function* frames() {
    for(let i=0;i<DURATION*fps;i++) {
      const time=i/fps;
      if(time===0 || time===24) await page.locator('button[data-feed=director]').click();
      if(time===15) await page.locator('button[data-feed=chase]').click();
      const pixels=await page.evaluate(t=>{
        window.__PAGODAX__.seek(t);
        return document.querySelector('#flight-visuals canvas').toDataURL('image/jpeg',.96).split(',')[1];
      }, time);
      yield Buffer.from(pixels,'base64');
      if((i+1)%(fps*6)===0) console.log('Rendered '+(i+1)/fps+' / '+DURATION+' s');
    }
  }
  const encoder=spawn('ffmpeg',[
    '-hide_banner','-loglevel','error','-n','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0',
    '-i',soundtrack,'-vf','scale=1872:960:flags=lanczos:out_range=tv,setsar=1','-pix_fmt','yuv420p',
    '-c:v','libx264','-preset','veryfast','-crf','17','-c:a','aac','-b:a','192k','-movflags','+faststart',
    join(output,'PagodaX.mp4')
  ],{stdio:['pipe','ignore','inherit']});
  const [[code]]=await Promise.all([once(encoder,'close'),pipeline(frames(),encoder.stdin)]);
  if(code!==0) throw new Error('FFmpeg failed with code '+code);
}

await mkdir(output, {recursive:true});
const browser = await chromium.launch({channel:'chrome'});
try {
  const page = await browser.newPage({viewport:{width:1920,height:1190}, deviceScaleFactor:1.5});
  page.setDefaultTimeout(30000);
  await page.goto('http://127.0.0.1:5173/?inspect');
  await page.locator('#stage[data-ready=true], #stage[data-ready=fallback]').waitFor();
  if (await page.locator('#stage').getAttribute('data-ready') !== 'true') {
    throw new Error('The 3D scene is unavailable. Cannot export a flight from the static fallback.');
  }
  for (const [time,name] of [[0,'changan'], [51,'satellite'], [59.8,'moonbound'], [78,'touchdown'], [86,'departure'], [97,'earthbound'], [106,'reentry'], [126,'home']]) {
    await page.evaluate(t=>window.__PAGODAX__.seek(t),time);
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#photo').click()]);
    await download.saveAs(join(output,name+'.png'));
    console.log('Saved '+name+'.png');
  }
  const {rate,pcm} = await page.evaluate(async()=>{
    const {renderScore}=await import('/src/score.js');
    const audio=await renderScore();
    const left=audio.getChannelData(0), right=audio.getChannelData(1);
    const samples=new Int16Array(audio.length*2);
    for(let i=0;i<audio.length;i++) {
      if(!(Math.abs(left[i])<1 && Math.abs(right[i])<1)) throw new Error('Invalid sample or clipping at '+i);
      samples[2*i]=Math.round(left[i]*32767);
      samples[2*i+1]=Math.round(right[i]*32767);
    }
    const reader=new FileReader();
    const data=new Promise((resolve,reject)=>{
      reader.onload=()=>resolve(reader.result.split(',')[1]);
      reader.onerror=()=>reject(reader.error);
    });
    reader.readAsDataURL(new Blob([samples]));
    return {rate:audio.sampleRate,pcm:await data};
  });
  const data=Buffer.from(pcm,'base64');
  const header=Buffer.alloc(44);
  header.write('RIFF');
  header.writeUInt32LE(data.length+36,4);
  header.write('WAVEfmt ',8);
  header.writeUInt32LE(16,16);
  header.writeUInt16LE(1,20);
  header.writeUInt16LE(2,22);
  header.writeUInt32LE(rate,24);
  header.writeUInt32LE(rate*4,28);
  header.writeUInt16LE(4,32);
  header.writeUInt16LE(16,34);
  header.write('data',36);
  header.writeUInt32LE(data.length,40);
  await writeFile(soundtrack,Buffer.concat([header,data]));
  if(process.argv.includes('--film')) await exportFilm(page);
} finally {
  await browser.close();
}
