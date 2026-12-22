'use strict';

// Serialized into the Hub. Never retain a career or a renderer reference between saves.
function installDynamics(e){
  if(!e?.setDayNote||e.setDayNote.rlcDynamics)return;
  const wrap=(key,fn)=>{
    const original=e[key];
    if(typeof original==='function')e[key]=Object.assign(function(...args){return fn(original.bind(this),...args)},original);
  };
  const clamp=(n,max=100)=>Math.min(max,Math.max(0,Math.round(n)));
  const day=d=>Date.parse(d)/86400000;
  const region=c=>c?.region??c?.regionId;
  const roll=str=>{let h=2166136261;for(const c of str)h=Math.imul(h^c.charCodeAt(0),16777619);return (h>>>0)/4294967296};
  function context(s){
    if(!s||s.mode!=null&&!['player','manager'].includes(s.mode)||!Array.isArray(s.teams)||!Array.isArray(s.players)||!Number.isSafeInteger(s.nextId)||!Number.isFinite(day(s.currentDate)))return;
    const player=s.mode==='player',me=player?s.players.find(p=>p.id===s.userPlayerId):null;
    const today=s.currentDate,now=day(today),club=s.teams.find(c=>c.id===s.userTeamId);
    if(player&&!me)return;
    const d=s.rlcDynamics??={log:[],pending:[],due:[],cool:{},pairs:[],runs:{},history:[],rep:{sport:50,pro:50,media:50,business:50,team:50,loyalty:50,clutch:50,world:50}};
    const r=d.rep,fr=/^fr/.test(s.social?.yLanguage||s.social?.yDmLang||s.lang||s.language||''),t=(a,b)=>fr?b:a;
    const rng=k=>roll([s.seed,s.userPlayerId,s.season,today,k].join('|'));
    const pick=(list,k)=>list[Math.floor(rng(k)*list.length)];
    let players;
    const get=id=>{
      if(id==null)return;
      if(!players)players=new Map(s.players.map(p=>[p.id,p]));
      const p=players.get(id);return p?.retired?undefined:p;
    };
    const team=id=>s.teams.find(c=>c.id===id);
    const members=c=>(c?.playerIds||[]).map(get).filter(p=>p&&p.teamId===c.id);
    const eligible=p=>p&&!p.absence&&!p.refusing&&!p.suspended&&!p.injured;
    const active=c=>c&&!c.nation&&!c.national&&!c.rlcRegionalReserve&&c.id>=0&&Array.isArray(c.playerIds);
    const own=active(club)&&!s.freeAgency?club:null;
    const staff=members(own),mates=staff.filter(p=>p!==me),target=me||staff[0];
    const balance=n=>{if(Number.isFinite(s.wallet?.balance))s.wallet.balance=Math.max(0,s.wallet.balance+n)};
    const money=(c,n)=>{if(Number.isFinite(c?.budget))c.budget=Math.max(0,c.budget+n)};
    const morale=(p,n)=>{if(p)p.morale=clamp((p.morale??60)+n)};
    const trust=n=>{if(player)s.trust=clamp((s.trust??50)+n)};
    const reputation=changes=>{
      if(!player)return;
      for(const [key,n] of Object.entries(changes))r[key]=clamp(r[key]+n);
    };
    function record(code,text,publicity=false,c=own){
      d.log=[{date:today,code,text},...d.log].slice(0,30);
      if(publicity&&e.pushNews&&Array.isArray(s.news))e.pushNews(s,()=>rng(code),{headline:text.slice(0,115),body:text,category:'player',teamId:c?.id,data:{kind:'careerEvent',code}});
    }
    const staffOnly=code=>player&&['captain','bench','raise','visa','admin','cup','camp','friendly','format'].includes(code);
    function ask(code,text,options,data={},duration=5){
      if(staffOnly(code)){
        if(code==='format')return false;
        const agree=code==='visa'?own.budget>=250:code==='admin'||code==='captain'||rng('staff'+code)>.35;
        if(code==='bench'){morale(get(data.pid),-1);record(code,text+t(' · Coach notified',' · Coach informé'));return true}
        return decide({code,text,options,club:s.userTeamId,...data},agree?0:-1,false,true);
      }
      if(d.pending.some(q=>q.code===code)||d.pending.length>=5)return false;
      d.pending.push({code,id:s.nextId++,club:s.userTeamId,date:today,until:now+duration,text,options,...data});
      return true;
    }
    function later(code,days,data){d.due.push({code,at:now+days,...data})}
    function pause(p,days,why){
      const c=team(p?.teamId);
      if(!eligible(p)||members(c).filter(eligible).length<4||!e.startAbsence)return false;
      e.startAbsence(s,()=>rng(why),p,{t:why,cat:'personal'},days);
      return !!p.absence;
    }
    function starters(c){
      return c?.lineup?.length>=3?c.lineup.slice(0,3):members(c).filter(eligible).sort((a,b)=>b.rating-a.rating).slice(0,3).map(p=>p.id);
    }
    function list(p){if(p&&p!==me){p.transferListed=true;delete p.noOffersUntil}}
    function market(){return e.transferWindow?.(s)?.open===true}
    const free=p=>p&&!p.retired&&p!==me&&!p.isUser&&p.teamId===-1&&!p.absence;
    const clubs=()=>s.teams.filter(active);
    function move(p,a,b,fee=0){
      e.completeTransfer(s,p,a,b,fee,b?2:0,b?Math.max(1,p.wage||1000):0,null);
    }
    function owners(){
      if(!s.u64||d.ownersSeason===s.season)return;
      const changes=[];
      for(const c of clubs()){
        const before=d.owners?.[c.id];
        if(!before)continue;
        if(!before[0]&&c.orgless)changes.push(before[1]+t(' withdraws',' quitte la scène'));
        if(before[0]&&!c.orgless){delete c.rlcIndependent;changes.push(before[1]+' → '+c.name)}
      }
      if(changes.length)record('market',t('Organisations · ','Structures · ')+changes.slice(0,6).join(' / '));
      d.owners=Object.fromEntries(clubs().map(c=>[c.id,[!!c.orgless,c.name]]));
      d.ownersSeason=s.season;
    }
    function roster(){
      if(!e.completeTransfer||!market()||s.fixtures?.some(f=>!f.played&&f.date===today))return;
      const all=clubs().filter(c=>c!==club),pool=s.players.filter(free);
      // Reuse a registered open slot, never add a team to an existing bracket.
      for(const c of all){
        if(!c.orgless||c.playerIds.length!==3||!c.rlcIndependent)continue;
        const duo=d.pairs.find(q=>q.ids.every(id=>c.playerIds.includes(id)));
        if(!duo)continue;
        const third=members(c).find(p=>!duo.ids.includes(p.id));
        const prospect=pool.find(p=>p.rating>third?.rating+3&&!d.pairs.some(q=>q.ids.includes(p.id)));
        if(third?.transferListed&&prospect){
          move(third,c,null);move(prospect,null,c);pool.splice(pool.indexOf(prospect),1);
          record('third',c.name+' + '+prospect.name,true,c);
        }
      }
      const empty=all.find(c=>c.orgless&&!c.rlcIndependent&&c.playerIds.length===0);
      const shell=empty||all.find(c=>c.orgless&&!c.rlcIndependent&&c.playerIds.length>=3&&members(c).every(p=>!p.isUser&&(p.transferListed||p.contractSeasons<=0)));
      if(shell&&pool.length>=3&&!s.fixtures?.some(f=>!f.played&&f.date===today&&[f.homeId,f.awayId].includes(shell.id))){
        const duo=d.pairs.find(q=>q.ids.every(id=>free(get(id))));
        const trio=duo?duo.ids.map(get):[];
        for(const p of trio)pool.splice(pool.indexOf(p),1);
        trio.push(...pool.splice(0,3-trio.length));
        for(const p of members(shell))move(p,shell,null);
        for(const p of trio)move(p,null,shell);
        shell.lineup=trio.map(p=>p.id);shell.rlcIndependent=true;
        shell.abbrev=trio.map(p=>p.name[0]).join('').toUpperCase();shell.name='LFT '+shell.abbrev;shell.logo=null;
        record('independent',shell.name+' · '+trio.map(p=>p.name).join(' / '),true,shell);
      }
      for(const pair of d.pairs){
        const [a,b]=pair.ids.map(get);
        if(!a||!b||[a,b].includes(me)||[a.teamId,b.teamId].includes(club?.id)||pair.moved===s.season)continue;
        const x=team(a.teamId),y=team(b.teamId);
        if(x&&x===y){
          if(!a.transferListed&&!b.transferListed)continue;
          if(!a.transferListed||!b.transferListed){
            delete a.transferListed;delete b.transferListed;
            record('refusal',[a.name,b.name].join(' + ')+t(' refuse separate deals',' refusent deux contrats séparés'),true,x);
            continue;
          }
        }
        const available=(p,c)=>free(p)||active(c)&&p.transferListed&&c.playerIds.length>=(c===x&&x===y?5:4);
        const dest=all.find(c=>c!==x&&c!==y&&c.playerIds.length>=1&&c.playerIds.length<=2&&c.budget>=0)||
          all.find(c=>c!==x&&c!==y&&c.playerIds.length===3&&c.budget>=0&&members(c).filter(p=>p.transferListed).length===2);
        const third=pool.find(p=>p!==a&&p!==b&&free(p));
        if(available(a,x)&&available(b,y)&&dest){
          if(dest.playerIds.length===3)for(const p of members(dest).filter(p=>p.transferListed))move(p,dest,null);
          move(a,x||null,dest);move(b,y||null,dest);pair.moved=s.season;
          record('joint',a.name+' + '+b.name+' → '+dest.name,true,dest);
        }else if(!x&&!y&&free(a)&&free(b)&&third){
          const c=all.find(c=>c.orgless&&c.playerIds.length===0);
          if(c){for(const p of [a,b,third])move(p,null,c);pair.moved=s.season;c.rlcIndependent=true;record('trio',c.name+' · '+[a,b,third].map(p=>p.name).join(' / '),true,c)}
        }else if(x!==y){
          const [p,src,to]=available(a,x)&&active(y)?[a,x,y]:[b,y,x];
          if(available(p,src)&&active(to)&&to.playerIds.length===3&&to!==club){
            move(p,src||null,to);pair.moved=s.season;
            record('reunion',a.name+' + '+b.name+' · '+to.name,true,to);
          }
        }
      }
    }
    function result(f){
      if(!f?.played||f.rlcRanked||f.uxScrim||f.scrim||f.spectating||!own||![f.homeId,f.awayId].includes(own.id)||f.homeWins===f.awayWins)return;
      const id=s.season+'-'+f.id;
      if(d.history.includes(id))return;
      d.history=[id,...d.history].slice(0,64);
      const home=f.homeId===own.id,won=home?f.homeWins>f.awayWins:f.homeWins<f.awayWins;
      const event=s.events?.find(v=>v.id===f.eventId),important=/final|playoff|semi|quarter/i.test(f.stage)||event?.international;
      const lines=(f.games||[]).flatMap(g=>g[home?'homeLines':'awayLines']||[]);
      const played=!player||(lines.length?lines.some(l=>(l.playerId??l.id)===me.id):!me.absence&&(!own.lineup?.length||own.lineup.includes(me.id)));
      if(played){
        const sign=won?1:-1;
        reputation({sport:sign*(important?3:1),clutch:important||Math.abs(f.homeWins-f.awayWins)===1?sign*3:0,world:event?.international?sign*3:0,media:important&&won?2:0,business:important&&won?1:0});
        if(won&&me&&f.mvpId===me.id)reputation({sport:2,media:1});
      }
      d.losses=won?0:(d.losses||0)+1;
      if(won&&important&&/final/i.test(f.stage)&&!/(semi|quarter)/i.test(f.stage)&&d.bonus!==s.season){
        d.bonus=s.season;const n=Math.min(5000,Math.round((own.budget||0)*.005));
        if(n){if(player){money(own,-n);balance(n)}else money(own,n);record('bonus',t('First final won · Bonus ','Première finale remportée · Prime ')+n+' $',true)}
      }
      if(won&&played&&player&&important&&rng('viral'+id)<.22){
        const gain=Math.round((me.followers||0)*.12)+500;
        me.followers=(me.followers||0)+gain;reputation({media:6,business:3});
        record('viral',me.name+' · +'+gain+t(' followers',' abonnés'),true);
      }
      if(d.losses===4&&mates.length>=2&&player&&!mates.slice(0,2).every(p=>p.transferListed)){
        const split=mates.slice(0,2);for(const p of split)list(p);
        record('split',own.name+t(' · Two players seek a new roster',' · Deux joueurs veulent reconstruire ailleurs'),true);
      }
      if(played&&won&&player){
        const p=mates.find(p=>(s.social?.yRelationships?.[p.id]?.trust??0)>=80&&starters(own).includes(p.id));
        if(p&&!d.pairs.some(q=>q.ids.includes(me.id)||q.ids.includes(p.id))){
          d.pairs.push({ids:[me.id,p.id],since:today});
          record('duo',t('New duo · ','Nouveau duo · ')+me.name+' + '+p.name);
        }
      }
    }
    function world(){
      const map=new Map(s.teams.map(c=>[c.id,c]));
      for(const f of s.fixtures||[]){
        if(!f.played||f.rlcRanked||f.uxScrim||f.scrim||f.homeWins===f.awayWins||!f.date||f.date<=d.last||f.date>today)continue;
        const win=f.homeWins>f.awayWins,mapId=win?f.homeId:f.awayId;
        const a=map.get(mapId),b=map.get(win?f.awayId:f.homeId);
        if(!active(a)||!active(b))continue;
        if(a===own||b===own)result(f);
        const run=d.runs[a.id]??={wins:0,upsets:0};
        run.losses=0;
        const loser=d.runs[b.id]??={wins:0,upsets:0};
        loser.losses=(loser.losses||0)+1;
        if(b.orgless&&b!==own&&loser.losses===4&&!b.rlcIndependent&&members(b).every(p=>!p.isUser)){
          b.rlcRebuild=s.season;members(b).forEach(list);record('split',b.name+t(' seeks a new roster',' cherche un nouveau trio'),true,b);
        }
        run.wins++;
        if(region(a)&&region(b)&&region(a)!==region(b)){
          const table=d.regions??={};
          table[region(a)]=(table[region(a)]||0)+1;
          const lead=Object.keys(table).sort((x,y)=>table[y]-table[x]);
          if(table[lead[0]]>=4&&table[lead[0]]-(table[lead[1]]||0)>=3&&lead[0]!==d.leader){
            d.leader=lead[0];record('dominance',lead[0]+t(' leads internationally',' domine la scène internationale'),true,a);
          }
        }
        if(a.orgless&&(b.u64Rank<=8||b.budget>2*a.budget)&&!b.orgless&&run.upsets<2&&run.firstFavourite!==b.id){
          run.firstFavourite=b.id;run.upsets++;
          if(run.upsets===2)record('giant',a.name+t(' beat two favourites',' a battu deux favoris'),true,a);
        }
        if(a.orgless&&(run.upsets>=2||run.wins>=6)&&!run.noticed){
          run.noticed=true;a.followers=(a.followers||0)+900;
          record('noticed',a.name+t(' attracts interest from organisations',' attire les structures'),true,a);
        }
        const mvp=get(f.mvpId);
        if(mvp&&mvp.teamId===a.id){
          const streak=run.star===mvp.id?run.count+1:1;
          run.star=mvp.id;run.count=streak;
          if(streak===3&&!d.pairs.some(q=>q.ids.includes(mvp.id))&&d.pairs.length<24){
            const partner=members(a).find(p=>p!==mvp&&p!==me&&p.morale>=75&&starters(a).includes(p.id)&&!d.pairs.some(q=>q.ids.includes(p.id)));
            if(partner&&mvp!==me&&mvp.morale>=75)d.pairs.push({ids:[mvp.id,partner.id],since:today});
          }
          if(d.reserves?.includes(mvp.id)&&run.breakout!==mvp.id){
            run.breakout=mvp.id;morale(mvp,10);mvp.followers=(mvp.followers||0)+300;
            record('sub',mvp.name+t(' · Substitute named MVP',' · Remplaçant élu MVP'),true,a);
          }
        }
      }
    }
    function invitation(){
      if(!player||!own||d.trial||d.deal||s.careerMove?.offers?.some(o=>o.status==='agreed')||!market()||me.absence||now-(d.invited??-Infinity)<45||s.social?.yLastInitiative&&now-day(s.social.yLastInitiative)<10)return;
      const eligibleClubs=e.careerSuitors?.(s,me,Math.round((me.wage||0)*2));
      const candidates=(eligibleClubs||clubs()).filter(active).filter(c=>c!==own&&!c.orgless&&c.playerIds.length<Math.min(7,e.ROSTER_MAX||7)&&c.budget>0&&!s.careerMove?.offers?.some(o=>o.clubId===c.id&&o.status==='pending'));
      const score=c=>{
        const abroad=region(c)!==region(own);
        const strength=members(c).reduce((a,p)=>a+p.rating,0)/Math.max(1,c.playerIds.length);
        return (me.rating-strength)*1.3+(r.sport-50)*.5+(r.team-50)*.3+(r.pro-50)*.6+(r.loyalty-50)*.2+(r.clutch-50)*.25+(abroad?(r.world-50)*.7:0)+rng('scout'+c.id)*14;
      };
      const pair=d.pairs.find(q=>q.ids.includes(me.id)),buddy=get(pair?.ids.find(id=>id!==me.id));
      const to=candidates.find(c=>c.id===buddy?.teamId&&score(c)>=-5)||candidates.filter(c=>score(c)>=0).sort((a,b)=>Math.abs(score(a)-8)-Math.abs(score(b)-8))[0];
      if(!to)return;
      const joint=buddy&&buddy.teamId===own.id&&own.playerIds.length>=5&&to.playerIds.length<=5&&eligible(buddy)&&e.completeTransfer;
      const opts=[buddy?.teamId===to.id?t('Reunite with ','Retrouver ')+buddy.name:t('Start trial','Commencer l’essai')];
      if(joint)opts.push(t('As a duo · ','En duo · ')+buddy.name);
      if(ask('trial',to.name+t(' · Recruitment trial',' · Essai de recrutement'),opts,{dest:to.id,buddy:joint?buddy.id:null},3)){
        d.invited=now;if(s.social)s.social.yLastInitiative=today;
      }
    }
    function evaluate(){
      const q=d.trial;
      if(!q||now<=q.last)return;
      const c=team(q.dest),buddy=get(q.buddy);
      if(!own||own.id!==q.club||!active(c)||!market()||c.playerIds.length+(q.buddy!=null?2:1)>7||q.buddy!=null&&(!buddy||buddy.teamId!==own.id||!eligible(buddy))){
        delete d.trial;record('cancel',t('Trial cancelled · roster or window changed','Essai annulé · effectif ou mercato modifié'));return;
      }
      if(!eligible(me)||s.fixtures?.some(f=>f.date===today&&[f.homeId,f.awayId].includes(own.id)))return;
      const rival=pick(clubs().filter(a=>a!==c&&a!==own),'scrim');
      if(!rival)return;
      const opposition=members(rival).filter(eligible).sort((a,b)=>b.rating-a.rating).slice(0,3);
      if(!opposition.length)return;
      const bar=opposition.reduce((a,p)=>a+p.rating,0)/opposition.length;
      const points=clamp(54+(me.rating-bar)*1.5+((me.morale??60)-60)*.25+(me.form||0)+40*(rng('score')-.5)+(q.buddy!=null?4:0));
      q.scores.push(points);q.last=now;
      record('scrim',c.name+' vs '+rival.name+' · '+q.scores.length+'/3 · '+points+'/100');
      if(q.scores.length!==3)return;
      delete d.trial;
      const average=q.scores.reduce((a,b)=>a+b)/3;
      const votes=members(c).slice(0,3).map(p=>({name:p.name,yes:average*.5+r.team*.3+(s.social?.yRelationships?.[p.id]?.trust??50)*.2+10*rng('vote'+p.id)>=53}));
      const coach=average*.65+r.pro*.25+r.clutch*.1>=49;
      const fee=Math.max(0,Math.round((me.wage||0)*2)),wage=Math.max(1,Math.round((me.wage||1000)*(1+(r.business-40)/200)));
      const board=coach&&votes.length>0&&votes.filter(v=>v.yes).length>=Math.ceil(votes.length/2)&&r.loyalty+r.pro>=70&&c.budget>=fee+wage+(buddy?.wage||0);
      const ok=t('Yes','Oui'),no=t('No','Non');
      record('verdict',c.name+' · '+votes.map(v=>v.name+' '+(v.yes?'✓':'×')).join(', ')+' · Coach '+(coach?ok:no)+t(' · Board ',' · Direction ')+(board?ok:no));
      reputation({pro:coach?2:-1,team:votes.some(v=>v.yes)?1:-1});
      if(!board)return;
      const marketState=s.careerMove??={offers:[],request:false,nextId:1,lastBidOn:null};
      if(marketState.offers.some(o=>o.clubId===c.id&&o.status==='pending'))return;
      const expires=e.transferWindow(s).closesOn,limit=e.addDays(today,5);
      const offer={id:marketState.nextId++,clubId:c.id,fee:Math.max(fee,Math.min(e.careerMoveView?.(s)?.clubAsk||fee,Math.floor(c.budget*.7))),wage,offerWage:wage,maxWage:Math.round(wage*1.1),seasons:2,role:e.careerRoleAt(s,me,c),date:today,
        status:'pending',final:false,expires:expires&&expires<limit?expires:limit,rlcTrial:true,rlcBuddy:q.buddy};
      marketState.offers.push(offer);
      record('offer',c.name+t(' · Contract offer · ',' · Offre de contrat · ')+wage+' $ · '+offer.expires);
      if(Array.isArray(s.inbox))s.inbox.push({id:s.nextId++,date:today,type:'career_offer',title:c.name+' · '+wage+' $',body:t('Trial successful. Review the offer in Transfers.','Essai réussi. Consulte les offres de transfert.')+(buddy?' + '+buddy.name:''),unread:true,resolved:false,data:{offerId:offer.id,teamId:c.id},actionable:true});
    }
    function secret(){
      if(!player||!own||d.secret||d.cool.secret>now||(!d.losses&&s.trust>=55)||!(s.trust<45||d.losses>=3||r.pro<35))return;
      const p=pick(s.players.filter(p=>p!==me&&eligible(p)&&!p.retired&&(free(p)||p.transferListed)&&p.teamId!==own.id&&p.rating>=me.rating-6&&!s.social?.yBlocked?.[p.id]),'replace');
      if(!p)return;
      d.secret={pid:p.id,club:own.id,reveal:now+2,until:now+7};d.cool.secret=now+45;
    }
    function reveal(){
      const q=d.secret;if(!q||now<q.reveal)return;
      const p=get(q.pid);
      if(!own||q.club!==own.id||!p||p.teamId===own.id){delete d.secret;return}
      if(!q.sent){
        const y=s.social??={posts:[]},line=own.name+t(' approached me about your spot.',' m’a contacté pour te remplacer.');
        const author=e.creatorList?.()?.[0];
        if(author&&rng('source')<.5){
          (y.posts??=[]).unshift({id:s.nextId++,date:today,kind:'creator',authorId:author.id,name:author.name,handle:author.handle||author.name,text:own.name+' · '+p.name+t(' in talks to replace ',' pressenti pour remplacer ')+me.name+' ?',rlcMedia:'Mercato',rlcSubject:p.name+' → '+own.name+' ?',likes:0,replies:0,reposts:0,views:0});
        }else if(!y.yBlocked?.[p.id]){
          const threads=y.yDms??={};y.yDmSeq=(y.yDmSeq||0)+1;
          threads[p.id]=[...(threads[p.id]||[]),{uid:y.yDmSeq,date:today,mine:false,text:line,yUnread:true,initiated:true,dmLang:fr?'fr':'en'}].slice(-80);
        }
        q.sent=true;record('leak',p.name+t(' linked with your position',' pressenti à ta place'));
        if(!own.rlcScoutingJob)own.rlcScoutingJob={playerId:p.id,level:65,endDate:e.addDays(today,5)};
      }
      if(now<q.until)return;
      delete d.secret;
      if(s.trust>=55&&!d.losses||!eligible(p)||!market())return;
      if(free(p)&&own.playerIds.length<4&&own.budget>p.wage&&e.completeTransfer){
        move(p,null,own);const lineup=starters(own);
        if(lineup.includes(me.id)&&!lineup.includes(p.id))own.lineup=lineup.map(id=>id===me.id?p.id:id);
        record('replacement',own.name+' · '+p.name+t(' joins the roster',' rejoint le roster'),true);
      }else if(s.trust<35){me.transferListed=true;record('listed',me.name+t(' has been listed',' placé sur la liste des transferts'),true)}
    }
    function incident(){
      if(!own||!target||!mates.length||d.pending.length>=5)return;
      const p=pick(mates.filter(x=>eligible(x)&&x!==target),'mate'),a=pick(clubs().filter(c=>c!==club),'away');
      if(!p||!a)return;
      const event=s.events?.find(v=>v.startDate>=today&&day(v.startDate)-now<=10&&v.international);
      const young=members(a).find(p=>p.age<=20&&p.rating<94&&p.rating<p.potential);
      const star=members(a).find(p=>p.age>=25&&p.rating>=84&&!p.rlcFarewell);
      const alt=pick((s.regions||[]).filter(v=>v.id!==region(own)&&!v.id.endsWith('_b')),'region');
      const lineup=starters(own),reserve=mates.find(x=>eligible(x)&&!lineup.includes(x.id));
      const recent=d.log.find(x=>['scrim','camp','friendly'].includes(x.code)&&now-day(x.date)<8);
      const next=s.fixtures?.find(f=>!f.played&&!f.rlcRanked&&[f.homeId,f.awayId].includes(own.id)&&day(f.date)-now<=2&&f.date>=today);
      const sponsor=Math.round(200+r.business*12+r.media*4);
      const choices=[];
      function add(code,when,fn,delay=70){if(when&&!(d.cool[code]>now))choices.push({code,fn,delay})}
      const scrimmage=s.uxScrims?.history?.some(v=>v.date&&now-day(v.date)>=0&&now-day(v.date)<=3);
      const social=s.social,link=social?.yRelationships?.[p.id];
      const unhappy=reserve&&(reserve.benchedRun>=2||reserve.morale<55);
      const issue=(id,title,yes,extra={},duration=5)=>ask(id,title,[yes],{pid:p.id,...extra},duration);
      add('slump',p.form>=-3,()=>{p.form=-5;morale(p,-4);record('slump',p.name+t(' · Poor form',' · Méforme'))});
      add('growth',young,()=>{young.rating=Math.min(young.potential,young.rating+3);young.ratingExact=young.rating;record('growth',young.name+t(' breaks through',' progresse très vite'),true,a)});
      const plans=e.yTeamStyles?.()||[];
      add('style',plans.length&&social&&!social.yTactic?.date?.startsWith(today),()=>{const plan=pick(plans,'style');d.style={id:plan.id,club:own.id,end:now+14};record('style',own.name+' · '+plan.name+' · 14 j',true)});
      add('refusal',!link?.yComplaint&&(link?.trust<30||p.morale<40),()=>{if(pause(p,4,t('Dispute with a teammate','Conflit avec un coéquipier')))record('refusal',p.name+t(' refuses to play with ',' refuse de jouer avec ')+target.name)});
      add('retire',star&&a.playerIds.length>=4,()=>{star.rlcFarewell=s.season;record('retire',star.name+t(' announces retirement at season end',' annonce sa retraite en fin de saison'),true,a)},180);
      add('abroad',alt&&p.wantsOut,()=>{list(p);p.rlcDestination=alt.id;record('abroad',p.name+' → '+alt.name,true)});
      add('argument',scrimmage||recent&&recent.code!=='camp',()=>issue('argument',p.name+t(' · Scrim dispute',' · Dispute en scrim'),t('Mediate','Apaiser')));
      add('tactics',own.rlcMentalCoach||own.manager,()=>issue('tactics',t('Tactical disagreement','Désaccord tactique'),t('Support the coach','Suivre le coach')));
      add('captain',staff.length>=3,()=>issue('captain',t('Captain challenged by ','Capitaine contesté par ')+p.name,t('Back the captain','Défendre le capitaine')));
      add('campIssue',recent?.code==='camp',()=>{staff.forEach(x=>morale(x,-4));record('campIssue',t('Tense bootcamp','Tensions au bootcamp'))});
      add('raise',p.wage>0&&own.budget>p.wage,()=>issue('raise',p.name+t(' requests +8% salary',' demande +8 % de salaire'),player?t('Support request','Soutenir'):t('Approve','Accepter')));
      add('bench',unhappy,()=>issue('bench',reserve.name+t(' wants minutes',' réclame du temps de jeu'),t('Give a start','Titulariser'),{pid:reserve.id}));
      add('extension',p.contractSeasons===1&&p.morale<60,()=>{list(p);p.wantsOut=true;p.rlcNoRenew={until:now+28,club:own.id};record('extension',p.name+t(' refuses to renew',' refuse de prolonger'),true)});
      add('walkout',mates.length>=2&&mates.filter(v=>v.morale<55).length>=2,()=>{const bad=mates.filter(v=>v.morale<55).slice(0,2);bad.forEach(list);record('walkout',bad.map(v=>v.name).join(' + ')+t(' want out',' demandent à partir'),true)});
      add('private',player&&!social?.yBlocked?.[p.id]&&!social?.yRivals?.[p.id]?.active&&social?.yDms?.[p.id]?.some(v=>v.mine)&&link?.trust<45,()=>{trust(-4);reputation({pro:-4,media:2});record('private',p.name+t(' reveals a private disagreement',' révèle un désaccord privé'),true)});
      for(const [code,en,frText,rate] of [['loss','Sponsor withdrawal','Retrait du sponsor',-.04],['fund','New investor','Investisseur',.08],['cut','Budget reduced','Budget réduit',-.06]]){
        add(code,own.budget>=10000,()=>{const n=Math.round(own.budget*rate);money(own,n);record(code,own.name+' · '+t(en,frText)+' '+n+' $',true)});
      }
      add('brand',player&&s.wallet&&r.business>=35,()=>issue('brand',t('Personal campaign','Campagne personnelle')+' · '+sponsor+' $',t('Accept','Accepter'),{amount:sponsor}),42);
      add('late',player&&s.wallet&&own.budget<50000&&!d.delayPay&&s.salaryMonth&&e.monthlySalary?.(s)>0,()=>{
        d.delayPay={club:own.id,month:s.salaryMonth};
        record('late',t('Part of next salary deferred for 7 days','Une partie du prochain salaire sera différée de 7 jours'));
      });
      add('stress',target.morale<65||d.losses>=2,()=>{morale(target,-6);target.form=Math.max(-8,(target.form||0)-2);record('stress',target.name+t(' · Mental fatigue',' · Fatigue mentale'))});
      add('motivation',target.morale<70,()=>issue('motivation',target.name+t(' · Motivation dip',' · Baisse de motivation'),t('Set new goals','Revoir les objectifs')));
      add('rest',staff.filter(eligible).length>=4&&eligible(target),()=>issue('rest',target.name+t(' needs a break',' a besoin de souffler'),t('Rest 4 days','Repos 4 jours'),{pid:target.id}));
      add('visa',event&&reserve,()=>issue('visa',event.name+t(' · Visa pending',' · Visa en attente'),t('Expedite · $250','Accélérer · 250 $'),{pid:target.id,days:Math.max(2,day(event.endDate||event.startDate)-now+1)}),35);
      add('absence',reserve&&next,()=>{if(pause(p,3,t('Unavailable','Indisponible')))record('absence',p.name+t(' out for three days',' indisponible trois jours'))});
      add('relocate',player&&alt,()=>issue('relocate',alt.name+t(' · Relocation opportunity',' · Opportunité de déménagement'),t('Target this region','Cibler cette région'),{region:alt.id}));
      add('admin',next&&/qual/i.test(next.stage),()=>issue('admin',t('Incomplete qualifier registration','Dossier de qualification incomplet'),t('Submit paperwork','Compléter le dossier'),{days:3},Math.max(0,day(next?.date)-now-1)),28);
      add('substitution',reserve&&next,()=>{own.lineup=[lineup[0],lineup[1],reserve.id];record('substitution',reserve.name+t(' steps in',' remplace un titulaire'))});
      for(const [code,en,label] of [['cup','Independent cup','Tournoi indépendant'],['camp','International bootcamp','Bootcamp international'],['friendly','Prestige scrim','Scrim de prestige']]){
        const opponent=code==='friendly'?clubs().filter(c=>c!==own&&region(c)===region(own)).sort((x,y)=>y.followers-x.followers)[0]:code==='camp'?clubs().find(c=>region(c)!==region(own)):a;
        const live=code==='cup'&&e.customTournaments?.add||code==='friendly'&&e.uxScrims?.book;
        add(code,opponent&&!(code==='friendly'&&s.uxScrims?.list?.some(v=>v.status==='scheduled'&&v.oppId===opponent.id)),()=>issue(code,t(en,label)+(code==='cup'?'':' · '+opponent.name),live?t('Schedule','Programmer'):t('Simulate','Simuler'),{dest:opponent.id}),code==='cup'?120:60);
      }
      const urgent=choices.filter(v=>['visa','admin','argument','campIssue','substitution'].includes(v.code));
      const selected=pick(urgent.length?urgent:choices,'incident');
      if(selected){selected.fn();d.cool[selected.code]=now+selected.delay}
    }
    function decide(q,i,expired=false,staffAction=false){
      if(!staffAction&&(player&&(!['trial','brand','rest','relocate','argument','tactics','motivation'].includes(q.code)||
        q.code==='rest'&&q.pid!==me.id)||!player&&['brand','trial','relocate'].includes(q.code)))return false;
      const yes=i>=0,p=get(q.pid),to=team(q.dest),code=q.code;
      if(q.club!==s.userTeamId||!own||q.pid!=null&&(!p||p.teamId!==own.id))return false;
      switch(code){
        case 'trial':
          if(yes){
            if(!active(to)||!market()||d.trial)return false;
            d.trial={club:own.id,dest:q.dest,last:now,scores:[],buddy:i===1?q.buddy:null};
          }
          break;
        case 'captain':case 'argument':case 'motivation':case 'tactics':
          morale(code==='motivation'?target:p,yes?5:-4);
          if(!staffAction){trust(yes?2:-2);reputation(code==='tactics'?{pro:yes?3:-2}:{team:yes?3:-2})}
          if(code==='captain'&&!yes){own.lineup=starters(own);for(const x of staff)x.captain=x===p}
          break;
        case 'raise':
          if(yes&&own.budget>=p.wage){
            p.wage=Math.round(p.wage*1.08);morale(p,6);
            record('wage',p.name+' · '+p.wage+' $');
          }else {morale(p,yes?-1:-6);if(yes)return false;}
          break;
        case 'bench':
          if(yes&&eligible(p)){
            const others=starters(own).filter(id=>id!==p.id);
            own.lineup=[p.id,...others.slice(0,2)];morale(p,5);
          }else morale(p,-5);
          break;
        case 'brand':
          if(yes){balance(q.amount);reputation({business:3,media:1})}break;
        case 'rest':
          if(yes){if(!pause(p,4,t('Personal break','Pause personnelle')))return false;morale(p,8)}else morale(p,-3);
          break;
        case 'visa':case 'admin':
          if(yes){
            if(code==='visa'){if(own.budget<250)return false;money(own,-250)}
            reputation({pro:2});
          }else{
            pause(code==='visa'?p:target,q.days,q.text);trust(-3);reputation({pro:-3});
          }break;
        case 'relocate':
          if(yes&&!e.setCareerRegion?.(s,q.region)?.ok)return false;
          break;
        case 'cup':case 'camp':case 'friendly':
          if(yes){
            if(!active(to)||members(to).length<3||staff.filter(eligible).length<3)return false;
            if(code==='friendly'&&e.uxScrims?.book){
              const reply=e.uxScrims.book(s,{oppId:to.id,fmt:'3v3',bo:3,weeks:1});
              if(!reply?.ok&&!reply?.declined)return false;
              record('booking',to.name+' · '+(reply.ok?reply.scrim.date:t('Scrim declined','Scrim refusé')));return true;
            }
            if(code==='cup'&&e.customTournaments?.add){
              for(let i=5;i<=35;i++){
                const start=e.addDays(today,i),end=e.addDays(start,3);
                if([...(s.events||[]),...(s.customTournaments?.events||[]),...(s.uxMajors?.events||[])].some(v=>v.startDate<=end&&v.endDate>=start)||
                  s.uxScrims?.list?.some(v=>v.date>=start&&v.date<=end)||s.fixtures?.some(f=>!f.played&&f.date>=start&&f.date<=end&&[f.homeId,f.awayId].includes(own.id)))continue;
                const reply=e.customTournaments.add(s,{name:'Invitational '+start,teams:8,mine:true,wildcards:7,stages:[{type:'single',start,end,bestOf:3,finalBestOf:5}]});
                if(!reply?.ok)return false;
                record('cup',reply.event.name+' · '+start,true);return true;
              }
              return false;
            }
            const avg=c=>members(c).filter(eligible).map(p=>p.rating).sort((a,b)=>b-a).slice(0,3).reduce((a,b)=>a+b,0)/3;
            const rounds=code==='cup'?3:1;
            let wins=0;
            for(let j=0;j<rounds;j++){
              if(avg(own)-avg(to)+40*(rng(code+j)-.5)<0)break;
              wins++;
            }
            const win=wins===rounds;
            if(code==='camp'){staff.forEach(p=>morale(p,4));reputation({world:2,team:2})}
            else{staff.forEach(p=>morale(p,win?3:-1));reputation({sport:win?2:-1,media:win?2:0})}
            if(code==='cup'&&win){money(own,3000);if(player)balance(500)}
            record(code,q.text+' · '+wins+'/'+rounds+(win&&code==='cup'?' · +$3000':''),code==='cup');return true;
          }
          break;
        case 'format':
          if(yes){
            if(s.rlcRegionalPlan||s.rlcTournamentUpgrade||q.season!==s.season)return false;
            s.rlcRegionalPlan={split:1,season:s.season+1,sizes:q.sizes};
            if(q.slots)d.major={season:s.season+1,slots:q.slots};
          }
          break;
        default:return false;
      }
      record(code,(staffAction?t('Staff · ','Staff · '):'')+q.text+' · '+(expired?t('Expired','Expiré'):yes?staffAction?t('Approved','Validé'):q.options[i]:t('Declined','Refusé')));
      return true;
    }
    function advance(previousBalance){
      if(d.last===today||s.liveGame||s.pendingMatch!=null)return;
      owners();
      if(d.season!==s.season){
        for(const p of s.players)if(p.rlcFarewell!=null&&p.rlcFarewell<s.season&&!p.retired&&p!==me&&e.completeTransfer){
          const c=team(p.teamId);
          if(c===own||c&&c.playerIds.length<=3)continue;
          if(c)move(p,c,null);p.retired=true;delete p.rlcFarewell;
        }
        if(s.u64&&d.major&&d.major.season<=s.season&&e.majorSlotsFor?.rlcDynamic)s.u64.slots={...d.major.slots};
        d.runs={};d.regions={};d.season=s.season;delete d.leader;
      }
      if(d.last)world();
      d.pairs=d.pairs.filter(q=>q.ids.every(id=>get(id)));
      d.last=today;
      d.pending=d.pending.filter(q=>{
        if(staffOnly(q.code))return false;
        if(q.club!==s.userTeamId||!own||q.pid!=null&&get(q.pid)?.teamId!==own.id||
          q.code==='trial'&&!market()||q.code==='format'&&(q.season!==s.season||s.rlcRegionalPlan||s.rlcTournamentUpgrade))return false;
        if(q.until>=now)return true;
        decide(q,-1,true);return false;
      });
      if(d.delayPay&&d.delayPay.club!==own?.id)delete d.delayPay;
      if(d.delayPay&&s.salaryMonth>d.delayPay.month){
        const amount=Math.max(0,Math.min(Math.floor(e.monthlySalary(s)*.25),Math.floor(s.wallet.balance-previousBalance)));
        if(amount){balance(-amount);later('pay',7,{amount});record('held',t('Payment delayed','Paiement reporté')+' · '+amount+' $')}
        delete d.delayPay;
      }
      d.due=d.due.filter(q=>{
        if(q.at>now)return true;
        if(q.code==='pay'){balance(q.amount);record('pay',t('Salary paid','Salaire régularisé')+' · '+q.amount+' $')}
        return false;
      });
      if(!own){delete d.trial;delete d.secret;delete d.deal;return}
      if(d.deal){
        const {id,source,dest,pid}=d.deal,from=team(source),p=get(pid);
        const status=s.careerMove?.offers?.find(o=>o.id===id)?.status;
        if(own.id===dest){
          if(p&&from&&p.teamId===source&&from.playerIds.length>=4&&own.playerIds.length<7&&eligible(p)&&e.completeTransfer){
            move(p,from,own);record('joint',p.name+' + '+me.name+' → '+own.name,true);
          }else if(p&&p.teamId!==dest)record('separated',p.name+t(' could not follow',' ne peut pas suivre'));
          delete d.deal;
        }else if(!['agreed','pending'].includes(status)||own.id!==source)delete d.deal;
      }
      if(d.club!==own.id){
        if(player&&d.club!=null){
          const duo=d.pairs.find(v=>v.ids.includes(me?.id)),rejoined=duo?.ids.every(id=>get(id)?.teamId===own.id);
          morale(target,rejoined?4:-5);reputation({loyalty:rejoined?3:-4,world:d.region!==region(own)?4:0});
          if(rejoined)record('reunion',own.name+' · '+duo.ids.map(id=>get(id).name).join(' + '),true);
          record('adapt',own.name+t(' · Settling in',' · Période d’adaptation'));
        }
        d.club=own.id;d.region=region(own);d.losses=0;
      }
      const starting=starters(own);
      d.reserves=mates.filter(p=>!starting.includes(p.id)).map(p=>p.id);
      if(!d.marketAt||now-d.marketAt>=5){
        d.marketAt=now;roster();
        if(market()&&e.completeTransfer){
          for(const p of s.players.filter(p=>p.rlcDestination&&!p.retired&&p!==me&&p.transferListed)){
            const src=team(p.teamId),dest=clubs().find(c=>region(c)===p.rlcDestination&&c!==own&&c.playerIds.length===3&&c.budget>p.wage*3);
            if(dest&&src&&src.playerIds.length>=4&&src!==own){move(p,src,dest,p.wage*2);delete p.rlcDestination}
          }
        }
      }
      if(!d.next)d.next=now+3;
      const nearLan=s.events?.some(v=>v.international&&day(v.startDate)-now===6);
      if(now>=d.next||nearLan||d.log.some(v=>['camp','scrim','friendly'].includes(v.code)&&day(v.date)===now-1)){
        incident();d.next=now+5+Math.floor(rng('next')*6);
      }
      if(d.style&&d.style.club===own.id&&now<=d.style.end&&s.social&&s.social.yTactic?.date!==today)
        s.social.yTactic={date:today,club:own.id,plan:d.style.id};
      if(!player&&s.calendar==='rlcs'&&s.u64&&s.regions?.length>1&&d.format!==s.season&&!s.rlcRegionalPlan&&!s.rlcTournamentUpgrade&&
        s.events?.length&&s.events.every(v=>v.stage==='done'||v.endDate&&v.endDate<today)){
        const ids=s.regions.map(v=>v.id).filter(k=>!k.endsWith('_b'));
        const sizes=Object.fromEntries(ids.map(k=>[k,s.rlcRegionalSizes?.[k]||64]));
        const best=d.leader||ids[0],other=ids.filter(k=>k!==best).sort((a,b)=>(d.regions[a]||0)-(d.regions[b]||0))[0];
        if(other){
          sizes[best]=64;sizes[other]=sizes[other]===64?32:64;
          const slots=e.majorSlotsFor?.rlcDynamic?Object.fromEntries(ids.map(k=>[k,e.majorSlotsFor(s,k)])):null;
          const donor=slots&&ids.filter(k=>k!==best&&slots[k]>1).sort((a,b)=>(d.regions[a]||0)-(d.regions[b]||0))[0];
          let text=t('Next season · Open slots ','Saison suivante · Places en Open ')+best+' 64 / '+other+' '+sizes[other];
          if(donor&&d.leader){
            slots[donor]--;slots[best]++;
            text+=' · Major '+best+' +1 / '+donor+' −1';
          }
          if(ask('format',text,[t('Approve','Valider')],{season:s.season,sizes,slots:donor&&d.leader?slots:null},30))d.format=s.season;
        }
      }
      if(!player)return;
      const press=s.rlcLastInterview;
      if(press&&press.id!==d.interview){
        d.interview=press.id;
        if(press.choice!=='skip'){
          const negative=['club','leak','coach','taunt'].includes(press.choice);
          reputation({pro:negative?-5:1,media:negative?4:2,business:negative?-3:1,team:press.choice==='back'?5:negative?-3:1,loyalty:press.choice==='exit'?-6:press.choice==='team'?2:0});
          if(r.media>55)me.followers=(me.followers||0)+Math.round((r.media-50)*2);
        }
      }
      if(r.pro<30&&d.coachReview!==today.slice(0,7)){
        d.coachReview=today.slice(0,7);trust(-3);
        record('conduct',t('Professional conduct review · Coach trust −3','Entretien disciplinaire · Confiance du coach −3'));
      }
      const debt=s.social?.yReputationDebt||0;
      if(debt>(d.debt||0))reputation({pro:-Math.min(6,debt-(d.debt||0)),team:-2});
      d.debt=debt;
      evaluate();invitation();secret();reveal();
    }
    return {d,advance,result,decide,record,player,me,own,move,team,get,market};
  }
  wrap('setDayNote',(fn,s,key,text,...args)=>{
    if(key!=='rlc-dynamics/v1')return fn(s,key,text,...args);
    if(s?.pendingMatch!=null||s?.liveGame||s?.rlcRanked?.active?.fixture?.played===false)return {ok:false};
    const c=context(s),match=/^(\d+)\/(-1|0|1)$/.exec(text);
    const q=match&&c?.d.pending.find(q=>q.id===+match[1]);
    if(!q||q.until<day(s.currentDate)||+match[2]>=q.options.length||!c.decide(q,+match[2]))return {ok:false};
    c.d.pending=c.d.pending.filter(v=>v!==q);return {ok:true};
  });
  e.setDayNote.rlcDynamics=true;
  wrap('applyUserResult',(fn,s,f,...args)=>{
    const done=f?.played,res=fn(s,f,...args);
    if(!done&&f?.played&&!f.rlcRanked&&!res?.error)context(s)?.result(f);
    return res;
  });
  for(const key of ['advance','startNextSeason'])wrap(key,(fn,s,...args)=>{
    if(!s?.liveGame&&s?.pendingMatch==null&&s?.rlcDynamics?.pending?.some(q=>['admin','visa'].includes(q.code)&&q.until<=day(s.currentDate))){
      const c=context(s);
      if(c)c.d.pending=c.d.pending.filter(q=>{
        if(!['admin','visa'].includes(q.code)||q.until>day(s.currentDate))return true;
        c.decide(q,-1,true);return false;
      });
    }
    const before=s?.currentDate,prior=s?.season,previousBalance=s?.wallet?.balance??0;
    const res=fn(s,...args);
    if(!res?.error&&(s?.currentDate>before||s?.season!==prior))context(s)?.advance(previousBalance);
    return res;
  });
  wrap('attemptContract',(fn,s,kind,id,...args)=>{
    if(s?.players?.some(p=>p.rlcNoRenew?.club===s.userTeamId&&p.rlcNoRenew.until>=day(s.currentDate))){
      const p=e.contractInfo?.(s,kind,id,args[2])?.player;
      if(p?.rlcNoRenew?.club===s.userTeamId&&p.teamId===s.userTeamId&&p.rlcNoRenew.until>=day(s.currentDate))
        return {ok:false,error:p.name+(/^fr/.test(s.lang||s.social?.yLanguage||'')?' refuse de prolonger.':' refuses to renew.')};
    }
    return fn(s,kind,id,...args);
  });
  wrap('answerCareerOffer',(fn,s,id,action,...args)=>{
    const offer=s?.careerMove?.offers?.find(v=>v.id===id&&v.status==='pending'),c=offer&&context(s);
    const dest=c?.team(offer.clubId),src=c?.own,buddy=c?.get(offer.rlcBuddy);
    if(action==='accept'&&offer?.rlcBuddy!=null&&(!buddy||buddy.teamId!==src?.id||!dest||dest.playerIds.length>5||src.playerIds.length<5||!c.market()||!e.completeTransfer))
      return {ok:false,error:'Duo unavailable'};
    const out=fn(s,id,action,...args);
    if(c&&dest&&src&&buddy&&action==='accept'&&out?.ok&&s.userTeamId!==dest.id)
      c.d.deal={source:src.id,dest:dest.id,id,pid:buddy.id};
    if(c&&dest&&src&&src!==dest&&s.userTeamId===dest.id&&out?.ok){
      if(buddy&&buddy.teamId===src.id&&dest.playerIds.length<7&&src.playerIds.length>=4)c.move(buddy,src,dest);
      const pair=c.d.pairs.find(q=>q.ids.includes(s.userPlayerId));
      if(pair&&!buddy)c.d.rep.loyalty=clamp(c.d.rep.loyalty-4);
    }
    return out;
  });
}
function installDynamicsUi(){
  if(window.rlcDynamicsUi||typeof BIG_LISTS==='undefined'||typeof homeHtml!=='function'||!window.hub?.setDayNote)return;
  window.rlcDynamicsUi=true;
  const orig=homeHtml,t=(en,fr)=>/^fr/i.test(document.documentElement.lang)?fr:en;
  const title=()=>t('Career Events','Vie de la carrière');
  let section='inbox',owner,busy=false;
  const personal=['trial','brand','rest','relocate','argument','tactics','motivation'];
  const pending=s=>(s.rlcDynamics?.pending||[]).filter(q=>q.club===s.userTeamId&&
    (s.mode!=='player'||personal.includes(q.code)&&(q.code!=='rest'||q.pid===s.userPlayerId)));
  const css=document.createElement('style');
  css.textContent=`
    .grid-home .rlc-library[data-key=rlcEvents] .library-counts{grid-template-columns:repeat(2,1fr)}
    .grid-home [data-key=rlcEvents] svg{width:32px;height:32px;flex-shrink:0}
    .ce-page{max-width:1080px;margin:auto;padding:clamp(12px,3vw,34px);color:var(--text);line-height:1.45;overflow-wrap:anywhere}
    .ce-page nav,.ce-actions,.ce-top{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .ce-page nav{padding-bottom:16px;border-bottom:1px solid #8799ac55}
    .ce-page h2{font-size:clamp(20px,2.4vw,30px);margin:22px 0 6px;line-height:1.15}
    .ce-page p{margin:6px 0 14px;opacity:.85}
    .ce-page .ce-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:14px;margin-top:18px}
    .ce-box{padding:18px;border:1px solid #8195ac55;border-radius:12px;background:#8195ac0c}
    .ce-top{justify-content:space-between;font-size:16px}.ce-top b{font-variant-numeric:tabular-nums}
    .ce-score{height:6px;border-radius:6px;background:#8299b53d;position:relative;margin:14px 0}
    .ce-score i{display:block;border-radius:6px;height:100%;background:var(--accent,#2bb9ad)}
    .ce-score:after{content:'';position:absolute;left:50%;top:-3px;height:12px;border-left:2px solid currentColor}
    .ce-page small{font-size:12px;opacity:.8}.ce-row{display:grid;grid-template-columns:minmax(74px,110px) 1fr;gap:14px;padding:14px 0;border-bottom:1px solid #8195ac44}
    .ce-page .btn{white-space:normal;height:auto;min-height:34px}
  `;
  document.head.appendChild(css);
  const date=v=>typeof fmtDateShort==='function'?fmtDateShort(v):v;
  BIG_LISTS.rlcEvents={title,render(){
    const s=S.career,d=s.rlcDynamics,player=s.mode==='player',items=pending(s);
    if(owner!==S.saveId){owner=S.saveId;section='inbox'}
    const tabs=[['inbox',t('Decisions','Décisions')+' · '+items.length],...(player?[['rep',t('Reputation','Réputations')]]:[]),['log',t('Timeline','Historique')]];
    const tabsHtml=tabs.map(([id,label])=>'<button class="btn sm '+(id===section?'primary':'ghost')+'" aria-pressed="'+(section===id)+'" data-ce-tab="'+id+'">'+label+'</button>').join('');
    const log=(d?.log||[]).map(v=>'<div class="ce-row"><small>'+esc(date(v.date))+'</small><span>'+esc(v.text)+'</span></div>');
    let body='';
    if(section==='rep'&&player){
      const metrics=[
        ['sport','Sporting','Sportive','Winning series improves your chances of a trial with stronger clubs.','Tes victoires en série attirent les clubs plus forts et facilitent les essais.'],
        ['pro','Professionalism','Professionnalisme','Public criticism and leaks affect coach trust and recruitment.','Les critiques publiques et les fuites fragilisent la confiance du coach et tes chances de recrutement.'],
        ['media','Media profile','Médiatique','Interviews and high-profile wins help grow your audience.','Tes interviews et tes victoires marquantes attirent des abonnés.'],
        ['business','Commercial value','Commerciale','Your public image affects campaign offers and trial salaries.','Ton image influence les campagnes de sponsors et le salaire proposé après un essai.'],
        ['team','Teamwork','Collective','Supporting teammates helps secure their vote during trials.','Défendre un coéquipier en public aide à convaincre les joueurs qui évaluent ton essai.'],
        ['loyalty','Loyalty','Fidélité','Transfer requests and club changes influence board decisions.','Tes demandes de départ et tes changements de club comptent dans la décision des dirigeants.'],
        ['clutch','Clutch','Matchs décisifs','Close series and playoffs influence how coaches rate you under pressure.','Les séries serrées et les phases finales montrent au coach comment tu joues sous pression.'],
        ['world','International','Internationale','Results abroad attract interest from other regions.','Tes résultats internationaux et ton expérience à l’étranger favorisent les offres hors de ta région.']
      ];
      body='<h2>'+t('How people see you','Comment tu es perçu')+'</h2><p>'+t('Each score starts at 50. The central mark shows that starting point. These scores are independent of your skill rating.','Chaque note démarre à 50 sur 100. Le trait central indique ce point de départ. Ces notes sont indépendantes de ton niveau de jeu.')+'</p><div class="ce-grid">'+metrics.map(([k,en,fr,a,b])=>{
        const n=d?.rep?.[k]??50;
        return '<article class="ce-box"><div class="ce-top"><strong>'+t(en,fr)+'</strong><b>'+n+'<small> / 100</small></b></div><div class="ce-score"><i style="width:'+n+'%"></i></div><small>'+t('Since the start','Depuis le début')+' · '+(n>50?'+':'')+(n-50)+'</small><p>'+t(a,b)+'</p></article>';
      }).join('')+'</div>';
    }else if(section==='log'){
      body='<h2>'+t('Recent events','Derniers événements')+'</h2>'+ (log.join('')||t('No history yet.','Aucun événement enregistré.'));
    }else{
      const hints={trial:t('Three simulated scrims. The coach, team and board then evaluate your application.','Trois scrims simulés. Le coach, les joueurs et la direction évaluent ensuite ta candidature.'),
        brand:t('Accept to collect the fee and improve your commercial profile.','Accepter te rapporte la somme indiquée et améliore ta réputation commerciale.'),
        rest:t('You will miss matches during your break.','Tu ne seras pas disponible pour les matchs pendant ta pause.'),
        relocate:t('Updates your preferred region for offers.','Modifie la région ciblée pour tes offres de transfert.'),
        tactics:t('Your response affects coach trust.','Ta réponse influence la confiance du coach.'),
        argument:t('Mediation can improve morale and trust.','Une médiation peut améliorer le moral et la confiance.'),
        motivation:t('Setting new goals can help restore morale.','Revoir les objectifs peut aider à retrouver le moral.')};
      const pair=d?.pairs?.find(q=>q.ids.includes(s.userPlayerId));
      body='<h2>'+t('Your decisions','Tes décisions')+'</h2><p>'+ (player?t('You control your career. Staff manage the squad and club budget.','Tu gères ton parcours. Le staff décide de la composition et du budget du club.'):t('Review club matters before their deadline.','Traite les demandes du club avant leur échéance.'))+'</p>'+
        (items.length?'<div class="ce-grid">'+items.map(q=>'<article class="ce-box"><small>'+t('Reply by ','Répondre avant le ')+esc(date(new Date(q.until*86400000).toISOString().slice(0,10)))+'</small><h3>'+esc(q.text)+'</h3><p>'+esc(hints[q.code]||'')+'</p><div class="ce-actions">'+[...q.options,t('Decline','Refuser')].map((v,i)=>'<button class="btn sm '+(i===q.options.length?'ghost':'primary')+'" data-dyn="'+q.id+'/'+(i===q.options.length?-1:i)+'">'+esc(v)+'</button>').join('')+'</div></article>').join('')+'</div>':'<div class="ce-box">'+t('You are up to date. No decision is due.','Tout est à jour. Aucune décision en attente.')+'</div>')+
        (pair?'<p>Duo · '+esc(pair.ids.map(id=>s.players.find(p=>p.id===id)?.name||'—').join(' + '))+'</p>':'')+
        (d?.trial?'<p>'+t('Trial in progress','Essai en cours')+' · '+d.trial.scores.length+'/3</p>':'')+
        (log.length?'<h2>'+t('Latest updates','Dernières nouvelles')+'</h2>'+log.slice(0,3).join(''):'');
    }
    return '<div class="ce-page"><nav>'+tabsHtml+'</nav>'+body+'</div>';
  }};
  homeHtml=function(...args){
    const html=orig.apply(this,args),s=S?.career;
    if(!s)return html;
    const template=document.createElement('template');template.innerHTML=html;
    const training=template.content.querySelector('.home-right > [data-key="training"]'),column=template.content.querySelector('.home-left');
    const count=pending(s).length;
    const link='<button class="rlc-library" type="button" data-action="see-all" data-key="rlcEvents"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><rect x="5" y="6" width="22" height="22" rx="4"/><path d="M11 3v6m10-6v6M5 13h22M11 20l4 4 7-8"/></svg><span><strong>'+title()+'</strong><span class="library-counts"><span><b>'+count+'</b>'+t('Pending','À traiter')+'</span><span><b>'+(s.rlcDynamics?.log?.length||0)+'</b>'+t('History','Historique')+'</span></span></span></button>';
    (training||column)?.insertAdjacentHTML(training?'afterend':'beforeend',link);
    return template.innerHTML;
  };
  document.addEventListener('click',event=>{
    if(event.target.closest?.('[data-key="rlcEvents"]'))section='inbox';
    const tab=event.target.closest?.('[data-ce-tab]');
    if(tab){section=tab.dataset.ceTab;renderWindows()}
  },true);
  document.addEventListener('click',async event=>{
    const button=event.target.closest?.('[data-dyn]');
    if(!button||busy)return;
    const save=S.saveId;busy=true;
    try{
      const reply=await window.hub.setDayNote({day:'rlc-dynamics/v1',text:button.dataset.dyn});
      if(save!==S.saveId)return;
      if(!reply?.ok)throw Error();
      S={...S,...reply};render();if(typeof renderWindows==='function')renderWindows();
    }catch{showToast(t('Decision unavailable','Décision indisponible'),'error')}
    finally{busy=false}
  });
}
module.exports={installDynamics,installDynamicsUi};
