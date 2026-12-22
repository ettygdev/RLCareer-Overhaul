'use strict';

function createDmRelationships(engine) {
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const round = value => Math.round(value * 10) / 10;

  function teammateOf(state, peer) {
    return peer.id !== state.userPlayerId && peer.teamId >= 0 && peer.teamId === state.userTeamId;
  }

  function current(state, peer) {
    const teammate = teammateOf(state, peer);
    const saved = state.social?.yRelationships?.[peer.id];
    const legacy=state.playerTalk?.synergy?.[peer.id]?.n!=null?(engine.rlcTalk?.synergyOf(state,peer.id)??state.playerTalk.synergy[peer.id].n):undefined;
    const trust = clamp(saved?.trust ?? legacy ?? 50,0,100);
    const bond=engine.rlcTalk?.bondOf(state,{kind:'player',id:peer.id})??state.playerTalk?.bond?.['p'+peer.id]??50;
    const morale = Number.isFinite(peer.morale) ? clamp(peer.morale, 0, 100) : 72;
    return { teammate, trust, bond, morale: teammate ? morale : null };
  }

  const signals = {
    greeting: [
      [7, /^(?:hey|hi|hello|salut|bonjour|yo|hola|ola|hallo|مرحبا|اهلا)[!.\s]*$/u],
      [3, /^(?:hey|hi|hello|salut|bonjour|hola|ola|hallo)\b/u]
    ],
    checkin: [
      [8, /(?:how (?:are you|are things)|how(?:'s| is) it going|comment (?:ca va|vas-tu)|tu vas bien|como (?:estas|vais)|wie geht|كيف حالك)/u],
      [6, /^(?:ca va|all good|tout va bien|tudo bem|alles gut)[?؟!.\s]*$/u],
      [8, /(?:you doing ok|are you all right|you good|tu tiens le coup|est-ce que ca va|como te sientes|alles okay bei dir)/u]
    ],
    apology: [
      [8, /^(?:desolee?|je m'excuse|pardon|sorry|i apologi[sz]e|my bad|lo siento|desculpa|tut mir leid|اسف|اعتذر)(?:[.! ,]|$)/u],
      [6, /(?:j'ai eu tort|je regrette|i was wrong|i owe you an apology|fue mi error|foi erro meu|mein fehler|كان خطاي)/u],
      [8, /(?:i take it back|i shouldn't have (?:said|blamed)|i should not have (?:said|blamed)|that was on me|c'etait ma faute|je n'aurais pas du te parler comme ca|j'ai ete trop dur|je retire ce que j'ai dit|perdon|foi culpa minha)/u]
    ],
    conflict: [
      [8, /(?:^|\b)(?:tu nous as fait perdre|c'est ta faute|you cost us|you made (?:us|use) (?:lose|loose)|it's your fault|perdimos por tu culpa|perdemos por tua culpa|du bist schuld)(?:\b|$)/u],
      [8, /(?:^|\b)(?:t'es nul(?:le)?|tu es nul(?:le)?|you(?:'re| are) (?:useless|trash)|du bist nutzlos|eres inutil|voce e inutil)(?:\b|$)|انت عديم الفائدة|انت السبب/u],
      [5, /(?:stop ball ?chasing|arrete de (?:chase|ballchase)|tu ne rotates jamais|you never rotate|deja de perseguir)/u],
      [9, /\b(?:you (?:suck|played (?:like trash|awfully)|(?:threw|ruined|sold) (?:it|the game|the match|the series))|tu (?:pues|as tout gache|as sabote le match)|tu joues comme un pied|juegas fatal|jogas mal|du spielst mies)\b/u],
      [9, /\b(?:it (?:was|is) (?:all )?on you|it(?:'s| is| was) (?:all )?because of you|it(?:'s| is| was) (?:all )?your fault|tout est de ta faute|c'est (?:entierement )?a cause de toi|on a perdu a cause de toi|la derrota fue por tu culpa|war deine schuld)\b/u],
      [3, /\b(?:because of you|a cause de toi|por tu culpa|wegen dir)\b/u],
      [3, /\b(?:useless|trash|nul|faute|blame|culpa|schuld|choke|throw)\b/u]
    ],
    thanks: [
      [7, /^(?:merci|thanks|thank you|gracias|obrigad[oa]|danke|شكرا)(?:[!. ,]|$)/u],
      [6, /(?:j'apprecie|je te remercie|appreciate it|thanks for having my back|te lo agradezco|agradeco|ich schatze)/u],
      [7, /(?:you saved us|you bailed me out|we couldn't have done it without you|tu nous as sauves|merci de m'avoir couvert)/u]
    ],
    respect: [
      [7, /(?:je respecte|i respect|respect for|bien joue|well played|nice play|bien jugado|bem jogado|gut gespielt|احسنت|لعب جيد)/u],
      [7, /^(?:bravo|gg|good game|ggs)[!.\s]*$/u],
      [7, /(?:good job|great work|nice save|nice shot|you played well|tu as bien joue|bel arret|beau tir|beau boulot)/u]
    ],
    hype: [
      [7, /(?:on prend la prochaine|on se reprend ensemble|on va rebondir|we(?:'ll| will) bounce back|we got (?:this|the next one)|we've got the next|let's go|vamos a por|vamos ganhar|das nachste holen|سنفوز)/u],
      [6, /^(?:allez|vamos|lets go|come on)[!\s]+$/u],
      [7, /(?:keep your head up|you've got this|we'll get them next time|on lache rien|on aura la prochaine|garde la tete haute)/u]
    ],
    joke: [
      [8, /(?:je rigole|c'est une blague|just kidding|i'm kidding|only joking|es broma|estou a brincar|nur ein scherz|امزح)/u],
      [4, /\b(?:lol|mdr|lmao|jajaja|kkkk|haha+)\b|[😂🤣]/u]
    ],
    cocky: [
      [7, /(?:i carried|i'm carrying|i am the best|i'm built different|j'ai carry|j'ai porte l'equipe|je suis le meilleur|yo cargue|ich habe euch getragen)/u]
    ],
    gameplay: [
      [6, /\b(?:flip reset|reset|rotation|overcommit|replay|double commit|clip|boost|save|arret|aerial|passe)\b/u]
    ],
    roster: [
      [6, /\b(?:transfert|transfer|roster|recrue|recruit|signing|lineup|effectif|plantel)\b/u]
    ],
    win: [[5, /\b(?:victoire|win|won|gagne|victoria|vitoria|sieg)\b|فوز/u]],
    loss: [[5, /\b(?:defaite|perdu|loss|lose|loose|lost|defeat|derrota|niederlage)\b|خسار/u]],
    question: [[4, /[?؟]/u]]
  };

  const effectOf = { respect:'support', thanks:'support', hype:'support', conflict:'conflict', apology:'apology' };
  const chosen = { support:'respect', respect:'respect', thanks:'thanks', hype:'hype', joke:'joke', cocky:'cocky',
    apology:'apology', conflict:'conflict' };

  function interpret(text, intent = 'auto') {
    if (Object.hasOwn(chosen, intent)) {
      const topic = chosen[intent];
      return { topic, effect: effectOf[topic] || null, probability: 1 };
    }
    const raw = String(text ?? '');
    const clean = raw.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
      .replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
    const scores = Object.entries(signals).map(([topic, rules]) => ({
      topic, score: rules.reduce((value, [weight, pattern]) => value + (pattern.test(clean) ? weight : 0), 0)
    }));
    const score = key => scores.find(entry => entry.topic === key);
    // Quoted speech and explicit denial should not penalize the addressee.
    const quoted = /["“«][^"”»]+["”»]/u.test(raw);
    const negatesBlame = /\b(?:not your fault|not blaming you|wasn'?t (?:all )?on you|was not (?:all )?on you|don't blame you|no te culpo|nicht deine schuld|nao foi tua culpa|pas ta faute|pas a cause de toi|je ne te blame pas)\b/u.test(clean);
    const causal = /\b(?:because of you|a cause de toi|por ti|por tu culpa|wegen dir)\b/u.test(clean);
    if (causal && score('loss').score >= 5) score('conflict').score += 6;
    if (causal && score('win').score >= 5 && score('loss').score === 0 &&
        !/\b(?:your fault|ta faute|culpa|schuld)\b/u.test(clean)) {
      score('thanks').score += 8;
      score('conflict').score = 0;
    }
    if (quoted || negatesBlame) score('conflict').score = 0;
    const caveat = /\b(?:mais|but|pero|aber|mas)\b/u.test(clean);
    const conflictingTones = score('conflict').score >= 5 && ['apology','thanks','respect','hype','joke']
      .some(topic => score(topic).score >= 5);

    scores.push({topic:'plain', score:4});
    scores.sort((a, b) => b.score - a.score);
    const [top] = scores;

    // A defeat describes the subject; it does not contradict a clear accusation about that defeat.
    const stances = scores.filter(entry => Object.hasOwn(effectOf, entry.topic) || entry.topic === 'plain' ||
      entry.topic === 'joke' || entry.topic === 'cocky');
    const [stance, runner] = stances;
    const probability = 1 / stances.reduce((sum, entry) => sum + Math.exp((entry.score - stance.score) / 1.65), 0);
    const clearStance = stance.score >= 6 && stance.score - runner.score >= 2 && probability >= 0.53;
    const effect = clearStance && !conflictingTones && !quoted && !caveat ? effectOf[stance.topic] || null : null;
    const topic = conflictingTones ? 'mixed' : effect ? stance.topic : top.topic;
    return { topic, effect, probability };
  }

  function entryFor(state, peer) {
    state.social.yRelationships ||= {};
    return state.social.yRelationships[peer.id] ||= { trust: 50, day: null, used: 0, kinds: [] };
  }

  function apply(state, peer, text, intent = 'auto', interpretation = interpret(text, intent)) {
    const kind = interpretation.effect;
    const date = state.currentDate;
    if (!kind || typeof date !== 'string') return { effect: null };
    const before = current(state, peer);
    if (kind === 'apology' && before.trust >= 50) return { effect: null, reason: 'no-tension' };
    const entry = entryFor(state, peer);
    if (entry.day !== date) {
      entry.day = date;
      entry.used = 0;
      entry.kinds = [];
    }
    if (entry.kinds.includes(kind)) return { effect: null, reason: 'repeated' };
    const base = kind === 'conflict' ? -12 : kind === 'apology' ? 8 : 4;
    const delta = Math.sign(base) * Math.min(Math.abs(base), Math.max(0, 16 - entry.used));
    if (!delta) return { effect: null, reason: 'daily-limit' };
    const after = clamp(before.trust + delta, 0, 100);
    const trustDelta = after - before.trust;
    if (!trustDelta) return { effect: null, reason: 'scale-limit' };
    entry.trust = after;
    entry.used += Math.abs(trustDelta);
    entry.kinds.push(kind);
    let moraleDelta = 0;
    if (before.teammate && typeof engine.adjustMorale === 'function') {
      const impact = kind === 'conflict' ? -7 : kind === 'apology' ? 3 : 2;
      engine.adjustMorale(peer, impact * Math.abs(trustDelta / base), false);
      moraleDelta = round(current(state, peer).morale - before.morale);
    }
    return { effect: { kind, trustDelta, moraleDelta } };
  }

  return {current,apply,interpret};
}

function installYChat(engine,createDmRelationships,getRanks){
  let ranks;
  const note=engine?.setDayNote;
  if(!note || note.rlcYChat)return;
  const relationships=createDmRelationships(engine);
  const error = message => ({ ok: false, error: message });
  const success = extra => ({ ok: true, ySocialAction: true, ...extra });
  function roll(seed) {
    let number = 2166136261;
    for (const character of String(seed)) number = Math.imul(number ^ character.charCodeAt(0), 16777619);
    return (number >>> 0) / 4294967296;
  }
  function replyChance(state, player, extra = 0) {
    const user = state.players?.find(entry => entry.id === state.userPlayerId);
    const fameGap = Math.log10(1 + (user?.followers || 0)) - Math.log10(1 + (player.followers || 0));
    const ego = typeof engine.egoOf === 'function' ? engine.egoOf(player) : 1;
    return Math.max(0.08, Math.min(0.95, 0.61 + (character(player,state).traits.sociability-50)/400 - (state.social?.yReputationDebt||0)/100 + fameGap * 0.13 - (ego - 1) * 0.17 + extra));
  }
  function tone(player) {
    const morale = player.morale ?? 72;
    return morale >= 70 ? 'warm' : morale >= 45 ? 'neutral' : 'cold';
  }
  const responseBank = {
    win: {
      warm: ['Bien joué aussi ! On continue comme ça.', 'Ça fait plaisir après tout le travail de la semaine.', 'On a bien géré les moments chauds.', 'On garde ce rythme pour le prochain match.'],
      neutral: ['GG, on passe à la suite.', 'Un bon résultat. À confirmer au prochain match.', 'C’était solide dans l’ensemble.', 'Le score fait du bien.'],
      cold: ['GG.', 'Bien joué.', 'On verra le prochain.', 'C’est fait.']
    },
    loss: {
      warm: ['Dur à encaisser, mais on peut rebondir.', 'On va regarder le replay et corriger ça.', 'Ça arrive. On se remet au travail ensemble.', 'On a de quoi faire mieux au prochain match.'],
      neutral: ['Il faut passer au prochain match.', 'Il y a des choses à revoir.', 'On en reparlera après le replay.', 'On n’a pas été assez réguliers.'],
      cold: ['Match à oublier.', 'Pas envie d’en parler.', 'On fera le point plus tard.', 'OK.']
    },
    roster: {
      warm: ['Hâte de voir ce que ça donne dans le roster.', 'J’espère que le groupe trouvera vite ses repères.', 'Ça va être intéressant à suivre.', 'J’ai envie de voir comment l’équipe va travailler ensemble.'],
      neutral: ['On verra comment ça prend.', 'Attendons de voir les premières séries.', 'Ça dépendra du rôle que chacun prend.', 'Le terrain donnera la réponse.'],
      cold: ['À voir.', 'Trop tôt.', 'Pas de commentaire.', 'Je préfère attendre.']
    },
    question: {
      warm: ['Bonne question. Je vais y réfléchir !', 'Je n’ai pas la réponse maintenant, mais on en reparle.', 'Je vais y penser. Qu’est-ce que tu en dis ?', 'On pourrait en parler après l’entraînement.'],
      neutral: ['Je ne sais pas encore.', 'Je dois y réfléchir.', 'On verra selon la suite.', 'Pas de réponse pour le moment.'],
      cold: ['On verra.', 'Aucune idée.', 'Pas maintenant.', 'Je ne sais pas.']
    },
    thanks: {
      warm: ['Avec plaisir !', 'Merci à toi !', 'Ça me fait plaisir que tu le dises.', 'Pas de quoi, on est ensemble.'],
      neutral: ['Pas de souci.', 'De rien.', 'Merci, c’est apprécié.', 'Bien reçu.'],
      cold: ['De rien.', 'OK.', 'Pas de quoi.', 'Oui.']
    },
    gameplay: {
      warm: ['C’est le genre d’action que j’aimerais revoir au ralenti.', 'Il faut un sacré timing pour cette action.', 'Ça mérite un clip !', 'On en parle au prochain entraînement.'],
      neutral: ['Ça se joue au timing.', 'Intéressant à revoir sur le replay.', 'Le placement change tout sur ce genre d’action.', 'Beau geste.'],
      cold: ['Pas mal.', 'J’ai vu.', 'Ça arrive.', 'D’accord.']
    },
    general: {
      warm: ['J’ai vu passer ça. Merci pour le message !', 'Content que tu m’en parles.', 'Ça fait plaisir d’avoir des nouvelles.', 'Je garde ça en tête, merci !', 'J’aimerais bien savoir ce que le reste de l’équipe en pense.'],
      neutral: ['J’ai vu, merci.', 'Je vois ce que tu veux dire.', 'Merci pour l’info.', 'On en reparlera.', 'Bien reçu.'],
      cold: ['OK.', 'Vu.', 'D’accord.', 'Je note.', 'Pas grand-chose à ajouter.']
    }
  };
  const localizedReplies = {
    en: ['Great result!', 'Tough loss. We’ll work on it.', 'Let’s see how the roster settles.', 'Worth watching the replay.', 'Good question. I’ll think about it.', 'Any time!', 'Thanks for reaching out.', 'Got it.', 'Seen.', 'We’ll see.'],
    es: ['¡Buen resultado!', 'Dura derrota. Hay que mejorar.', 'Veamos cómo encaja el equipo.', 'Vale la pena ver la repetición.', 'Buena pregunta. Lo pensaré.', '¡De nada!', 'Gracias por escribir.', 'Entendido.', 'Visto.', 'Ya veremos.'],
    de: ['Starkes Ergebnis!', 'Bittere Niederlage. Wir arbeiten daran.', 'Mal sehen, wie sich das Team findet.', 'Das Replay lohnt sich.', 'Gute Frage. Ich denke darüber nach.', 'Gern geschehen!', 'Danke für deine Nachricht.', 'Verstanden.', 'Gesehen.', 'Mal sehen.'],
    pt: ['Belo resultado!', 'Derrota difícil. Vamos trabalhar nisso.', 'Vamos ver como a equipa se adapta.', 'Vale a pena ver a repetição.', 'Boa pergunta. Vou pensar nisso.', 'De nada!', 'Obrigado pela mensagem.', 'Entendido.', 'Visto.', 'Vamos ver.'],
    ar: ['نتيجة رائعة!', 'خسارة صعبة. سنعمل على التحسن.', 'لنرَ كيف يتأقلم الفريق.', 'تستحق اللقطة إعادة المشاهدة.', 'سؤال جيد. سأفكر فيه.', 'على الرحب والسعة!', 'شكرًا على رسالتك.', 'فهمت.', 'تمت القراءة.', 'سنرى.']
  };
  function responseText(text, mood, seed = '', language = 'fr') {
    const input = String(text || '').toLowerCase();
    let topic = 'general';
    if (/(?:perdu|défaite|loss|lost|rough|déçu)/.test(input)) topic = 'loss';
    else if (/(?:transfer|transfert|recru|sign|roster)/.test(input)) topic = 'roster';
    else if (/(?:reset|arrêt|\bsave\b|replay|clip|aérien)/.test(input)) topic = 'gameplay';
    else if (/(?:\bgg\b|victoire|\bwin\b|\bwon\b|gagn|bravo)/.test(input)) topic = 'win';
    else if (/\?/.test(input)) topic = 'question';
    else if (/(?:merci|thanks|thank you)/.test(input)) topic = 'thanks';
    const translated = localizedReplies[language];
    if (translated) {
      const index = ['win','loss','roster','gameplay','question','thanks','general'].indexOf(topic);
      if (mood === 'cold') return translated[topic === 'question' ? 9 : 8];
      if (mood === 'neutral' && roll(seed + ':brief') < 0.4) return translated[7];
      return translated[index];
    }
    const choices = responseBank[topic][mood];
    return choices[Math.floor(roll(seed + ':' + input) * choices.length)];
  }

  // Read only the active career, on demand. Keep a small topic reference for follow-ups.
  function careerDm(state,peer,history,s,language){
    const teams=state.teams||[], players=state.players||[], today=state.currentDate;
    const norm=v=>String(v||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[’']/g,'').replace(/[^\p{L}\d]+/gu,' ').trim();
    const has=v=>v && (' '+s+' ').includes(' '+v+' ');
    const aliases={'team vitality':['vit','vita'],'gentle mates':['m8','m8s','gentlemates'],'karmine corp':['kc','kcorp'],'team falcons':['falcons'],'team bds':['bds'],'shopify rebellion':['shopify','sr'],'twisted minds':['twisted','tm'],'gentlemates':['m8','m8s'],'gentle mates alpine':['m8','m8s','gentle mates'],'karmine corp blue':['kcb'],'team vitality academy':['vita academy'],'gen g mobil1 racing':['geng','gen g'],'spacestation gaming':['ssg'],'team secret':['ts'],'ninjas in pyjamas':['nip'],'team liquid':['tl'],'rocket baguette':['rb'],'team heretics':['th'],'team queso':['tq'],'team dignitas':['dig'],'dignitas':['dig'],'furia esports':['furia'],'g2 esports':['g2']};
    const matches=[];
    const acronyms=new Map();
    for(const t of teams){
      const parts=norm(t.name).split(' ');
      if(parts.length<2)continue;
      const key=parts.map(w=>w[0]).join('');
      if(key.length>=3&&!/^(and|for|the|who|you|did|les|des|sur|our|ago|now|how|was|win|got|lol|one|bro|ggs|mvp)$/.test(key)&&has(key))
        acronyms.set(key,acronyms.has(key)?null:t);
    }
    for(const [key,t] of acronyms)if(t)matches.push({t,key,pos:(' '+s+' ').indexOf(' '+key+' ')});
    for(const t of teams){
      const name=norm(t.name);
      const key=[name,name.replace(/^team | esports$/g,''),norm(t.tag),norm(t.shortName),...(aliases[name]||[])]
        .filter(k=>k.length>=2&&has(k)).sort((a,b)=>b.length-a.length)[0];
      if(key)matches.push({t,pos:(' '+s+' ').indexOf(' '+key+' '),key});
    }
    matches.sort((a,b)=>a.pos-b.pos||b.key.length-a.key.length);
    const previous=history.slice(-16).reverse().find(m=>m.topic?.team!=null)?.topic;
    const refresh=/^(?:(?:and|so|what about|how about|et|alors) )?(?:now|now then|maintenant|mtn|mtnt|la|du coup)(?: bro| alors)?$/.test(s);
    const continuation=refresh||/^(and|et|what about|how about|but|sinon|mais) /.test(s)&&matches.length>0&&previous!=null;
    const follow=continuation||/\b(they|them|their|coach|ils|eux|leur|mvp|overtime|ot|score|contre qui|against who|who did|how did|who won|qui a gagne|et le|and the|roster|prochain|next|finale|which event|quel tournoi)\b/.test(s);
    const stats=/\b(stats|goals|buts|assists|saves|arrets)\b/.test(s);
    const transfer=/\b(transfer|transfert|joined|signed|signe|quitte|plays for|joue chez|joue ou|which team)\b/.test(s);
    const social=/\b(post|posted|tweet|tweeted|tweeté|poste|news|actu|actus|rumeurs|mercato)\b/.test(s);
    let player;
    if(stats||transfer||social||/\b(team|club|roster|lineup|compo|last|serie|series|match|dernier|derniere|next|prochain)\b/.test(s)){
      const words=new Set(s.split(' '));
      player=players.find(p=>p.name?.length>=3&&words.has(p.name.toLowerCase())&&!/^(you|the|who|and|what|how|last|did|our|new|pas|qui|les|une|sur|son|toi|moi|any|that|was|game|win|next|team|first|time|all|one|two|bro|wait|good|score|rank|coach|why|just|how|now|hey|lol|none)$/i.test(p.name));
      if(!player&&(stats||transfer||social))player=players.find(p=>p.name?.includes(' ')&&has(norm(p.name)));
    }
    if(stats||transfer){
      if(/\b(you|your|ur|toi|tu|tes|ton)\b/.test(s))player=peer;
      else if(/\b(my|me|mes|moi)\b/.test(s))player=players.find(p=>p.id===state.userPlayerId);
    }
    const mine=/\b(we|our|us|nous|notre|nos|on joue|on a)\b/.test(s);
    const theirs=/\b(you guys|yall|vous|votre|vos|your team|your last|your next|ton equipe|ton dernier|ton prochain)\b/.test(s);
    const id=matches[0]?.t.id??(mine?state.userTeamId:theirs?peer.teamId:player?.teamId??(follow?previous?.team:null));
    const team=teams.find(t=>t.id===id);
    const fr=language==='fr', say=(a,b)=>fr?a:b;
    const topic={team:id};
    const ours=id!=null&&id===peer.teamId;
    const choose=options=>{
      const fresh=options.filter(v=>!history.slice(-12).some(m=>!m.mine&&m.text===v));
      const pool=fresh.length?fresh:options;
      return pool[Math.floor(roll(peer.id+':'+s+':'+history.length)*pool.length)];
    };
    const fact=(line,reaction='',extra='')=>({language,line:(reaction||line).slice(0,150),
      direct:!reaction,topic,context:reaction?{line, reaction,extra}:undefined});
    if(social){
      const tweets=/\b(post|posted|tweet|tweeted|tweete|poste)\b/.test(s);
      const rows=tweets?state.social?.posts:state.news;
      const row=(Array.isArray(rows)?rows:[]).filter(r=>r.date<=today&&!r.private&&
        (!player||r.name===player.name||hasName(r,player))&&(!matches.length||r.clubId===id||hasName(r,team)))
        .sort((a,b)=>b.date.localeCompare(a.date))[0];
      function hasName(r,p){return norm(r.title||r.headline||r.text).includes(norm(p.name))}
      const quote=tweets?row?.text:row?.title||row?.headline;
      if(quote)return fact((row.name||row.date)+' · '+String(quote).replace(/[<>\r\n]/g,' ').slice(0,108));
    }
    if(player&&stats&&player.career){
      const c=player.career;
      const data=[['games','games'],['goals',say('buts','goals')],['assists','assists'],['saves',say('arrêts','saves')]]
        .filter(([k])=>Number.isFinite(c[k])).map(([k,label])=>c[k]+' '+label);
      const asked=data.filter(v=>has(v.split(' ')[1].replace('ê','e')));
      const numbers=(asked.length?asked:data).join(', ');
      if(numbers)return fact((player.id===peer.id?say('j’en suis à ','i’m at '):
        player.id===state.userPlayerId?say('t’es à ','you’re at '):player.name+say(' en est à ',' has '))+numbers+say(' en tout',' total'));
    }
    if(player&&(transfer||/\b(team|club|equipe)\b/.test(s)&&!matches.length&&!follow&&!has('last'))){
      const log=state.rlcWiki?.clubs?.[player.id]||[];
      const current=teams.find(t=>t.id===player.teamId);
      const old=log.at(-1)?.club===player.teamId?log.at(-2)?.name:null;
      if(current&&player.id===peer.id)return fact(say('jsuis chez ','i’m with ')+current.name+say(' maintenant',' now'));
      if(current&&current.id===peer.teamId)return fact(player.name+say(' est avec nous maintenant',' is with us now'));
      if(current&&old&&log.at(-2)?.club===peer.teamId)return fact(player.name+say(' nous a quittés pour ',' left us for ')+current.name);
      if(current)return fact(player.name+(old?say(' est passé de ',' went from ')+old+say(' à ',' to '):say(' joue chez ',' plays for '))+current.name);
      if(player.teamId===-1)return fact(player.name+say(' est libre',' is a free agent'));
    }
    if(/\b(champion|champions|winner|who won|qui a gagne|qui a remporte)\b/.test(s)&&/\b(open|major|worlds|cup|championship|rlcs)\b/.test(s)){
      const keys=s.split(' ').filter(k=>/^(open|major|worlds|cup|winter|spring|summer|fall|eu|na|sam|oce|mena|ssa|apac|\d+)$/.test(k));
      const event=(state.events||[]).filter(e=>e.championId!=null&&(!e.startDate||e.startDate<=today)&&
        keys.every(k=>(' '+norm(e.name+' '+e.kind)+' ').includes(' '+k+' ')))
        .sort((a,b)=>String(b.startDate).localeCompare(String(a.startDate)))[0];
      const champ=teams.find(t=>t.id===event?.championId);
      if(champ)return fact(champ.id===peer.teamId?say('on l’a gagné 😭','we won it 😭'):champ.name+say(' a gagné ',' won ')+event.name);
      return fact(say('j’ai pas encore le vainqueur','haven’t seen a winner yet'));
    }
    if(!team)return;
    if(has('coach')&&team.rlcMentalCoach?.name)
      return fact(ours?team.rlcMentalCoach.name+say(' c’est notre coach',"'s our coach"):team.rlcMentalCoach.name+say(' coache ',' coaches ')+team.name);
    if(/\b(roster|lineup|effectif|who plays|qui joue|compo)\b/.test(s)){
      const names=players.filter(p=>p.teamId===id&&!p.retired).map(p=>p.name);
      if(names.length)return fact(names.map(n=>ours&&n===peer.name?say('moi','me'):n).join(', '));
    }
    const next=(refresh&&previous?.next===true)||/\b(next|upcoming|prochain|prochaine|quand joue)\b/.test(s);
    topic.next=next;
    const series=continuation||/\b(seen|series|serie|match|game|played|lost|won|did|beat|sweep|swept|gagne|perdu|fait|joue|jouait|win|last|derniere?|vu|saw|clutch|reverse|bo[357])\b/.test(s);
    if(!series&&!follow&&!next)return;
    if(!series&&!next&&!/\b(mvp|ot|overtime|score|contre qui|against who|who won|qui a gagne|which event|quel tournoi)\b/.test(s))return;
    if(/\b(next season|last season|saison prochaine|saison derniere)\b/.test(s))return;
    const other=matches.find(m=>m.t.id!==id)?.t;
    let best;
    function consider(f,event,archive){
      const home=f.homeId??f.home,away=f.awayId??f.away;
      if(home!==id&&away!==id||other&&home!==other.id&&away!==other.id||f.rlcRanked||!f.date)return;
      if(next?f.played||archive||f.date<today:(!archive&&!f.played)||f.date>today||!Number.isInteger(f.homeWins)||!Number.isInteger(f.awayWins)||f.homeWins===f.awayWins)return;
      if(best&&(next?best.f.date<=f.date:best.f.date>f.date))return;
      best={f,event,archive,home:home===id,opp:home===id?away:home};
    }
    for(const f of state.fixtures||[])consider(f);
    if(!best&&!next)for(const season of Object.values(state.rlcWiki?.seasons||{}))
      for(const event of season.events||[])for(const f of event.results||[])consider(f,event,season);
    if(!best)return fact(next?say('jsp encore contre qui',"idk who’s next yet"):ours?say('on a pas encore joué','we haven’t played yet'):choose(say(['jsp frère j’ai pas vu','j’ai pas suivi là'],['idk bro didn’t catch it','nah i missed it'])));
    const {f,home,opp,archive}=best;
    const event=best.event||(state.events||[]).find(e=>e.id===f.eventId);
    const rival=archive?.clubs?.[opp]||teams.find(t=>t.id===opp)?.name||'?';
    const label=archive?.clubs?.[id]||team.name;
    if(next)return fact((ours?say('on joue ','we play '):peer.teamId===opp?say('ils nous jouent','they play us'):say('ils jouent ','they play '))+(peer.teamId===opp?'':rival)+' '+f.date);
    const a=home?f.homeWins:f.awayWins,b=home?f.awayWins:f.homeWins;
    const mvp=players.find(p=>p.id===(f.mvpId??f.mvp))?.name;
    const won=a>b, involved=ours||opp===peer.teamId, weWon=ours?won:!won;
    const us=ours?label:rival,them=ours?rival:label;
    const score=Math.max(a,b)+'-'+Math.min(a,b);
    if(/\b(score|how much|combien|who won|qui a gagne|resultat|result)\b/.test(s))
      return fact((involved?(weWon?say('on a gagné ','we won '):say('on a perdu ','we lost ')):(won?label:rival)+say(' a gagné ',' won '))+score);
    if(has('contre qui')||has('against who')||has('who did they play'))return fact(peer.teamId===opp?say('contre nous 😭','us 😭'):rival);
    if(/\b(ot|overtime|prolongation)\b/.test(s)&&f.games?.length===a+b){
      const count=f.games.filter(g=>g.overtime||g[2]).length;
      return fact(count?count+' OT':say('nan pas d’ot','nah no ot'));
    }
    const last=f.games?.at(-1),ot=!!(last?.overtime||last?.[2]);
    const winner=a>b?label:rival,loser=a>b?rival:label;
    const outcome=winner+say(' a battu ',' beat ')+loser+' '+Math.max(a,b)+'-'+Math.min(a,b);
    if(has('mvp'))return fact(mvp?(mvp===peer.name?say('moi mdr','me lmao'):mvp+' mvp'):say('j’ai pas le mvp de ce match','didn’t catch who got mvp'));
    if(/\b(which event|quel tournoi|when|quand ca|date)\b/.test(s))return fact([event?.name,f.date].filter(Boolean).join(' · '));
    const margin=Math.abs(a-b);
    const need=Math.max(a,b);
    const reverse=need>=3&&margin===1&&f.games?.length===a+b&&f.games.slice(0,need-1).every(g=>{
      const x=g.homeGoals??g[0],y=g.awayGoals??g[1];
      return Number.isFinite(x)&&Number.isFinite(y)&&x!==y&&((x>y)!==((a>b)===home));
    });
    const sweep=need>=2&&Math.min(a,b)===0;
    const close=margin===1&&need>=2;
    let options;
    if(involved){
      if(reverse)options=weWon?say(['on revient de loin mdrr','on leur a mis un reverse sweep 😭'],['we actually pulled off the reverse sweep 😭','still can’t believe we brought that back']):
        say(['on s’est pris le reverse sweep jsuis dégoûté','on avait juste une game à prendre 😭'],['we got reverse swept bro 😭','we needed one more game man']);
      else if(ot)options=weWon?say(['on l’a arrachée en ot 😭','cet ot on a eu chaud'],['we barely got that in ot','that ot took years off my life 😭']):
        say(['perdre en ot ça pique','cet ot me hante encore 😭'],['losing in ot hurts bro','still thinking about that ot 😭']);
      else if(weWon)options=sweep?say(['on leur a pas laissé une game','on les a cuits mdrr'],['we didn’t drop a game 😭','yeah we swept em']):close?
        say(['on a eu chaud là','ça passe de justesse 😭'],['we barely got away with that','bro we almost threw 😭']):
        say(['ouais on a géré','on était bien là'],['yeah we were locked in','we played that well tbh']);
      else options=close?say(['on était à une game 😭','ça fout le seum on était si proches'],['we were so close man','one game off bro 😭']):
        say(['ouais on s’est fait cuire 😭','mdrr m’en parle pas on a pris cher','on s’est fait fumer frère'],['yeah bro we got cooked 😭','they cooked us ngl','man we got smoked 😭']);
    }else if(reverse)options=say(['ce reverse sweep de fou','le reverse sweep jsuis mort 😭'],['that reverse sweep was crazy','bro that reverse sweep 😭']);
    else if(ot)options=say(['la dernière en ot 😭','cet ot de fou'],['that last ot was wild','bro that ot 😭']);
    else if(sweep)options=say(['ouais gros sweep','le sweep était violent 😭'],['yeah bro clean sweep','that sweep was brutal 😭']);
    else if(close)options=say(['c’était tellement serré','ça se joue à rien 😭'],['that was so close','way too close bro']);
    else options=won?say(['ouais ils ont géré','ils étaient chauds'],['yeah they cooked','they looked good ngl']):say(['ils ont pris cher 😭','ouais ils se sont fait cuire'],['they got cooked 😭','rough one for them']);
    const reaction=choose(options);
    const answer=fact(outcome,reaction,[event?.name,f.date,mvp&&'MVP '+mvp].filter(Boolean).join(' '));
    answer.context.perspective=involved?(weWon?'we won':'we lost'):'spectator';
    return answer;
  }
  // Read the purpose of the message before treating words like "next" as a fixture lookup.
  // Rebuild from this save's outgoing messages only. Never copy entire DMs or names into another thread.
  function writingStyle(social,lang){
    if(!['en','fr'].includes(lang))return {};
    const fr=lang==='fr';
    const vocab=fr?['frérot','frère','gros','bg','mon reuf','reuf','chef','frero','wsh','wesh','en vrai','de fou','de ouf','trop chaud','vas y','tkt','ptdr','mdr','trkl','grave','ouais','oe','h24','pq','stp']:
      ['bro','bruh','mate','dude','man','fam','my guy','my dude','homie','dawg','lowkey','highkey','no cap','fr fr','fr','ngl','tbh','aight','bet','yessir','wsg','u','ur','rn','tho','lmao','lol'];
    const counts=new Map();
    let samples=0,words=0;
    const threads=Object.values(social.yDms||{}).filter(Array.isArray);
    const recent=threads.flatMap(t=>t.filter(m=>m.mine&&typeof m.text==='string').slice(-24))
      .sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,120);
    for(const m of recent){
      const value=' '+m.text.toLowerCase().replace(/[^\p{L}\d😭😂💀🔥]+/gu,' ').trim()+' ';
      if(m.directAttack)continue;
      const pair=value.trim().match(/^(?:yo+|hey+|wsh|wesh|salut|slt|aight|ok|ouais|vas y|yeah|bet|gg|merci|thanks|lets) (?:bro|frere|frère|bg|mec|chef|mate|man|dude|gng|boss|cool|go+|bet|fr|bien|grave)\b/u)?.[0];
      if(pair&&m.dmLang===lang)counts.set(pair,(counts.get(pair)||0)+1);
      const hits=vocab.filter(k=>value.includes(' '+k+' '));
      if(m.dmLang?m.dmLang!==lang:!hits.length)continue;
      samples++;words+=value.trim().split(/\s+/).length;
      for(const k of [...hits,...['😭','😂','💀','🔥'].filter(e=>value.includes(e))])counts.set(k,(counts.get(k)||0)+1);
    }
    const frequent=[...counts].filter(([,n])=>n>=2).sort((a,b)=>b[1]-a[1]).map(([k])=>k);
    const address=frequent.find(k=>(fr?vocab.slice(0,8):vocab.slice(0,10)).includes(k));
    return {address,frequent:frequent.slice(0,6),short:samples>=4&&words/samples<6};
  }
  function adaptLine(line,style,lang){
    if(!style.frequent?.length)return line;
    if(style.address)line=line.replace(lang==='fr'?/(?:frérot|frère|bg)(?=$|[\s?!])/u:/\b(bro|bruh|mate|dude)\b/g,style.address);
    if(lang==='en'&&style.frequent.includes('u'))line=line.replace(/\byou\b/g,'u');
    if(lang==='en'&&style.frequent.includes('ur'))line=line.replace(/\byour\b/g,'ur');
    if(lang==='fr'&&style.frequent.includes('oe'))line=line.replace(/\bouais\b/g,'oe');
    if(lang==='fr'&&style.frequent.includes('ptdr'))line=line.replace(/\bmdr+\b/g,'ptdr');
    return line;
  }
  function lockerRoom(s,state,peer,history,trust,pick){
    const same=peer.teamId>=0&&peer.teamId===state.userTeamId;
    const tense=trust<40, low=peer.morale<45;
    const last=history.at(-1);
    const match=history.slice(-16).reverse().find(m=>m.context?.perspective)?.context;
    const lost=match?.perspective==='we lost';
    const reply=(kind,fr,en,locked=false)=>({...pick(fr,en),dmIntent:kind,direct:locked});
    // A preference can vary between contacts but should stay stable for the same person.
    const options=s.match(/\b(?:preferes|prefere|prefer|plutot) (?:jouer |playing )?(?:le |la |the )?(matin|soir|nuit|morning|evening|night) (?:or|ou) (?:le |la |the )?(matin|soir|nuit|morning|evening|night)$/)||
      s.match(/(?:^| )(?:prefer|prefere|preferes|plutot|pick|choose|team) ([\p{L}\d]{2,20}) (?:or|ou) ([\p{L}\d]{2,20})$/u)||
      s.match(/^(?:.* )?(octane|fennec|dominus|breakout|merc|batmobile) (?:or|ou) (octane|fennec|dominus|breakout|merc|batmobile)$/);
    if(options){
      const pair=options.slice(1).sort();
      const choice=pair[roll(peer.id+':'+pair.join('/'))<.5?0:1];
      return reply('choice',[choice+' direct','perso '+choice,choice+' et toi ?'],[choice+' for me',choice+' easy','gotta go with '+choice],true);
    }
    if(/\b(detendre|decompresser|unwind|relax|chill out|clear your head)\b/.test(s)&&/\b(tu|toi|you|u)\b/.test(s))
      return reply('reset',['je coupe le jeu et je mets du son','je sors un peu ça me vide la tête','souvent je chill sur discord et toi ?'],
        ['music and a break from the game tbh','i go for a walk clears my head','usually just chill in discord wbu']);
    if(/^(yo )?(bro+|bruh|dude|mate|fam|dawg|my guy|my dude|homie|frere|frero|frerot|gros|bg|reuf|chef)$/.test(s))
      return reply('ping',['ouais frérot ?','vas-y dis moi','wsh y a quoi ?'],['yo bro what’s up','yeah bro?','sup bro'],true);
    if(/\b(fight|fighting|arguing|argued|beefing|seemed off|looked mad|seemed mad|heated|shouting|yelling|dispute|disputez|disputiez|engueule|engueuler|embrouilles|embrouilliez|pris la tete|tendus?)\b/.test(s)&&
       (last?.dmIntent==='squadmate'||/\b(you two|you guys|u guys|both|vous|entre eux)\b/.test(s)))
      return reply('squadmate',['ça donnait cette impression ? de mon côté ça va','on peut pas être d’accord sur tout mdrr','tkt je lui en veux pas'],
        ['did it sound that bad? we’re cool','nah we can disagree and still be good','nothing personal bro we’re fine'],true);
    if(/\b(cook|smoke|destroy|clap|crush|farm|beat|stomp|sweep|demolish|fumer|plier|rouler dessus|cuire|detruire|eclater|defoncer)\b/.test(s)&&
       /\b(we|lets|gotta|gonna|them|em|on va|on les|faut|va les)\b/.test(s)&&!/\b(did|who|last|yesterday|hier|score|how|why|qui)\b/.test(s))
      return reply('hype',['grave on les lâche pas','ouais on leur laisse rien cette fois','dès le premier kickoff on met la pression'],
        ['fr lets give em no space','yessir lets set the pace early','yeah no free games for them'],true);
    if(/^(fr|real|facts|ong|exactly|for real|no cap|tellement|grave|de fou|de ouf|clairement|jsuis daccord)$/.test(s))
      return reply('agree',['on se comprend mdrr','voilà tu vois'],['glad we’re on the same page','u get it bro'],true);
    if(/^(lol+|lmao+|lmfao+|mdr+|ptdr+|haha+|ahah+)$/.test(s))
      return reply('laugh',['mdrrr','jsuis mort 😭'],['lmaoo','bro 😭'],true);
    const relationship=/\b(between|good with|cool with|ok with|okay with|get along|beef|issues?|friends|still cool|still good|we (still )?(good|cool|ok|chill)|we still friends|mad at|hate me|chemistry|entente|entre|embrouille|tension|soucis?|problemes?|ca va avec|tes en froid|tu tentends|tentends bien|vous etes potes|on sentend|vous vous entendez|on est (bien|bon|cool)|tu men veux)\b/.test(s);
    if(relationship&&!/\b(how many|who won|score|contre qui|what team|trade|transfer|rank|mmr|how to)\b/.test(s)){
      const other=state.players.find(p=>p.id!==peer.id&&p.id!==state.userPlayerId&&p.name?.length>=3&&
        (' '+s+' ').includes(' '+p.name.toLowerCase().replace(/[^\p{L}\d]+/gu,' ').trim()+' ')&&
        !/^(?:and|you|between|still|good|cool|mad|hate|issues|are|right|together|friends|avec|entre|bien|vous|nous|pas|tout|the|who|team|what|how|any|that|got|bro|why|toi|moi)$/i.test(p.name));
      if(other){
        // Trust belongs to the human-contact pair. Don't attribute it to two NPCs.
        if(other.teamId===peer.teamId&&peer.teamId>=0)return reply('squadmate',
          ['ouais ça va entre nous pq ?','tranquille on joue toujours ensemble','on est bien tous les deux tkt'],
          ['yeah we’re cool why','all good on my end bro','yeah we’re chill what made u ask'],true);
        return reply('squadmate',['de mon côté ça va pq','rien contre lui perso'],['no beef on my end','i got no issue with him why'],true);
      }
      if(tense)return reply('tension',['jvais pas mentir ça m’a un peu saoulé','faut qu’on en parle à tête reposée'],['ngl im still a bit annoyed','we should talk it out first'],true);
      return reply('trust',trust>=65?['évidemment frérot tu sais bien','toi et moi ça bouge pas ❤️']:
        ['ouais tkt y a rien','mais oui pourquoi tu demandes ?','aucun souci de mon côté'],
        trust>=65?['ofc bro you know i got you','we’re solid bro always']:['yeah we’re good bro','nah no issues at all','all good between us why'],true);
    }
    if(/\b(ready|rdy|locked in|prets?|chauds? pour (le|la|notre)|en forme|motive)\b/.test(s)&&
       !/\b(who|against who|contre qui|what time|quelle heure)\b/.test(s)){
      if(low||lost)return reply('ready',['ouais faut qu’on se reprenne là','chaud faut se rattraper'],['yeah gotta bounce back','yeah not losing like that again']);
      return reply('ready',['ouais jsuis chaud tu veux warm up ?','prêt de fou et toi','ouais j’ai trop envie de jouer là'],['yessir u ready too?','yeah wanna warm up first?','been ready bro lets get it']);
    }
    const practice=/\b(work on|work at|gotta fix|need to fix|improve|practice|practise|train|training|warm ?up|grind|scrims?|vods?|replays?|bosser|taffer|travailler|entrainement|sentrainer|corriger|ameliorer|echauffer|on doit progresser|faut quon progresse)\b/.test(s);
    const follow=/^(what exactly|how|like what|what do u mean|wdym|when|quand|comment|genre quoi|sur quoi|quoi exactement|ouais|yeah|sure|bet|ok|go|vas y)$/.test(s);
    const drills=[
    [/ceiling|plafond/,['pop the ball off the wall, drive up to the ceiling and fall off without jumping so you keep your flip','décolle la balle du mur, roule jusqu’au plafond et laisse-toi tomber sans sauter pour garder ton flip'],['practice falling just behind the ball before using the flip. if you overshoot, ease off boost on the ceiling','entraîne-toi à tomber juste derrière la balle. si tu la dépasses, coupe le boost au plafond']],
    [/double tap|backboard|double touche/,['send the first touch high off the backboard and leave space to read the rebound','vise le haut du backboard et garde de l’espace pour lire le rebond'],['watch the angle off the wall before boosting. if it flies over you, try a softer first touch','attends de voir l’angle du rebond avant de booster. si elle passe au-dessus, adoucis ton premier contact']],
    [/wave.?dash|recovery|recoveries|reprise dappui/,['for a forward wavedash tilt the nose up a little, then dodge forward just as your rear wheels touch','pour un wavedash avant, lève un peu le nez puis flip vers l’avant au contact des roues arrière'],['start with a short jump. if you front flip in the air you’re dodging too early','commence par un petit saut. si tu fais un flip en l’air tu déclenches trop tôt']],
    [/half.?flip|demi.?tour/,['backflip, cancel halfway by pushing forward, then air roll onto your wheels','fais un backflip, cancel à mi-chemin en poussant vers l’avant puis air roll pour retomber sur les roues'],['practice the cancel without air roll first. aim to hold the car upside down and level','travaille le cancel sans air roll, essaie de garder la voiture à plat sur le toit']],
    [/50s?\b|fifty|cinquante/,['stay between the ball and your goal and cover the center of the ball with a low single jump','reste entre le ballon et ton but, couvre le centre de la balle avec un petit saut simple'],['try delaying the jump until their touch. see where the ball leaks out in replay','retarde le saut jusqu’à sa touche et regarde du dessus par où la balle sort']],
    [/stress|nerves|tilt|panic|pressure before|pression avant/,['i slow my breathing down and focus on one thing for the first minute, usually calling my touches','je ralentis ma respiration et je me concentre sur un seul truc au début, souvent annoncer mes touches'],['after a mistake i call my next move straight away so i don’t keep replaying it','après une erreur j’annonce direct ce que je fais ensuite pour éviter de ruminer']],

      [/\b(rotation|rotations|double commit|rotate|backpost)\b/,'rotation',['je passe derrière toi si tu challenges','je te laisse le premier duel et je couvre'],['ill cover if you go first','call when u go ill rotate out']],
      [/\b(comms?|calls?|communication|parler|communiquer)\b/,'comms',['jvais call plus tôt quand je monte','dis moi direct quand tu pars'],['ill call it earlier when i go','just tell me when ur up']],
      [/\b(defense|defending|saves?|defendre|backboard)\b/,'defense',['je peux couvrir le backboard','on bosse les saves en privé ?'],['ill cover backboard','wanna run some defense drills?']],
      [/\b(shots?|shooting|finishing|tirs?|finition|open nets?)\b/,'shots',['envoie moi des passes je vais bosser mes tirs','on se fait un pack de tirs ?'],['feed me a few passes ill work on my shots','lets run a shooting pack']],
      [/\b(kickoffs?|engagements?)\b/,'kickoff',['vas y on teste en privé','je peux cheat au prochain kickoff'],['lets try a few in private','i can cheat up next kickoff']],
      [/\b(passes?|passing|teamplays?|synergy)\b/,'passing',['je me rends dispo mid si tu veux','viens on bosse les passes en privé'],['ill be mid if u need me','lets run passing plays in private']]
    ];
    const drill=drills.find(([re])=>re.test(s));
    if(drill&&(practice||/\b(our|we|us|need|gotta|bad|suck|nos|on|faut|nul)\b/.test(s)||last?.dmIntent==='practice'))
      return reply(drill[1],drill[2],drill[3]);
    if(follow&&last?.dmIntent==='tension')
      return reply('tension',['ça m’a vexé c’est tout','j’ai juste besoin de souffler'],['just got to me a bit','give me a bit to cool off'],true);
    if(follow&&(last?.dmIntent==='practice'||last?.dmIntent==='ready'||drills.some(d=>d[1]===last?.dmIntent))){
      if(/^(when|quand)$/.test(s))return reply('practice',['jsuis dispo là si tu veux','avant le prochain match ?'],['im free rn if u are','before next series?']);
      return reply('practice',['on se fait un privé et on teste ?','viens on regarde deux actions ensemble'],['lets hop in a private match','wanna go over the replay together?']);
    }
    if(/\b(play|playing|go|jouer|joue|jouait|etre|more|plus|moins)\b/.test(s)){
      if(/\b(aggressive|aggressively|aggro|agressif|agressifs|pressure them|push up|faster|vite|haut|pressing)\b/.test(s))
        return reply('pressurePlay',['chaud mais garde un mec derrière','vas y je monte avec toi si on a du boost','ça me va tant qu’on se marche pas dessus'],
          ['im down just keep one back','yeah lets pressure them early','works for me if we call our challenges']);
      if(/\b(defensive|passive|safe|slower|slow|patient|lentement|pose|calme|bas|prudent)\b/.test(s))
        return reply('control',['ouais on peut garder la balle un peu plus','ça se tente au lieu de tout dégager'],
          ['yeah lets keep possession more','im down we dont have to rush every touch']);
    }
    if(practice&&!/\b(what time|how many|when is|a quelle heure|combien)\b/.test(s)){
      if(/\b(replays?|vods?)\b/.test(s))return reply('practice',['vas y on commence par la dernière game','envoie le replay je regarde'],['send me the replay','lets start with the last game']);
      if(lost||/\b(work on|fix|improve|bosser|taffer|corriger)\b/.test(s))return reply('practice',
        ['grave on se mate le replay ?','ouais faut qu’on revoie ça ensemble','viens on bosse ça en privé'],
        ['fr lets go over the replay','yeah lets work on it before next series','we should run some scrims together']);
      return reply('practice',['chaud on commence par quoi ?','ouais on se chauffe en 2s ?'],['im down what first?','wanna warm up in 2s?']);
    }
    if(/\b(you okay|u ok|how u feeling|how are you feeling|how you doing|u good|you good|ca va toi|tu te sens comment|ca va mieux)\b/.test(s))
      return low||lost?reply('mood',['encore un peu deg mais ça va','jvais souffler un peu et ça repart'],['still a little tilted but ill be fine','need a minute to reset tbh']):
        reply('mood',['trkl et toi ça va ?','ouais ça va bien là'],['all good man how bout u','yeah feeling pretty good rn']);
    if(/\b(nervous|stressed|scared|pressure|stress|stresse|pression|peur)\b/.test(s))
      return reply('pressure',['un peu mais ça passe dès le premier kickoff','respire on joue comme en scrim'],['a little till first kickoff lol','lets just play it like a scrim']);
    if(/\b(tired|exhausted|burnt out|tilted|tilt|fatigue|creve|marre)\b/.test(s))
      return reply('break',['on souffle un peu ?','pause de dix minutes et on reprend ?'],['wanna take five?','lets reset for a bit']);
    if(/\b(nice shot|insane shot|crazy save|you popped off|you carried|u carried|goat|clutch save|bien joue mec|t as gere|tas gere|beau but|gros arret)\b/.test(s))
      return reply('praise',['merci bg ça fait plaisir','mdrr j’ai tout donné'],['appreciate it bro','had to lock in for that one']);
    if(/\b(i suck|im trash|im washed|i played (so )?bad|i threw|i sold|jsuis nul|j ai ete nul|jai tout rate|jai vendu)\b/.test(s))
      return reply('support',['tkt ça arrive on passe à la suite','t’es pas nul frère souffle un coup'],['one bad game doesn’t make u bad','nah bro reset we go next']);
    if(/\b(why did we lose|what went wrong|what should we change|pq on a perdu|pourquoi on a perdu|on change quoi)\b/.test(s))
      return reply('practice',['faudrait revoir les buts qu’on prend','on check nos rotations sur le replay ?'],['lets look at the goals we conceded','maybe our rotations? lets check the replay']);
    if(/\b(prediction|predictions|think we can|odds|can we win|gonna win|on peut gagner|tu penses quon|prono)\b/.test(s))
      return reply('prediction',same?['si on joue ensemble ça le fait','j’y crois mais faut rester focus']:['dur à dire ça va être serré','je vois bien une game décisive'],
        same?['we got a shot if we stay locked in','i back us tbh']:['could go either way','i can see it going the distance']);
    if(/\b(rematch|run it back|revenge|revanche|se refaire)\b/.test(s))
      return reply('rematch',['de fou jveux ma revanche','ouais cette fois on les a'],['yeah run it back','i want that rematch so bad']);
    if(/\b(we got cooked|we got smoked|on sest fait (cuire|fumer))\b/.test(s)&&same&&lost)
      return reply('loss',['mdrr ouais ça pique','ouais jveux même pas revoir ça 😭'],['yeah bro they cooked us 😭','we got smoked ngl'],true);
  }
  function addressedText(input,state,peer){
    const norm=name=>String(name||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\d]+/gu,' ').trim();
    const nick={vati:'vatira',vat:'vatira',ato:'atow',mm:'m0nkey m00n',monkey:'m0nkey m00n',monkeymoon:'m0nkey m00n',fk:'firstkiller',dan:'daniel',bmo:'beastmode',beast:'beastmode',appjack:'apparentlyjack',trk:'trk511',jstn:'jstn',rados:'radosin',exo:'exotiik'};
    const target=norm(peer.name);
    const greet=/^(yo+|hey|sup|hi|wsh|wesh|salut|slt|wassup|wsg|whats up)\b/;
    const tokens=input.replace(/\bwhats yp\b/g,'whats up').split(' ');
    const addressed=greet.test(input);
    const resolved=tokens.map((word,i)=>{
      const alias=Object.hasOwn(nick,word)?nick[word]:null;
      const call=addressed&&(i===1||i===tokens.length-1)||i===0&&greet.test(tokens.slice(1).join(' '));
      if(call&&(word===target||alias===target||word.length>=3&&target.startsWith(word)))return '';
      if(!alias||alias===word)return word;
      const found=state.players.find(p=>norm(p.name)===alias);
      return found?alias:word;
    }).filter(Boolean).join(' ');
    return resolved;
  }
  // Read one conversational turn, not each bubble. Trust is long-term, tension is local.
  function exchange(text,history,today,trust,reading){
    const s=text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[’']/g,'')
      .replace(/(.)\1{2,}/g,'$1').replace(/[^\p{L}\d]+/gu,' ').trim()
      .replace(/\bu\b/g,'you').replace(/\bur\b/g,'your').replace(/\b(?:youre|you r)\b/g,'you are')
      .replace(/\bwhy tf\b/g,'why the fuck').replace(/\b(?:wtf|tf)\b/g,'what the fuck').replace(/\b(?:fr|ngl|lmao|lol|mdr|ptdr|bro|bruh|really|literally|actually)\b/g,' ')
      .replace(/\s+/g,' ').trim();
    const last=history.at(-1);
    const turns=history.filter(m=>m.mine).slice(-5);
    const prior=turns.reverse().find(m=>m.tension!=null);
    const age=prior?(Date.parse(today)-Date.parse(prior.date))/86400000:Infinity;
    const heat=age>=0&&age<3?Math.max(0,prior.tension-Math.floor(age)):0;
    const fr=/\b(tu|tes|t es|ta|toi|nul|pue|retraite|desinstalle|arrete|frere|merde|sale|claque|eclate|ferme|tg|fdp|insulte|vanne|connard|abruti|debile|encule|pute|cretin|con|suicide|tue|quoi|probleme|souci|rigole|blague|deso|pardon|serieux|deconne|cest|ouais|je|jsuis|pas)\b/.test(s)||
      (!/\b(you|your|fuck|shit|trash|suck|motherfucker|cunt|prick|insult|comeback|kys|kill|sorry|joking|serious|yes|no|nah|yeah)\b/.test(s)&&last?.dmLang==='fr');
    const lang=fr?'fr':'en';
    const active=heat>0&&last?.dmIntent==='clapback';
    const directed=/\b(you|your|tu|tes|t es|toi|ta|ton|sale|espece de)\b/.test(s);
    const quoted=/["“«»]|\b(he said|she said|they said|you said|did you say|il a dit|tu as dit|tas dit|did you see|what does|ca veut dire|why did you|you think|tu penses|tu crois|tu trouves)\b/.test(s);
    const negated=/\b(not|never|arent|dont|isnt|pas|jamais|rien de|im trash|i suck|jsuis nul|my fault)\b/.test(s);
    const harmful=/\b(k\s*y\s*s|kill (?:yourself|urself|your self|yourselves)|end your life|tue toi|suicide toi|va te suicider)\b/.test(s);
    if(!quoted&&!negated&&/\b(catch these hands|see (these|those|my) hands|ill beat you up|je vais te (frapper|tabasser))\b/.test(s))return {lang,kind:'limit',level:4};
    if(harmful)return {lang,kind:quoted||negated?'boundary':'limit',level:quoted||negated?heat:4};
    const slur=/\b(trash|garbage|sucks?|ass|shit|dogshit|washed|bot|useless|awful|terrible|braindead|clown|idiot|stupid|loser|moron|dumbass|asshole|bitch|motherfucker|mf|cunt|prick|dipshit|dickhead|bastard|pathetic|useless|noob|fraud|bum|nul|merde|eclate|claque|pues|puant|sers a rien|connard|abruti|debile|encule|pute|cretin|con)\b/.test(s);
    const command=/\b(nique ta mere|nique tes morts|va te faire foutre|fils de pute|stfu|shut up|fuck (you|off)|piss off|please retire|go retire|just retire|you should retire|prends ta retraite|desinstalle|ferme (la|ta gueule)|va te faire|tg|fdp)\b/.test(s)||/^(retire|uninstall|delete the game|arrete rl)$/.test(s);
    const thirdParty=/\b(he|they|she|we|il|elle|ils|elles|on (?:est|a|va|joue)|my teammate|mon mate|your teammate|ton mate)\b/.test(s);
    const aimed=directed&&!thirdParty||/^(trash|garbage|idiot|clown|dumbass|asshole|motherfucker|cunt|prick|dickhead|moron|connard|abruti|debile|encule|noob)$/.test(s);
    const praise=/\b(you (are )?(the shit|sick|cracked|insane|goated)|good shit|nice ass|sick as shit|tu geres|tes trop fort)\b/.test(s);
    const directTaunt=/\b(?:you (?:are )?(?:so |too |really )?(?:bad|the worst|a joke)|why the fuck are you still playing|tu es (?:trop |si )?mauvais)\b/.test(s);
    const attack=!praise&&!quoted&&!negated&&(command||reading?.effect==='conflict'||slur&&aimed||directTaunt&&!thirdParty);
    const repair=/\b(sorry|my bad|mb|apologize|apologies|pardon|deso|desole|excuse moi|j abuse|jabuse)\b/.test(s);
    const joke=!/\b(not|pas|never)\b/.test(s)&&/\b(jk|joking|kidding|messing with you|playing around|je rigole|je deconne|jrigole|pour rire|blague)\b/.test(s);
    if((repair&&!quoted&&!/\b(not sorry|pas desole)\b/.test(s)||heat&&joke)&&!attack)return {lang,kind:repair?'repair':'joke',level:repair?0:Math.max(0,heat-2)};
    const taunt=/\b(insults?|comebacks?|roast|burn|is that (it|all)|try harder|weak shit|clash|vannes?|insultes?|repartie|pas mieux|cest tout)\b/.test(s);
    const subject=taunt?'taunt':/\b(retire|uninstall|still playing|retraite|desinstalle)\b/.test(s)?'retire':/\b(problem|probleme|souci|deal|leave|degage|mad|pressed|casse toi)\b/.test(s)?'argument':
      /\b(rotate|rotations?|shots?|game|bot|trash|suck|washed|open|nul|jeu|jouer|rate|pues|eclate)\b/.test(s)?'play':'direct';
    if(active&&!quoted&&!attack&&/\b(all talk|no action|chang(?:e|ing) (?:the )?subject|que de la gueule|change de sujet)\b/.test(s))
      return {lang,kind:'deflect',level:heat};
    const challenge=taunt||/\b(problem|probleme|souci|deal|wrong with you|mad|pressed|salty|tilted|why|pourquoi|pq|rage|enerve|you re the one|you are the one|your the one|look whos talking|says you|talking|toi qui|tu parles|coming from you)\b/.test(s);
    const confirms=active&&last.stance==='check'&&/^(no|nah+|nope|non|im serious|serious|je suis serieux|jsuis serieux|not joking|i mean it)\b/.test(s);
    if(active&&last.stance==='check'&&/^(yes|yeah|yep|oui|ouais)$/.test(s))return {lang,kind:'joke',level:0};
    if(attack||confirms){
      const level=Math.min(4,heat+1);
      const kind=level===1&&trust>=55?'check':level>=3||level>=2&&trust<40?'angry':level===2||trust<35?'sharp':'banter';
      return {lang,kind,level,attack:true,subject};
    }
    if(!quoted&&challenge&&(active||/\b(what the fuck|cest quoi ton probleme)\b/.test(s))){
      const level=Math.min(4,heat+Number(/\b(fuck|merde|putain)\b/.test(s)));
      return {lang,kind:heat>=3?'angry':active?'pushback':'ask',level,subject:taunt?'taunt':'argument'};
    }
    return {level:Math.max(0,heat-1)};
  }
  // Each line is a complete reply. A slash separates consecutive bubbles.
  const heatLines={
    en:{
      direct:[
        'fuck off you useless cunt','shut the fuck up for once','you absolute fucking clown','eat shit, dickhead','you’re a mouthy little shit',
        'fuck me you’re insufferable','you’re such a fucking loser','get fucked you arrogant prick','you’re full of shit','piss off you miserable bastard',
        'go fuck yourself, seriously','shut it you useless sack of shit','you’re a proper little bitch aren’t you','fuck off with that bullshit','you annoying motherfucker',
        'you’re a fucking joke','keep crying you salty little shit','you’re a loudmouth asshole','jesus christ you’re a dick','you’re so fucking embarrassing',
        'you’re acting like a spoiled little brat','what a smug piece of shit','go be a dickhead somewhere else','holy fuck give it a rest','you’re thick as shit',
        'shut your dumb ass up','get off my dick already','you’re a cocky little bastard','you’re a fucking pain in the ass','nobody asked you, dipshit'
      ],
      play:[
        'all that boost and you’re still fucking useless','you play like shit and somehow talk even worse','you couldn’t hit water if you fell out of a boat',
        'your first touch is a fucking clearance for the other team','your car’s got four wheels and you still rotate like a fridge',
        'you play third man from their corner you dumb fuck','you’re the only bastard i know who can lose a 1v0',
        'the fuck are you coaching me for/learn to land first','you’re a free win/just never for your own team',
        'your best pass all night was to their striker, genius','you’ve got the game sense of a fucking traffic cone',
        'you’re on ball cam and still can’t find the bastard','you call that a challenge?/you just drove past the ball like a dickhead',
        'you’d miss an open net in the fucking tutorial','you make a 3v3 feel like a 2v4',
        'i’d trade you for a small pad/at least that shit comes back','you’d own goal in freeplay you absolute weapon',
        'you need a fucking minimap to find back post','you’re the reason i check which net we’re defending',
        'you burn a hundred boost to get beaten by a guy on zero','you’re not mechanical/you’re just out of position faster',
        'you got the whole pitch and still park up my ass','your recoveries take longer than the fucking replay',
        'you don’t need a new preset/you need a brain','your shadow defence is just watching the poor bastard score',
        'you’re dogshit even when the ball stands still','you’d get benched in a fucking 1v1','stop blaming ping for being a dumbass',
        'you’ve got more excuses than touches','you’d double commit with your own fucking shadow'
      ],
      taunt:[
        'you want better insults?/give me better material, dickhead','you grading insults now?/finally found something you can do from the bench',
        'fuck me even your comebacks need coaching','you asked for a roast and started reviewing it like a replay',
        'that’s rich from the prick who started this','you’re still here begging for my attention you sad bastard',
        'you keep coming back for more/bit desperate innit','you’re talking shit about my shit talk/what a fucking life',
        'you’ve got fuck all to say and you’re still typing','you picked a fight and now you want feedback?',
        'not wasting my best lines on a fucking substitute','you’d still need me to explain the punchline',
        'want me to slow it down for you, dipshit?','you’re really trying to win a dm after losing the plot',
        'you can dish it out but you’re a little bitch when it comes back'
      ],
      retire:[
        'retire? you should’ve stopped at the fucking tutorial','i’ll quit when you learn to rotate/so never then',
        'you first, washed up clown','retire from what?/carrying your useless ass?',
        'you’re telling me to quit while you play like that?/fuck off','i’d retire too if i had to watch your pov all day',
        'go uninstall your fucking ego first','the day i retire you’re gonna need a new scapegoat',
        'i could take a year off and still smoke your ass','you should retire from giving advice, dumbass'
      ],
      argument:[
        'my problem is you being a cunt for no reason','you start shit then play innocent/fuck off',
        'my problem?/you won’t shut the fuck up','you’re the one in my dms acting like a dickhead',
        'you wanted a reaction/quit bitching now you got one','stop pretending you didn’t start this shit',
        'you talk to me like shit and expect a fucking hug?','you’re acting like an asshole and you know it',
        'don’t give me that innocent bullshit','you’re exhausting as fuck man','you’re not getting an apology for being a prick',
        'my problem is having to read this dumb shit','you went looking for an argument and now you’re crying about it',
        'you don’t get to act shocked after all that shit','you want me to leave?/stop fucking messaging me then'
      ]
    },
    fr:{
      direct:[
        'va te faire foutre gros con','ferme ta putain de gueule','t’es vraiment une pauvre merde','casse-toi sale bouffon','tu me casses les couilles',
        't’es un sacré fils de pute quand tu veux','va chier connard','ferme-la espèce de sous-merde','putain mais quel abruti','t’es con à bouffer du foin',
        't’es vraiment un trou du cul','dégage avec tes conneries','putain t’es insupportable','tu fais pitié pauvre type','t’es un emmerdeur de première',
        'ferme ton clapet gros débile','t’es une sacrée tête de bite','va te faire voir espèce de blaireau','tu me les brises putain','t’es une putain de fraude',
        'mais quel pitre ce mec','arrête de faire le malin sale con','t’es lourd à en crever','t’as fini de casser les couilles ?','ta gueule un peu bordel',
        'j’en ai plein le cul de toi','t’es juste un connard prétentieux','va faire le guignol ailleurs','t’es une vraie tête à claques','t’es bête à pleurer putain'
      ],
      play:[
        't’as cent de boost et zéro de cerveau','t’es nul à chier même en freeplay','tu sers moins qu’un pad vide',
        'ton premier contrôle c’est une passe décisive pour eux','tu tournes comme un putain de frigo',
        't’es troisième homme dans leur corner espèce de con','t’es le seul trou du cul capable de perdre un 1v0',
        'tu me coaches maintenant ?/apprends à retomber sur tes roues déjà','avec toi la victoire est gratuite/pour les mecs en face',
        'ta meilleure passe c’était pour leur attaquant champion','t’as la vision de jeu d’un plot de chantier',
        'même en caméra ballon tu trouves le moyen de le perdre','c’est ça ton challenge ?/tu viens de faire un putain de courant d’air',
        'tu rates des opens dans le tuto putain','avec toi on joue à deux contre quatre',
        'je t’échange contre un petit pad/lui au moins il revient','t’es capable de marquer contre ton camp en entraînement libre',
        'il te faut un putain de gps pour trouver le deuxième poteau','quand tu montes je sais même plus quel but je dois défendre',
        'tu vides ton boost pour te faire battre par un mec à sec','t’es pas méca/t’es juste mal placé plus vite',
        'tout ce terrain pour finir collé à mon cul','ta recovery dure plus longtemps que le replay',
        'change pas de preset/change de cerveau','ta défense c’est regarder le mec marquer en prenant des notes',
        'même sur une balle arrêtée tu trouves le moyen de faire de la merde','t’es remplaçant même en duel','arrête de mettre ta connerie sur le dos du ping',
        't’as plus d’excuses que de ballons touchés','tu double commit même avec ton ombre putain'
      ],
      taunt:[
        'tu veux une meilleure vanne ?/donne-moi de la matière gros con','tu notes les insultes maintenant ?/ça t’occupe sur le banc au moins',
        'même pour clasher faut te coacher putain','tu veux qu’on analyse la vanne en replay aussi ?',
        't’as deux mots de vocabulaire et tu critiques mes vannes','tu reviens gratter mon attention comme un pauvre con',
        'ça fait combien de messages que tu forces là ?','tu critiques la forme parce que sur le fond tu sais que t’es à chier',
        't’as rien à dire mais faut quand même que tu l’ouvres','tu cherches la merde et tu demandes une explication après ?',
        'je vais pas sortir mes meilleures vannes pour un trou du cul','de toute façon faudrait encore t’expliquer la chute',
        'tu veux que je te fasse un dessin abruti ?','t’essaies vraiment de gagner un débat en dm là ?',
        'ça ouvre sa gueule et dès que ça répond ça fait la victime'
      ],
      retire:[
        'la retraite ? t’aurais dû t’arrêter au tuto','j’arrête quand tu sauras tourner/donc jamais',
        'après toi vieux déchet','je prends ma retraite de quoi ?/de te carry ?',
        'vu ton niveau t’as du culot de me dire ça','moi aussi j’arrêterais si je devais regarder ta pov tous les jours',
        'désinstalle déjà ton ego de merde','quand je serai plus là tu mettras tes fails sur le dos de qui ?',
        'même après un an de pause je te fume','prends ta retraite de coach avant de me casser les couilles'
      ],
      argument:[
        'mon problème c’est que tu te comportes comme un connard','tu cherches la merde et tu fais l’innocent/casse-toi',
        'mon problème ?/tu fermes jamais ta gueule','c’est toi qui viens faire le con dans mes dm',
        'tu voulais que je réponde/maintenant viens pas chialer','fais pas genre t’as rien dit putain',
        'tu me parles comme à une merde et tu veux un câlin ?','tu fais ton trou du cul et tu le sais',
        'arrête ton cinéma de merde','tu me fatigues putain','je vais pas m’excuser parce que t’es con',
        'mon problème c’est de devoir lire tes conneries','tu voulais une embrouille et maintenant tu viens pleurer',
        'fais pas le choqué après toutes les saloperies que t’as dites','tu veux que je me casse ?/arrête de m’écrire alors'
      ]
    }
  };
  function retort(turn,history,seed,toxicity){
    const {lang,kind}=turn;
    if(!kind)return;
    const pools=lang==='fr'?{
      check:[['tu déconnes là ?'],['mdr c’est une vanne hein ?']],
      banter:[['toi tu parles ? 😭','garde cette confiance devant un open'],['ton meilleur move c’est ouvrir le chat 💀']],
      sharp:[['tu commences à me gonfler','viens en 1v1 qu’on rigole'],['t’es un sacré bouffon','parle moins et joue un peu']],
      angry:[['putain mais ferme ta gueule','t’es vraiment un connard quand tu t’y mets'],['va te faire foutre sérieux'],['tu me casses les couilles','lâche-moi un peu']],
      pushback:[['tu me tailles et tu veux que je dise merci ?'],['assume ce que tu viens de dire au moins']],
      ask:[['pourquoi tu me parles comme ça ?']],
      repair:[['ok ça marche','on repart tranquille ?'],['pas grave on passe à autre chose']],
      joke:[['mdrr ok j’ai eu un doute'],['ah ok tu m’as fait douter 😭']],
      limit:[['là tu vas trop loin','je coupe la conv'],['non ça passe pas','on se reparle plus tard']],
      boundary:[['c’est chaud de dire ça à quelqu’un']]
    }:{
      check:[['ur joking right?'],['you’re kidding right?']],
      banter:[['coming from you? 😭','keep that confidence on an open net'],['your best mechanic is opening chat 💀']],
      sharp:[['keep talking shit then','back it up in a 1v1'],['you’re such a clown','queue up and prove it']],
      angry:[['fuck off you absolute prick','i’m done listening to your shit'],['shut the fuck up already'],['you’re being a real asshole','give it a rest']],
      pushback:[['you talk shit then act surprised when i say something?'],['you started it','what did u expect?']],
      ask:[['why are you coming at me like that?']],
      repair:[['all good','we cool now?'],['aight lets move on']],
      joke:[['lmao ok had me for a sec'],['oh thank god i couldn’t tell 😭']],
      limit:[['nah that’s way out of line','i’m done talking for now'],['don’t ever say that to me again']],
      boundary:[['nobody should be saying that to anyone']]
    };
    const intense=['angry','sharp','banter','pushback'].includes(kind);
    let pool=kind==='deflect'?(lang==='fr'?[['viens en vocal alors'],['ok on règle ça sur le terrain ?']]:
      [['then hop in vc'],['wanna settle it in a private match?']]):pools[kind];
    if(intense&&toxicity==='low'){
      pool=lang==='fr'?[['parle-moi autrement stp'],['on va en rester là'],['je préfère qu’on se calme']]:
        [['lets keep it civil'],['im not doing this today'],['take a breather man']];
    }else if(intense&&toxicity==='high'&&(kind==='angry'||kind==='sharp'||turn.subject==='taunt'||turn.level>=2)){
      const bank=heatLines[lang];
      const category=turn.subject||'direct';
      // A sustained argument draws from the blunt lines as well as subject-specific ones.
      const options=bank[category];
      const recent=new Set(history.slice(-40).filter(m=>!m.mine).map(m=>m.text));
      const available=options.filter(v=>!v.split('/').some(line=>recent.has(line)));
      const blunt=available.filter(v=>/fuck|shit|cunt|dick|prick|asshole|bitch|bastard|putain|gueule|cul|merde|connard|foutre|couilles|pute|encul|bordel|gros con/i.test(v));
      const source=kind==='angry'&&category!=='taunt'&&blunt.length?blunt:available.length?available:bank.direct.filter(v=>!recent.has(v));
      pool=source.map(v=>v.split('/'));
    }
    const fresh=pool.filter(group=>!history.slice(-40).some(m=>!m.mine&&group.some(line=>m.text.includes(line))));
    const choices=fresh.length?fresh:pool.length?pool:pools[kind];
    return {lines:choices[Math.floor(roll(seed+kind)*choices.length)],lang};
  }
  function dmOutcome(text,seed,history){

    const s=text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[’']/g,'').replace(/[^\p{L}\d]+/gu,' ').trim();
    if(/[?？]/.test(text))return {};
    const previous=history.at(-1);
    if(/^(?:a+i+g+h*t+|alright|ok+|nah|no|non|nan|i feel (?:u|you)|je vois|je comprends|ouais)(?: (?:bet|cool|thanks|thank (?:you|u)|merci|bro|man|mec|fr|grave))*$/.test(s)&&!previous?.thread?.proposal&&!previous?.initiated)
      return {quiet:true,emoji:/feel|comprends/.test(s)?'🤝':undefined};
    const asked=previous&&!previous.mine&&/\?|\b(wbu|hbu|et toi|why|pq)\b/i.test(previous.text);
    if(previous?.initiated&&/^(yes|sure|yeah|yep|im down|ok|go|ouais|oui|vas y|chaud)$/.test(s))return {};
    // Acknowledgements close a turn. Never swallow a question or a new proposal.
    if(/^(?:k+|okay|ok+|aight|alright|bet|cool|nice|sounds good|got it|gotcha|gotchu|dacc|ouais|oklm|nickel|carre|parfait|ca marche)(?: (?:ok+|cool|bet|nice|great|alright|bro|man|mate|merci|thanks|mec|nickel|parfait|ca marche))*$/.test(s))
      return {quiet:true,emoji:asked&&s!=='k'?'👍':undefined};
    if(previous?.thread?.topic==='queue'&&!previous.thread.declined&&
       /\b(lemme inv(?:ite)?|ill inv(?:ite)?|sending (?:the )?inv(?:ite)?|je tinvite|jtenvoie linvit)\b/.test(s)&&
       !/\b(but|mais|wait|attends|not|dont|pas|why|when|how)\b/.test(s))
      return {quiet:true,emoji:'👍'};
    if(/^(?:yea+h? |oui |ouais |yep )?(?:im good|im fine|ça va|ca va|all good|good|bien|nickel)(?: (?:thanks|thx|ty|merci|bro|man|mec))*$/.test(s))
      return {quiet:true,emoji:asked?'❤️':'👍'};
    if(/^(?:thanks|ty|thx|merci|appreciate it|bien vu|love u|love you)(?: (?:man|bro|mate|mec|beaucoup|coach|frere))*$/.test(s))return {quiet:true,emoji:'❤️'};
    if(/^(?:lol|lmao|mdr|ptdr|haha|ahah)+$/.test(s))return {quiet:true,emoji:'😂'};
    if(!s&&/^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\uFE0F|\u200D|\s)+$/u.test(text))return {quiet:true};
    if(/^(good good|all good|im good|pretty good|im fine|doing good|doing well|not bad|same here|same|me too|you too|gl u too|pareil|moi aussi|toi aussi|ca va bien|ouais ca va|tranquille|trkl|nickel|tout va bien|bien bien)( bro| man| bg| frere| merci| thanks)?$/.test(s))
      return {quiet:true,emoji:asked?'❤️':undefined};
    if(/^(aight|alright|ok+|okay|sure|yep|yeah|ouais|oe|oui|bet|alr|yup|nice|cool|parfait|vas y|ça marche|bien vu|understood|fair enough|say less|all right|exactly|carré|carre|see you|a demain)( then| thanks| merci| mec| bro| man| bg| frere| dude| a plus| a demain)*$/.test(s))
      return {quiet:true,emoji:asked?'👍':undefined};
    if(/^(i see|gotchu|got u|got you|gotcha|makes sense|ah ok|ah ouais|okok|oklm|daccord|je vois|cest note|bien recu|noted|copy that|sounds like a plan|ok cool|a plus tard|peace|gn|bye|later bro)$/.test(s))return {quiet:true};

    if(/^(aight bet|alright bet|ok bet|aight|bet|ok+|okay|ok cool|got it|sounds good|see ya|cya|later|night|bonne nuit|a plus|a toute|ca marche|dacc|dac|ok ca marche|vas y parfait)( bro| mec| bg| frere| man)?$/.test(s)||/^(👍|🤝|👌)$/.test(text))
      return {quiet:true};
    if(/^(lol+|lmao+|lmfao+|mdr+|ptdr+|haha+|ahah+)$/.test(s)||/^(😂|😭|🤣)+$/u.test(text))return {quiet:true,emoji:'😂'};
    if(/^(ty|thx|thanks|merci|cimer|ggs?|wp|bien joue)( bro| man| bg| frere| mec)?$/.test(s))
      return {quiet:true,emoji:/^(gg|wp|bien)/.test(s)?'🤝':'❤️'};
    if(/\b(we gotta cook|lets go+|lets get it|we got this|on va les fumer|on va gagner|on les eclate|on va tout donner)\b/.test(s))return {emoji:'🔥'};
    if(/\b(love you|love u|love ya|je taime|je tadore|appreciate you)\b/.test(s))return {emoji:'❤️'};
    if(/\b(haha|mdr+|lmao|ptdr+)\b/.test(s)&&roll(seed+':laugh')<.6)return {emoji:'😂'};
    return {};
  }
  function casualDm(text,lang,history,seed,trust,state,peer){
    const raw=text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[’']/g,'')
      .replace(/(.)\1{2,}/g,'$1').replace(/[^\p{L}\d]+/gu,' ').trim();
    const s=addressedText(raw,state,peer);
    // Detect the message language independently of the Hub locale.
    const fr=/\b(preferes|plutot|frere|frerot|reuf|gros|chef|fumer|eclater|vous|grave|pret|prets|chauds|faut|bosser|travailler|entre|entente|souci|soucis|ensemble|on est|on sentend|vous|tentends|plus vite|on joue|on devrait|si on|att|attends?|bouge pas|jarrive|j arrive|je tinv|jinv|jinvite|je tinvite|jte|ton|moi|minv|dans|quel|c quoi|rang|combien|t es|wsh|wesh|slt|cv|sava|ca va|tranquille|trkl|tfq|tu|t chaud|chaud|on q|on lance|on se|vas y|frere|frero|bg|mdr|ptdr|j ai|jai|dsl|deso|tkt|merci|bien joue|gg a toi|jsuis|cimer|pk|pq|quoi|t ou|tes ou|t dispo|tes chaud|ca dit|tu fais|c quoi|oe|ouais|bah|nan|grave)\b/.test(s);
    const en=/\b(prefer|pick|choose|cook|cooked|fighting|you guys|dude|fam|dawg|homie|ready|rdy|we|between|together|feeling|playing|aggressive|issues|gotta|work on|practice|wsg|tryna|lemme|gimme|give me|hold up|wait|brb|aight|your|rank|what|whats|wassup|wsp|sup|wyd|wbu|hbu|how|you|ur|u|bro|mate|rn|my bad|mb|sorry|wanna|down|ty|thx|thanks|lol|lmao|fr fr|ngl|idk|chillin|bruh|wdym|im|u on|lets)\b/.test(s);
    const last=history.slice(-8).reverse().find(m=>m.dmLang);
    if(!fr&&!en&&last?.dmLang)lang=last.dmLang;
    const language=/\b(maintenant|mtn|et la|tas|vu|derniere?|serie|vainqueur|quel|quelle|gagne|perdu|fait|prochain|prochaine|chez|joue|transfert|buts|contre|leur|ils|equipe|notre|nous|actu|mercato)\b/.test(s)?'fr':/\b(now|seen|goals|saves|plays for|joined|signed|saw|last|series|did|who|won|they|next|played|their|which|your|our|news|against)\b/.test(s)?'en':fr?'fr':en?'en':lang;
    if(!['en','fr'].includes(language))return {language};
    const pick=(f,e)=>{
      const options=language==='fr'?f:e;
      const fresh=options.filter(v=>!history.slice(-8).some(m=>!m.mine&&m.text===v));
      const pool=fresh.length?fresh:options;
      return {language,line:pool[Math.floor(roll(seed+':dm')*pool.length)]};
    };
    if(/^(yo+|hey|hi|sup|wesh|wsh|slt|salut)( (bro|frere|bg|whats up|wsg|whats good|ca va|cv))*$/.test(s)&&s!==raw)
      return {...pick(['wsh bien et toi','yo ça dit quoi'],['yo bro whats up','chillin wbu','yoo u good?']),direct:true};
    const chat=lockerRoom(s,state,peer,history,trust,pick);
    if(chat)return chat;
    const info=careerDm(state,peer,history,s,language);
    if(info)return info;
    // Keep factual replies and short acknowledgements intact, especially who invites whom.
    const direct=(...options)=>({...pick(...options),direct:true});
    if(/\b(wait( a sec)?|hold (up|on)|one sec|gimme|give me|brb|att|attends?|bouge pas|jarrive|j arrive|laisse moi)\b/.test(s) ||
       /^(in |dans )?(\d+|a couple|two|deux) (mins?|minutes?|secs?|secondes?)\b/.test(s))
      return direct(['tkt prends ton temps','ça marche dis moi quand t’es là','ok ça bouge pas'],['all good take ur time','bet lmk when ur ready','yeah no rush']);
    if(/\b(rank|rang|rnak|rakn|mmr|elo)\b/.test(s) && (/\b(what|whats|ur|your|you|u|which|ton|tes|t es|t|tu|combien|quel|quoi|c)\b/.test(s)||s.split(' ').length<=2)){
      const modeOf=v=>/\b([123])(?:v[123]|s| v [123])\b/.exec(v)?.[1];
      const mode=Number(modeOf(s)||modeOf(history.slice(-4).map(m=>m.text).reverse().join(' ').toLowerCase())||2);
      ranks??=getRanks?.();
      const mmr=ranks?.rating(state,peer,mode)?.mmr;
      if(Number.isFinite(mmr)){
        const title=ranks.rank(mmr,mode).toLowerCase().replace('supersonic legend','ssl').replace('grand champion','gc').replace('champion','c').replace('diamond','d').replace('platinum','plat').replace(/ (iii|ii|i)$/,(_,v)=>v.length);
        const value=s.includes('mmr')||s.includes('elo')?mmr+' mmr':title;
        return {language,direct:true,line:value+(language==='fr'?' en ':' in ')+mode+'s'};
      }
      return direct(['sur quelle playlist ?'],['which playlist?']);
    }
    if(/\b(lemme|let me|ill|i will|ima|im gonna|je|jte|jvais|jinv|je tinv|je tinvite)\b.*\b(inv|invite|tinv|tinvite|send an invite)\b|^(jinv|jinvite)$/.test(s))
      return direct(['vas-y j’attends','ok jsuis prêt'],['bet im ready','aight ill wait']);
    if(/\b(inv me|invite me|invite moi|inv moi|tu minv|tu minvites)\b/.test(s))
      return direct(['ok t’es co ?','t’es prêt là ?'],['u on rn?','ready now?']);
    if(/\b(mb|my bad|sorry|dsl|deso|j ai vendu|jai vendu|i sold|i whiffed|jai rate)\b/.test(s))
      return trust<35?pick(['ouais bref','la prochaine call au moins'],['yeah whatever','just call it next time']):
        pick(['tkt ça arrive','trql j’ai whiff aussi mdr','osef on go next'],['all good bro','dw we go next','ur good i whiffed too lol']);
    if(/\b(tryna.*(ranked|play|queue|2s|q|run)|ranked together|down for|chaud|dispo|tu q|on q|on se fait|on lance|go (duo|2s|ranked)|wanna|queue|u down|you down|u on|run it|run some|q 2s|duo)\b/.test(s))
      return trust<35?direct(['pas chaud là','sans moi'],['nah im good','not rn']):
        direct(['vas-y inv','chaud tu lances ?','ouais go','jsuis là inv'],['bet inv me','yeah im down','im down send inv','ye run it']);
    if(/\b(wyd|tfq|tu fais quoi|tu fous quoi|tu fais q(uoi)?|tes ou|t ou|what (are )?(you|u) (doing|up to)|whatcha doing)\b/.test(s))
      return pick(['rien de fou et toi','jsuis en freeplay et toi ?','jme pose un peu là pq','je chill là tu veux jouer ?'],['just chillin wbu','in freeplay rn why','nm u tryna play?','taking a break hbu']);
    if(/\b(cimer|merci|thx|thanks|ty)\b/.test(s))return pick(['tkt bg','avec plaisir','normal frérot'],['np bro','anytime','gotchu']);
    if(/^(yo+|wsg|hey|hi|salut|wsh|wesh|slt|sup|wsp|wassup|cv|ca va|sava|whats good|what s good|whats up|how are you|how u doin|ca dit quoi)( (man|bro|frere|bg|frero|mec|yo|toi|cv|ca va|whats good|whats up|wsg|wsp|ca dit quoi|ou quoi|bien|you good))*$/.test(s))
      return pick(['yo ça dit quoi','trkl et toi ?','ça va bg et toi','wsh bien ou quoi'],['yoo all good wbu','yo whats up','chillin bro hbu','ayy whats good']);
    if(/^(ggs?|wp|bien joue|gg wp|gg a toi)( bro| bg| mec| frere)?$/.test(s))
      return pick(['gg bg','bien joué aussi','gg c’était serré'],['ggs bro','wp man','gg that was close']);
    return {language};
  }
  function privateReply(peer, text, language, intent, relationship, history, seed, reason) {
    const mood = tone(peer);
    const input = text.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[’‘]/g, "'");
    let topic = intent;
    if (!topic && /^(?:how (?:are you|are things)|how(?:'s| is) it going|comment (?:ca va|vas-tu)|ca va|como (?:estas|vas)|wie geht|كيف حالك)/.test(input)) topic = 'checkin';
    if (!topic && /^(?:hey|hi|hello|salut|yo|bonjour|hola|ola|hallo|مرحبا)[!.\s]*$/.test(input)) topic = 'greeting';
    const banks = {
      en: {
        greeting: [['Hey! How’s it going?', 'Hey, what’s up?'], ['Hey.', 'Hi.'], ['Yeah?', 'Hey.']],
        checkin: [['Doing well, thanks. How about you?', 'Pretty good. Ready for the next series.'], ['I’m okay. A bit tired.', 'Doing alright. How are you?'], ['Not great today.', 'Honestly, I need a bit of space.']],
        conflict: [['I get why you’re frustrated. Let’s review what happened together.', 'I made mistakes too. We can talk about the rotations.'], ['I don’t think that loss was down to one person.', 'Tell me which play bothered you.'], ['Blaming me won’t fix it.', 'I’m not having this conversation right now.']],
        apology: [['Thanks for saying that. Let’s move on.', 'I appreciate the apology. We’re good.'], ['Thanks. Give me a little time.', 'I hear you. Let’s leave it there for now.'], ['I heard you. I still need time.', 'I’m not ready to move on yet.']],
        support: [['Thanks. I needed that after the match.', 'I appreciate it. Let’s build on that.'], ['Thanks, I appreciate it.', 'Good to hear that.'], ['Thanks. I’m still frustrated, though.', 'I appreciate it. I need a minute.']]
      },
      fr: {
        greeting: [['Salut ! Ça va ?', 'Hey, quoi de neuf ?'], ['Salut.', 'Hey.'], ['Oui ?', 'Salut.']],
        checkin: [['Ça va bien, merci. Et toi ?', 'Plutôt bien. Prêt pour la prochaine série.'], ['Ça va, un peu fatigué.', 'Ça va. Et toi ?'], ['Pas très bien aujourd’hui.', 'J’ai surtout besoin de souffler.']],
        conflict: [['Je comprends que tu sois frustré. On peut revoir le match ensemble.', 'J’ai aussi fait des erreurs. Parlons des rotations.'], ['On ne perd pas un match à cause d’une seule personne.', 'Quelle action t’a posé problème ?'], ['Me mettre tout sur le dos ne changera rien.', 'Je préfère qu’on en parle plus tard.']],
        apology: [['Merci de me le dire. On repart sur de bonnes bases.', 'J’apprécie tes excuses. On passe à la suite.'], ['Merci. Laisse-moi un peu de temps.', 'Je t’entends. On en reste là pour le moment.'], ['J’ai entendu. Il me faut encore du temps.', 'Je ne suis pas prêt à tourner la page.']],
        support: [['Merci, j’en avais besoin après le match.', 'Ça fait du bien de l’entendre. On continue ensemble.'], ['Merci, j’apprécie.', 'Ça fait plaisir de l’entendre.'], ['Merci. Je suis encore frustré, quand même.', 'Merci, laisse-moi juste souffler un peu.']]
      }
    };
    const extraBanks = {
      en: {
        thanks: [['You’re welcome. I’d cover that rotation again.', 'Any time. We’ve got each other’s backs.'], ['No problem.', 'You’re welcome.'], ['Sure.', 'No worries.']],
        hype: [['That’s the spirit. Let’s bring it into the next series.', 'I’m with you. One game at a time.'], ['Let’s see it in the next match.', 'We can build on this.'], ['Show me in the next game.', 'One game at a time.']],
        joke: [['That got me. The ball owes us a refund.', 'Okay, that was a good one.'], ['Heh. Fair.', 'I’ll give you that one.'], ['Not in the mood for jokes.', 'Maybe later.']],
        cocky: [['Save some of that confidence for kickoff.', 'Bold claim. Let’s back it up together.'], ['Let the score speak for us.', 'We still need all three players.'], ['We play as a team.', 'Talk after the next game.']],
        mixed: [['I’m not sure how you meant that. Can we talk it through?', 'Are you joking, or do you want to review the match?'], ['I’m not sure what you mean.', 'Are we talking about a specific play?'], ['Say what you mean.', 'Let’s leave it for now.']],
        plain: [['I’m listening. What did you have in mind?', 'Tell me a bit more.'], ['What did you want to talk about?', 'I’m listening.'], ['What is it?', 'Not a good time.']]
      },
      fr: {
        thanks: [['De rien. Je te recouvre quand tu veux.', 'Avec plaisir, on se couvre mutuellement.'], ['Pas de souci.', 'De rien.'], ['OK.', 'Pas de quoi.']],
        hype: [['C’est ça l’esprit. On garde cette énergie.', 'Je te suis. Une manche à la fois.'], ['On va le montrer au prochain match.', 'On peut repartir de là.'], ['On verra au prochain match.', 'Une manche à la fois.']],
        joke: [['Pas mal. Le ballon nous doit un remboursement.', 'Celle-là m’a fait rire.'], ['Pas mal.', 'Je te l’accorde.'], ['J’ai pas trop envie de rire là.', 'Une autre fois.']],
        cocky: [['Garde un peu de confiance pour le kickoff.', 'Belle promesse. On va la tenir ensemble.'], ['Laissons parler le score.', 'On a quand même besoin des trois.'], ['On joue en équipe.', 'On en reparle après le match.']],
        mixed: [['Je ne suis pas sûr d’avoir compris. On en parle ?', 'Tu plaisantes ou tu veux revoir le match ?'], ['Je ne vois pas ce que tu veux dire.', 'Tu parles d’une action précise ?'], ['Dis-moi clairement ce que tu veux dire.', 'On en reparlera.']],
        plain: [['Je t’écoute. Tu avais quoi en tête ?', 'Dis-moi ce que tu veux dire.'], ['Tu voulais parler de quoi ?', 'Je t’écoute.'], ['Qu’est-ce qu’il y a ?', 'C’est pas le bon moment.']]
      }
    };
    const short = {
      es:['¡Hola!','Estoy bien, gracias. ¿Y tú?','No creo que la derrota sea culpa de una sola persona.','Gracias por disculparte.','Gracias por el apoyo.'],
      pt:['Olá!','Estou bem, obrigado. E tu?','Não acho que a derrota tenha sido culpa de uma só pessoa.','Obrigado por pedires desculpa.','Obrigado pelo apoio.'],
      de:['Hey!','Mir geht es gut, danke. Und dir?','Die Niederlage lag nicht an einer Person allein.','Danke für deine Entschuldigung.','Danke für deine Unterstützung.'],
      ar:['مرحبًا!','أنا بخير، شكرًا. وأنت؟','الخسارة ليست مسؤولية لاعب واحد.','شكرًا على الاعتذار.','شكرًا على الدعم.']
    };
    const level = relationship?.trust < 35 || mood === 'cold' ? 2 : mood === 'warm' ? 0 : 1;
    if (topic === 'respect') topic = 'support';
    const localized = banks[language]?.[topic] || extraBanks[language]?.[topic];
    let choices = localized?.[level];
    if (!choices && short[language] && topic) {
      const mapped = ['thanks','hype'].includes(topic) ? 'support' : topic;
      const index = ['greeting','checkin','conflict','apology','support'].indexOf(mapped);
      if (index >= 0) choices = [short[language][index]];
    }
        if (topic === 'conflict' && reason === 'repeated') {
      if (language === 'en') choices = ['We already talked about the loss. Which rotation do you want to review?',
        'I heard you the first time. Tell me what you want us to do differently next match.',
        'We can watch the replay later. Repeating the blame won’t help.'];
      if (language === 'fr') choices = ['On a déjà parlé de la défaite. Quelle rotation veux-tu revoir ?',
        'J’ai compris. Dis-moi ce qu’on devrait changer au prochain match.',
        'On pourra revoir le replay. Répéter le reproche ne changera rien.'];
    }
    const last = history.filter(message => !message.mine).slice(-4).map(message => message.text);
    if (!choices) choices = [0,1,2,3].map(index => responseText(text, mood, seed + ':' + index, language));
    const distinct = [...new Set(choices)];
    const fresh = distinct.filter(line => !last.includes(line));
    const pool = fresh.length ? fresh : distinct;
    return pool[Math.floor(roll(seed) * pool.length)];
  }

  const contactFor=id=>id===-1?{kind:'coach'}:{kind:'player',id};
  const contactKey=id=>id===-1?'coach':'p'+id;
  function squadDecision(s,coach,text,fr){
    const normalized=text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[’']/g,' ').replace(/([123])\s*(?:vs?\.?|x|contre|on)\s*\1\b/g,'$1v$1');
    const t=(a,b)=>fr?b:a;
    if(!/\b[123]v[123]\b/.test(normalized)||!/\b(joue|jouer|titulaire|titularise|aligner|aligne|banc|remplacant|bench|start|starter|play|playing|sub|mets|mettre|put|lineup|select|choisis|selectionne)\b/.test(normalized))return;
    if(/\b(pourquoi|why|quand|when|who|qui joue|hier|yesterday|rappel|do i|est ce que je joue|am i|j ai joue|i played|tu as dit|you said)\b/.test(normalized))
      return t('I haven’t changed your lineup. Check Squad for the current starters.','Je n’ai rien changé. Tu peux vérifier les titulaires dans Squad.');
    const unclear=t('Nothing changed. Tell me which format you want to start or sit out.','Aucun changement. Précise le format où tu veux jouer ou rester sur le banc.');
    if(!/\b(je|moi|me|j aimerais|j voudrais|i|my|can i|could i|bench me|let me|on peut|j souhaite)\b/.test(normalized)||
      /\b(if|si|instead|sauf|plutot que|jk|rigole|maybe|peut etre|ne change|don t change)\b/.test(normalized))return unclear;
    if(/\b(je veux que|je voudrais que|i want (him|her|them)|on the other team|un pote|mon coequipier|my teammate)\b/.test(normalized))return unclear;
    const wants=new Map();
    let last;
    for(const part of normalized.split(/[,;.!?]|\b(?:et|mais|and|but|puis|while|par contre)\b/)){
      const bench=/\b(banc|remplacant|bench|benched|sub|sit out|rest|reposer)\b/.test(part);
      const play=/\b(joue|jouer|titulaire|titularise|aligner|aligne|start|starter|play|playing|select|selectionne)\b/.test(part);
      const neg=/\b(pas|plus jouer|not|don t|dont|never|avoid|eviter)\b/.test(part);
      if(bench||play)last=bench?neg:!neg;
      else if(/\b(mets moi|me mettre|put me|align me|je veux|j aimerais)\b/.test(part))last=!neg;
      for(const fmt of part.match(/\b[123]v[123]\b/g)||[]){
        if(last==null||wants.has(fmt)&&wants.get(fmt)!==last)return unclear;
        wants.set(fmt,last);
      }
    }
    if(!wants.size)return unclear;
    const team=s.teams?.find(c=>c.id===s.userTeamId),id=s.userPlayerId;
    if(!team||s.freeAgency||s.mode!=='player'||s.liveGame||s.pendingMatch!=null||s.rlcRanked?.active?.fixture?.played===false)
      return t('I can’t change the squad right now. Nothing changed.','La composition est verrouillée pour le moment. Rien n’a changé.');
    const roster=(team.playerIds||[]).map(pid=>s.players.find(p=>p.id===pid&&p.teamId===team.id))
      .filter(p=>p&&!p.retired&&!p.absence&&!p.refusing&&!p.suspended&&!p.injured&&(!engine.isAvailable||engine.isAvailable(s,p)));
    const fit=roster.map(p=>p.id);
    const plan={...s.uxClub?.lineups};
    const reject=t('I can’t field a full squad that way. I kept the original lineup.','Je ne peux pas aligner une équipe complète comme ça. Je garde la composition actuelle.');
    const unsupported=t('I can’t verify that selection in Squad. Nothing changed.','Je ne peux pas vérifier cette sélection dans Squad. Aucun changement.');
    for(const [fmt,start] of wants){
      const size=+fmt[0];
      if(start&&!fit.includes(id)||fit.filter(pid=>start||pid!==id).length<size)return reject;
      if(start&&(s.trust??50)<25)return t('You need to earn my trust before I give you a start. Nothing changed.','Tu dois regagner ma confiance pour être titulaire. Je garde la composition actuelle.');
      if(size===3){
        if(!engine.managerPick?.rlcSelection)return unsupported;
      }else{
        if(!s.uxClub)return unsupported;
        plan[fmt]=[...new Set([...(start?[id]:[]),...(plan[fmt]||[]),...fit])].filter(pid=>fit.includes(pid)&&(start||pid!==id)).slice(0,size);
      }
    }
    const before=s.rlcSelection,old=s.uxClub?.lineups;
    const rollback=()=>{
      if(before)s.rlcSelection=before;else delete s.rlcSelection;
      if(s.uxClub){if(old)s.uxClub.lineups=old;else delete s.uxClub.lineups}
      return unsupported;
    };
    try{
      if(wants.has('3v3'))s.rlcSelection={club:team.id,coach:coach.coachId,player:id,start:wants.get('3v3'),season:s.season};
      if(s.uxClub)s.uxClub.lineups=plan;
      for(const [fmt,start] of wants){
        const lists=fmt==='3v3'?[engine.managerPick(s),engine.userLineup(s),engine.lineupFor(s,team,null)]:
          [engine.uxClub?.fmtLineup?.(s,fmt)];
        if(lists.some(ids=>ids?.length!==+fmt[0]||ids.includes(id)!==start))return rollback();
      }
      if(wants.has('3v3'))team.lineup=engine.userLineup(s).slice();
    }catch{return rollback()}
    return t('Squad updated. ','Squad mis à jour. ')+[...wants].map(([fmt,start])=>fmt+' '+(start?t('starter','titulaire'):t('bench','banc'))).join(' · ')+'.';
  }
  function staff(state,id){
    const team=state.teams?.find(t=>t.id===state.userTeamId);
    const person=team?.rlcMentalCoach;
    return id===-1&&person?{...person,id,coachId:person.id,teamId:-1}:null;
  }
  // Old saves and incoming phone threads are read alongside Y. Only import once on write.
  function historyFor(state,id,commit=false){
    if(id===-1){
      const social=state.social, coach=staff(state,id)?.coachId;
      if(coach&&social.yCoachId&&social.yCoachId!==coach){
        const archive=social.yFormerCoaches||={};
        const previous=archive[social.yCoachId]={messages:social.yDms?.[id]||[],relationship:social.yRelationships?.[id],talk:{}};
        const returning=archive[coach];
        (social.yDms||={})[id]=returning?.messages||[];
        (social.yRelationships||={})[id]=returning?.relationship||{trust:50,kinds:[],used:0};
        for(const field of ['threads','bond','seen','last','pending','unread']){
          const records=state.playerTalk?.[field];
          if(!records)continue;
          previous.talk[field]=records.coach;
          delete records.coach;
          if(returning?.talk[field]!=null)records.coach=returning.talk[field];
        }
        delete archive[coach];
      }
      if(coach)social.yCoachId=coach;
    }
    const key=contactKey(id),social=state.social;
    const history=social.yDms?.[id]||[];
    const incoming=(state.playerTalk?.threads?.[key]||[]).filter(m=>!m.rlcY);
    if(social.yBlocked?.[id]){
      if(commit)for(const m of incoming)m.rlcY=true;
      return history;
    }
    if(!incoming.length)return history;
    const merged=[...history,...incoming.map(m=>{
      if(commit)m.rlcY=true;
      return {text:m.text,date:m.date,mine:m.mine??(m.from==='me'),...(commit?{uid:social.yDmSeq=(social.yDmSeq||0)+1}:{})};
    })].sort((a,b)=>String(a.date).localeCompare(String(b.date))).slice(-80);
    if(commit)(social.yDms||={})[id]=merged;
    return merged;
  }
  // The model writes dialogue. Facts, permissions and conversational commitments stay in the save.
  const drills=[
    [/flip resets?|\bresets?\b/,['match the ball’s speed, turn upside down and meet the underside with all four wheels','match la vitesse de la balle, retourne-toi et touche le dessous avec les quatre roues'],['try getting the reset without shooting first. if you bounce away, approach slower','bosse le reset sans tirer. si tu rebondis trop loin, ralentis ton approche']],
    [/speed ?flip/,['diagonal flip slightly left, cancel straight down immediately, then air roll to land flat','flip légèrement à gauche en diagonale, cancel direct vers le bas puis air roll pour atterrir à plat'],['practice on a straight line. if you drift sideways, use a smaller diagonal angle','suis une ligne au sol. si tu dévies, réduis l’angle du flip']],
    [/kick.?off|engagement/,['line up through the center of the ball and dodge into contact, not past it','aligne-toi avec le centre de la balle et flip au contact, pas après'],['check the replay from above. if the ball leaks sideways, fix the approach before adding speed','regarde le replay du dessus. si la balle part sur le côté, corrige ton axe avant de chercher la vitesse']],
    [/air ?drib|wall to air/,['match the ball up the wall, pop it gently and jump off just after the touch','monte le mur à la vitesse de la balle, décolle-la doucement puis saute juste après le contact'],['release boost before your first aerial touch and catch the lower half of the ball','coupe le boost avant le premier contact aérien et vise la moitié basse de la balle']],
    [/fast aerial|aerial|aerien/,['boost and jump while pitching back, release the stick before your second jump so you don’t backflip','boost et saute en cabrant, relâche le stick avant le deuxième saut pour éviter le backflip'],['start with stationary takeoffs and aim for the crossbar without flipping','pars à l’arrêt et vise la barre sans partir en flip']],
    [/rotation|double commit|positioning|back post|dernier poteau/,['if your mate is challenging, cover the losing 50 instead of following them into the corner','si ton mate challenge, couvre le 50 perdu au lieu de le suivre dans le coin'],['pause the replay on their first touch. can you still defend a clear over both of you?','pause au premier contact de ton mate. tu peux encore couvrir un dégagement au-dessus de vous deux ?']],
    [/shadow|defen[cs]e|challenge|defendre/,['as last man stay goal side and match their speed. challenge when they push it too far','en dernier reste entre la balle et le but. cale ta vitesse sur lui et challenge quand il pousse trop loin'],['try a fake challenge first and turn back early enough to cover the flick','feinte le challenge puis retourne-toi assez tôt pour couvrir le flick']],
    [/boost (management|path|starv)|gestion.*boost/,['path through small pads while rotating so you can stay close enough to cover','prends les petits pads en rotation pour rester assez proche du jeu'],['try a game without corner boosts and count how often you leave the play','teste une game sans gros boosts et compte tes sorties du jeu']],
    [/dribbl|flick|controle de balle/,['keep the ball just ahead of the center of your roof and match its speed before jumping','garde la balle légèrement devant le centre du toit et cale ta vitesse avant de sauter'],['turn ball cam off and carry across midfield without boosting before trying the flick','coupe la cam ballon et traverse le milieu sans boost avant de tenter le flick']],
    [/shoot|finishing|open net|frappe|tirer/,['pick a corner before contact and hit with the nose just after the bounce','choisis le coin avant le contact et frappe du nez juste après le rebond'],['alternate corners from the same setup. add power only once you hit both consistently','alterne les coins sur la même passe et ajoute la puissance quand tu cadres régulièrement']]
  ];
  function teammate(roster,s,fallback){
    const words=s.split(/[^\p{L}\d]+/u);
    const key=p=>p.name?.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[^\p{L}\d]+$/u,'');
    const exact=roster.filter(p=>key(p)&&words.includes(key(p)));
    const hits=exact.length?exact:roster.filter(p=>words.some(w=>w.length>=3&&key(p)?.startsWith(w)));
    return hits.length===1?hits[0]:!hits.length&&roster.find(p=>p.id===fallback);
  }
  // Temperament and register are stable, independent axes. No dialogue lines here.
  engine.rlcMediaCoach=state=>historyFor(state,-1,true);
  engine.rlcYCharacter=character;
  function character(peer,state){
    const coach=peer.id===-1;
    const identity=coach?'coach:'+(peer.coachId??peer.name):'player:'+peer.id;
    const presets=['warm, patient and supportive','curious and thoughtful','dry wit, understated',
      'competitive and confident','reserved and candid','hot-headed, sarcastic when challenged',
      'playful, affectionate and upbeat','abrasive, enjoys trash talk'];
    const trait=presets[Math.floor(roll(identity+':nature')*(coach?5:presets.length))];
    const register=coach||peer.captain||peer.isCaptain||peer.role==='captain'?'professional, composed, no slang':
      peer.age>0&&peer.age<=21?'youthful, frequent natural slang and abbreviations':
      peer.age>=27?'mature, little slang':'relaxed, occasional slang';
    const rhythm=['terse','expressive','measured','spontaneous'][Math.floor(roll(identity+':pace')*4)];
    const delta=state?.social?.yGrowth?.[identity]||{};
    const traits={};
    for(const key of ['patience','ego','humour','loyalty','ambition','sociability','grudge','empathy','toxicity','maturity']){
      const bias=coach?({maturity:28,patience:17,toxicity:-30}[key]||0):
        ({maturity:Math.max(-15,Math.min(18,((peer.age||22)-22)*2)),toxicity:/abrasive|hot-headed/.test(trait)?27:/warm/.test(trait)?-28:0,
          empathy:/supportive|affectionate/.test(trait)?25:0,ego:/competitive/.test(trait)?18:0,humour:/playful|wit/.test(trait)?22:0}[key]||0);
      traits[key]=Math.max(0,Math.min(100,Math.round(15+70*roll(identity+':'+key)+bias+(delta[key]||0))));
    }
    const relation=state?.social?.yRelationships?.[peer.id];
    const rival=state?.social?.yRivals?.[peer.id];
    const dynamic=rival?.active?(rival.apology?'cautious, open to rebuilding':'wary after repeated hostility'):
      relation?.trust>=70?'comfortable, familiar':relation?.trust<25?'guarded and brief':'';
    const pick=(key,values)=>values[Math.floor(roll(key+':'+identity)*values.length)];
    const voice=[pick('cadence',['short fragments','one flowing thought','pause before a dry punchline','quick spontaneous bursts']),
      pick('habit',['rarely ask back','curious about specifics','understate emotions','show enthusiasm through wording']),
      coach?'everyday contractions':pick('typing',['lowercase, abbreviate','lowercase, full words','normal case, contractions','lowercase, stretch vowels when excited'])].join('; ');
    const avg=(a,b)=>Math.round((a+b)/2);
    Object.assign(traits,{professionalism:avg(traits.maturity,traits.patience),sensitivity:avg(traits.grudge,traits.ego),
      aggression:avg(traits.toxicity,100-traits.patience),teamSpirit:avg(traits.loyalty,traits.empathy),
      discretion:avg(traits.maturity,100-traits.sociability),opportunism:avg(traits.ambition,100-traits.loyalty)});
    const facts=state?.social?.careerPress?.memory?.[identity]?.events.slice(-2).map(e=>e.date+' '+e.event+' '+e.detail).join(', ');
    return {trait:[trait,dynamic,facts].filter(Boolean).join(', '),register,rhythm,voice,coach,name:peer.name,traits,trust:relation?.trust??50};
  }
  function evolve(state,peer,event,changes){
    const entry=((state.social.yGrowth||={})[memoryKey(peer)]||={});
    if(entry[event]===state.currentDate)return;
    entry[event]=state.currentDate;
    for(const [key,n] of Object.entries(changes))entry[key]=Math.max(-25,Math.min(25,(entry[key]||0)+n));
  }
  // The dialog log is capped independently. Retain dated evidence, never generated summaries.
  const memoryKey=p=>p.id===-1?'coach:'+(p.coachId??p.name):'player:'+p.id;
  const terms=s=>new Set((s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').match(/[\p{L}\d]{3,}/gu)||[])
    .filter(w=>!['the','that','what','you','this','are','and','with','pour','avec','que','les','des','une','est','pas'].includes(w)));
  function remember(state,peer,question,answer){
    if(!question?.mine||!answer)return;
    const history=state.social.yDms?.[peer.id]||[];
    const prior=history[history.indexOf(question)-1];
    const short=terms(question.text).size<2;
    if(short&&(!prior||prior.mine||!prior.text.includes('?')||!terms(question.text).size||
      /^(ok|yes|yeah|sure|nope|oui|non|merci|thanks|ouais|cool|okay|bet|aight)[.! ]*$/i.test(question.text)))return;
    const cue=short?prior.text.slice(0,90):'';
    const all=state.social.yDialogueMemory||={},key=memoryKey(peer);
    const rows=(all[key]||[]).filter(r=>r.q!==question.text);
    const kind=question.directAttack?'conflict':question.effect?.kind==='apology'?'repair':
      /\b(promise|promis|tomorrow|demain|i.ll|je vais|deal)\b/i.test(question.text)?'promise':
      /\b(prefer\w*|préfèr\w*|favorite|favourite|love|hate|adore|déteste)\b/i.test(question.text)?'preference':
      /\b(first time|last year|when i|quand j|première fois|souviens|remember)\b/i.test(question.text)?'story':'';
    rows.push({kind,date:question.date,cue,q:question.text.slice(0,200),a:answer.slice(0,155),
      important:!!(kind||question.directAttack||question.effect||/\b(promise|promis|tomorrow|demain|favorite|prefer|sorry|desole|remember|souviens)\b/i.test(question.text))});
    while(rows.length>64){
      const older=rows.slice(0,-12);
      let i=older.findIndex(r=>!r.important);
      if(i<0)i=older.findIndex(r=>older.filter(other=>other.kind===r.kind).length>4);
      rows.splice(Math.max(0,i),1);
    }
    all[key]=rows;
  }
  function recall(state,peer,history){
    const query=history.at(-2)?.text||'',words=terms(query);
    // The model can fit fewer turns than the UI. Deduplicate after fitting its prompt.
    const reference=/\b(remember|earlier|promis\w*|souviens|rappelles|avant|yesterday|hier|last time|dernière fois)\b/i.test(query);
    const follow=/^(?:and |but |et |mais |why|pourquoi|so |alors )|\b(that|those|them|him|lui|ça|celle|this|it|en penses)\b/i.test(query);
    const anchor=follow?terms(history.slice(-5,-2).map(m=>m.text).join(' ')):new Set();
    const weight=w=>/^(?:remember|souviens|rappelles|earlier|hier|yesterday|about|that|quoi|was|did|have|mon|ton|son|tes|mes|bro|can|just|how|why|fait|dans|qui|est|avec|from|mais|any|got|your|our|they|que|pas|quand)$/.test(w)?0:1;
    const vagueRecall=reference&&![...words].some(w=>weight(w)&&
      !/^(?:earlier|promis\w*|before|avant|last|time|fois|derniere|forgot|said|dis|dit|parle|rappel\w*)$/.test(w));
    return (state.social.yDialogueMemory?.[memoryKey(peer)]||[]).filter(r=>r.date<=state.currentDate)
      .map(r=>{
        const keys=terms((r.cue||'')+' '+r.q+' '+r.a);
        let score=r.kind==='promise'&&/\b(promise|promis|deal|agreement)\b/i.test(query)?5:0;
        for(const word of keys)if(weight(word))score+=words.has(word)?5:anchor.has(word)?2:0;
        return {r,score:score+(r.important?1:0)};
      })
      .filter(x=>x.score>=5||follow&&x.score>=2||vagueRecall&&x.score>0)
      .reverse().sort((a,b)=>b.score-a.score).slice(0,3)
      .map(({r})=>r.date+(r.cue?' you asked: '+r.cue:'')+' user: '+r.q.slice(0,160)+' you: '+r.a.slice(0,85)).join('\n');
  }
  function careerFacts(state,peer,history){
    const query=history.at(-2)?.text||'',facts=[];
    const rivalry=state.social.yRivals?.[peer.id];
    if(rivalry)facts.push(rivalry.active?(rivalry.apology?'Apology received, rebuilding trust.':'Unresolved rivalry since '+rivalry.since):rivalry.peace?'Made peace on '+rivalry.peace:'Old conflict cooled down.');
    if(peer.id===-1){
      const plan=state.social.yPractice?.filter(p=>p.coach===memoryKey(peer)&&p.club===state.userTeamId).at(-1);
      const job=state.teams?.find(t=>t.id===state.userTeamId)?.rlcScoutingJob;
      if(job)facts.push('Scouting '+state.players.find(p=>p.id===job.playerId)?.name+' until '+job.endDate);
      if(state.social.yTactic?.date===state.currentDate&&state.social.yTactic.club===state.userTeamId)
        facts.push('Today: '+engine.yTeamStyles?.().find(p=>p.id===state.social.yTactic.plan)?.name);
      if(plan)facts.push('Practice '+plan.date+' '+plan.focus+' '+(plan.status||'scheduled'));
    }
    const id=peer.id===-1?state.userTeamId:peer.teamId;
    const club=state.teams?.find(t=>t.id===id);
    const user=state.players.find(p=>p.id===state.userPlayerId);
    facts.push('User: '+(user?.name||'player')+', date '+state.currentDate);
    if(club&&id>=0){
      const roster=state.players.filter(p=>p.teamId===id&&!p.retired).map(p=>p.name);
      facts.push('Your club '+club.name+', roster '+roster.slice(0,6).join(', ')+', coach '+(club.rlcMentalCoach?.name||'unknown'));
      let previous,next;
      for(const f of state.fixtures||[]){
        if(f.rlcRanked||!f.date||![f.homeId??f.home,f.awayId??f.away].includes(id))continue;
        if(f.played&&f.date<=state.currentDate&&(!previous||previous.date<=f.date))previous=f;
        if(!f.played&&f.date>=state.currentDate&&(!next||next.date>f.date))next=f;
      }
      for(const f of [previous,next])if(f){
        const home=(f.homeId??f.home)===id;
        const opp=state.teams.find(t=>t.id===(home?(f.awayId??f.away):(f.homeId??f.home)));
        if(opp)facts.push((f===next?'Next':'Last')+' vs '+opp.name+' '+f.date+(f.played&&Number.isInteger(f.homeWins)&&Number.isInteger(f.awayWins)?' your score first '+(home?f.homeWins+'-'+f.awayWins:f.awayWins+'-'+f.homeWins):''));
      }
    }
    if(peer.id>=0&&/\b(rank\w*|mmr|elo|[123]s|[123]v[123]|classe\w*)\b/i.test(query)){
      ranks??=getRanks?.();
      for(const mode of [2,1,3]){
        const v=ranks?.rating(state,peer,mode)?.mmr;
        if(Number.isFinite(v))facts.push(mode+'s '+v+' MMR '+ranks.rank(v,mode));
      }
    }
    return facts.join('; ');
  }
  function dmLanguage(text,history,fallback){
    const words=text.toLowerCase().match(/[\p{L}]+/gu)||[];
    const score=list=>words.filter(w=>list.includes(w)).length;
    const fr=score('je tu il elle est suis avec pour quoi qui mon ton nous vous moi toi veux peux ouais pas une salut ça ca merci les des dans comment pourquoi banc équipe et si on tous deux aussi jamais reste quand alors mais plus très avant après pense penses pourquoi fait fais faire mieux premier encore même'.split(' '));
    const en=score('i you u we he she it me my want your the a is are with that can do how what quick question why btw bro wsg bench yeah him for next and if both though when still would should could actually really same again about think need'.split(' '));
    return fr===en?[...history].reverse().find(m=>m.dmLang)?.dmLang||fallback:fr>en?'fr':'en';
  }
  function queueText(s){
    // Only normalize the playlist word inside a play invitation.
    if(!/\b(queue|q|wanna|play|lance|jouer|duo)\b/.test(s))return s;
    return s.replace(/\bran(?:[a-z]ed|ke[a-z]|kd|ked|ekd|kde)\b/g,'ranked');
  }
  function conversationCue(state,peer,text,history){
    const s=text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[’']/g,'').replace(/[^\p{L}\d]+/gu,' ').trim();
    const greeting=/^(yo+|hey+|sup|hi|salut|wsh|wesh|slt|hello)(?: [\p{L}\d]+)?(?: wsg| wsp| ca va| whats up)?$/u;
    if(greeting.test(s)){
      const name=addressedText(s,state,peer).replace(/ (wsg|wsp|ca va|whats up)$/,'').split(' ').slice(1).join(' ');
      if(name&&!/^(bro|coach|mec|mate|man|frere|bg|dude|wsg|sup|you)$/.test(name)){
        const other=teammate(state.players.filter(p=>!p.retired&&p.id!==state.userPlayerId),name);
        if(other&&other.id!==peer.id)return {topic:'wrong-chat',cue:'They called you '+other.name+' by mistake. You are '+peer.name+'. Point out the mix-up briefly. Do not speak for '+other.name+'.'};
      }
      if(/\b(wsg|wsp|ca va|whats up)$/.test(s))return {topic:'hello',cue:'Just greet them with a brief update about how you feel. No plans or introductions.'};
      if(name&&!/^(bro|coach|mec|mate|man|frere|bg|dude|you)$/.test(name))return;
      return {topic:'hello',cue:'Just greet them back briefly. No introductions, plans or invitations.'};
    }
    if(s.split(' ').length<7&&/\b(wbu|hbu|what about you|et toi|et vous)$/.test(s))
      return {topic:'reciprocal',cue:'They returned your question. Answer it about yourself, without repeating their answer or asking it again.'};
    if(peer.id!==-1)return;
    const prev=history.at(-1),thread=prev?.thread;
    if(!prev||prev.mine||!thread||!['outside','roster','complaint-detail'].includes(thread.topic)||
       Date.parse(state.currentDate)-Date.parse(prev.date)>2*86400000)return;
    const name=thread.name||state.players.find(p=>p.id===thread.mate)?.name;
    if(!name||!/\b(he|him|his|they|them|that|it|about this|il|lui|ca|son|ses|ils|sanction\w*|reprim\w*)\b/.test(s))return;
    if(/\b(my|our|mon|notre) (contract|contrat|playing time|temps de jeu)|\b(bench|kick|drop|replace|virer|banc|manager|direction)\b/.test(s))return;
    const outsider=thread.topic==='outside'||thread.outsider;
    const attendance=/drills?|training|show up|shows up|practice|entrainement|vient|exercices?/.test(s)||thread.attendance;
    const cue=(outsider?'Outside your club, no authority to discipline ':'Issue involving ')+name+'. '+
      (/\b(reprim\w*|punish\w*|sanction\w*|warn\w*|fine\w*|puni\w*)\b/.test(s)?
        'Answer directly. No penalty decided. Hear both sides first.':
       /\b(plan|going to|gonna|do about|faire|comptes|prevois)\b/.test(s)?
        'Answer in first person. Offer to personally arrange a backup or talk privately to the person. Do not shift this onto the user.':
        'Acknowledge what happened. Ask one concrete question about the incident without blame.');
    return {topic:'complaint-detail',name,mate:thread.mate,outsider,attendance,cue:cue.replace('arrange a backup or ',attendance?'arrange another practice partner or ':'')};
  }
  function dialogue(state,id,text,history,seed){
    const s=text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[’']/g,'').trim();
    const previous=history.at(-1),today=state.currentDate;
    const prior=previous&&!previous.mine&&Date.parse(today)-Date.parse(previous.date)<3*86400000?previous.thread:null;
    const fr=/\b(je|tu|moi|nous|comment|quoi|merci|avec|peux|pourquoi|faire|veux|equipe|parler|entrainer|bosser|probleme|jouer|pour|des|pas|mon|ca|ouais|aussi|bien)\b/.test(s)||
      (prior?.fr&&!/\b(i|you|what|can|why|the|how|meant)\b/.test(s));
    const reply=(topic,en,french,extra={})=>({line:fr?french:en,thread:{topic,fr:!!fr,...extra}});
    const clarify=/^(?:wait |but |mais )?(?:tf (?:do )?(?:u |you )?mean|wdym|what (?:do )?(?:u|you) mean|comment ca|tu veux dire quoi|pourquoi|why)[ ?!]*$/.test(s);
    const follow=clarify||/\b(timing|setup|too early|too late|trop tot|trop tard|practice that|more detail|an example|exercice|it doesnt work|ca marche pas)\b/.test(s)||/^(and then|et apres|how (so|exactly|do i do that)|comment (ca|faire)|then|again|more|explain|explique|ensuite|another|what if|jarrive pas|i keep|i cant|it |ca )/.test(s);
    const tech=drills.findIndex(d=>d[0].test(s));
    if((tech>=0&&/\?|how|improve|practice|train|learn|struggl|help|tip|teach|conseil|comment|apprendre|travail|rat[eé]|miss|cant|arrive pas/.test(s))||
       (prior?.topic==='tech'&&follow)){
      const n=tech<0?drills.findIndex(d=>d[0].source===prior.skill):tech;
      if(n<0)return null;
      const step=prior?.skill===drills[n][0].source?Math.min(2,prior.step+1):0;
      if(step===2&&prior?.step===2)return null;
      const lines=drills[n][step+1]||['where does it break down for you, the setup or the timing?','ça bloque sur la préparation ou sur le timing ?'];
      return reply('tech',...lines,{skill:drills[n][0].source,step});
    }
    if(id===-1){
      const team=state.teams?.find(t=>t.id===state.userTeamId);
      const roster=state.players.filter(p=>p.teamId===state.userTeamId&&p.id!==state.userPlayerId&&!p.retired);
      const mate=teammate(roster,s,prior?.mate);
      const escalate=/manager|direction|management/.test(s)&&/talk|speak|tell|bring|ask|parl|dis|preven|remont/.test(s);
      const bench=/\b(bench|benched|banc|remplacant)\b/.test(s)&&!/\b(dont|not|never|pas)\s+(?:want (?:him|her) (?:on the )?)?(?:bench|benched|banc)\b/.test(s);
      if(bench&&mate&&!escalate)return reply('bench','what would you change with '+mate.name+' sitting out next series?','tu changerais quoi avec '+mate.name+' sur le banc à la prochaine série ?', {mate:mate.id});
      const remove=/\b(kick|bench|drop|replace|remove|virer|vire|sortir|remplacer|degager)\b|out (of )?(the )?(team|roster)|quitte lequipe/.test(s);
      const discuss=/talk about|speak about|discuss|parler de|parler d|a propos/.test(s);
      if((escalate||remove||discuss||prior?.topic==='roster'&&follow)&&!/\b(dont|never|ne|pas)\b/.test(s)){
        if(!mate)return reply('roster','who do you mean?','tu parles de qui ?');
        const name=mate.name,ctx={mate:mate.id,remove:remove||!!prior?.remove};
        if(escalate){
          const reviews=state.social.yReferrals||={};
          if(reviews[mate.id]!==today&&state.careerChat?.threads?.manager&&team){
            const thread=state.careerChat.threads.manager;
            thread.messages.push({from:'manager',name:team.manager?.name,date:today,text:fr?
              team.rlcMentalCoach.name+' m’a parlé de tes inquiétudes concernant '+name+'. On peut discuter de son avenir ici.':
              team.rlcMentalCoach.name+' told me you have concerns about '+name+'. We can discuss his future here.'});
            thread.messages=thread.messages.slice(-60);thread.unread=(thread.unread||0)+1;
            reviews[mate.id]=today;
          }
          return reviews[mate.id]===today?reply('roster','i’ve passed it on. check your manager chat','je lui ai transmis, regarde tes messages avec le manager',ctx):
            reply('roster','bring it up with the manager in Chats','parles-en au manager dans Chats',ctx);
        }
        if(remove)return reply('roster','before we discuss dropping '+name+', what happened between you two?','avant de parler du départ de '+name+', il s’est passé quoi entre vous ?',ctx);
        if(discuss)return reply('roster','sure, what’s going on with '+name+'?','bien sûr, qu’est-ce qui se passe avec '+name+' ?',ctx);
      }
    }
    const coachName=id===-1&&state.teams?.find(t=>t.id===state.userTeamId)?.rlcMentalCoach?.name?.toLowerCase();
    const greeting=s.replace(/[ ?!.]+$/,'');
    if(/^(yo+|hey|hi|wsg|sup|wesh|salut|slt)([ ,]+(wsg|whats up|whats good|bro|coach|ca va|cv|bg))*$/.test(greeting)||
       coachName&&greeting.replace(/^(yo+|hey|hi|salut|slt) +/,'')===coachName){
      const french=fr||/salut|wesh|slt|cv/.test(s);
      const lines=id===-1?(french?['salut, je t’écoute','ça va ? dis-moi']:['hey, what’s on your mind?','hey, got a minute. what’s up?']):
        (french?['yo bien et toi ?','tranquille et toi ?']:['yoo all good wbu','ayy what’s up','chillin bro hbu']);
      return {line:lines[Math.floor(roll(seed)*lines.length)],thread:{topic:'hello',fr:!!french}};
    }
    const invite=/\b(wanna|lets|want to|down to) (q|queue)\b/.test(s)||/\b(ranked|duo|2s|2v2|classees?)\b/.test(queueText(s))&&/\b(wanna|lets|go|down|up for|queue|q|play|chaud|viens|lance|jouer|partant|together)\b/.test(s);
    const recent=history.slice(-6).some(m=>/ranked|queue|grind|what first|quel mode|2v2/i.test(m.text));
    const legacy=previous?.date===today&&!previous.mine&&/not rn|mental cannot|tilt me|more tomorrow|not tonight|pas maintenant/i.test(previous.text);
    if(id>=0&&legacy&&/because|earlier|mad at me|a cause|my fault/.test(s))
      return reply('queue','not about you, just need a break rn','rien à voir avec toi, je fais une pause',{declined:true});
    if(id>=0&&(invite||recent&&/^(2s|2v2|doubles|duo|ranked)[ ?!]*$/.test(s)||prior?.topic==='queue'&&(clarify||/because|earlier|my fault|a cause|dit avant|mad at me|grind/.test(s)))){
      const declined=prior?.topic==='queue'?prior.declined:!!legacy;
      if(declined&&/because|earlier|mad at me|a cause|my fault/.test(s))
        return reply('queue','nah i just need a break from ranked, we’re good','non tkt, j’ai juste besoin de couper un peu la ranked',{declined});
      if(previous?.date===today&&prior?.topic==='queue'||legacy||!invite)return declined?
        reply('queue',clarify?'i mean i’m taking tonight off ranked':'still taking a break, maybe tomorrow','je coupe la ranked ce soir, demain peut-être',{declined}):
        reply('queue',clarify?'i meant doubles, send me an invite':'yeah 2s, send inv','ouais en 2s, invite-moi',{declined});
      return {invitation:true};
    }
    return clarify?{clarify:true}:null;
  }
  function writtenAction(state,id,text,turn,reading,seed){
    const rules=engine.rlcTalk,c=contactFor(id),key=contactKey(id);
    const s=text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[’']/g,'');
    const neg=/\b(no|nah|nope|not|never|dont|cant|non|pas|jamais|refuse|stop)\b/.test(s);
    const attack=turn.attack||turn.kind==='limit';
    if(id===-1&&!attack){
      const fr=/\b(je|tu|moi|pourquoi|jouer|attends|entrainement|objectif|probleme|avec|equipe)\b/.test(s);
      const team=state.teams?.find(t=>t.id===state.userTeamId);
      const last=state.social.yDms?.[id]?.at(-1);
      const lastThread=last?.thread;
      const mate=teammate(state.players.filter(p=>p.teamId===state.userTeamId&&p.id!==state.userPlayerId&&!p.retired),s,/\b(him|he|his|lui|il)\b/.test(s)?lastThread?.mate:undefined);
      const answering=last&&!last.mine&&last.date===state.currentDate&&(lastThread?.topic==='complaint'||/Which teammate do you mean|De quel coéquipier/.test(last.text))&&mate&&s.split(/\s+/).length<=4;
      if((answering||/\b(complain|problems?|issues?|toxic|toxicite|toxique|insult\w*|report|plain\w*|probleme|grief|harcel\w*|blames?|troll\w*)\b/.test(s))&&!neg){
        if(!mate){
          const outside=teammate(state.players.filter(p=>p.teamId!==state.userTeamId&&!p.retired),s);
          if(outside)return {thread:{topic:'outside',name:outside.name,fr},line:fr?'Qu’est-ce qui se passe avec '+outside.name+' ?':'What happened with '+outside.name+'?'};
        }
        if(!mate)return {thread:{topic:'complaint',fr},line:fr?'De quel coéquipier tu parles ?':'Which teammate do you mean?'};
        const reports=state.social.yReports||={};
        const old=reports[mate.id];
        const days=old?.club===state.userTeamId?old.days.filter(d=>Date.parse(state.currentDate)-Date.parse(d)<14*86400000):[];
        if(!days.includes(state.currentDate))days.push(state.currentDate);
        reports[mate.id]={club:state.userTeamId,days};
        return {thread:{topic:'roster',mate:mate.id,fr},line:days.length>1?(fr?'Je vais en parler au manager avec vous deux.':'I’ll bring this up with the manager and both of you.'):
          (fr?'Je vais parler à '+mate.name+' avant le prochain entraînement.':'I’ll speak to '+mate.name+' before practice.')};
      }
      const msg=/why.*(drop|bench|not playing)|pourquoi.*(banc|remplac|joue pas)/.test(s)?'dropped':
        /play(ing)? time|more minutes|can i (start|play)|temps de jeu|titulaire|je peux jouer|je veux jouer/.test(s)?'playtime':
        /target|objectif|expect.*(me|from)|want from me|attend.*de moi|what should i (do|work on)/.test(s)?'target':null;
      if(msg&&(!neg||msg==='dropped')&&engine.careerChatSend){
        const thread=state.careerChat?.threads?.manager;
        const before=new Set(thread?.messages||[]),unread=thread?.unread||0;
        const reason=/train|entrain/.test(s)?'training':/better|meilleur/.test(s)?'better':'form';
        const result=engine.careerChatSend(state,'manager',msg,reason);
        const current=state.careerChat?.threads?.manager;
        const replies=(current?.messages||[]).filter(m=>!before.has(m)&&m.from!=='me');
        if(current){current.messages=current.messages.filter(m=>before.has(m));current.unread=unread;}
        return {line:replies.map(m=>m.text).join(' ')||result?.error||(fr?'On fait le point après la série.':'Let’s review after the series.')};
      }
      if(/train|entrain|drill|practice/.test(s)&&!neg&&team?.rlcMentalCoach){
        const bonus=team.rlcMentalCoach.training;
        return {line:(fr?'On travaille tes rotations en replay puis tes premiers contrôles en privé.':'Let’s review your rotations, then work on first touches in freeplay.')+
          (Number.isFinite(bonus)?' (+'+bonus+'%)':'')};
      }
    }
    if(!rules||turn.kind==='repair'||turn.kind==='joke'||turn.kind==='boundary')return;
    const pending=state.playerTalk?.pending?.[key];
    const yes=/\b(yes|yeah|yep|sure|bet|ok|okay|down|lets go|go|oui|ouais|chaud|vas y|grave|carrément|carrement|inv|thanks|merci)\b/.test(s);
    let sequence=0;
    const rand=()=>roll(seed+':contact:'+(sequence++));
    let result;
    const neutral=/^(maybe|later|dunno|not sure|peut etre|plus tard|jsp|je sais pas)\b/.test(s);
    if(pending&&!attack&&(yes||neg||neutral)&&!s.includes('?')){
      const index=rules.replies(state,c).findIndex(r=>r.mark===(neutral?'=':neg?'-':'+'));
      if(index>=0)result=rules.answer(state,c,index,rand,text);
    }
    if(!result&&!neg&&!attack){
      const topics=[
        ['duo',/\b(ranked|duo|2s|2v2|classees?)\b.*\b(together|ensemble|avec moi|with me|tonight|ce soir|now)\b|\b(wanna|lets|go|down|queue|q|viens|chaud|on fait|on lance|play)\b.*\b(ranked|duo|2s|2v2|classees?)\b/],
        ['scrim',/scrim/],['kickoff',/kick.off|kickoff/],['rotation',/rotation/],['review',/review|replay/],
        ['praise',/nice (save|shot)|well played|bien joue|gg mate/],['gg',/^gg\b/],['tips',/tips|astuce/],
        ['advice',/advice|conseil/],['practice',/practice|entrainement/],['extra',/extra|entrainement/],
        ['air',/aerial|air dribble|aerien/],['checkin',/how are you|how you doing|ca va/],
        ['mindset',/mindset|mental/],['manager',/manager|entraineur/],['rotation',/rotate/],
        ['hype',/lets win|on va gagner/],['credit',/credit to you|grace a toi/],['rival',/rival/],
        ['joke',/tell me a joke|raconte une blague/],['watch',/watched you|vu jouer/],
        ['versus',/1v1|duel/],['honest',/be honest|sois honnete/],['banter',/banter|chambrer/],
        ['club',/club|team/],['worries',/worried|inquiet/],['media',/media|interview/],['coffee',/coffee|cafe/],
        ['collab',/collab/],['callouts',/comms|callout/],['setup',/setup/],['food',/food|bouffe/],
        ['brand',/brand|sponsor/],['money',/money|argent/],['news',/news|nouvelles/],
        ['plan',/plan/],['target',/objectif|target/],['nerves',/stress|nerves/],['thanks',/thanks|merci/]
      ];
      const options=rules.TOPICS[rules.kindOf(state,c)]||[];
      const topic=topics.find(([name,re])=>re.test(name==='duo'?queueText(s):s)&&options.some(o=>o.id===name));
      if(topic)result=rules.talk(state,c,topic[0],rand,undefined,text);
    }
    if(result?.ok){
      const rows=state.playerTalk.threads[key].slice(-2);
      for(const row of rows)row.rlcY=true;
      return {line:rows.at(-1).text,effects:result.effects,declined:result.good===false};
    }
    if(result?.error&&/ranked|duo|2s|2v2/.test(s)){
      const down=roll(id+':free:'+state.currentDate)<Math.min(.97,.88+((rules.bondOf?.(state,c)??50)-50)/250);
      return {line:/chaud|viens|lance|jouer/.test(s)?(down?'chaud, invite':'plus tard ?'):(down?'yeah send inv':'taking a break rn, later?'),declined:!down};
    }
  }
  // The simulator owns actions. Generated text is never executed, even on retry.
  function agreement(state,peer,text,history,profile,invitation,fr){
    const social=state.social, today=state.currentDate, club=state.userTeamId;
    const team=state.teams?.find(t=>t.id===club), coach=peer.id===-1;
    const t=text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[’']/g,'').replace(/[?!.,]+$/g,'').trim();
    const previous=history.at(-1), pending=previous?.thread?.proposal;
    const accept=/^(?:yes|yep|yeah|sure|ok|okay|bet|im down|lets go|go|oui|ouais|chaud|vas y|daccord|je confirme|confirm|confirmed)(?: (?:please|stp|do it|confirm|confirme|go|lets go))?$/.test(t);
    const reject=/^(?:no|nah|nope|cancel|non|annule|laisse tomber|forget it|never mind|nevermind)$/.test(t);
    const outcome=(cue,label='',proposal)=>({thread:{topic:'agreement',fr,proposal,cue},line:label||cue,effects:label?[label]:[]});
    const blocked=(why)=>outcome('No action taken. Explain why: '+why,fr?'Non appliqué':'Not applied');
    const locked=state.pendingMatch!=null||state.liveGame||state.rlcRanked?.active?.fixture?.played===false;
    if(previous?.pressRequest&&accept&&!text.includes('?')&&!previous.mine&&previous.date===today&&previous.pressClub===club&&!locked){
      const kind=previous.pressRequest;
      if(kind==='trial'&&coach)return agreement(state,peer,'can we schedule training tomorrow?',[],profile,false,fr);
      if(!coach){
        const rival=social.yRivals?.[peer.id];
        if(rival?.active&&kind==='reconcile'){rival.apology=today;rival.wait=2}
        if(kind==='mentor')peer.morale=Math.min(100,(peer.morale??50)+3);
        const link=(social.yRelationships??={})[peer.id]??={used:0,kinds:[]};
        link.trust=Math.min(100,(link.trust??50)+3);
        if(['recruit','transfer'].includes(kind)&&team&&!team.rlcScoutingJob&&peer.teamId!==club&&engine.addDays&&(state.trust??50)>=35){
          team.rlcScoutingJob={playerId:peer.id,level:60,endDate:engine.addDays(today,10)};
          return outcome('Scouting started, no signing.',fr?'Observation lancée':'Scouting started');
        }
        return outcome('Interested in '+kind+'. No match or signing scheduled.',fr?'Confiance +3':'Trust +3');
      }
    }
    if(pending&&!previous.mine&&(accept||reject)){
      if(reject)return outcome('They declined. Acknowledge and drop the proposal.',fr?'Annulé':'Cancelled');
      if(text.includes('?')||pending.date!==today||pending.club!==club||pending.actor!==memoryKey(peer)||locked)
        return blocked('proposal expired or match running');
      if(!coach||!team)return blocked('coach unavailable');
      if(pending.kind==='deal'||pending.kind==='leave'){
        const deal=pending.kind==='deal';
        const record=social.careerPress?.memory?.['club:'+club];
        if(deal&&record?.score<45&&Date.parse(today)-Date.parse(record.events.at(-1)?.date)<7*86400000&&pending.wage>state.players.find(p=>p.id===state.userPlayerId)?.wage)
          return blocked('management will not discuss a raise this week after the public dispute');
        const result=deal?engine.proposeContract?.(state,{wage:pending.wage,seasons:pending.seasons,clauses:engine.careerContract?.(state)?.clauses||{}}):
          engine.setTransferRequest?.(state,true);
        if(!result?.ok)return blocked(String(result?.error||'management unavailable').slice(0,100));
        const label=deal?(fr?'Offre transmise':'Offer submitted')+' · $'+pending.wage+' × '+pending.seasons:(fr?'Départ demandé':'Transfer requested');
        conductMail(state,team.manager?.name||team.name,label,result.message||label);
        return outcome('Management received the request: '+label+'. No guarantee of acceptance.',label);
      }
      if(pending.kind==='scout'){
        const target=state.players.find(p=>p.id===pending.pid&&!p.retired&&p.teamId!==club&&p.id!==state.userPlayerId);
        if(!target||team.rlcScoutingJob||!engine.addDays)return blocked('target unavailable or scouts already busy');
        if((state.trust??50)<35)return blocked('insufficient coach trust to recommend a signing');
        team.rlcScoutingJob={playerId:target.id,level:Math.max(40,Math.min(85,Math.round((state.trust??50)*.5+35))),endDate:engine.addDays(today,10)};
        const label=(fr?'Observation':'Scouting')+' · '+target.name+' · '+team.rlcScoutingJob.endDate;
        return outcome('Club scouting started: '+label+'. This is not a signing.',label);
      }
      if(pending.kind==='style'){
        const plan=engine.yTeamStyles?.().find(p=>p.id===pending.plan&&p.name===pending.name);
        if(!plan||(state.trust??50)<35)return blocked('strategy unavailable or coach trust too low');
        social.yTactic={club,date:today,plan:plan.id};
        return outcome('Use '+plan.name+' for club games today only. No ranked change.',plan.name+' · '+today);
      }
    }
    if(/\b(?:never|not|dont|cant|wouldnt|no|pas|jamais|sans|stop|if|unless|maybe|peut etre|si|later|plus tard)\b/.test(t))return;
    if(!coach){
      const agreed=accept&&!text.includes('?')&&!previous?.initiative&&previous?.initiated&&!previous.mine&&previous.date===today&&/\b(2s|2v2|ranked|duo)\b/i.test(previous.text);
      if(!invitation&&!agreed)return;
      if(!agreed&&(/\b(why|when|yesterday|tomorrow|demain|hier|pourquoi|quand|did|usually|normally|how|comment|souvent)\b/.test(t)||/\b(do you|do u|tu) (play|joues)\b/.test(t)))return outcome('Discuss their question only. No party invitation was sent.');
      const friends=state.rlcInventory?.social;
      const friend=friends?.friends?.find(f=>(f.rankedId??f.id)===peer.id);
      if(!friends)return;
      if(!friend||peer.retired)return blocked('add each other as career friends before joining a ranked party');
      if(locked)return blocked('finish the current match first');
      const party=friends.party??=[];
      const max=/\b(3s|3v3)\b/.test(t)?2:1;
      if(party.length>max||party.length===max&&!party.includes(peer.id))return blocked('party full for this playlist');
      if(!party.includes(peer.id)){
        const relationship=social.yRelationships?.[peer.id];
        const teamwork=social.yRelationships?.[peer.id]?.trust??50;
        const collective=state.rlcDynamics?.rep?.team??50;
        if(!agreed&&collective<35&&teamwork<60&&roll(today+':teamwork:'+peer.id)<(35-collective)/70||
          social.yRivals?.[peer.id]?.active||relationship?.yComplaint||relationship?.trust<15||!agreed&&relationship?.trust<30&&roll(today+':party:'+peer.id)<(100-profile.loyalty)/200)
          return outcome('Decline this invitation. You have not joined.',fr?'Invitation refusée':'Invite declined');
        party.push(peer.id);
        friends.partyRequests=(friends.partyRequests||[]).filter(x=>x!==peer.id);
        engine.setDayNote.rlcRankedSocial?.socialNotice?.(friends,'party-joined',peer.name);
      }
      return outcome('Already joined their ranked party now. No need for another invite. No game played yet.',(fr?'Groupe rejoint':'Joined party')+' · '+peer.name);
    }
    if(!team||locked)return;
    const propose=(details,terms)=>outcome('Ask for explicit confirmation of '+terms+'. Nothing changed yet.'+(details.kind==='deal'?' Management decides contracts.':''),
      (fr?'Confirmer par « oui » · ':'Reply yes to confirm · ')+terms,{...details,club,actor:memoryKey(peer),date:today});
    const dealTerms=(wage,seasons)=>propose({kind:'deal',wage,seasons},'$'+wage+(fr?'/sem · saisons ':'/wk · seasons ')+seasons);
    const request=/\b(puis je|est ce que|jaimerais|tu peux|on fait|on va|peut on|can we|could we|can i|could i|can you|could you|can u|lets|please|would you|i want|schedule|book|peux|pourrait|on peut|on se|veux|demande|organise|planifie|faisons|on bosse|on travaille|on sentraine)\b/.test(t);
    if((request||/^(practice|training|entrainement|session|train)\b/.test(t)&&text.includes('?'))&&!/\b(why|when|already|pourquoi|deja|quand)\b/.test(t)&&/\b(tomorrow|demain)\b/.test(t)&&/\b(practice|train|training|work on|drills?|session|entrainement|sentrainer|entrainer|bosser|travailler|seance)\b/.test(t)){
      const date=new Date(Date.parse(today)+86400000).toISOString().slice(0,10);
      const focus=[[/kick.?off|engagement/,'Kickoffs'],[/shoot|shots|tirs?/,'Shooting'],[/saves?|defen|arrets?/,'Saves'],[/dribbl/,'Dribbling'],[/aerial|aerien|rings/,'Aerials'],[/rotat/,'Rotations']].find(([re])=>re.test(t))?.[1]||'Freeplay';
      const plans=social.yPractice??=[];
      if(plans.some(p=>p.date===date&&p.club===club))return blocked('one practice already scheduled tomorrow');
      if(state.fixtures?.some(f=>f.date===date&&!f.played&&[f.homeId??f.home,f.awayId??f.away].includes(club)))return blocked('match day tomorrow');
      const label=peer.name+' · '+focus;
      const entry=[(engine.dayNotes?.(state)||state.notes)?.[date],label].filter(Boolean).join(' / ');
      if(entry.length>(engine.NOTE_MAX||240)||!note.call(engine,state,date,entry)?.ok)return blocked('calendar note unavailable');
      plans.push({date,club,coach:memoryKey(peer),focus});
      social.yPractice=plans.slice(-12);
      return outcome('Scheduled '+focus+' with you tomorrow. They need to complete training that day.',label+' · '+date);
    }
    // A counteroffer replaces the pending terms. Submission still requires a separate yes.
    if(pending?.kind==='deal'&&!previous.mine&&/^(?:instead |rather |plutot |finalement |make it |et si |je propose )?(?:\$?\d{2,8}(?: ?\$)?(?: (?:for |pour )?[1-4] (?:seasons?|years?|ans?|saisons?))?|[1-4] (?:seasons?|years?|ans?|saisons?))$/.test(t)){
      if(pending.date!==today||pending.club!==club||pending.actor!==memoryKey(peer))
        return blocked('proposal expired');
      const wage=Number(t.match(/\d{2,8}/)?.[0]||pending.wage);
      const seasons=Number(t.match(/\b([1-4]) (?:years?|seasons?|ans?|saisons?)/)?.[1]||pending.seasons);
      if(wage<10)return blocked('invalid salary');
      return dealTerms(wage,seasons);
    }
    const continuation=previous?.date===today&&!previous.mine&&previous?.thread?.missing;
    if((continuation==='terms'&&/\d/.test(t))||request&&/\b(contract|salary|wage|raise|contrat|salaire|augmentation)\b/.test(t)){
      const wage=Number(t.match(/(?:^|\$|salary |wage |salaire |for |de |to |a )(\d{2,8})\b/)?.[1]);
      const seasons=Number(t.match(/\b([1-4]) (?:years?|seasons?|ans?|saisons?)/)?.[1]);
      if(!wage||!seasons||/\d[.,]\d/.test(t)){
        const more=outcome('Ask for both weekly salary in dollars and duration (1 to 4 seasons). Manager decides.');
        more.thread.missing='terms';return more;
      }
      return dealTerms(wage,seasons);
    }
    if(request&&/\b(leave the (team|club)|transfer request|request a transfer|partir du club|demande de transfert|quitter lequipe)\b/.test(t))
      return propose({kind:'leave'},fr?'Demande de départ':'Transfer request');
    if(continuation==='target'||/\b(scout|recruit|sign|observer|recruter|superviser|signer)\b/.test(t)&&!/\b(why|who|how|qui|pourquoi|comment)\b/.test(t)){
      const target=teammate(state.players.filter(p=>p.teamId!==club&&!p.retired&&p.id!==state.userPlayerId),t);
      if(!target){
        if(continuation)return;
        const more=outcome('Ask for a specific player outside our team to scout.');
        more.thread.missing='target';return more;
      }
      return propose({kind:'scout',pid:target.id},(fr?'Observer ':'Scout ')+target.name);
    }
    if(/\b(play|try|switch|use|adopt|jouer|essayer|passer|tester|utiliser|joue)\b/.test(t)){
      const plans=engine.yTeamStyles?.()||[];
      const plan=plans.find(p=>t.includes(p.name.toLowerCase()))||plans.find(p=>p.id===(/pressing haut|high press/.test(t)?'play1':/defensif|play defensively/.test(t)?'play3':/boost et bump/.test(t)?'play2':''));
      if(plan)return propose({kind:'style',plan:plan.id,name:plan.name},plan.name+' · '+today);
    }
  }

  function publicJob(state){
    const s=state.social,me=state.userPlayerId,date=state.currentDate;
    if(state.pendingMatch!=null||state.liveGame||!Number.isSafeInteger(state.nextId))return;
    const available=p=>p&&p.id>=0&&p.id!==me&&!p.retired&&!s.yBlocked?.[p.id];
    const find=id=>state.players.find(p=>p.id===id);
    const today=s.posts.filter(p=>p.date===date&&(p.kind==='player'||p.mine)&&p.id!=null&&!p.yGenerated);
    const drama=today.find(p=>p.yPublicConflict&&available(find(p.authorId)));
    const peace=Object.entries(s.yRivals||{}).find(([id,r])=>r.peace===date&&r.publicId&&!r.closed&&available(find(+id))&&s.posts.some(p=>p.id===r.publicId));
    const own=today.find(p=>(p.mine||p.authorId===me)&&!p.replyTo&&typeof p.text==='string'&&p.text&&!s.posts.some(r=>r.replyTo===p.id));
    const peer=drama?find(drama.authorId):peace?find(+peace[0]):null;
    let author=peer,topic=drama?'conflict':peace?'peace':'',parent=peace&&!drama?peace[1].publicId:null;
    const reaction=s.posts.find(p=>p.rlcInterview!=null&&!p.yGenerated&&p.date===date&&p.rlcSubject)||s.posts.find(p=>p.rlcMedia&&!p.replyTo&&!p.yGenerated&&p.date===date&&p.rlcSubject);
    if(!author&&reaction)return {key:'press-'+reaction.id,topic:'reaction',author:{id:me},reaction,
      subject:reaction.rlcSubject,character:{name:reaction.name,register:'professional',trait:reaction.rlcRole||'curious esports commentator'}};
    if(!author&&s.yPublicDay!==date&&state.userTeamId>=0){
      const team=state.players.filter(p=>available(p)&&p.teamId===state.userTeamId&&p.teamId>=0&&!s.yRivals?.[p.id]?.active);
      if(own&&team.length){
        author=team[Math.floor(roll('comment:'+own.id)*team.length)];
        topic='comment';parent=own.id;
      }else if(team.length&&roll('wall:'+me+date)<.35){
        author=team[Math.floor(roll('player:'+date)*team.length)];
        topic='post';
      }
    }
    if(!author)return;
    const subject=topic==='comment'?own.text.slice(0,200):topic==='conflict'?'A player keeps insulting you. You have had enough and are speaking up on your own timeline.':
      topic==='peace'?'You two made up after the argument. Your fans still think you are fighting.':
      'You are curious which Rocket League mechanic your followers enjoy practicing the most.';
    const profile=character(author);
    return {key:[date,topic,author.id,drama?.id??parent??0].join('-'),author,topic,parent,drama,subject,
      character:{name:author.name,trait:profile.trait,register:profile.register,rhythm:profile.rhythm,voice:profile.voice}};
  }
  function react(state, request, ...args) {
    const action = request?.ySocial;
    const social = state.social;
    const id = request.id;
    if (!Number.isSafeInteger(id) || id < -1 || !Array.isArray(social?.posts))return error('Action indisponible.');
    const archive = Array.isArray(social.archive) ? social.archive : [];
    const addToWall = post => {
      social.posts.unshift(post);
      const cap = engine.TIMELINE_MAX || 220;
      if (social.posts.length > cap) {
        social.archive = archive;
        archive.unshift(...social.posts.splice(cap));
      }
    };
    const user = state.players?.find(player => player.id === state.userPlayerId);
    const handleFor = player => typeof engine.handleFor === 'function' ? engine.handleFor(player.name) : player.name;
    if(action==='wall-read'||action==='wall-finish'){
      const job=publicJob(state);
      if(action==='wall-read')return success({job:job&&{key:job.key,id:job.author.id,topic:job.topic,subject:job.subject,character:job.character}});
      const body=String(request.text||'').trim();
      if(!job||id!==job.author.id||request.replyKey!==job.key||body.length<3||body.length>155||
        /[<>@\x00-\x1f]|https?:|kill yourself|\bkys\b|tue.toi/i.test(body)||social.posts.some(p=>p.text===body))return {ok:false};
      const {author,topic,parent,drama}=job;
      if(job.reaction){
        job.reaction.text=(job.reaction.rlcInterview!=null?job.reaction.rlcSubject:job.reaction.rlcSubject.slice(0,240))+' · '+body;
        job.reaction.yGenerated=true;
        return {ok:true};
      }
      if(drama){
        const me=state.players.find(p=>p.id===state.userPlayerId);
        drama.text='@'+handleFor(me)+' '+body;drama.yGenerated=true;
      }else{
        const root=parent!=null&&social.posts.find(p=>p.id===parent);
        if(parent!=null&&!root)return {ok:false};
        if(root)root.replies=(root.replies||0)+1;
        addToWall({id:state.nextId++,date:state.currentDate,kind:'player',authorId:id,name:author.name,handle:handleFor(author),
          text:body,yGenerated:true,likes:0,replies:0,reposts:0,views:0,...(root?{replyTo:parent,targetId:root.authorId}:{})});
        if(topic==='peace')social.yRivals[id].closed=true;
        if(topic==='comment')social.mentions=(social.mentions||0)+1;
      }
      social.yPublicDay=state.currentDate;
      return {ok:true};
    }
    if(action==='dm-block'){
      if(id<0||id===state.userPlayerId||!state.players.some(p=>p.id===id)||!['block','unblock'].includes(request.text))return {ok:false};
      const blocks=social.yBlocked||={};
      const log=historyFor(state,id,true);
      if(request.text==='block'){
        blocks[id]=state.currentDate;
        social.yDms||={};
        social.yDms[id]=log.filter(m=>!m.awaitingAI);
        for(const m of social.yDms[id]){delete m.yUnread;delete m.initiative}
      }else delete blocks[id];
      engine.rlcTalk?.markRead(state,contactFor(id));
      return {ok:true};
    }
    if(action==='roster-review'){
      const team=state.teams?.find(t=>t.id===state.userTeamId);
      const mate=state.players?.find(p=>p.id===id&&p.id!==state.userPlayerId&&p.teamId===state.userTeamId&&!p.retired);
      if(!mate||!team||!Number.isSafeInteger(state.nextId)||mate.transferListed)return {ok:false};
      const review=social.yReviews||={};
      if(review[id]===state.currentDate)return {ok:false};
      review[id]=state.currentDate;
      const report=social.yReports?.[id];
      const backed=report?.club===team.id&&report.days.filter(d=>Date.parse(state.currentDate)-Date.parse(d)<14*86400000).length>=2;
      const agree=backed&&state.trust>=55&&team.playerIds?.length>3;
      if(agree){mate.transferListed=true;delete mate.noOffersUntil;}
      const fr=request.lang==='fr';
      const reason=!backed?(fr?'Il faut d’abord signaler les incidents au coach sur deux jours distincts.':'Speak to the coach first. I need reports on two separate days within two weeks.'):
        state.trust<55?(fr?'Je ne suis pas convaincu. Confiance requise : 55.':'I need more confidence in you first (55 trust).'):
        !agree?(fr?'On a besoin d’un remplaçant avant de le laisser partir.':'We need cover before letting anyone leave.'):
        (fr?'Après discussion avec le coach, on écoute les offres.':'I spoke to the coach. We’ll listen to offers.');
      const thread=state.careerChat?.threads?.manager;
      if(thread){
        thread.messages.push({from:'me',date:state.currentDate,text:(fr?'On peut envisager un transfert pour ':'Can we consider a transfer for ')+mate.name+'?'},
          {from:'manager',name:team.manager?.name,date:state.currentDate,text:reason});
        thread.messages=thread.messages.slice(-60);
      }else conductMail(state,team.manager?.name||'Manager',mate.name,reason);
      return {ok:true};
    }

    if (action === 'dm-list') {
      const ids=new Set([...Object.keys(social.yBlocked||{}),...Object.keys(social.yDms||{})].map(Number));
      for(const k of Object.keys(state.playerTalk?.threads||{}))if(/^p\d+$/.test(k))ids.add(Number(k.slice(1)));
      if(staff(state,-1))ids.add(-1);
      const contacts = [...ids].map(key => {
        const history=historyFor(state,key);
        const player = key<0?staff(state,key):state.players?.find(entry => entry.id === key&&entry.id!==state.userPlayerId);
        const unread=history.filter(m=>m.yUnread&&!m.mine&&!m.awaitingAI).length+(state.playerTalk?.unread?.[contactKey(key)]||0);
        return player ? { blocked:!!social.yBlocked?.[key],unread:social.yBlocked?.[key]?0:unread,id: player.id, name: player.name, handle: handleFor(player), replyKey:history.at(-1)?.replyKey, preview: history.at(-1)?.text, date: [...history].reverse().find(message => message.date)?.date } : null;
      }).filter(Boolean);
      contacts.sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
      return success({ yContacts: contacts });
    }
    if (action==='dm-seen'||action === 'dm-read' || action === 'dm-send' || action === 'dm-react' || action === 'dm-finish') {
      const peer = id<0?staff(state,id):state.players?.find(player => player.id === id && player.id !== state.userPlayerId);
      if (!peer) return error('Ce joueur est introuvable.');
      if(social.yBlocked?.[id]&&action!=='dm-read'&&action!=='dm-seen')return {ok:false};
      const saved = historyFor(state,id,action==='dm-send'||action==='dm-seen'||action==='dm-react');
      if(action==='dm-seen'){
        for(const m of saved)delete m.yUnread;
        engine.rlcTalk?.markRead(state,contactFor(id));

        return {ok:true};
      }
      const peerInfo = () => ({ yBlocked:!!social.yBlocked?.[id],yRival:!!social.yRivals?.[id]?.active,yCharacter:character(peer,state), yPeer: peer.name, yHandle: handleFor(peer), yRelationship: id<0?{trust:state.trust??50,bond:engine.rlcTalk?.bondOf(state,contactFor(id))??50}:relationships?.current(state, peer) });
      if (action === 'dm-read') return success({ ...peerInfo(), yMessages: saved,
        ...(saved.at(-1)?.awaitingAI?{yMemory:recall(state,peer,saved),yFacts:careerFacts(state,peer,saved)}:{}),
        yStyle:saved.at(-1)?.replyKey?writingStyle(social,saved.at(-1).dmLang):undefined });
      if(action==='dm-react'){
        const {index,uid,date,body,emoji}=request.reaction||{};
        const message=Number.isSafeInteger(uid)?saved.find(m=>m.uid===uid):Number.isSafeInteger(index)&&saved[index]?.uid==null?saved[index]:null;
        if(!message||message.mine||message.date!==date||message.text!==body||
          !['','❤️','😂','😭','🔥','🤝','👍','💀'].includes(emoji))return {ok:false};
        if(emoji)message.reaction=emoji;
        else delete message.reaction;
        return {ok:true};
      }
      const text = typeof request.text === 'string' ? request.text.trim().slice(0, 400) : '';
      if (!text) return error('Écris un message avant de l’envoyer.');
      const chosen=['fr','en'].includes(request.language)?request.language:null;
      if(chosen&&action==='dm-send')social.yLanguage=chosen;
      const generate=action==='dm-send'&&request.generative===true&&typeof request.replyKey==='string'&&/^[a-z0-9-]{8,64}$/i.test(request.replyKey);
      if(generate&&saved.some(m=>m.sendKey===request.replyKey&&m.text===text&&m.date===state.currentDate))return success({});
      if(action==='dm-send'&&id===-1){
        const fr=(chosen||dmLanguage(text,saved,request.lang))==='fr';
        const decision=squadDecision(state,peer,text,fr);
        if(decision){
          social.yDmSeq=(social.yDmSeq||0)+2;
          (social.yDms??={})[id]=[...saved,
            {uid:social.yDmSeq-1,date:state.currentDate,mine:true,text,...(generate?{sendKey:request.replyKey}:{})},
            {uid:social.yDmSeq,date:state.currentDate,mine:false,text:decision,dmLang:fr?'fr':'en',squadDecision:true}].slice(-80);
          return success({...peerInfo(),yMessages:social.yDms[id]});
        }
      }
      const flow=action==='dm-send'&&!/\b(kys|kill yourself|fuck (u|you)|fdp|tue toi|trash|connard|u suck)\b/i.test(text)?dialogue(state,id,text,saved,id+':'+state.currentDate+':'+saved.length):null;
      let reading = relationships?.interpret(text, request.intent);
      if(flow?.clarify||flow?.thread||flow?.invitation)reading={topic:'conversation',effect:null};
      if(action==='dm-finish'){
        const reply=saved.find(m=>!m.mine && m.replyKey && m.replyKey===request.replyKey);
        if(!reply||reply.initiated||reply.initiative||text.length>155 || /[\x00-\x1f<>]/.test(text))return {ok:false};
        delete reply.filteredFallback;
        if(reply.awaitingAI)remember(state,peer,saved[saved.indexOf(reply)-1],text);
        if(!reply.initiative&&!request.visible)reply.yUnread=true;
        if(request.visible)delete reply.yUnread;
        reply.text=text;
        delete reply.initiative;
        delete reply.awaitingAI;
        delete reply.replyKey;
        return success({});
      }
      social.yDms ||= {};
      const personality=character(peer,state).traits;
      const joking=/(?:\/s|\/j|jk|just kidding|je rigole|je deconne|second degre)[.! ]*$/i.test(text.normalize('NFD').replace(/\p{M}/gu,''))&&!/kys|kill yourself|tue.toi|threat/i.test(text);
      if(joking)reading={topic:'joke',effect:null};
      const turn=joking?{level:0,kind:'joke'}:flow?.clarify||flow?.thread||flow?.invitation?{level:0}:exchange(text,saved,state.currentDate,relationships?.current(state,peer)?.trust??50,reading);
      // Count distinct career days. A change of topic or a midnight rollover cannot undo a pattern.
      const priorDays=new Set(saved.filter(m=>m.mine&&m.directAttack&&m.date!==state.currentDate&&
        Date.parse(state.currentDate)-Date.parse(m.date)<21*86400000).map(m=>m.date));
      const issue=social.yRelationships?.[id]?.yComplaint;
      const recent=social.yRelationships?.[id]?.attackDays||social.yRelationships?.[id]?.tensions||[];
      for(const date of recent){
        const age=(Date.parse(state.currentDate)-Date.parse(date))/86400000;
        if(age>0&&age<14+Math.round(personality.grudge/6))priorDays.add(date);
      }
      const repeat=!!(turn.attack&&(priorDays.size>0||issue&&issue.club===state.userTeamId));
      if(repeat){
        turn.kind='angry';
        turn.level=4;
        turn.subject='direct';
      }
      const paused=saved.slice().reverse().find(m=>m.stance==='limit'||m.stance==='repair');
      if(paused?.stance==='limit'&&paused.date===state.currentDate&&turn.kind!=='repair'){
        social.yDmSeq=(social.yDmSeq||0)+1;
        social.yDms[id]=[...saved,{uid:social.yDmSeq,mine:true,text,date:state.currentDate,seen:true,tension:4}].slice(-80);
        return success({...peerInfo(),yMessages:social.yDms[id]});
      }
      if(turn.attack||turn.kind==='limit')reading={topic:'conflict',effect:'conflict'};
      else if(turn.kind==='repair')reading={topic:'apology',effect:'apology'};
      const change = relationships?.apply(state, peer, text, request.intent, reading);
      if((turn.attack||turn.kind==='limit')&&social.yRelationships?.[id])
        social.yRelationships[id].attackDays=[...priorDays,state.currentDate].slice(-21);
      if(turn.attack||turn.kind==='limit')evolve(state,peer,'hurt',{patience:-5,loyalty:-3,grudge:4,toxicity:2});
      else if(turn.kind==='repair'||reading?.effect==='apology')evolve(state,peer,'repair',{patience:2,empathy:2,grudge:-2,maturity:1});
      else if(joking)evolve(state,peer,'banter',{humour:1});
      else if(change?.effect&&reading?.effect!=='conflict')evolve(state,peer,'positive',{loyalty:1,sociability:1});
      const effect = change?.effect;
      social.yDmSeq=(social.yDmSeq||0)+1;
      const messages = [...saved, { uid:social.yDmSeq,mine: true, ...(generate?{sendKey:request.replyKey}:{}), directAttack:!!(turn.attack||turn.kind==='limit'), tension:turn.level,text, date: state.currentDate, ...(effect ? { effect } : change?.reason && change.reason!=='repeated' ? { relationReason: change.reason } : {}) }];
      const teammate = peer.teamId >= 0 && peer.teamId === state.userTeamId;
      const seed = id + ':' + state.currentDate + ':' + text + ':' + saved.length;
      const last=saved.at(-1);
      const normalized=text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'');
      const frTurn=turn.lang==='fr'||/\b(oui|ouais|nous|tu|ton|tes|moi|je|meca|grave)\b/.test(normalized);
      const provoked=saved.slice(-12).some(m=>!m.mine&&!m.stance&&/monitor off|rough day|trash|washed|bot\b|toxic|nul\b|taunt|clown|carried|ass\b|suck\b|free win|easy win/i.test(m.text));
      const reconciled=last&&!last.mine&&(last.stance==='repair'||/we (good|cool)|all good|on est bon|sans rancune/i.test(last.text));
      const response=provoked&&/toxic|ragebait|first message|you started|you.*problem|ur problem|premier message|ton probleme|provoqu/.test(normalized)&&!turn.attack?
        (frTurn?'ouais j’ai abusé avec mon premier msg, désolé':'yeah i started it, that was out of pocket mb'):
        reconciled&&/^(yeah|yea|yep|we cool|we good|oui|ouais|trkl|tkt)/.test(normalized)?(frTurn?'ça marche 🤝':'glad we sorted it 🤝'):
        last&&!last.mine&&/mechanic|freeplay|mecanique/i.test(last.text)&&/reset|double tap|musty|ceiling|flip/.test(normalized)?
        (frTurn?'grave, tu le tentes en match aussi ?':'fr, do u go for those in game too?'):null;
      const outcome=dmOutcome(text,seed,saved);
      const cue=generate&&!outcome.quiet&&!turn.attack&&!turn.kind&&!flow?.invitation&&!flow?.thread?.mate?conversationCue(state,peer,text,saved):null;
      const commitment=generate&&!turn.attack&&!turn.kind?agreement(state,peer,text,saved,personality,flow?.invitation,(chosen||dmLanguage(text,saved,request.lang))==='fr'):null;
      if(commitment&&id>=0&&flow?.invitation){
        commitment.thread.topic='queue';
        commitment.thread.action=true;
        commitment.thread.declined=!commitment.thread.cue.startsWith('Already joined');
      }
      if(commitment?.effects.length)messages.at(-1).contactEffects=commitment.effects;
      const contact=commitment||(cue?{thread:cue}:flow?.line?flow:outcome.quiet&&!turn.kind&&!flow?.invitation&&(!engine.rlcTalk?.asks?.(state.playerTalk?.pending?.[contactKey(id)])||outcome.emoji==='❤️')?null:response?{line:response,contextual:true}:writtenAction(state,id,text,turn,reading,seed));
      if(id>=0&&engine.rlcTalk&&!state.social.yRelationships?.[id]){
        (state.social.yRelationships||={})[id]={trust:engine.rlcTalk.synergyOf(state,id),day:null,kinds:[],used:0};
      }

      if(effect&&!contact?.effects)engine.rlcTalk?.moveBond(state,contactFor(id),effect.kind==='conflict'?-8:4);
      const relationship = relationships?.current(state, peer);
      const trust = relationship?.trust ?? 50;
      if(['en','fr'].includes(request.lang))social.yDmLang=request.lang;
      if(!commitment&&flow?.invitation&&contact)contact.thread={topic:'queue',declined:contact.declined,fr:frTurn};
      const comeback=retort(turn,saved,seed,request.toxicity||'high');
      const disengaged=repeat&&!(generate&&request.toxicity==='high'&&priorDays.size<3)&&(priorDays.size>=3||roll(seed+':ignore')<.25+(50-personality.patience)/300);
      const engaged=!disengaged&&(id<0||teammate||turn.kind==='limit'||generate&&turn.attack&&request.toxicity==='high'||roll(seed)<replyChance(state,peer,(trust-50)/140));
      if(engaged&&!contact&&!comeback&&outcome.emoji)messages.at(-1).reaction=outcome.emoji;
      if(generate&&!['boundary','limit'].includes(turn.kind)&&(contact?.line||cue||engaged&&(comeback||!outcome.quiet))){
        // The engine resolves actions only. The model owns all conversational wording.
        const lang=chosen||dmLanguage(text,saved,request.lang);
        const info=!contact?.thread&&careerDm(state,peer,saved,normalized.replace(/[’']/g,'').replace(/[^\p{L}\d]+/gu,' ').trim(),lang);
        messages.at(-1).dmLang=lang;
        messages.push({uid:++social.yDmSeq,mine:false,date:state.currentDate,text:info?.context?.line||info?.line||contact?.line||'',
          thread:contact?.thread,topic:info?.topic,context:info?.context,contactEffects:commitment?undefined:contact?.effects,
          stance:turn.kind,repeat:!!repeat,dmLang:lang,dmIntent:joking?'joke':turn.kind==='repair'?'settled':turn.attack||['angry','pushback'].includes(turn.kind)?'clapback':'conversation'});
      }else if(contact?.line){
        messages.push({uid:++social.yDmSeq,mine:false,date:state.currentDate,text:contact.line,thread:contact.thread,...(contact.thread?.topic==='hello'?{casual:true,dmLang:contact.thread.fr?'fr':'en'}:{}),contactEffects:contact.effects,
          ...(!contact.thread&&(contact.effects||contact.contextual)&&request.replyKey?{replyKey:request.replyKey,dmLang:request.lang,casual:true,dmIntent:'contact'}:{})});
      }else if(engaged&&comeback){
        messages.at(-1).dmLang=comeback.lang;
        const improvise=generate&&!['limit','boundary'].includes(turn.kind)||typeof request.replyKey==='string'&&/^[a-z0-9-]{8,64}$/i.test(request.replyKey)&&
          !['limit','boundary','repair','joke','check'].includes(turn.kind);
        for(const line of (improvise?[comeback.lines.join(' ')]:comeback.lines))messages.push({uid:++social.yDmSeq,mine:false,date:state.currentDate,
          ...(improvise?{replyKey:request.replyKey,repeat:!!repeat}:{}),text:line,stance:turn.kind,dmIntent:['repair','joke','boundary'].includes(turn.kind)?'settled':'clapback',dmLang:comeback.lang});
      }else if(engaged&&!outcome.quiet){
        const reply={uid:++social.yDmSeq,mine:false,date:state.currentDate,
          text:privateReply(peer,text,request.lang||'en',reading?.topic,relationship,saved,seed,change?.reason)};
        if(saved.at(-1)?.initiated&&/^(yes|sure|yeah|yep|im down|ok|go|ouais|oui|vas y|chaud|nah|no|non|pas maintenant)[!. ]*$/i.test(text)){
          const no=/^(nah|no|non|pas maintenant)/i.test(text);
          reply.text=saved.at(-1).dmLang==='fr'?(no?'tkt une autre fois':'vas-y inv quand tu veux'):(no?'all good maybe later':'bet send inv when ready');
          reply.dmLang=saved.at(-1).dmLang;
        }else if(typeof request.replyKey==='string' && /^[a-z0-9-]{8,64}$/i.test(request.replyKey)){
          const casual=casualDm(text,request.lang,saved,seed,trust,state,peer);
          messages.at(-1).dmLang=casual.language;
          if(casual.line)reply.text=casual.topic?casual.line:adaptLine(casual.line,writingStyle(social,casual.language),casual.language);
          else if(['en','fr'].includes(casual.language)){
            const fr=casual.language==='fr';
            const options=fr?[
              ['question','tu penses à quoi exactement ?','t’as une idée en tête ?'],
              ['opinion','toi t’en penses quoi ?','ça dépend tu le vois comment ?'],
              ['story','ah ouais ? raconte','attends il s’est passé quoi ?'],
              ['clarify','tu veux dire quoi par là ?','attends tu parles de quoi là ?']
            ]:[
              ['question','what did u have in mind?','what are u thinking?'],
              ['opinion','what’s ur take on it?','depends how do u see it?'],
              ['story','wait what happened?','hold up how’d that go?'],
              ['clarify','wdym by that?','wait what do u mean?']
            ];
            const kind=/\b(think|opinion|take on|feel about|penses|avis)\b/i.test(text)?1:
              /\b(happened|today|yesterday|hier|guess what|devine|finally|enfin|just got)\b/i.test(text)?2:
              /\b(wanna|could|should|can we|on peut|on pourrait|tu veux)\b/i.test(text)?0:3;
            const choices=options[kind].slice(1).filter(v=>v!==saved.at(-1)?.text);
            reply.text=choices[Math.floor(roll(seed)*choices.length)];
          }
          else if(casual.language!==request.lang)
            reply.text=privateReply(peer,text,casual.language,reading?.topic,relationship,saved,seed,change?.reason);
          if(casual.dmIntent)reply.dmIntent=casual.dmIntent;
          if(casual.topic)reply.topic=casual.topic;
          if(casual.context)reply.context=casual.context;
          if(!casual.direct)reply.replyKey=request.replyKey;
          reply.dmLang=casual.language;
          reply.casual=!!casual.line;
        }
        messages.push(reply);
        // Keep generated replies last while they are pending. Split only complete turns.
        if(!generate&&!reply.replyKey&&!reply.topic&&reply.dmIntent!=='clapback'){
          const fr=reply.dmLang==='fr';
          const split=reply.text.match(/^(.+?) (why|what made u ask|wbu|hbu|pq|et toi|tu veux warm up|u ready too)\s*\??$/i);
          const askBack=!split&&!reply.text.includes('?')&&!saved.slice(-4).some(m=>!m.mine&&m.followUp)&&
            ['choice','hype','squadmate'].includes(reply.dmIntent)&&roll(seed+':follow')<.38;
          if(split||askBack){
            const follow=split?split[2]+'?':reply.dmIntent==='choice'?(fr?'et toi ?':'wbu?'):
              reply.dmIntent==='squadmate'?(fr?'pourquoi tu demandes ?':'why do u ask?'):
              (fr?'on se chauffe avant ?':'wanna warm up first?');
            if(split)reply.text=split[1];
            messages.push({uid:++social.yDmSeq,mine:false,text:follow,date:state.currentDate,
              dmLang:reply.dmLang,dmIntent:reply.dmIntent,followUp:true});
          }
        }
      }else messages.at(-1).seen=true;
      if(engine.rlcTalk&&!effect&&!contact?.effects&&!turn.attack&&!turn.kind&&!messages.at(-1).mine&&
         text.length>=4&&!saved.some(m=>m.mine&&m.text.toLowerCase()===text.toLowerCase())){
        const ledger=social.yConversationDays||={};
        if(ledger[id]!==state.currentDate){
          ledger[id]=state.currentDate;
          engine.rlcTalk.moveBond(state,contactFor(id),2);
        }
      }
      const result=messages.at(-1);
      if(generate&&!result.mine&&!['limit','boundary'].includes(turn.kind)){
        result.replyKey=request.replyKey;
        result.dmLang=chosen||dmLanguage(text,saved,result.dmLang||request.lang);
        // Keep simulation outcomes authoritative. Ordinary conversation has no suggested wording.
        result.constraint=result.thread?.cue?result.thread.cue:result.thread?.topic==='queue'?(result.thread.declined?'Decline the invitation':'Accept the invitation'):
          result.thread?.topic==='bench'?'Ask why '+state.players.find(p=>p.id===result.thread.mate)?.name+' should sit out temporarily. Ask one question only. No lineup change or transfer.':
          result.thread?.topic==='outside'?'Ask what '+result.thread.name+' did. They play outside your club.':
          result.thread?.topic==='complaint'?'Ask which teammate they mean':
          result.context||result.topic?result.text:
          result.thread?.topic==='roster'||id===-1&&contact?.line&&!contact.thread?contact.line:'';
      }
      // Keep a local retort only for exhausted AI retries, never as model context.
      if(generate&&id>0&&result.dmIntent==='clapback'&&comeback?.lines?.length&&
         comeback.lang===result.dmLang&&!result.constraint&&!result.thread){
        const fallback=turn.kind!=='limit'&&/\b(mom|mother|m[eè]re)\b/i.test(text)?
          (turn.lang==='fr'?(request.toxicity==='high'?'laisse ma mère en dehors de ça, abruti':'laisse ma mère tranquille'):
          (request.toxicity==='high'?'leave my mom out of this, asshole':'leave my mom out of this')):comeback.lines.join(' ');
        if(fallback.length<=155)result.filteredFallback={text:fallback,tone:request.toxicity||'high'};
      }
      // A pending generation is not a message from the character.
      if(generate&&result.replyKey===request.replyKey){result.awaitingAI=true;result.text='…'}
      social.yDms[id] = messages.slice(-80);
      const existing=social.yRelationships?.[id];
      if((turn.kind==='repair'||reading?.effect==='apology')&&existing){
        existing.tensions=[];
        const rivalry=social.yRivals?.[id];
        if(rivalry?.active&&!rivalry.apology)rivalry.apology=state.currentDate;
        const issue=existing.yComplaint;
        if(issue&&issue.club===state.userTeamId&&teammate&&!issue.apology&&issue.stage<3){
          issue.apology=state.currentDate;
          conductMail(state,issue.coach,issue.fr?'Médiation':'Mediation',issue.fr?
            'Merci pour tes excuses à '+peer.name+'. Trois jours sans nouvel incident et on clôt le dossier.':
            'Thanks for apologising to '+peer.name+'. Three quiet days and we close this.');
        }
      }
      if (id>=0 && (turn.attack||turn.kind==='limit') && reading?.effect === 'conflict' && user && Number.isSafeInteger(state.nextId)) {
        const entry = social.yRelationships?.[id];
        if (entry && typeof state.currentDate === 'string') {
          const time = Date.parse(state.currentDate);
          const within = (date, days) => {
            const age = time - Date.parse(date);
            return age >= 0 && age < days * 86400000;
          };
          const tensions = (entry.tensions || []).filter(date => within(date, 3));
          entry.tensions = [...tensions, state.currentDate].slice(-12);
          entry.conflictCount = (entry.conflictCount || 0) + 1;
          const publicSeed = seed + ':' + entry.conflictCount;
          const severe=turn.kind==='limit';
          const serious=severe||repeat||entry.tensions.length>=3;
          if(serious||social.yRivals?.[id]?.active){
            const r=((social.yRivals||={})[id]||={});
            if(!r.active){r.since=state.currentDate;delete r.publicId;delete r.closed}
            r.active=true;r.latest=state.currentDate;r.wait=3+Math.floor(personality.grudge/25);
            delete r.apology;delete r.peace;
          }
          if(teammate&&state.mode==='player'&&Array.isArray(state.inbox)&&
             (serious||entry.yComplaint?.club===state.userTeamId)){
            report(state,user,peer,entry,request.lang==='fr');
          }
          const chance = severe?0.85:Math.max(.02,Math.min(0.75, entry.tensions.length * 0.075 + (trust < 25 ? 0.12 : 0)+(50-personality.loyalty)/360));
          if (serious && !within(social.yLastScandal, 3) && !within(entry.lastPublicConflict, 7) && roll(publicSeed + ':public') < chance) {
            const copy = {
              en: ['The DMs from @{user} keep coming. I’m done with the insults.', '@{user}, if there’s a problem, we can talk without the insults.'],
              fr: ['Les DM de @{user} continuent. J’en ai assez des insultes.', '@{user}, si quelque chose ne va pas, on peut en parler sans s’insulter.'],
              es: ['Siguen llegando mensajes de @{user}. Ya basta de insultos.', '@{user}, si hay un problema, podemos hablar sin insultos.'],
              pt: ['As mensagens do @{user} continuam. Já chega de insultos.', '@{user}, se há um problema, podemos falar sem insultos.'],
              de: ['Die DMs von @{user} hören nicht auf. Mir reicht es mit den Beleidigungen.', '@{user}, wenn es ein Problem gibt, können wir ohne Beleidigungen reden.'],
              ar: ['رسائل @{user} لا تتوقف. سئمت الإهانات.', '@{user}، إذا كانت هناك مشكلة فيمكننا التحدث دون إهانات.']
            };
            const variants = copy[request.lang] || copy.en;
            addToWall({
              id: state.nextId++, date: state.currentDate, kind: 'player', authorId: peer.id, name: peer.name,
              handle: handleFor(peer), text: variants[severe?1:roll(publicSeed + ':words') < 0.5 ? 0 : 1].replace('{user}', () => handleFor(user)),
              likes: 0, replies: 0, reposts: 0, views: 0, yPublicConflict: true
            });
            social.yRivals[id].publicId=social.posts[0].id;
            entry.lastPublicConflict = social.yLastScandal = state.currentDate;
            const loss=Math.ceil(Math.max(0,user.followers||0)*(severe ? .025 : .01));
            if(loss)user.followers-=loss;
            social.yReputationDebt=Math.min(20,(social.yReputationDebt||0)+(severe?10:5));
            conductMail(state,'Y',request.lang==='fr'?'Réputation en baisse':'Reputation hit',request.lang==='fr'?
              peer.name+' a parlé de tes messages sur Y. Abonnés perdus : '+loss+'. Les joueurs répondront moins souvent. Ta réputation remonte chaque jour sans polémique.':
              peer.name+' posted about your DMs on Y. Followers lost: '+loss+'. Players are less likely to reply. Your reputation recovers each quiet day.');
          }
        }
      }
      return success({ ...peerInfo(), yMessages: social.yDms[id] });
    }

    return error('Invalid request');
  }
  // The calendar is the only clock. Opening a chat or loading a save cannot trigger a new DM.
  function conductMail(state,from,title,body){
    if(!Array.isArray(state.inbox)||!Number.isSafeInteger(state.nextId))return;
    state.inbox.push({id:state.nextId++,date:state.currentDate,type:'rlc_club_conduct',
      unread:true,resolved:false,title:from+' · '+title,body});
  }
  function report(state,user,peer,entry,fr){
    const social=state.social, today=state.currentDate, club=state.userTeamId;
    if(social.yDisciplineDay===today)return;
    const team=state.teams?.find(t=>t.id===club);
    const coach=team?.rlcMentalCoach?.name||team?.manager?.name||'Coach';
    const old=entry.yComplaint;
    const stage=old?.club===club?old.stage+1:1;
    if(stage>3)return;
    entry.yComplaint={club,stage,date:today,coach,fr};
    social.yDisciplineDay=today;
    const mail=(title,body)=>conductMail(state,coach,title,peer.name+' — '+body);
    if(stage===1){
      mail(fr?'Avertissement':'Warning',fr?
        'Ton coéquipier m’a signalé tes DM. Présente tes excuses en privé et laisse passer trois jours. En cas de récidive, tu risques une amende et une perte de confiance.':
        'Your teammate reported your DMs. Apologise in private and give it three days. Another incident will cost you my trust and could mean a fine.');
      return;
    }
    const penalty=stage===2?10:20;
    if(Number.isFinite(state.trust))state.trust=Math.max(0,state.trust-penalty);
    if(stage===2){
      const fine=Math.floor(Math.max(0,Math.min((state.wallet?.balance||0)*.05,(user.wage||0)*.25)));
      if(fine)state.wallet.balance-=fine;
      mail(fr?'Dernier avertissement':'Final warning',fr?
        'Nouvelle plainte. Confiance en baisse. Amende : $'+fine+'. Excuse-toi en DM. Un autre incident pourrait vous séparer.':
        'Another complaint. You’ve lost my trust. Fine: $'+fine+'. Apologise in DMs. One more incident could split this roster.');
      return;
    }
    const leaving=roll(peer.id+":"+today+":exit")<.5;
    const listed=leaving?peer:user;
    listed.transferListed=true;
    delete listed.noOffersUntil;
    if(!leaving&&typeof engine.careerStanding==='function'){
      const standing=engine.careerStanding(state);
      standing.listedOn=today;
      standing.pressure=Math.max(standing.pressure,engine.STANDING_OFF||2);
    }
    mail(fr?'Transfert':'Transfer list',leaving?
      (fr?'A demandé à partir suite aux conflits. Le club accepte les offres.':'Asked to leave after the dispute. We’re open to offers.'):
      (fr?'La médiation a échoué. Le club te place sur la liste des transferts.':'Mediation failed. The club has put you on the transfer list.'));
  }
  engine.yPlayedTogether=(state,peer,won)=>evolve(state,peer,'played',{loyalty:2,ambition:won?1:2,ego:won?1:-1,grudge:-1});
  function practice(state,completed){
    for(const plan of state?.social?.yPractice||[]){
      if(plan.status||plan.date>state.currentDate)continue;
      if(plan.club!==state.userTeamId||memoryKey(staff(state,-1)||{})!==plan.coach){plan.status='cancelled';continue}
      if(completed?plan.date!==state.currentDate:plan.date===state.currentDate)continue;
      plan.status=completed?'done':'missed';
      if(Number.isFinite(state.trust))state.trust=Math.max(0,Math.min(100,state.trust+(completed?1:-1)));
      evolve(state,staff(state,-1),'practice',{patience:completed?2:-2,loyalty:completed?1:-1});
    }
  }
  for(const key of ['applyDrillSession','simulateDrill','runTraining','trainKickoffStrat']){
    const run=engine[key];
    if(typeof run==='function')engine[key]=Object.assign(function(state,...args){
      const res=run.call(this,state,...args);
      if(res?.ok===true||(key==='applyDrillSession'&&res&&!res.error&&res.ok!==false))practice(state,true);
      return res;
    },run);
  }
  function checkIn(state){
    practice(state,false);
    const social=state.social, today=state.currentDate, me=state.userPlayerId;
    if(state.mode!=='player'||!Array.isArray(social?.posts)||!(state.userTeamId>=0)||!Array.isArray(state.players))return;
    const days=date=>(Date.parse(today)-Date.parse(date))/86400000;
    if(!Number.isFinite(Date.parse(today)))return;
    for(const [id,r] of Object.entries(social.yRivals||{})){
      if(!r.active||days(r.apology||r.latest)<(r.apology?r.wait:28))continue;
      r.active=false;
      if(!r.apology)continue;
      r.peace=today;
      const peer=state.players.find(p=>p.id===+id);
      if(!peer)continue;
      evolve(state,peer,'truce',{grudge:-3,patience:2,loyalty:1});
      engine.rlcTalk?.moveBond(state,contactFor(+id),3);
      if(r.publicId)social.yReputationDebt=Math.max(0,(social.yReputationDebt||0)-2);
    }
    if(social.yReputationDebt&&social.yLastScandal!==today)social.yReputationDebt--;
    for(const entry of Object.values(social.yRelationships||{})){
      const issue=entry.yComplaint;
      if(!issue)continue;
      if(issue.club!==state.userTeamId){delete entry.yComplaint;continue;}
      if(days(issue.apology||issue.date)>=(issue.apology?3:14)){
        delete entry.yComplaint;
        entry.tensions=[];
        if(issue.stage<3)conductMail(state,issue.coach,issue.fr?'Dossier clos':'Case closed',
          issue.fr?'Plus de nouveau signalement. On repart sur de bonnes bases.':'No further complaints. Let’s move on.');
      }
    }
    if(days(social.yLastInitiative)<10||days(social.yInvitationDates?.practice)<21)return;
    const seed=me+':dm-day:'+today;
    if(roll(seed)>.36||state.rlcDynamics?.trial)return;
    const roster=state.players.filter(p=>p.teamId===state.userTeamId&&p.id!==me&&Number.isSafeInteger(p.id)&&p.id>=0&&!p.retired);
    if(!roster.length)return;
    const candidates=roster.filter(p=>{
      if(social.yBlocked?.[p.id]||social.yRivals?.[p.id]?.active||social.yRelationships?.[p.id]?.yComplaint)return false;
      const history=social.yDms?.[p.id]||[];
      const last=history.at(-1);
      if(last&&(days(last.date)<2||last.followUp||last.initiated||(!last.mine&&/\?/.test(last.text))))return false;
      const prior=history.slice().reverse().find(m=>m.initiated);
      if(prior&&days(prior.date)<30)return false;
      return (social.yRelationships?.[p.id]?.trust??50)>=35;
    });
    if(!candidates.length)return;
    const score=p=>roll(seed+':who:'+p.id)+character(p,state).traits.sociability/160;
    const peer=candidates.sort((a,b)=>score(b)-score(a))[0];
    const threads=social.yDms??={};
    const log=threads[peer.id]??=[];
    const last=log.slice().reverse().find(m=>m.dmLang);
    const lang=social.yLanguage||last?.dmLang||social.yDmLang||state.lang||'en';
    const fr=String(lang).startsWith('fr');
    const upcoming=state.fixtures?.find(f=>!f.played&&!f.rlcRanked&&(f.homeId===state.userTeamId||f.awayId===state.userTeamId)&&days(f.date)>=-1&&days(f.date)<=0);
    const against=upcoming&&state.teams?.find(t=>t.id===(upcoming.homeId===state.userTeamId?upcoming.awayId:upcoming.homeId));
    const pool=fr?['ça te dit quelques 2s ?','t’as deux minutes pour bosser les kickoffs ?','tu veux qu’on se fasse un privé ?','tu joues ce soir ?']:
      ['yo u down for some 2s?','got a minute to work on kickoffs?','wanna hop in a private match?','u playing tonight?'];
    if(against)pool.unshift(fr?'on se chauffe avant de jouer '+against.name+' ?':'wanna warm up before we play '+against.name+'?');
    if(last?.context?.perspective==='we lost')pool.unshift(fr?'on se mate le replay ensemble ?':'wanna go over that loss together?');
    const topic=(social.yDialogueMemory?.[memoryKey(peer)]||[]).slice().reverse().find(m=>['promise','preference','story'].includes(m.kind)&&days(m.date)<=14&&days(m.date)>0&&!m.revisited);
    const recent=log.slice(-24);
    const fresh=pool.filter(line=>!recent.some(m=>m.text===line));
    const line=fresh.length?(against||last?.context?fresh[0]:fresh[Math.floor(roll(seed+':line')*fresh.length)]):null;
    if(!line)return;
    social.yDmSeq=(social.yDmSeq||0)+1;
    const followup=topic?{dmIntent:'initiative'}:{};
    if(topic)topic.revisited=today;
    threads[peer.id]=[...log,{uid:social.yDmSeq,date:today,mine:false,text:line,dmLang:fr?'fr':'en',initiated:true,yUnread:true,dmIntent:'invite',...followup}].slice(-80);
    social.yLastInitiative=today;
    (social.yInvitationDates??={}).practice=today;
  }
  const advance=engine.advance;
  if(typeof advance==='function')engine.advance=Object.assign(function(state,...args){
    const before=state?.currentDate;
    const result=advance.call(this,state,...args);
    if(state?.currentDate&&before!==state.currentDate&&!result?.error&&result?.ok!==false)checkIn(state);
    return result;
  },advance);
  engine.setDayNote=Object.assign(function(state,key,text){
    if(key!=='rlc-y-chat/v1')return note.apply(this,arguments);
    let req;
    try{req=JSON.parse(text)}catch{return {ok:false}}
    if(!req || req.player!==state.userPlayerId || state.mode!=='player')return {ok:false};
    const result=react(state,req);
    // Only writes need the Hub's save + snapshot path.
    if(!result.ok)return result;
    return ['wall-finish','dm-block','dm-send','dm-finish','dm-react','dm-seen','roster-review'].includes(req.ySocial)?{ok:true}:{...result,ok:false};
  },note,{rlcYChat:true});
}

function installYChatUi(){
  if(window.__rlcYChat || typeof xProfileHtml!=='function' || typeof xChatHtml!=='function' ||
    typeof xThreadHtml!=='function' || !window.hub?.setDayNote)return;
  window.__rlcYChat=true;
  const strings = {
    en: ['Comments','Write a comment','Send','Reply','Hide replies','Show replies','No comments to show.','Copy text','Text copied.','Could not copy text.','Reposts','You reposted','Repost','Undo repost','Message','Write a message','Open a player profile to start a conversation.','Conversation','Action unavailable.'],
    fr: ['Commentaires','Écrire un commentaire','Envoyer','Répondre','Masquer les réponses','Afficher les réponses','Aucun commentaire consultable.','Copier le texte','Texte copié.','La copie a échoué.','Republications','Vous avez republié','Republier','Annuler la republication','Message','Écrire un message','Ouvre un profil pour envoyer un message.','Conversation','Action indisponible.'],
    de: ['Kommentare','Kommentar schreiben','Senden','Antworten','Antworten ausblenden','Antworten anzeigen','Keine Kommentare verfügbar.','Text kopieren','Text kopiert.','Kopieren fehlgeschlagen.','Geteilte Beiträge','Du hast diesen Beitrag geteilt','Teilen','Teilen rückgängig machen','Nachricht','Nachricht schreiben','Öffne ein Profil, um eine Nachricht zu senden.','Unterhaltung','Aktion nicht verfügbar.'],
    es: ['Comentarios','Escribe un comentario','Enviar','Responder','Ocultar respuestas','Mostrar respuestas','No hay comentarios disponibles.','Copiar texto','Texto copiado.','No se pudo copiar el texto.','Republicaciones','Has republicado','Republicar','Deshacer republicación','Mensaje','Escribe un mensaje','Abre un perfil para enviar un mensaje.','Conversación','Acción no disponible.'],
    pt: ['Comentários','Escreve um comentário','Enviar','Responder','Ocultar respostas','Mostrar respostas','Não há comentários disponíveis.','Copiar texto','Texto copiado.','Não foi possível copiar o texto.','Republicações','Republicaste','Republicar','Anular republicação','Mensagem','Escreve uma mensagem','Abre um perfil para enviar uma mensagem.','Conversa','Ação indisponível.'],
    ar: ['التعليقات','اكتب تعليقًا','إرسال','رد','إخفاء الردود','إظهار الردود','لا توجد تعليقات متاحة.','نسخ النص','تم نسخ النص.','تعذر نسخ النص.','إعادات النشر','أعدت النشر','إعادة النشر','إلغاء إعادة النشر','رسالة','اكتب رسالة','افتح ملف لاعب لإرسال رسالة.','محادثة','الإجراء غير متاح.']
  };
  function locale() {
    return typeof S === 'undefined' ? 'en' : (S?.lang || 'en').split('-')[0];
  }
  const tr = index => (strings[locale()] || strings.en)[index];

  document.addEventListener('click',event=>{
    const mention=event.target.closest?.('.x-mention');
    if(event.target.dataset?.action==='x-profile' || !mention || !mention.textContent.startsWith('@'))return;
    const handle=mention.textContent.slice(1).toLowerCase();
    for(const [prefix,list] of [['p',xPeople()],['k',xCreators()],['c',xClubs()]]){
      const account=list.find(p=>String(p.handle||'').replace(/^@/,'').toLowerCase()===handle);
      if(!account)continue;
      event.preventDefault();
      event.stopImmediatePropagation();
      const link=document.createElement('button');
      link.type='button';
      link.hidden=true;
      link.dataset.action='x-profile';
      link.dataset.key=prefix+account.id;
      document.body.appendChild(link);
      try{link.click()}finally{link.remove()}
      return;
    }
  },true);
  const originalProfile=xProfileHtml;
    xProfileHtml = function (key, ...args) {
      const own = key != null && key === xMeKey();
      if (!own && S.career?.mode==='player') {
        const html = originalProfile.call(this, key, ...args);
        const coach=coachTeam()?.rlcMentalCoach;
        const isCoach=coach&&key==='rlcCoach:'+coach.id;
        return isCoach||/^p\d+$/.test(key) ? html.replace('<div class="xs-prof-btns">', '$&' +
          '<button type="button" class="xs-follow ghost rlc-y-dm" data-y-id="' + (isCoach?-1:key.slice(1)) + '">' + tr(14) + '</button>') : html;

      }
      return originalProfile.call(this,key,...args);
    };
  const pending=new Map(),resumed=new Set();
  // A re-render, a match transition or a lost IPC result can leave a saved turn awaiting delivery.
  // Resume from the saved turn, never re-send the player's action.
  let recovering=false;
  async function resumeReplies(){
    if(recovering||sending||pending.size||!window.rlcAiEnabled?.()||typeof S==='undefined'||
       S?.career?.mode!=='player'||S.career.pendingMatch!=null||S.drills?.running)return;
    syncOwner();
    const account=owner,threads=S.career.social?.yDms||{};
    for(const [key,log] of Object.entries(threads)){
      if(!Array.isArray(log)||S.career.social?.yBlocked?.[key])continue;
      const reply=log.find(m=>!m.initiated&&!m.initiative&&m.awaitingAI&&m.replyKey&&!m.mine&&!resumed.has(m.replyKey));
      if(!reply)continue;
      recovering=true;
      try{
        const id=Number(key),sent=await action('dm-read',id,'');
        if(!sent||account!==owner||sending||pending.has(reply.replyKey))return;
        const pos=sent.yMessages.findIndex(m=>m.replyKey===reply.replyKey&&m.awaitingAI);
        if(pos<1||!sent.yMessages[pos-1].mine)return;
        const messages=sent.yMessages.slice(0,pos+1);
        enqueue({...sent,yMessages:messages},id,messages[pos-1].text,messages[pos],reply.replyKey,true);
      }finally{recovering=false}
      return;
    }
  }
  window.setInterval(()=>{void resumeReplies().catch(()=>{})},3500);
  let queue=Promise.resolve();
  let owner, generation=0, sending=false;
  function syncOwner(){
    const next=JSON.stringify([S.saveId,S.career?.userPlayerId]);
    if(owner!==next){
      if(owner)window.rlcSleepDm?.();
      pending.clear();resumed.clear();
      owner=next;
      generation++;
      privateChat=null;
      privateContacts=[];
    }
  }
  const emojis=['❤️','😂','😭','🔥','🤝','👍','💀'];
  function endOfGroup(message,index){
    const next=privateChat?.yMessages[index+1];
    return message.date&&(!next||next.mine!==message.mine||next.date!==message.date);
  }
  function reactionBar(message,index){
    const fr=locale()==='fr',icon=emojis.includes(message.reaction)?message.reaction:'';
    if(message.mine)return (icon?'<span class="ydm-stamp">'+icon+'</span>':'')+
      (message.seen&&!icon&&index===privateChat.yMessages.length-1?'<span class="ydm-seen">'+(fr?'Vu':'Seen')+'</span>':'');
    if(index<0)return '';
    const label=fr?'Réagir':'React';
    return '<details class="ydm-reactions" data-i="'+index+'"><summary title="'+label+'" aria-label="'+label+'">'+
      (icon||'<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="10" cy="10" r="8"/><path d="M7 6v2m6-2v2M6 11q4 6 8 0"/></svg>')+
      '</summary><span>'+emojis.map(e=>'<button type="button" class="ydm-emoji" data-emoji="'+e+'" aria-pressed="'+(e===icon)+'" title="'+(icon===e?(fr?'Retirer':'Remove'):label)+' '+e+'">'+e+'</button>').join('')+'</span></details>';
  }
  async function action(kind,id,value,intent='auto',replyKey,reaction){
    syncOwner();
    const current=owner;
    const result=await window.hub.setDayNote({day:'rlc-y-chat/v1',
      text:JSON.stringify({ySocial:kind,id,visible:kind==='dm-finish'&&privateChat?.id===id&&!!document.querySelector('.rlc-y-chat-history')&&!document.hidden,text:value,language:window.rlcDmLanguage?.(),lang:window.rlcDmLanguage?.()||locale(),generative:kind==='dm-send'&&!!replyKey,intent,replyKey,reaction,toxicity:window.rlcDmTone?.()||'high',player:S.career?.userPlayerId})});
    syncOwner();
    if(current!==owner || !result || result.error)return null;
    if(kind==='wall-finish'||kind==='dm-block'){
      if(!result.career)return false;
      S=result;return true;
    }
    if(kind==='dm-send'||kind==='dm-seen'){
      if(!result.career)return null;
      S=result;
      return kind==='dm-seen'?true:action('dm-read',id,'');
    }
    if(kind==='dm-finish'||kind==='dm-react'){
      if(!result.career||result.ok===false)return false;
      S={...S,...result};
      return true;
    }
    return result.ySocialAction?result:null;
  }

  function typing(name){
    return esc(name)+({fr:' écrit',de:' schreibt',es:' está escribiendo',pt:' está digitando',ar:' يكتب'}[locale()]||' is typing');
  }
  function background(id,message,history){
    const c=S.career, club=pid=>c?.teams?.find(t=>t.id===pid)?.name;
    const contact=id===-1?{...coachTeam()?.rlcMentalCoach,teamId:c.userTeamId}:c?.players?.find(p=>p.id===id);
    const opener=history.slice(0,-2).find(m=>!m.mine);
    const facts=[id===-1?'role: coach':'',c?.currentDate,'you: '+[contact?.name,club(contact?.teamId)].filter(Boolean).join(' / '),
      'friend: '+club(c?.userTeamId)];
    if(/\b(news|actu|actus|transfer|transfert|mercato|rumor|rumeur|headline|signed|signe)\b/i.test(message)&&typeof newsAll==='function'){
      try{
        const key=message.toLowerCase().split(/\W+/).filter(w=>w.length>3);
        const stories=newsAll().map(r=>r.item).filter(r=>r?.date<=c.currentDate&&(r.title||r.headline));
        const latest=stories.find(r=>key.some(w=>(r.title||r.headline).toLowerCase().includes(w)))||stories[0];
        if(latest)facts.push('headline: '+(latest.title||latest.headline));
      }catch{}
    }
    const press=c?.rlcLastInterview||c?.rlcPress;
    if(press?.club===c.userTeamId&&contact?.teamId===press.club&&press.choice&&press.choice!=='skip'&&
       /\b(interview|press|presse|m[eé]dias?|d[eé]claration|commentaires?|said|dit)\b/i.test(message)){
      const stance=press.kind?('responded to '+press.kind+' with a '+({team:'supportive',quiet:'reserved',bold:'bold'})[press.choice]+' statement'):press.choice==='team'?(press.us>press.them?'credited the team':'took responsibility'):
        press.choice==='bold'?(press.us>press.them?'taunted rivals':'criticized rotations'):'focused on practice';
      facts.unshift('Latest interview vs '+press.opponent+': your friend '+stance);
    }
    if(opener&&/\b(first (message|dm|text)|you started|ragebait|premier message|t.as commencé)\b/i.test(message))
      facts.push('your opening message: '+opener.text.slice(0,90));
    const recent=/\b(series|match|score|games?|they|them|against|série|eux|ils|contre)\b/i.test(message)&&history.slice(-6,-2).reverse().find(m=>m.topic||m.context);
    if(recent?.context)facts.push('recent series: '+recent.context.line+' '+recent.context.extra);
    else if(recent?.topic?.team!=null)facts.push('topic: '+club(recent.topic.team));
    return facts.join('; ').slice(0,200);
  }
  function enqueue(sent,id,value,reply,key,retry=false){
    const relation=sent.yRelationship;
    const job={id,key,reply,args:{retry,actionOutcome:!!reply.thread?.action||reply.thread?.topic==='agreement',memory:sent.yMemory,facts:sent.yFacts,character:sent.yCharacter,constraint:reply.constraint,toxicity:window.rlcDmTone?.()||"high",style:sent.yStyle,intent:reply.dmIntent,repeat:reply.repeat,background:background(id,value,sent.yMessages),context:reply.context,lang:window.rlcDmLanguage?.()||reply.dmLang||locale(),casual:reply.casual,message:value,draft:reply.text,
      turns:sent.yMessages.slice(-18,-2).filter(m=>!m.awaitingAI).map(m=>({mine:!!m.mine,text:m.text.slice(0,155),date:m.date,stance:m.stance})),
      tension:sent.yMessages.at(-2)?.tension||0,
      previous:sent.yMessages.slice(-14,-2).map(m=>(m.mine?'them: ':'you: ')+m.text.slice(0,76)).join(' / ').slice(-540),
      tone:id===-1?'You are the club coach. Answer as a coach, concise and constructive.':(relation?.trust<35?'annoyed':relation?.trust>60?'close friends':'casual')+
        (relation?.teammate?', teammates':'')}};
    if(pending.has(key))return;
    if(retry)resumed.add(key);
    pending.set(key,job);
    queue=queue.then(()=>generate(job)).catch(()=>{});
  }
  function dmBubbles(body,mine,live=false){
    const parts=mine?[body]:body.split(/(?<=[!?\.])\s+(?=[\p{L}])/u);
    if(parts.length!==2||parts.some(s=>s.length<7))return '<div class="xc-bubble">'+linkifyPost(body)+'</div>';
    return parts.map((s,i)=>'<div class="xc-bubble"'+(live&&i?' style="animation:ydm-next .2s .55s backwards"':'')+'>'+linkifyPost(s)+'</div>').join('');
  }
  const retryMarkup=(key,problem)=>'<button type="button" class="xc-btn ydm-retry" data-retry-dm="'+esc(key)+'">'+
    (problem==='filtered'?(locale()==='fr'?'Réponse écartée · Régénérer':'Reply filtered · Regenerate'):
     problem==='playing'?(locale()==='fr'?'IA en pause en match · Réessayer':'AI paused during play · Retry'):
     problem==='timeout'?(locale()==='fr'?'IA trop lente · Réessayer':'AI timed out · Retry'):
     problem==='save'?(locale()==='fr'?'Réponse non enregistrée · Réessayer':'Reply not saved · Retry'):
     (locale()==='fr'?'IA locale indisponible · Réessayer':'Local AI unavailable · Retry'))+'</button>';
  async function generate(job){
    const {id,key,reply}=job;
    const active=()=>{syncOwner();return pending.get(key)===job};
    if(!active())return;
    try{
      // A second send may have been queued before the previous reply was committed.
      const current=privateChat?.id===id&&privateChat.yMessages.some(m=>m.replyKey===key)
        ?privateChat.yMessages:(await action('dm-read',id,''))?.yMessages;
      if(!active())return;
      const pos=current&&current.findIndex(m=>m.replyKey===key);
      if(pos===-1)return;
      if(pos>=2)job.args.turns=current.slice(Math.max(0,pos-17),pos-1).filter(m=>!m.awaitingAI).map(({mine,text,date,stance})=>({mine,text,date,stance}));
      let text;
      for(let attempt=0;attempt<2&&active();attempt++){
        try{text=await window.rlcRewriteDm({...job.args,retry:attempt>0||job.args.retry})}
        catch(error){
          if(error?.message!=='filtered')throw error;
          if(attempt){
            const fallback=reply.filteredFallback;
            if(!fallback||fallback.tone!==window.rlcDmTone?.())throw error;
            text=fallback.text;
          }
        }
        if(text||!window.rlcAiEnabled?.())break;
      }
      if(active() && text && text!==reply.text && window.rlcAiEnabled?.() &&
        await action('dm-finish',id,text,'auto',key)){reply.text=text;delete reply.awaitingAI;}
      if(reply.awaitingAI)reply.aiProblem=text?'save':S?.career?.pendingMatch!=null||S?.drills?.running?'playing':'runtime';
      else resumed.delete(key);
    }catch(error){reply.aiProblem=['filtered','timeout','playing'].includes(error?.message)?error.message:'runtime'}
    finally{
      if(active()){
        pending.delete(key);
        const contact=privateContacts.find(p=>p.replyKey===key);
        if(contact)contact.preview=reply.text;
        if(!reply.awaitingAI)void refreshPrivateContacts();
        if(privateChat?.id===id){
          const saved=privateChat.yMessages.find(m=>m.replyKey===key||m.uid===reply.uid);
          if(saved){saved.text=reply.text;saved.awaitingAI=reply.awaitingAI;saved.aiProblem=reply.aiProblem;}
          // Update only this bubble. Preserve the draft, focus and scroll position.
          const bubble=document.querySelector('[data-typing-key="'+key+'"]');
          if(bubble){
            const view=bubble.closest('.rlc-y-chat-history');
            const bottom=view && view.scrollHeight-view.scrollTop-view.clientHeight<60;
            bubble.className='xc-msg';
            bubble.innerHTML=reply.awaitingAI?retryMarkup(key,reply.aiProblem):dmBubbles(reply.text,false,true)+reactionBar(saved||reply,privateChat.yMessages.indexOf(saved))+
              (endOfGroup(reply,privateChat.yMessages.indexOf(saved)) && typeof fmtDateShort==='function'?'<div class="xc-when">'+esc(fmtDateShort(reply.date))+'</div>':'');
            if(bottom)view.scrollTop=view.scrollHeight;
          }
        }
        const preview=document.querySelector('.rlc-y-dm[data-y-id="'+id+'"] .xc-row-prev');
        if(preview && contact)preview.textContent=reply.text;
      }
    }
  }
  let privateChat = null;
  let privateContacts = [],badgeDay='',listSeq=0,wallDay='',wallBusy=false,lastWallCheck;
  const blocked=id=>privateContacts.some(p=>p.id===id&&p.blocked);
  // Only rank existing posts on the discovery feed. Preserve Following and profile filters.
  if(typeof xFeedPosts==='function'&&typeof xWall==='function'){
    const feed=xFeedPosts;
    xFeedPosts=function(...args){
      const base=feed.apply(this,args);
      if(typeof xFeedTab!=='undefined'&&xFeedTab==='following'||!Array.isArray(base))return base;
      const wall=xWall()||[];
      const current=p=>!p.replyTo&&Date.parse(S.career?.currentDate)-Date.parse(p.date)<=5*86400000;
      const picks=[wall.find(p=>current(p)&&p.rlcInterview!=null),wall.find(p=>current(p)&&p.rlcMedia),wall.find(p=>current(p)&&p.kind==='creator'&&p.rlcInterview==null&&!p.rlcMedia),wall.find(p=>current(p)&&p.rlcCoachId)].filter(Boolean);
      const out=base.filter(p=>!picks.some(x=>x.id===p.id));
      for(let i=0;i<picks.length;i++)out.splice(1+i*3,0,picks[i]);
      return out;
    };
  }
  if(typeof xPostsHtml==='function'){
    const posts=xPostsHtml;
    xPostsHtml=function(list,...rest){
      const counts={};
      for(const row of S.career?.social?.careerPress?.topics||[])if(Date.parse(S.career.currentDate)-Date.parse(row.date)<7*86400000)counts[row.tag]=(counts[row.tag]||0)+1;
      const trends=Object.keys(counts).filter(k=>/^[a-z0-9]+$/i.test(k)).sort((a,b)=>counts[b]-counts[a]).slice(0,4);
      return (trends.length&&list?.some?.(p=>p.rlcMedia)&&list.length>4?'<div style="padding:8px">'+(locale()==='fr'?'Tendances':'Trending')+' · '+trends.map(k=>'#'+k+' ('+counts[k]+')').join(' · ')+'</div>':'')+posts.call(this,Array.isArray(list)?list.filter(p=>p.kind!=='player'||!blocked(p.authorId)):list,...rest);
    };
  }
  async function writePublic(day){
    if(wallBusy||wallDay===day||pending.size||sending||document.hidden||!window.rlcAiEnabled?.()||S.career?.pendingMatch!=null)return;
    const account=owner;
    const valid=()=>account===owner&&day===owner+':'+S.career?.currentDate&&window.rlcAiEnabled?.()&&S.career?.pendingMatch==null;
    wallBusy=true;lastWallCheck=S;
    try{
      const data=await action('wall-read',0,'');
      if(!data||!valid())return;
      wallDay=day;
      const job=data.job;
      if(!job||pending.size||blocked(job.id)){wallDay='';return}
      const text=await window.rlcRewriteDm({publicTopic:job.topic,message:job.subject,character:job.character,
        lang:window.rlcDmLanguage?.()||locale(),toxicity:'low'});
      syncOwner();
      if(!text||!valid()||blocked(job.id))return;
      if(await action('wall-finish',job.id,text,'auto',job.key)){
        if(typeof xView!=='undefined'&&(typeof X_NAV!=='undefined'?xView===X_NAV[0][0]:xView==='home')&&document.querySelector('[data-action="x-go"]')&&
          !document.querySelector('input:focus,textarea:focus,[contenteditable=true]:focus'))render();
      }
    }catch{}finally{wallBusy=false}
  }
  function paintUnread(){
    const total=privateContacts.reduce((sum,p)=>sum+Number(p.unread||0),0);
    const tab=document.querySelector('[data-action="x-go"][data-view="chat"]');
    if(!tab)return;
    let badge=tab.querySelector('.ydm-unread');
    if(!total){badge?.remove();return}
    if(!badge){badge=document.createElement('span');badge.className='ydm-unread';badge.style.cssText='margin-left:auto;background:#94ccee;color:#102334;border-radius:20px;padding:2px 8px;font-size:13px;font-weight:800';tab.appendChild(badge)}
    badge.textContent=total>99?'99+':String(total);
  }
  if(typeof xRailHtml==='function'){
    const rail=xRailHtml;
    xRailHtml=function(...args){
      const html=rail.apply(this,args);
      if(S.career?.mode==='player'){
        syncOwner();
        const day=owner+':'+S.career.currentDate;
        if(day!==badgeDay){badgeDay=day;void refreshPrivateContacts()}
        const latest=S.career?.social?.posts?.find(p=>(p.rlcInterview!=null||p.rlcMedia&&!p.replyTo)&&!p.yGenerated&&p.date===S.career.currentDate);
        if(latest&&lastWallCheck!==S)wallDay='';
        if((typeof X_NAV!=='undefined'?xView===X_NAV[0][0]:xView==='home')&&day!==wallDay&&!wallBusy&&lastWallCheck!==S)Promise.resolve().then(()=>writePublic(day));
        Promise.resolve().then(paintUnread);
      }
      return html;
    };
  }
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden&&privateChat&&document.querySelector('.rlc-y-chat-history')&&privateContacts.some(p=>p.id===privateChat.id&&p.unread))
      void action('dm-seen',privateChat.id,'').then(refreshPrivateContacts);
  });
    const nativeChat = xChatHtml;
    const nativeThread = xThreadHtml;
    xChatHtml = function (...args) {
      syncOwner();
      const directory=privateContacts.slice();
      for(const player of S.career?.players||[]){
        if(player.teamId===S.career.userTeamId&&player.id!==S.career.userPlayerId&&!player.retired&&!directory.some(p=>p.id===player.id))
          directory.push(player);
      }
      const rows = directory.map(peer => {
        const selected = privateChat?.id === peer.id;
        const avatar = peer.id===-1?coachFace():peer.id>=0&&typeof accountFaceHtml === 'function' ? accountFaceHtml({ kind: 'player', id: peer.id,
          name: peer.name, handle: peer.handle }, 'xc-face') : '';
        const date = peer.date && typeof fmtDateShort === 'function' ? fmtDateShort(peer.date) : '—';
        const preview = peer.blocked?(locale()==='fr'?'Bloqué':'Blocked'):pending.has(peer.replyKey)?typing(peer.name)+'…':peer.preview || contactRole(peer.id)||tr(17);
        return '<div class="xc-row rlc-y-dm' + (selected ? ' on' : '') + '" role="button" tabindex="0" aria-pressed="' +
          selected + '" data-y-id="' + peer.id + '">' + avatar +
          '<div class="xc-row-text"><div class="xc-row-top"><span class="xc-row-name">' + esc(peer.name) + (peer.unread?' · '+Number(peer.unread):'')+
          '</span><span class="xc-row-when">' + esc(date) + '</span></div><div class="xc-row-prev">' +
          esc(preview) + '</div></div></div>';
      }).join('');
      const html = nativeChat.apply(this, args).replace(/class="xc-row on/g, privateChat ? 'class="xc-row' : '$&').replace('<div class="xc-rows">', () => '<div class="xc-rows">' + rows);
      const q=S.career?.social?.careerPress?.inquiry,fr=locale()==='fr';
      const inquiry=q?'<div style="padding:10px"><strong>'+esc(q.name)+'</strong> · '+(fr?'Tu confirmes avoir reçu une offre ?':'Can you confirm an offer?')+'<br><button class="btn sm" data-press-verify="'+q.id+'/confirm">'+(fr?'Confirmer publiquement':'Confirm publicly')+'</button> <button class="btn sm ghost" data-press-verify="'+q.id+'/pass">'+(fr?'Sans commentaire':'No comment')+'</button></div>':'';
      const search=inquiry+'<input class="xc-input rlc-y-find" placeholder="'+(locale()==='fr'?'Rechercher un joueur':'Search players')+'"><div class="rlc-y-found"></div>';
      if(S.career?.mode==='player'&&S.career?.players?.length)return html.replace('<div class="xc-rows">',()=>'<div class="xc-rows">'+search).replace(/<div class="xc-none">[^<]*<\/div>/,'');
      return rows ? html.replace(/<div class="xc-none">[^<]*<\/div>/, '') : html;
    };
    xThreadHtml = function (...args) {

      if (!privateChat) return nativeThread.apply(this,args);
      const relationWords = {
        en: ['Trust','Morale','Strained','Neutral','Good','Support','Apology','Conflict'],
        fr: ['Confiance','Moral','Tendue','Neutre','Bonne','Soutien','Excuses','Conflit'],
        es: ['Confianza','Moral','Tensa','Neutral','Buena','Apoyo','Disculpa','Conflicto'],
        pt: ['Confiança','Moral','Tensa','Neutra','Boa','Apoio','Desculpa','Conflito'],
        de: ['Vertrauen','Moral','Angespannt','Neutral','Gut','Unterstützung','Entschuldigung','Konflikt'],
        ar: ['الثقة','المعنويات','متوترة','محايدة','جيدة','دعم','اعتذار','خلاف']
      };
      const words = relationWords[locale()] || relationWords.en;
      const draftLabels = {
        en:['Plain','Respect','Thanks','Joke','Hype','Cocky','Callout','Apology'],
        fr:['Simple','Respect','Merci','Blague','Encourager','Confiant','Reproche','Excuses'],
        es:['Normal','Respeto','Gracias','Broma','Ánimo','Confianza','Reproche','Disculpa'],
        pt:['Normal','Respeito','Obrigado','Piada','Incentivo','Confiante','Repreensão','Desculpa'],
        de:['Neutral','Respekt','Danke','Witz','Anfeuern','Selbstbewusst','Vorwurf','Entschuldigung'],
        ar:['عادي','احترام','شكر','مزاح','تشجيع','ثقة','عتاب','اعتذار']
      };
      const labels = draftLabels[locale()] || draftLabels.en;
      const tones = '<div class="ux-thr-row rlc-y-dm-tones' + (window.__uxThreadUI ? '' : ' fallback') + '" role="group">' +
        labels.map((label, index) => '<button type="button" class="ux-thr-chip rlc-y-dm-tone' + (index === 0 ? ' on' : '') +
          '" data-y-tone="' + index + '" aria-pressed="' + (index === 0) + '">' + esc(label) + '</button>').join('') +
        '</div>';
      const signed = value => (value >= 0 ? '+' : '−') + Math.abs(value);
      function feedback(effect) {
        if (!effect || !Number.isFinite(effect.trustDelta)) return '';
        const label = words[{ support:5, apology:6, conflict:7 }[effect.kind]] || words[0];
        const morale = effect.moraleDelta ? ' · ' + words[1] + ' ' + signed(effect.moraleDelta) : '';
        return '<div class="xc-when rlc-y-dm-effect">' + esc(label + ' · ' + words[0] + ' ' +
          signed(effect.trustDelta) + morale) + '</div>';
      }
      const relationship = privateChat.yRelationship;
      function meter(label, score, descriptor, kind) {
        const amount = Math.round(Math.min(100, Math.max(0, Number(score) || 0)));
        const level = amount < 41 ? 'low' : amount > 60 ? 'high' : 'middle';
        return '<div class="rlc-y-meter ' + kind + ' ' + level + '"><div class="rlc-y-meter-head">' +
          '<span>' + esc(label) + '</span><span class="rlc-y-meter-value">' + amount +
          '<small>/100</small></span></div><div class="rlc-y-meter-track" role="meter" aria-label="' + esc(label) +
          '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + amount + '"><i style="--level:' + amount +
          '%"></i></div>' + (descriptor ? '<div class="rlc-y-meter-label">' + esc(descriptor) + '</div>' : '') + '</div>';
      }
      const status = relationship ? '<div class="rlc-y-relationship">' +
        meter(locale()==='fr'?'Relation':'Relationship',relationship.bond??50,'','bond') +
        meter(words[0], relationship.trust, words[relationship.trust < 41 ? 2 : relationship.trust > 60 ? 4 : 3], 'trust') +
        (relationship.teammate ? meter(words[1], relationship.morale, '', 'morale') : '') + '</div>' : '';
      const messages = privateChat.yMessages.map((message,index) => pending.has(message.replyKey)?
        '<div class="xc-msg rlc-typing" role="status" data-typing-key="'+message.replyKey+'">'+typing(privateChat.yPeer)+
        '<span aria-hidden="true"><i></i><i></i><i></i></span></div>':message.awaitingAI?retryMarkup(message.replyKey,message.aiProblem):'<div class="xc-msg' + (message.mine ? ' mine' : '') +
        '">' + dmBubbles(message.text,message.mine) + reactionBar(message,index) + feedback(message.effect) +
        (message.contactEffects?.length?'<div class="xc-when">'+esc(message.contactEffects.join(' · '))+'</div>':'') +
        (message.relationReason || message.noRelationChange ? '<div class="xc-when">' + esc(({
          repeated: { en:'This tone already affected your relationship today.', fr:'Ce ton a déjà affecté la relation aujourd’hui.',
            es:'Este tono ya afectó a la relación hoy.', pt:'Este tom já afetou a relação hoje.',
            de:'Dieser Ton hat die Beziehung heute schon beeinflusst.', ar:'أثرت هذه النبرة على العلاقة اليوم بالفعل.' },
          'daily-limit': { en:'Daily relationship limit reached.', fr:'Plafond de relation atteint pour la journée.',
            es:'Límite diario de relación alcanzado.', pt:'Limite diário da relação atingido.',
            de:'Tageslimit der Beziehung erreicht.', ar:'تم بلوغ الحد اليومي للعلاقة.' },
          'no-tension': { en:'No tension to repair.', fr:'Pas de tension à apaiser.',
            es:'No hay tensión que resolver.', pt:'Não há tensão para resolver.',
            de:'Es gibt keine Spannung abzubauen.', ar:'لا يوجد توتر يحتاج إلى إصلاح.' }
        })[message.relationReason]?.[locale()] || ({en:'No change to the relationship.',fr:'Aucun changement de la relation.',
          es:'Sin cambios en la relación.',pt:'A relação não mudou.',de:'Keine Änderung der Beziehung.',ar:'لا تغيير في العلاقة.'})[locale()] ||
          'No change to the relationship.') + '</div>' : '') +
        (endOfGroup(message,index) && typeof fmtDateShort === 'function' ? '<div class="xc-when">' + esc(fmtDateShort(message.date)) + '</div>' : '') + '</div>').join('');
      const peer = privateChat.yPeer;
      const fr=locale()==='fr';
      const controls=privateChat.id<0?'':(privateChat.yRival?'<span class="xc-when">'+(fr?'Rivalité':'Rivalry')+'</span>':'')+
        '<button type="button" class="xs-follow ghost sm" data-y-block="'+privateChat.id+'">'+
        (privateChat.yBlocked?(fr?'Débloquer':'Unblock'):(fr?'Bloquer':'Block'))+'</button>';
      const face = privateChat.id===-1?coachFace():privateChat.id>=0&&typeof accountFaceHtml === 'function' ?
        accountFaceHtml({ kind: 'player', id: privateChat.id, name: peer, handle: privateChat.yHandle }, 'xc-head-face') : '';
      return '<div class="xc-top">' + face + '<div class="xc-top-name">' + esc(peer) +
        '</div>'+controls+(privateChat.id<0?'<button class="xs-follow ghost sm" data-action="x-profile" data-key="rlcCoach:'+esc(coachTeam()?.rlcMentalCoach?.id||'')+'">'+esc(contactRole(privateChat.id))+'</button>':'<button class="xs-follow ghost sm" data-action="x-profile" data-key="p' + privateChat.id + '">' +
        (typeof tl === 'function' ? tl('View profile') : 'View profile') + '</button>')+'</div>' + status + '<div class="xc-body rlc-y-chat-history">' +
        messages + '</div>'+(privateChat.yBlocked?'<div class="xc-foot">'+(fr?'Contact bloqué':'Contact blocked')+'</div>':'<form class="xc-foot rlc-y-dm-form" data-y-id="' + privateChat.id +
        '"><input type="hidden" name="intent" value="auto">' + tones +
        '<div class="rlc-y-dm-input-row"><input class="xc-input" name="message" aria-label="' + tr(15) +
        '" placeholder="' + tr(15) + '" maxlength="400" required><button type="submit" class="xc-send">' + tr(2) + '</button></div></form>');
    };
  document.addEventListener('input',event=>{
    if(!event.target.matches?.('.rlc-y-find'))return;
    const q=event.target.value.trim().toLowerCase(),box=event.target.nextElementSibling;
    box.innerHTML=q?(S.career.players||[]).filter(p=>!p.retired&&p.id!==S.career.userPlayerId&&p.name?.toLowerCase().includes(q)).slice(0,20)
      .map(p=>'<button class="xc-row rlc-y-dm" data-y-id="'+Number(p.id)+'">'+esc(p.name)+'</button>').join(''):'';
    for(const row of box.parentElement.querySelectorAll(':scope > .xc-row'))row.style.display=q?'none':'';
  });
  function showPrivateChat() {
    xView = 'chat';
    render();
    const view = document.querySelector('.rlc-y-chat-history');
    if (view) view.scrollTop = view.scrollHeight;
  }

  async function refreshPrivateContacts() {
    const serial=++listSeq;
    const result = await action('dm-list', 0, '');
    if(result&&serial===listSeq){
      const changed=result.yContacts.some(p=>p.blocked&&!blocked(p.id));
      privateContacts=result.yContacts;paintUnread();
      if(changed&&typeof xView!=='undefined'&&xView!=='chat'&&document.querySelector('[data-action="x-go"][data-view="home"]')&&!document.querySelector('input:focus,textarea:focus'))render();
    }
  }

  const coachTeam=()=>S.career?.teams?.find(t=>t.id===S.career.userTeamId);
  const coachFace=()=>'<span class="ydm-coach">'+(window.rlcStaffFace?.(coachTeam()?.rlcMentalCoach?.id)||'')+'</span>';
  const contactRole=id=>id===-1?'Coach · '+(coachTeam()?.name||''):'';

  window.rlcOpenYContact=async id=>{
    syncOwner();
    if(typeof officeOpen!=='undefined')officeOpen=false;
    if(typeof bigList!=='undefined')bigList='x';
    if(typeof windowJustOpened!=='undefined')windowJustOpened=true;
    await openDm(id);
  };
  async function openDm(id){
    const key=id===-1?'coach':'p'+id;
    const token=++generation;
    if(!privateContacts.some(p=>p.id===id)||privateContacts.some(p=>p.id===id&&p.unread)||S.career?.playerTalk?.unread?.[key]||S.career?.careerChat?.threads?.[key]?.unread)
      await action('dm-seen',id,'');
    if(token!==generation)return;
    const [result]=await Promise.all([action('dm-read',id,''),refreshPrivateContacts()]);
    if(!result || token!==generation)return;
    privateChat={...result,id};
    // Incoming messages are already delivered. Opening a thread is read-only.
    showPrivateChat();
  }
  document.addEventListener('keydown', event => {
    const row = event.target.closest?.('.xc-row.rlc-y-dm');
    if (!row || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    row.click();
  });

  document.addEventListener('submit', async event => {
    const form = event.target;
    if (form.matches('.rlc-y-dm-form')) {
      event.preventDefault();
      const id = Number(form.dataset.yId);

      event.stopImmediatePropagation();
      if(sending || !form.querySelector('[name="message"]').value.trim())return;
      sending=true;
      const sendButton=form.querySelector('button[type="submit"]');
      const input=form.querySelector('[name="message"]');
      input.readOnly=true;
      if(sendButton){sendButton.disabled=true;sendButton.textContent='…'}
      const token=generation;
      try{
        const value=input.value.trim();
        const key=window.rlcAiEnabled?.() && !S.career?.pendingMatch && !S.drills?.running ?
          (window.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)):undefined;
        const sent=await action('dm-send',id,value,form.querySelector('[name="intent"]')?.value,key);
        if(!sent)return;
        const reply=key?sent.yMessages.find(m=>m.replyKey===key)||sent.yMessages.at(-1):sent.yMessages.at(-1);
        if(key && reply?.replyKey===key){
          enqueue(sent,id,value,reply,key);
        }
        if(token!==generation)return;
        privateChat={...sent,id};
        const contact={id,name:sent.yPeer,handle:sent.yHandle,date:reply?.date,preview:reply?.text,replyKey:reply?.replyKey};
        privateContacts=[contact,...privateContacts.filter(p=>p.id!==id)];
        showPrivateChat();
        document.querySelector('.rlc-y-dm-form .xc-input')?.focus();
      }finally{
        sending=false;
        input.readOnly=false;
        if(sendButton){sendButton.disabled=false;sendButton.textContent=tr(2)}
      }
    }
  },true);
  const draftText = {
    en:['Hey, how are you doing?', 'I respect the work you put in today.', 'Thanks for having my back today.', 'Think the ball owes us an apology.', 'We’ve got the next one. Let’s go!', 'I’m feeling good about our next series.', 'You cost us that game. We need to talk.', 'Sorry for how I spoke to you.'],
    fr:['Salut, comment ça va ?', 'Je respecte le travail que tu as fait aujourd’hui.', 'Merci de m’avoir couvert aujourd’hui.', 'Je crois que le ballon nous doit des excuses.', 'On prend la prochaine. Allez !', 'Je le sens bien pour la prochaine série.', 'Tu nous as fait perdre. Il faut qu’on en parle.', 'Désolé de t’avoir parlé comme ça.'],
    es:['Hola, ¿qué tal?', 'Respeto tu esfuerzo de hoy.', 'Gracias por cubrirme hoy.', 'Creo que el balón nos debe una disculpa.', '¡Vamos a por la siguiente!', 'Me siento bien para la próxima serie.', 'Nos costaste el partido. Tenemos que hablar.', 'Perdón por cómo te hablé.'],
    pt:['Olá, como estás?', 'Respeito o teu esforço de hoje.', 'Obrigado por me cobrires hoje.', 'Acho que a bola nos deve um pedido de desculpas.', 'Vamos ganhar a próxima!', 'Estou confiante para a próxima série.', 'Fizeste-nos perder. Temos de falar.', 'Desculpa pela forma como falei contigo.'],
    de:['Hey, wie geht es dir?', 'Ich respektiere deinen Einsatz heute.', 'Danke, dass du mich heute abgesichert hast.', 'Der Ball schuldet uns wohl eine Entschuldigung.', 'Das nächste holen wir uns!', 'Ich bin zuversichtlich für die nächste Serie.', 'Du hast uns das Spiel gekostet. Wir müssen reden.', 'Entschuldige, wie ich mit dir geredet habe.'],
    ar:['مرحبًا، كيف حالك؟','أحترم جهدك اليوم.','شكرًا لأنك ساندتني اليوم.','أظن أن الكرة مدينة لنا باعتذار.','سنفوز بالمباراة القادمة!','أنا واثق قبل السلسلة القادمة.','تسببت في خسارتنا. علينا أن نتحدث.','آسف على الطريقة التي تحدثت بها معك.']
  };
  document.addEventListener('click', async event => {
    const btn=event.target.closest?.('[data-press-verify]');
    if(btn){
      if(btn.disabled)return;
      const save=S.saveId;
      btn.disabled=true;
      try{
        const reply=await window.hub.setDayNote({day:'rlc-media/v1',text:btn.dataset.pressVerify});
        if(save===S.saveId&&reply?.ok){S={...S,...reply};render()}
      }finally{btn.disabled=false}
      return;
    }
    const toggle=event.target.closest?.('[data-y-block]');
    if(toggle&&privateChat&&Number(toggle.dataset.yBlock)===privateChat.id){
      event.preventDefault();event.stopImmediatePropagation();
      const id=privateChat.id,block=!privateChat.yBlocked,token=generation;
      toggle.disabled=true;
      try{
        if(await action('dm-block',id,block?'block':'unblock')){
          if(block)for(const [key,job] of pending)if(job.id===id)pending.delete(key);
          if(generation===token)await openDm(id);
        }
      }finally{toggle.disabled=false}
      return;
    }
    const retry=event.target.closest?.('[data-retry-dm]');
    if(retry&&privateChat){
      event.preventDefault();event.stopImmediatePropagation();
      const key=retry.dataset.retryDm;
      const i=privateChat.yMessages.findIndex(m=>!m.initiated&&!m.initiative&&m.awaitingAI&&m.replyKey===key);
      if(i<1||pending.has(key))return;
      const messages=privateChat.yMessages.slice(0,i+1);
      enqueue({...privateChat,yMessages:messages},privateChat.id,messages[i].initiative||messages[i-1].text,messages[i],key,true);
      showPrivateChat();
      return;
    }
    const emojiButton=event.target.closest?.('.ydm-emoji');
    if(emojiButton){
      event.preventDefault();event.stopImmediatePropagation();
      const bar=emojiButton.closest('.ydm-reactions'),chat=privateChat;
      const index=Number(bar.dataset.i),message=chat?.yMessages[index];
      if(!message||message.mine||bar.dataset.busy)return;
      const emoji=message.reaction===emojiButton.dataset.emoji?'':emojiButton.dataset.emoji;
      const {uid,date,text:body}=message;
      bar.dataset.busy='1';
      try{
        const ok=await action('dm-react',chat.id,'','auto',undefined,{index,uid,date,body,emoji});
        if(!ok||privateChat?.id!==chat.id)return;
        const pos=uid?privateChat.yMessages.findIndex(m=>m.uid===uid):index;
        const current=privateChat.yMessages[pos];
        if(!current||current.text!==body||current.date!==date)return;
        current.reaction=emoji;
        const target=document.querySelector('.rlc-y-chat-history .ydm-reactions[data-i="'+pos+'"]');
        if(target)target.outerHTML=reactionBar(current,pos);
      }finally{delete bar.dataset.busy}
      return;
    }
    const toneButton = event.target.closest?.('.rlc-y-dm-tone');
    if (toneButton) {
      const form = toneButton.closest('.rlc-y-dm-form');
      const index = Number(toneButton.dataset.yTone);
      const drafts = draftText[locale()] || draftText.en;
      if (!form || !drafts[index]) return;
      const field = form.querySelector('[name="message"]');
      field.value = drafts[index];
      form.querySelector('[name="intent"]').value = ['auto','respect','thanks','joke','hype','cocky','conflict','apology'][index];
      for (const option of form.querySelectorAll('.rlc-y-dm-tone')) {
        const active = option === toneButton;
        option.classList.toggle('on', active);
        option.setAttribute('aria-pressed', String(active));
      }
      field.focus();
      field.setSelectionRange?.(field.value.length, field.value.length);
      if (!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches && typeof field.animate === 'function') {
        field.getAnimations?.().forEach(animation => animation.cancel());
        field.animate([{ opacity: 0.35, transform: 'translateY(3px)' }, { opacity: 1, transform: 'translateY(0)' }],
          { duration: 180, easing: 'cubic-bezier(.2,.7,.25,1)' });
      }
      return;
    }

    if(event.target.closest?.('.rlc-y-dm')){
      event.preventDefault();
      event.stopImmediatePropagation();
      syncOwner();
      return openDm(Number(event.target.closest('.rlc-y-dm').dataset.yId));
    }
    if(event.target.closest?.('.xc-row,[data-action="x-go"],[data-action="x-profile"],.xs-close')){
      generation++;
      privateChat=null;
    }
    if(S.career?.mode==='player' && event.target.closest?.('[data-action="x-go"][data-view="chat"]')){
      await refreshPrivateContacts();
      if(xView==='chat')render();
    }
  },true);
  const styles=document.createElement('style');
  styles.textContent=` 
    .xs .ydm-coach,.xs .ydm-coach>*{display:block;width:42px!important;height:42px!important;flex:none;border-radius:50%;overflow:hidden;object-fit:cover}
    .xs .ydm-coach img{width:100%;height:100%;object-fit:cover}
    .xs .rlc-y-find{width:calc(100% - 24px);margin:12px;padding:8px 12px;border:1px solid var(--rule);border-radius:18px}
    .xs .rlc-y-found button{width:100%;padding:12px;background:transparent;color:inherit}
    .xs .rlc-typing{display:flex;align-items:center;gap:7px;color:var(--text-dim,#bac9da);font-size:.87em;padding:6px 0}
    .rlc-typing span{display:inline-flex;gap:3px}
    .rlc-typing i{background:var(--accent,#92c9ed);width:5px;height:5px;border-radius:50%}
    @media(prefers-reduced-motion:no-preference){
      .rlc-typing i{animation:rlcTyping 1.05s ease-in-out infinite}
      .rlc-typing i:nth-child(2){animation-delay:.14s}.rlc-typing i:nth-child(3){animation-delay:.28s}
    }
    @keyframes rlcTyping{0%,60%,100%{opacity:.42;transform:none}30%{opacity:1;transform:translateY(-3px)}}
  `+
    '.rlc-y-repost-check{font-weight:bold}.rlc-y-reply-form,.rlc-y-dm-form{display:flex;gap:8px;margin-top:8px}' +
    '.rlc-y-reply-form .xc-input,.rlc-y-dm-form .xc-input{flex:1;min-width:0}.rlc-y-dm-form{flex-direction:column;align-items:stretch}.rlc-y-dm-input-row{display:flex;gap:8px}' +
    '.rlc-y-dm-tones{display:flex;flex-wrap:wrap;gap:6px;margin:0}.rlc-y-dm-tone{white-space:nowrap}' +
    'body .rlc-y-dm-tones.fallback .rlc-y-dm-tone{border-radius:999px;padding:4px 13px;font:inherit;font-size:var(--f-small,.78rem);font-weight:700;border:1px solid var(--rule,#8885);color:var(--text,inherit);background:transparent;cursor:pointer}' +
    'body .rlc-y-dm-tones.fallback .rlc-y-dm-tone.on{background:var(--text,#252525);color:var(--panel,Canvas);border-color:transparent}' +
    '.rlc-y-chat-history .xc-msg{position:relative}.ydm-seen{font-size:12px;color:var(--accent,#92c9ed);margin:3px 4px 0}.ydm-stamp,.ydm-reactions summary{border-radius:16px;background:var(--panel,#223144);border:1px solid var(--rule,#42566b);padding:2px 6px;line-height:18px;font-size:15px}.ydm-stamp{margin:-3px 5px 2px;z-index:1;display:inline-flex;align-items:center;box-shadow:0 2px 6px #0003}.ydm-reactions:not([open]) summary:has(svg){opacity:.85}.xc-msg:hover .ydm-reactions summary:has(svg),.ydm-reactions:focus-within summary:has(svg){opacity:1}'+
    '.ydm-reactions{display:flex;align-items:center;margin-top:3px;max-width:100%;color:var(--accent,#92c9ed)}.ydm-reactions summary{display:inline-flex;align-items:center;cursor:pointer;list-style:none;vertical-align:middle}.ydm-reactions summary::-webkit-details-marker{display:none}.ydm-reactions summary:has(svg){opacity:.6;background:none;border-color:transparent}.ydm-reactions[open] summary,.xc-msg:hover .ydm-reactions summary{opacity:1}.ydm-reactions[open] span{display:inline-flex;flex-wrap:wrap;vertical-align:middle;gap:2px;padding:3px;margin-left:4px;background:var(--panel,#223144);border-radius:18px}'+
    'html body .xs button.ydm-retry{background:transparent!important;color:var(--accent,#92c9ed)!important;border:1px solid currentColor!important;padding:6px 12px!important;border-radius:16px!important;cursor:pointer}'+
    'html body .xs .ydm-reactions .ydm-emoji{font:17px "Segoe UI Emoji",sans-serif!important;line-height:30px!important;min-width:30px!important;width:30px!important;height:30px!important;padding:0!important;border:0!important;border-radius:50%!important;background:transparent!important;cursor:pointer}html body .xs .ydm-reactions .ydm-emoji:is(:hover,:focus-visible,[aria-pressed=true]){background:var(--accent,#92c9ed)!important}'+
    '@keyframes ydm-next{from{opacity:0}to{opacity:1}} .rlc-y-chat-history{min-height:0;overflow:auto}.rlc-y-dm-form{width:100%}.rlc-y-dm-effect{font-weight:600}' +
    '.rlc-y-relationship{flex:0 0 auto;display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:16px;padding:9px 16px 10px;margin:0;border-bottom:1px solid var(--rule,#8885);background:var(--panel,transparent)}' +
    '.rlc-y-meter{--meter:#8493a0;min-width:0}.rlc-y-meter.low{--meter:#d36e66}.rlc-y-meter.high{--meter:#56a888}.rlc-y-meter.morale.middle{--meter:#c09b60}' +
    '.rlc-y-meter-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;font-weight:700}.rlc-y-meter-value{font-variant-numeric:tabular-nums;font-size:1.2em}' +
    '.rlc-y-meter-value small,.rlc-y-meter-label{font-weight:500;opacity:.75;font-size:.82em}.rlc-y-meter-track{height:5px;margin:4px 0;background:var(--rule,#8885);border-radius:5px;overflow:hidden}' +
    '.rlc-y-meter-track i{display:block;width:var(--level);height:100%;background:var(--meter);border-radius:inherit}' +
    '.xc-row.rlc-y-dm{width:100%;box-sizing:border-box}.xc-row.rlc-y-dm.on{background:color-mix(in srgb,currentColor 14%,transparent)}' +

    'html body .xs .xc-msg.mine .xc-bubble,html body .xs .xc-send{background:var(--accent,#92c9ed)!important;color:var(--navy-1,#112337)!important}'+
    'html body .xs .xc-msg.mine .x-mention{color:inherit!important;text-decoration:underline}.xs .x-mention{cursor:pointer}'+
    'html body .xs .xc-foot .xc-input:focus{border-color:var(--accent)!important;outline:none!important;box-shadow:0 0 0 1px var(--accent)!important}'+
    '.xs .rlc-y-dm-form{box-sizing:border-box;flex:none}.xs .rlc-y-dm-tone.on{background:var(--accent)!important;color:var(--navy-1,#112337)!important}';
  document.head.appendChild(styles);
}

module.exports={installYChat,installYChatUi,createDmRelationships};
