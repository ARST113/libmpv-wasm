import {build} from 'esbuild';
import {mkdir,copyFile} from 'node:fs/promises';
await mkdir('public',{recursive:true}); for (const n of ['index.html','pcm-worklet.js','lampa-spike.js','phone-lab.html','phone-lab.js']) await copyFile(n,'public/'+n);
await build({entryPoints:['player.js'],bundle:true,minify:true,format:'esm',target:['safari17'],outfile:'public/player.bundle.js'});
