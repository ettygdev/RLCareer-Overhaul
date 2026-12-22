'use strict';
const fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
const parts=['CREDITS.md','vendor/filsta/CREDITS.md','vendor/filsta/extension/LICENSE',
  'vendor/filsta/extension/NOTICE.md','bin/ADDONS-LICENSE.txt','bin/LLAMA-LICENSE.txt',
  'bin/VGMSTREAM-LICENSE.txt','NODE-LICENSE.txt'].map(f=>'\n=== '+f+' ===\n\n'+read(f));
parts.push('\n=== Coach portraits · source and credit ===\n');
for(const [id,p] of Object.entries(require('./assets/coach-portraits/sources.json')))
  parts.push(id+' — '+p.credit+' — '+p.source);
const notices=parts.join('\n')+'\n';
for(const f of ['THIRD-PARTY-NOTICES.txt','bin/THIRD-PARTY-NOTICES.txt'])fs.writeFileSync(f,notices);

// Remove only NUL-terminated MSVC assertion filenames in the unsigned camera build.
// Keep PE layout, code, imports and string offsets unchanged.
const file='bin/rlcareercameras.dll',dll=fs.readFileSync(file);
let changed=false;
for(const match of dll.toString('utf16le').matchAll(/[A-Z]:\\Users\\[^\0\r\n]{1,240}?\\\.build\\imgui\\(imgui(?:_internal)?\.h)\0/gi)){
  const start=match.index*2,end=start+match[0].length*2;
  dll.fill(0,start,end);
  dll.write('imgui\\'+match[1],start,end-start,'utf16le');
  changed=true;
}
if(changed)fs.writeFileSync(file,dll);

