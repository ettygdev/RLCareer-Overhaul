'use strict';
const fs=require('fs'),path=require('path');
function modifierBundle(){
 const root=path.resolve(__dirname,'../vendor/filsta/extension');
 const read=file=>fs.readFileSync(path.join(root,file),'utf8');
 const files=Object.fromEntries(fs.readdirSync(path.join(root,'engine')).map(k=>[k.replace(/\.js$/,''),read('engine/'+k)]));
 const art=Object.fromEntries(fs.readdirSync(path.join(root,'champions')).filter(k=>k.endsWith('.jpg')).map(k=>[k.slice(0,-4),'data:image/jpeg;base64,'+fs.readFileSync(path.join(root,'champions',k)).toString('base64')]));
 const shared={__academy:'academy',__uxPersona:'ux-persona',__uxBetRules:'ux-bets-rules',__playerLines:'player-lines',__playerTalk:'player-talk',__ctFormat:'ct-format',__almanacRules:'ux-almanac'};
 let ui='window.__champArt='+JSON.stringify(art)+';\n';
 for(const [key,file] of Object.entries(shared))ui+='(function(){const module={exports:{}};\n'+files[file]+'\nwindow.'+key+'=module.exports;})();\n';
 const order=['story-score','academy-ui','ux-office-ui','ux-social-ui','ux-thread-ui','ux-bets-ui','ux-club-ui','late-texts','late-host-ui','late-legacy-ui','late-manager-ui','ux-scrims-ui','ux-fastsim-ui','player-extras-ui','player-talk-ui','champ-art-ui','season-recap-ui','ux-gala-ui','ct-editor-ui','ct-career-ui','ux-broadcast-ui','ux-almanac-ui','ux-deals-ui'];
 for(const key of order)ui+='try{\n'+read('ui/'+key+'.js')+'\n}catch(e){console.error("[Overhaul] '+key+'",e)}\n';
 new Function(ui);
 return {files,ui};
}
module.exports={modifierBundle};
