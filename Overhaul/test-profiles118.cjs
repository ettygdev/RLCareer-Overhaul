const assert=require('node:assert/strict'),vm=require('node:vm');
const engine={...require('./.build/engine/league')};
const social=require('./src/coach-social.cjs');
const catalog={profiles:[{id:'ferra',name:'Ferra',realName:'Victor',nation:'France',status:'active'}]};
const coach='rlcCoach:ferra',archive=social.coachArchiveKey('ferra');
const state={mode:'player',userTeamId:1,rlcCoaches:{clubs:{1:'ferra'}},teams:[{id:1,name:'Vitality'}],
 social:{posts:[{id:10,kind:'creator',authorId:1,text:'today',date:'2027-01-03'},{id:9,kind:'coach',rlcCoachId:'ferra',authorId:'ferra',text:'analysis',date:'2027-01-03'}],
 archive:[{id:8,kind:'creator',authorId:1,replyTo:10,text:'reply',date:'2027-01-02'},{id:7,kind:'coach',rlcCoachId:'ferra',authorId:'ferra',replyTo:10,text:'coach reply',date:'2027-01-02'},{id:6,kind:'player',authorId:1,text:'player',date:'2027-01-01'}]}};
social.installCoachSocial(engine,catalog,social.coachAudience,social.coachArchiveKey);
const ids=key=>engine.socialTimeline(state,key).map(p=>p.id);
assert.deepEqual(ids('k1'),[10,8]);assert.deepEqual(ids(archive),[9,7]);assert.deepEqual(ids('p1'),[6]);
const empty=()=>'',arr=()=>[];
const ctx={S:{career:state,social:{wall:state.social.posts}},C:()=>state,window:{},BIG_LISTS:{search:{}},bigListHtml:empty,nationText:empty,playerById:empty,squadHtml:empty,trainingTileHtml:empty,
 document:{head:{appendChild(){}},addEventListener(){},createElement:()=>({}),documentElement:{lang:'fr'}},
 xAccountOf:empty,xMeKey:empty,xAvatarHtml:empty,xSearchResults:arr,xFollowBtnHtml:empty,xFollows:arr,postHtml:empty,xHasFace:empty,xKeyOfPost:empty,
 xProfileWall:key=>({key,posts:engine.socialTimeline(state,key)}),xPeople:arr,xClubs:arr,xQuery:'@ferra',teamById:id=>state.teams[0],
 xProfileHtml:key=>ctx.xProfileWall(key).posts.filter(p=>!!p.replyTo===ctx.replies).map(p=>p.id).join(',')};
vm.runInNewContext('('+require('./src/coaches-ui.cjs').installCoachesUi.toString()+')('+JSON.stringify(catalog)+',()=>20,'+social.coachArchiveKey.toString()+')',ctx);
ctx.xSearchResults=()=>[{key:'p1',name:'Ferra',handle:'ferra',followers:3000}];
ctx.window.rlcBindCoachSearch();ctx.window.rlcBindStaffProfiles();ctx.window.rlcBindCoachSearch();
assert.equal(ctx.xSearchResults().filter(p=>p.key===coach).length,1);
for(const query of ['Victor','vitality','@Ferra']){ctx.xQuery=query;assert(ctx.xSearchResults().some(p=>p.key===coach))}
ctx.replies=false;assert.equal(ctx.xProfileHtml(coach),'9');assert.equal(ctx.xProfileHtml('k1'),'10');
ctx.replies=true;assert.equal(ctx.xProfileHtml(coach),'7');assert.equal(ctx.xProfileHtml('k1'),'8');
assert(!ctx.S.social.profileWall);
console.log('PROFILES118_OK');


