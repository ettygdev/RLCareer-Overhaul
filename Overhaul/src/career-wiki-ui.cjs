'use strict';

function installCareerWikiUi(data, ranked, catalog, camera = {}, equipment = []) {
  if (typeof BIG_LISTS === 'undefined' || typeof homeHtml !== 'function' ||
      document.getElementById('rlc-wiki-style')) return;
  const t = (en,fr) => /^fr\b/i.test(document.documentElement.lang) ? fr : en;
  const name = () => t('Career Wiki','Encyclopédie de carrière');
  const none = '—';
  const date = value => value ? esc(fmtDate(value)) : none;
  const money = value => Number.isFinite(value) ? '$'+value.toLocaleString('en-US') : none;
  // Public competitor names, Esports Earnings Rocket League leaderboard. Save fields take priority.
  const namesByHandle = {
    "m0nkeym00n": "Evan Rogez",
    "rw9": "Saleh Bakhashwin",
    "atomic": "Massimo Franceschi",
    "vatira": "Axel Touret",
    "kiileerrz": "Yazid Bakhashwin",
    "dralii": "Samy Hajji",
    "daniel": "Daniel Piecenski",
    "beastmode": "Landon Konerman",
    "trk511": "Mohammed Alotaibi",
    "atow": "Tristan Soyez",
    "firstkiller": "Jason Corral",
    "yanxnz": "Yan Xisto Nolasco",
    "seikoo": "Enzo Grondein",
    "zen": "Alexis Bernier",
    "alpha54": "Yanis Champenois",
    "exotiik": "Brice Bigeard",
    "jknaps": "Jacob Knapman",
    "chicago": "Reed Wilen",
    "jstn": "Justin Morales",
    "garrettg": "Garrett Gordon",
    "rise": "Finlay Ferguson",
    "kaydop": "Alexandre Courant",
    "squishymuffinz": "Mariano Arruda",
    "chronic": "Nick Iwanski",
    "extra": "Alexandre Paoli",
    "archie": "Archie Pickthall",
    "sypical": "Caden Pellegrin",
    "turbopolsa": "Pierre Silfver",
    "radosin": "Andrea Radovanović",
    "fairypeak!": "Victor Locquet",
    "joreuz": "Joris Robben",
    "apparentlyjack": "Jack Benton",
    "caard": "Gabriel Vieira Cardoso",
    "itachi": "Amine Benayachi",
    "crr": "Cristian Fernández Raigal",
    "joyo": "Joe Young",
    "ayyjayy": "Austin Aebi",
    "oski": "Oskar Gozdowski",
    "oaly": "Ole van Doorn",
    "caiotg1": "Caio Testi da Silva",
    "nwpo": "Hisham Alqadi",
    "ahmad": "Ahmad Abdullah",
    "comm": "Robert Kyser",
    "arsenal": "Tshaka Lateef Taylor Jr",
    "torment": "Kyle Storer",
    "torsos": "Daniel Parsons",
    "retals": "Slater Thomas",
    "noly": "Joseph Kidd",
    "mist": "Nick Costello",
    "violentpanda": "Jos van Meurs",
    "lj": "Logan Wilt",
    "scrubkilla": "Kyle Robertson",
    "nass": "Nassim Bali",
    "lostt": "Gabriel Souza Buzon",
    "juicy": "Charles Sabiani",
    "deevo": "David Morrow",
    "m7sn": "Abdulmohsen Al-Khamis",
    "okhalid": "Khalid Qasim",
    "reysbull": "Victor Duran Parra",
    "gimmick": "Jesus Parra",
    "marc_by_8": "Marc Domingo Ruiz",
    "metsanauris": "Otto Kaipiainen",
    "aztral": "Maello Ernst",
    "rizzo": "Dillon Rizzo",
    "reveal": "Jack LeDuc",
    "fever": "Lachlan Aitchison",
    "diaz": "João Henrique",
    "zach": "Zachary Stone",
    "chausette45": "Thibault Grzesiak",
    "drufinho": "Arthur Langsch Miguel",
    "bananahead": "Jon Anastasakis",
    "rezears": "David Wünsch",
    "ajg": "Lautaro Gusinsky",
    "acronik": "Bruno dos Santos Lopes",
    "amphis": "Luke Riddell",
    "stizzy": "Gaspar Rosalen Andres",
    "atomik": "Sergio Pérez Cortés",
    "hockser": "Colby James",
    "kv1": "Danilo Michelini",
    "dorito": "Ivan Ruiz Jiménez",
    "kassio": "Andy Landais",
    "kronovi": "Cameron Bills",
    "gyro": "Jirair Papazian",
    "ferra": "Victor Francal",
    "relatingwave": "Lucas Rose",
    "yukeo": "Maurice Weihs",
    "kuxir97": "Francesco Cinquemani",
    "aztrø": "Luis Lopes Gomes",
    "kofyr": "Angel Lopez",
    "kamii": "Cameron Ingram",
    "sad": "Roberto de Souza",
    "cheese": "Carlos Aguado",
    "swiftt": "Pedro Lewy Gomes",
    "remkoe": "Remco den Boer",
    "fireburner": "Jayson Nunez",
    "eekso": "Dylan Pickering",
    "superlachie": "Lachlan Gordon",
    "majicbear": "Christopher Acevedo",
    "tox": "Damian Schäfer",
    "catalysm": "Leonardo Christ Ramos",
    "allushin": "Braxton Lagarec",
    "motta": "João Brito Motta",
    "express": "Jonathan Slade",
    "shad": "Facundo Vallerino",
    "tho": "Thomas Binkhorst",
    "wahvey": "Dylan Thanus",
    "fibérr": "Ezequiel Aranda-Lovito",
    "lionblaze": "Hunter Woitas",
    "speed": "Jack Packwood-Clarke",
    "snowyy": "Gareth Spiers",
    "flame": "Jack Pearton",
    "taroco": "Alexandre Reis Pedrogam",
    "eyeignite": "Jordan Stellon",
    "2piece": "Jayden Horton",
    "mawkzy": "Axel Timone",
    "nxghtt": "Olímpio Torres",
    "kaka": "Josh Watters",
    "kash": "Kurtis Cannon",
    "fruity": "Emil Moselund",
    "memory": "Michael Moss",
    "drippay": "Matthew Den-Kaat",
    "cjcj": "Cameron Johns",
    "dreaz": "Andres Jordan",
    "miztik": "David Lawrie",
    "stake": "Marc Bosch Plujà",
    "hocke": "Stephen Hoelbinger",
    "mittaen": "Mitchell Driessen",
    "twiz": "Mohammed Al-Saeed",
    "virtuoso": "Nelson Lasko",
    "scrub": "Ethan Klumpp",
    "mognus": "Joonas Salo",
    "brad": "Pedro Lima",
    "bluey": "Daniel Bluett",
    "maxeew": "Max Ng",
    "freakii": "Sandro Holzwarth",
    "turinturo": "Leonardo Wilson",
    "sosa": "Gianluca Petrozza",
    "greazymeister": "Marius Ranheim",
    "vksailen": "Diego Isla Serrano",
    "bemmz": "Bernardo Siqueira Marta",
    "zez0nix": "Fahad Ahmed",
    "2die4": "David Morgenrood",
    "axb": "Alexandre Bellemare",
    "sphinx": "Nik Aiman Hakim Bin Nik Azhar",
    "arju": "Ario Berdin",
    "droppz": "Guilherme Siqueira",
    "mikeboy": "Mike Verkuijlen",
    "al0t": "Linus Möllergren",
    "buddy": "Alexander Che",
    "rizex": "Riccardo Mazzotta",
    "accro": "Aston Smith",
    "gus": "Angus Hall",
    "hntr": "Hunter Tomeski",
    "ronaky": "Aldin Hodzic",
    "realize": "Shogo Ikeyama",
    "smw": "Osama Al-Humaidan",
    "jacob": "Jacob McDowell",
    "b2sel": "Basel Hisham",
    "zineel": "Kadin Zineelabidine",
    "ghaazi": "Ghazi Al-Otaibi",
    "tawk": "Cohen Hawco",
    "ejby": "William Ejby Lorentzen",
    "ams": "Abdullah Alsubaie",
    "smokez": "Keever Ryan",
    "decka": "Alex Tsoutsouras",
    "tigreee": "Maik Hoffmann",
    "evoh": "Jordan Manley",
    "senzo": "Ahmed Ayed",
    "andy": "Andrew Nolan",
    "ivn": "Ivan Sabri",
    "lct": "Louis Thamrun",
    "paschy90": "Philip Paschmeyer",
    "tander": "Enzo Toledo",
    "kevin": "Kevin Ameye",
    "markydooda": "Mark Exton",
    "lethamyr": "Treyven Robitaille",
    "t7lm": "Fahad Almsabe",
    "rapid": "Jalen Parker",
    "caleb": "Caleb Durrant",
    "zamué": "Samuel Cortés Andrade",
    "wonder": "Nicholas Blackerby",
    "julz": "Tom Jullienne",
    "klassux": "Jason Klass",
    "m7md": "Mohammad Almutairi",
    "percy": "Oliver Ortiz",
    "venom": "Yahya Alghamdi",
    "siki": "Christopher Magee",
    "ayjacks": "Jackson Carter",
    "shock": "Nathan Frommelt",
    "corruptedg": "Gabriel Vallozzi",
    "luiisp": "Luis Puente Peña",
    "wisty": "Celso Souza",
    "sweaty": "Joshua Kleynhans",
    "tristn": "Tristan Roberts",
    "darth": "Ethan Deysel",
    "nadr": "Nadr Alqahtani",
    "pirates": "Carter Tschumper",
    "dmentza": "Raúl Palazuelos Villarraga",
    "paarth": "William Crews",
    "tcorrell": "Tristian Correll",
    "suspect": "Mohammed Hamad",
    "crispy": "Shaun Tafara Murindagomo",
    "saizen": "Thiméo Corcuff",
    "tehqoz": "Oscar Arco",
    "buzz": "Buzz Krager",
    "dappur": "Chris Mendoza",
    "royales": "Matheus Rodrigues da Silva",
    "nush": "Muath Alotaibi",
    "pan": "Sebastián Parra Castillo",
    "toastie": "Eli Nichols",
    "rehzzy": "Kieran Hogan",
    "creamz": "Gwil Muir",
    "snipjz": "André Da Silva Mendonça",
    "parka": "Jovan Richet",
    "math": "Matheus Gonçalves",
    "gunz": "Brayden Keith",
    "forece": "Léo Boulon",
    "flakes": "Hrant Yakoub",
    "toxiic": "Ben Salmon",
    "tadpole": "Euan Ingram",
    "rolldizz": "Raul Diaz",
    "shorez": "Tai Kibble",
    "justuszzz": "Justus Zielhuis",
    "kinseh": "Sukhpartik Kahlon",
    "rix_ronday": "Rix Ronday",
    "reticence": "Isaac Stecker",
    "tempoh": "Christian Mortensen",
    "simas": "Simas Gurskis",
    "maestro": "Nicolai Bang",
    "trook": "Turki Al-Harbi",
    "zenulous": "Aidan Hui",
    "fiv3up": "Logan Seaman",
    "alphakep": "Austin Kepner",
    "zanejackey": "Christopher Jacobs",
    "ballerrees": "Joshua Tng",
    "karma": "Jaime Bickford",
    "pzy": "Nicolas Steinhauser",
    "drknown": "Turky Alhajlah",
    "sea-bass": "Sebastian Becerra",
    "breezi": "George Rusiecki",
    "aqua": "Christopher Campbell",
    "finn": "Finn Mawer",
    "oscillon": "Maarten van Zee",
    "pj": "Diogo Sanches Ferme",
    "satthew": "Matthew Ackermann",
    "osm": "Gabríel Sindri Benediktsson",
    "noxes": "Aaron Cadiz",
    "skillsteal": "Niel-Robèrt Burger",
    "oath": "Arlin Burns",
    "flitz": "Dylan Taussig",
    "hibbs": "Joseph Hibbert",
    "sizz": "Emiliano Benny",
    "suco": "Maurício Dalavia",
    "yujin": "Liam Daillac",
    "davitrox": "David Gárate Valdebenito",
    "night": "Eli Price",
    "zps": "Anthony Perez",
    "kamz": "Kamran Naidoo",
    "furlashh": "Caden Shimazawa",
    "renan": "Renan Rossi de Oliveira",
    "walcott": "Daniel Hawkeswood",
    "cobbo": "Jacob Blacker",
    "haberkamper": "Bruno Haberkamp",
    "torres8232": "Pablo Torres",
    "cam": "Cameron Barker",
    "leodkn": "Leonardo de Jesus",
    "burn": "Shoki Minamigawa",
    "frosty": "Kenneth Walz",
    "klaus": "Jonathan Eduardo",
    "snaski": "Nicolai Vistesen Andersen",
    "compact": "Zeno Sterkens",
    "laxin": "Ivason Tavai",
    "aris": "Daniel S.",
    "jordan": "Daniel Bholla",
    "boritob": "Boris Pieper",
    "umbroken": "Lucas Fierro",
    "firefoxd": "Antônio Schilling Júnior",
    "ovampierz": "Abdullah Al-Ruwaili",
    "lunatic": "Masato Watanabe",
    "leoro": "Pablo León Briones",
    "godsmilla": "Leon Mares",
    "lunr": "Youvi Singh",
    "jpow": "Jacob Powell",
    "ahduhm": "Adam Gehman",
    "mikan": "Shun Yokota",
    "revezy": "Joshua Wright",
    "growlii": "Joseph Caffrey",
    "ianpinheiro": "Gabriel Pinheiro",
    "kns": "Kaique Notare Silva",
    "ops": "Mohammad Aljabr",
    "crn": "Cauã Cerione",
    "kérian": "Kérian Candolfi",
    "mock": "Bailey Bedford",
    "money": "Johnny Cambunga",
    "matter": "Matt Ehresman",
    "giuk": "Giuliano De Lillo",
    "folly": "Lucas Folly",
    "hyderr": "Giovanni Spagnuolo",
    "cryptic": "Ethan Platt",
    "jake": "Jake Edwards",
    "mectos": "Jack Privitera",
    "dead": "Lorenzo Tongiorgi",
    "forky": "Carson Howard",
    "chrome": "Robert Gomez",
    "xpurt": "Jason Nwokedi",
    "tenhow": "Tenhou Igushi",
    "s5-cosmic": "Alixandrew Molina",
    "yazeed": "Yazeed Alharbi",
    "spydoge": "Blake Evans",
    "davinsano": "Davi Silva Chaves",
    "angel": "Jarret Birch",
    "jazii": "James Janzen",
    "pndh": "Owen Young",
    "wondamike": "Michael Santoriello",
    "fsol": "Faisal Abdullah",
    "werty": "Umar Rasool",
    "repi": "Felipe Pereira Chaves",
    "mesho": "Mishal Alqahtani",
    "o0vvl": "Faisal Alaulaqi",
    "shadey": "Nathan Logan",
    "rysfox": "Jovinson Frankinioulle",
    "delta": "Robbie Zager",
    "jwismont": "Jake Wismont",
    "nico": "Nico Majgren",
    "noahsaki": "Noah Gillespie",
    "calix": "Gian Luca Bruder",
    "ivan": "Ivan Vega Ramírez",
    "yand": "Yan Dias",
    "sikii": "Alexander Karelin",
    "mozzarella": "Charles Magniez",
    "rmn": "Roman Palmieri Araya",
    "wiiilooo": "Enzo Tremblay",
    "ix": "Abdulmalik Mohammad",
    "lachinio": "Brandon Lachin",
    "happymeal": "David du Plessis",
    "fahad": "Fahad Ali",
    "impressive": "Bandar Al-Shaikh",
    "hatem": "Hatem Alotaibi",
    "vortexioz": "Andrew Barnes",
    "alex161": "Alex Ernst",
    "fades": "Yasar Alpay",
    "maru": "Itsuki Fukuda",
    "primethunder": "Ronin D'Auria",
    "rxii": "Raimon Falgueras Torrent",
    "vfbi": "Saqr Al-Hayyan",
    "sebadam": "Sebastian Adamatzky",
    "lunar": "Josh Vannoy",
    "polar": "Daniel Rees",
    "gnagflow06": "Alexander Böttcher",
    "slayer": "Blade Taylor",
    "2fast": "Kyle Pressley",
    "turtle": "Issac App",
    "requiem": "William Hutchinson",
    "chippy": "Dan Hypher",
    "mummisnow": "Mohammed Salameh",
    "cosmicflippy": "Kai Hickey",
    "shakahron": "Mitchell Johnson",
    "druee": "Andrew Prill",
    "eliakimza": "Eliakim Foster",
    "tool": "Ryan Futral",
    "nitrous": "Zander Shah",
    "adverse": "Cesar Rea",
    "freshness": "Martin Totev",
    "alraz": "Alex Raczynski",
    "dbanq": "Dylan Windebank",
    "abscrazy": "Abhai Ponna",
    "cheerio": "Daniel Björklund",
    "matt": "Matt Dixon",
    "gawfs": "Ollie Taylor",
    "zeddo": "Florian Rahden",
    "patty": "Brendan Sullivan",
    "leduck": "Maclean Rees",
    "nielskoek": "Niels Kok",
    "gramma": "Kevin Grammatica",
    "velocity": "Adam Jackson",
    "samba": "Camden Johnson",
    "blue": "Kel Joe Ang",
    "motion": "William O'Connor",
    "sadjunior": "Kais Zehri",
    "busse": "Brian Busse",
    "ekon": "Thomas Chenel",
    "jweyts": "Jochen Weyts",
    "skyline": "Kevin Carvalho",
    "clayx": "Alejandro Carbonero",
    "misery": "Martin Gil",
    "nachitow": "Nacho Gimenez",
    "matix": "Matheus Rodrigues",
    "fabso": "Fabian Buß",
    "skillz": "Shawn Young",
    "carca": "Javier Caballero Laguna",
    "insolences": "Trevor Carmody",
    "bullzzeye": "Shawn Bailey",
    "creamyy": "Joakim Scheelhardt",
    "hawk": "Connor Baldock",
    "willie": "Rakan Alajmi",
    "duckz": "Millie Ward",
    "valt": "Valter Junior",
    "bella": "Isabella Williams",
    "azapatos": "Alexander Franco",
    "luke": "Luccas Oyarce",
    "kraziks": "Trentin Wade",
    "bambii": "Marcello Aedo",
    "kaizen": "Sahid Zaiffy",
    "courtney": "Courtney Johnson",
    "stokelyy": "Paulie Santoro",
    "nytrodryft": "Ben Christianson",
    "pwndx": "Kasper Nielsen",
    "wellace": "Kody Richards",
    "cavemanben": "Benjamin Bliss",
    "mat": "Mathieu J.",
    "sqqp": "Rayan Bawazir",
    "crimson": "Bella Selwood",
    "alpe": "Arthur Almeida Pereira",
    "life": "Trevor L.",
    "bunnydummy": "Ali Madari",
    "astro": "Ty Bullinger",
    "tango": "Mustafa Alshaik",
    "nuqqet": "Giacomo Tripi",
    "resonal": "Liam Oberg",
    "pryyme": "Pierre Binet",
    "ty": "Ty Helewa",
    "davoof": "Davide Lo Cicero",
    "hazo": "Vincent Romo",
    "stvn": "Sophie Stevenson",
    "dudewiththenose": "Trevor Hannah",
    "lohtek": "Logan LeJeune",
    "shadow": "Daniel Manso",
    "radoko": "Josh Ruiz Radtke",
    "elomarmaton": "Omar Alba",
    "arceon": "Umer Majiet",
    "fefe": "Fernando Huizar",
    "spratt": "Jack Woodacre",
    "eviil42": "Ali Alshehri",
    "topcheese": "John Merendino",
    "txmper": "Tim Holland",
    "elexit": "Alexis Sevré",
    "squigly": "Muhammad Afiq",
    "ripoopi": "Dika Utama",
    "tinny": "Jamie Sparkes",
    "friction": "Alex Van Der Merwe",
    "stealth": "Carson Caruthers",
    "scream": "Dejan Ljubičić",
    "creed": "Salvatore B.",
    "dansku": "Daniel Valtanen",
    "asn_rubiix": "Rubén Santana Navarro",
    "jup": "Julian Lærkerød",
    "ficeo": "Jassen Sandrio",
    "ne0n": "Ramon Obermann",
    "sigms": "Isaac Cooper",
    "charlieb": "Charlie Bird",
    "jruss": "Jacob Clarkson",
    "nasty": "Elliott Parry",
    "talliebird": "Talynn Brandon",
    "comp": "Josh Byrne",
    "rexo": "Nicklas Brix",
    "lucas06": "Lucas Agripino",
    "dumbo": "Phillip Donachie",
    "pluvo": "Lewis Down",
    "guh": "Garrett Wright",
    "garenn": "Garen Havanjian",
    "vorce": "Joshua McGrath",
    "faisal": "Faisal Alghamdi",
    "nesscoff": "Fernando Cázares Vargas",
    "wee_casper": "Logan Mac Intosh",
    "seeb": "Sebastian Ferrada Falch",
    "fire": "Ali Taherkhan",
    "mech": "Rafael Franco",
    "moses": "Caleb Nichols",
    "kevinacho": "Kevin Cardozo",
    "nerve": "Nabarun Tamang",
    "yukiss": "Clément Pardonche",
    "lasa": "Diego Sala Garrigos",
    "shadi": "Shadi Althaqafi",
    "timi": "Timi Falodun",
    "helix": "Chase Koger",
    "durtho": "Emiliano Flores",
    "lubey": "Benny Lube",
    "pigeon": "Diego Magallanes",
    "rez": "Faisal Al-Baqami"
  };
  const identity = p => p.realName || [p.firstName,p.lastName].filter(Boolean).join(' ') ||
    (p.real && !p.custom && namesByHandle[p.name.toLowerCase().replace(/[\s.]/g,'')]) || '';
  const lookup = (items,id) => items?.find(item=>String(item.id)===String(id));
  const link = (type,id,label) => '<button type="button" class="rlc-wiki-link" data-wiki-'+type+'="'+esc(String(id))+'">'+esc(label)+'</button>';
  function teamLink(id,season,label) {
    const team=lookup(C().teams,id);
    const title=label || season?.clubs?.[id] || team?.name || none;
    return team ? link('team',id,title) : esc(title);
  }
  const clean = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const metrics = [['goals','Goals','Buts'],['assists','Assists','Passes'],['saves','Saves','Arrêts'],
    ['shots','Shots','Tirs'],['demos','Demos','Démos'],['points','Score','Score'],['mvps','MVP','MVP']];
  let section = 'players', search = '', page = 0, selected = '', article = 'overview', save, current, cached;

  function seasons() {
    if (current !== C()) { current = C(); cached = data.competitions(current); }
    return cached;
  }
  const coachList = () => [...(catalog.profiles || []),...(C().rlcCoaches?.customProfiles || [])];
  const handle = value => clean(value).replace(/[^a-z0-9]/g,'');
  const rankedPerson = name => [...(C().players || []), ...ranked.extras(C())]
    .find(player => handle(player.name) === handle(name));
  const club = (id, season) => season?.clubs?.[id] || teamById(id)?.name || none;
  const photo = player => typeof faceHtml === 'function' ? faceHtml(player.name,player.id,'rlc-wiki-photo') : '';
  const row = cells => '<tr>' + cells.map(cell => '<td>' + cell + '</td>').join('') + '</tr>';
  const grid = (head, rows) => '<div class="rlc-wiki-scroll"><table class="tbl"><thead><tr>' +
    head.map(label => '<th scope="col">' + label + '</th>').join('') +
    '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div>';
  const open = (id, label) => '<button type="button" class="rlc-wiki-link" data-wiki-open="' + esc(id) + '">' + esc(label) + '</button>';
  const eventKey = (season,event) => season.season + ':' + event.id;
  const noData = () => '<p class="rlc-wiki-muted">' + t('No recorded data.','Aucune donnée enregistrée.') + '</p>';
  const heading = label => '<h3>' + label + '</h3>';
  const countries = nation => nation && typeof nationText === 'function' ? nationText(nation) : nation;
  const tuple = (k,v) => v == null || v === '' ? '' : '<div><dt>' + k + '</dt><dd>' + esc(v) + '</dd></div>';
  const source = href => typeof href === 'string' && /^https:\/\//.test(href)
    ? '<a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + t('Source profile','Fiche source') + '</a>' : '';

  function rankedTable(player) {
    return grid([t('Playlist','File'),t('Rank','Rang'),'MMR',t('Peak MMR','MMR max.'),t('Games','Matchs'),t('Source','Source')],
      [1,2,3].map(mode => {
        const { mmr,source,observedOn } = ranked.rating(C(),player,mode);
        const { title,division } = ranked.rankDetails(mmr,mode);
        const history = C().rlcRanked;
        const records = player.id === C().userPlayerId ? [history?.queues?.[mode]] :
          [history?.simulated?.[player.id]?.[mode],history?.played?.[player.id]?.[mode]];
        const games = records.reduce((sum,record) => sum+(record?.wins || 0)+(record?.losses || 0),0);
        const numeral = [null,'I','II','III','IV'][division];
        return row([mode+'v'+mode,esc(title+(numeral?' Division '+numeral:'')),mmr,ranked.peak(C(),player,mode),
          games,
          source === 'observed' ? t('Observed','Observé') + ' · ' + esc(observedOn)
            : source === 'estimated' ? t('Estimated','Estimé') : t('Career','Carrière')]);
      }));
  }

  function playerStats(player) {
    const rows = data.stats(C(),player);
    const seasonRow = rows.find(stats => Number(stats.season) === C().season);
    if (seasonRow && player.season?.mvps != null) {
      seasonRow.totals = {...seasonRow.totals,mvps:player.season.mvps};
      seasonRow.coverage = {...seasonRow.coverage,mvps:player.season.games};
    }
    const show = (stats, key) => {
      const total = stats.totals?.[key], count = stats.coverage?.[key];
      if (!Number.isFinite(total) || !count) return none;
      const mark = key === 'demos' && stats.estimatedDemos ? '†' : '';
      return total + mark + (key === 'mvps' ? '' : ' <small>('+ (total/count).toFixed(2) + ')</small>');
    };
    return grid([t('Season','Saison'),t('Games','Manches'),...metrics.map(([,en,fr]) => t(en,fr)),t('Shot %','Précision')],
      rows.map(stats => row([stats.season ?? t('All time','Toute la carrière'),stats.games || none,
        ...metrics.map(([key]) => show(stats,key)),
        stats.accuracy?.[1] ? (100*stats.accuracy[0]/stats.accuracy[1]).toFixed(1)+'%' : none]))) +
      '<p class="rlc-wiki-muted">' + t('Per-game averages use recorded games. † Includes estimated demos.','Les moyennes utilisent les manches renseignées. † Démos en partie estimées.') + '</p>';
  }

  function eventLink(season,event) {
    return '<button type="button" class="rlc-wiki-link" data-wiki-event="'+esc(eventKey(season,event))+'">'+esc(event.name)+'</button>';
  }
  function lastSeries(event,team) {
    const result = event.results.findLast(entry => entry.home===team || entry.away===team);
    if (!result) return null;
    return result.home===team ? { us:result.homeWins, them:result.awayWins, rival:result.away }
      : { us:result.awayWins, them:result.homeWins, rival:result.home };
  }

  function awardTable(achievements, personal) {
    if (!achievements.length) return noData();
    return grid([t('Date','Date'),t('Place','Place'),t('Circuit','Circuit'),t('Event','Événement'),
      t('Club','Club'),t('Last series','Dernière série'),t('Club prize','Dotation du club'),
      ...(personal ? [t('Personal share','Part personnelle')] : [])],
      achievements.slice().sort((a,b)=>String(b.event.end || '').localeCompare(String(a.event.end || '')))
        .map(({season,event,placing,share}) => {
          const last = lastSeries(event,placing.team);
          const badge = '<strong class="rlc-wiki-place" data-place="'+esc(placing.place)+'">'+esc(placing.place)+'</strong>';
          return row([date(event.end),badge,esc(event.kind || none),eventLink(season,event),teamLink(placing.team,season),
            last ? esc(last.us+'–'+last.them+' · '+club(last.rival,season)) : none,
            money(placing.prize),...(personal ? [money(share)] : [])]);
        }));
  }

  function settings(player) {
    const profile = player.real && camera.profiles?.find(([handle]) => clean(handle) === clean(player.name));
    const gear = [];
    for (const team of C().teams || []) for (const [key,en,fr,choices] of equipment) {
      const active=team.rlcLoadouts?.[player.id]?.[key];
      const bought=team.rlcPurchasedGear?.[player.id]?.[key] || [];
      for (const i of new Set([...bought,active])) {
        if (!(i>0) || !choices[i]) continue;
        const [brand,model]=choices[i];
        gear.push(row([teamLink(team.id),t(en,fr),esc(brand+' '+model),
          team.id===player.teamId && i===active ? t('Equipped','Équipé') : none]));
      }
    }
    const names = [t('FOV','Champ de vision'),t('Height','Hauteur'),t('Angle','Angle'),t('Distance','Distance'),
      t('Stiffness','Rigidité'),t('Swivel','Pivotement'),t('Transition','Transition')];
    return heading(t('Camera settings','Paramètres caméra')) +
      (profile ? grid(names,[row(profile.slice(1).map(esc))])+'<p class="rlc-wiki-muted">'+
        esc(camera.checked || '')+' · '+source(camera.source)+'</p>' : noData()) +
      heading(t('Career hardware','Matériel en carrière')) +
      (gear.length ? grid(['Club',t('Type','Type'),t('Model','Modèle'),t('Status','Statut')],gear) : noData());
  }

  function playerProfile(player) {
    const all = seasons();
    const clubs = data.associations(C(),player,all);
    const national = data.international(C(),player);
    const personal = player.id === C().userPlayerId && typeof isPlayerMode === 'function' && isPlayerMode();
    const achievements = [], awards = [];
    for (const season of all) for (const event of season.events) {
      for (const team of event.players?.[player.id] || []) {
        const placing = event.placings.find(entry => entry.team === team);
        if (placing) achievements.push({season,event,placing,share:personal ? event.share : undefined});
      }
      for (const result of event.results) {
        if (result.mvp === player.id) awards.push({season,event,result});
      }
    }
    const paid = personal ? all.map(entry => entry.ownPrizes).filter(Number.isFinite) : [];
    const clubPrizes = achievements.map(entry => entry.placing.prize).filter(Number.isFinite);
    const title = achievements.filter(entry=>entry.placing.place===1);
    const region = (C().regions || []).find(entry=>entry.id===teamById(player.teamId)?.region);
    const info = '<aside class="rlc-wiki-infobox">'+photo(player)+heading(t('Player information','Informations joueur'))+
      '<dl>'+tuple(t('Full name','Nom complet'),identity(player)||none)+tuple(t('Nationality','Nationalité'),countries(player.nation))+
      tuple(t('Born','Naissance'),player.birthDate ? fmtDate(player.birthDate) : '')+tuple(t('Age','Âge'),player.age)+
      tuple(t('Region','Région'),region?.name || region?.short || player.home)+tuple(t('Status','Statut'),player.retired?t('Retired','Retraité'):t('Active','Actif'))+
      tuple(t('Role','Rôle'),t('Player','Joueur'))+'<div><dt>Club</dt><dd>'+teamLink(player.teamId)+'</dd></div>'+
      tuple(t('Overall','Note'),player.rating)+tuple(t('Career club prizes','Dotations des clubs en carrière'),clubPrizes.length ? money(clubPrizes.reduce((a,b)=>a+b,0)) : '')+
      tuple(t('Recorded personal prizes','Gains personnels enregistrés'),paid.length ? money(paid.reduce((a,b)=>a+b,0)) : '')+'</dl>'+
      (player.url ? heading(t('Links','Liens'))+source(player.url) : '')+
      heading(t('Championships','Titres'))+(title.length ? '<ul>'+title.map(({season,event})=>'<li>'+eventLink(season,event)+'</li>').join('')+'</ul>' : noData())+
      heading(t('Club history','Structures'))+(clubs.length ? grid([t('Period','Période'),t('Club','Club')],clubs.map(entry =>
        row([date(entry.date)+' – '+(entry.current?t('Present','Présent'):date(entry.until)),teamLink(entry.club,null,entry.name)]))) : noData())+
      (national.length ? heading(t('National team history','Sélection nationale'))+
        grid([t('Event','Événement'),t('Team','Équipe'),t('Place','Place')],
          national.map(entry=>row([esc(entry.name),esc(entry.country || none),entry.place ?? none]))) : '')+'</aside>';
    let body;
    if (article==='results') body = heading(t('Competition results','Résultats en compétition'))+awardTable(achievements,personal);
    else if (article==='awards') body = heading(t('Awards','Distinctions'))+(awards.length ?
      grid([t('Date','Date'),t('Event','Événement'),t('Award','Distinction'),t('Series','Série')],
        awards.slice().reverse().map(({season,event,result}) => row([date(result.date),eventLink(season,event),
          t('Series MVP','MVP de série'),esc(club(result.home,season)+' – '+club(result.away,season))]))) : noData());
    else body = heading(t('Biography','Biographie'))+'<p>'+esc(player.name)+' · '+esc(countries(player.nation) || none)+' · '+
      teamLink(player.teamId)+'</p>'+settings(player)+heading(t('Ranked','Classé'))+rankedTable(player)+
      heading(t('Season and career statistics','Statistiques par saison et en carrière'))+playerStats(player);
    return profileArticle(player.name,body,info);
  }

  function profileArticle(profileName,body,info) {
    return '<article class="rlc-wiki-profile"><header><div><h2>'+esc(profileName)+'</h2></div></header>'+
      '<nav class="rlc-wiki-nav">'+[['overview','Overview','Aperçu'],['results','Results','Résultats'],['awards','Awards','Distinctions']].map(([key,en,fr])=>
        '<button type="button" class="btn sm '+(article===key?'primary':'ghost')+'" data-wiki-article="'+key+
        '" aria-pressed="'+(article===key)+'">'+t(en,fr)+'</button>').join('')+'</nav><div class="rlc-wiki-article">'+
      '<div class="rlc-wiki-content">'+body+'</div>'+info+'</div></article>';
  }

  function coachProfile(coach) {
    const staff = C().rlcCoaches || {};
    const moves = (staff.moves || []).filter(move => move.id === coach.id).sort((a,b)=>a.date.localeCompare(b.date));
    const owner = Object.entries(staff.clubs || {}).find(([,id])=>id===coach.id)?.[0];
    const currentClub = owner != null ? club(Number(owner)) : moves.length ? null : coach.club;
    const player = rankedPerson(coach.name) || ranked.extras(C(),'coach').find(entry => handle(entry.name) === handle(coach.name));
    const achievements = [];
    for (const season of seasons()) for (const event of season.events) {
      if (!event.end || !event.placings.length) continue;
      const move = moves.findLast(entry => entry.date <= event.end);
      if (!move || move.to == null) continue;
      const placing = event.placings.find(entry => entry.team === move.to);
      if (placing) achievements.push({season,event,placing});
    }
    const image = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(coach.portrait || '')
      ? '<img class="rlc-wiki-photo" alt="" src="'+esc(coach.portrait)+'">' : '';
    const info = `<aside class="rlc-wiki-infobox">${image}${heading(t('Coach information','Informations coach'))}
      <dl>${tuple(t('Full name','Nom complet'),identity({...coach,real:true})||none)}${tuple(t('Nationality','Nationalité'),countries(coach.nation))}
      <div><dt>Club</dt><dd>${owner==null?esc(currentClub||none):teamLink(owner)}</dd></div>${tuple(t('Overall','Note'),player?.rating)}
      ${tuple(t('Training','Entraînement'),coach.training != null ? '+'+coach.training+'%' : '')}
      ${tuple(t('Mental coaching','Préparation mentale'),coach.mental)}${tuple(t('Region','Région'),coach.region)}
      ${tuple(t('Status','Statut'),coach.status)}</dl>${source(coach.url)}</aside>`;
    const body = article === 'results'
      ? heading(t('Club results during recorded appointments','Résultats des clubs pendant les mandats enregistrés'))+awardTable(achievements,false)
      : article === 'awards' ? heading(t('Championships','Titres'))+awardTable(achievements.filter(entry => entry.placing.place === 1),false)
      : `${heading(t('Biography','Biographie'))}<p>${esc(coach.name)} · Coach · ${esc(currentClub||none)}</p>
        ${player ? settings(player) : ''}${heading(t('Ranked','Classé'))}${player ? rankedTable(player) : noData()}
        ${heading(t('Coaching history','Parcours de coach'))}
        ${moves.length ? grid([t('Date','Date'),t('From','Départ'),t('To','Arrivée')],moves.map(move =>
        row([date(move.date),teamLink(move.from),teamLink(move.to)]))) :
        coach.club ? '<p>'+esc(coach.club)+'</p>' : noData()}`;
    return profileArticle(coach.name,body,info);
  }

  function creatorProfile(player, catalogEntry) {
    const observed = catalogEntry.community?.performance;
    const publicStats = Array.isArray(observed) ? heading(t('Public ranked performance','Performances ranked publiques'))+
      grid([t('Playlist','Mode'),t('Tracked games','Manches suivies'),t('Goals / g','Buts / m'),
        t('Shots / g','Tirs / m'),t('Assists / g','Passes / m'),t('Saves / g','Arrêts / m'),t('Shot %','Précision')],
      observed.map((line,i)=>row([`${i+1}v${i+1}`,...['games','goals','shots','assists','saves','accuracy'].map(key=>
        line[key]==null ? '—' : esc(String(line[key]))+(key==='accuracy'?'%':''))]))) : '';
    const avatar = /^tenacitytv$/i.test(player.name) ? window.__rlcTenacityAvatar : '';
    const meta=catalogEntry.community||{};
    const role=t('Content creator','Créateur de contenu');
    const info='<aside class="rlc-wiki-infobox">'+(avatar ?
      '<img class="rlc-wiki-photo rlc-tenacity-photo" src="'+esc(avatar)+'" alt="">' : photo(player))+
      heading(t('Creator information','Informations créateur'))+'<dl>'+
      tuple(t('Full name','Nom complet'),identity({...meta,...player,real:true})||none)+
      tuple(t('Nationality','Nationalité'),countries(player.nation||meta.nation))+
      tuple(t('Role','Rôle'),role)+tuple(t('Overall','Note'),player.rating)+'</dl>'+source(meta.source)+'</aside>';
    const results=[];
    for (const season of seasons()) for (const event of season.events)
      for (const team of event.players?.[player.id]||[]) {
        const placing=event.placings.find(p=>p.team===team);
        if (placing) results.push({season,event,placing});
      }
    const body=article==='results'?heading(t('Competition results','Résultats en compétition'))+awardTable(results,false)+publicStats
      :article==='awards'?heading(t('Championships','Titres'))+awardTable(results.filter(r=>r.placing.place===1),false)
      :heading(t('Biography','Biographie'))+'<p>'+esc(player.name)+' · '+role+'</p>'+settings(player)+
        heading(t('Ranked','Classé'))+rankedTable(player)+publicStats;
    return profileArticle(player.name,body,info);
  }

  const seasonName = s => t('Season','Saison')+' '+s.season;
  const seasonLink = s => link('season',s.season,seasonName(s));
  const totalPrize = rows => {
    const amounts=rows.map(r=>r.prize).filter(Number.isFinite);
    return amounts.length ? money(amounts.reduce((a,b)=>a+b,0)) : none;
  };
  function teamProfile(team) {
    const squad=(C().players||[]).filter(p=>p.teamId===team.id && !p.retired);
    const awards=[];
    for (const s of seasons()) for (const e of s.events) {
      const place=e.placings.find(p=>p.team===team.id);
      if (place || e.champion===team.id) awards.push({s,e,...(place||{place:1})});
    }
    const region=lookup(C().regions,team.region)?.name || team.region;
    return '<article class="rlc-wiki-profile"><header><h2>'+esc(team.name)+'</h2></header>'+
      '<div class="rlc-wiki-article"><div class="rlc-wiki-content">'+heading(t('Active roster','Effectif actuel'))+
      (squad.length ? grid([t('Player','Joueur'),t('Full name','Nom complet'),t('Country','Pays')],
        squad.map(p=>row([link('player',p.id,p.name),esc(identity(p)||none),esc(countries(p.nation)||none)]))) : noData())+
      heading(t('Tournament results','Résultats en tournoi'))+
      (awards.length ? grid([t('Season','Saison'),t('Event','Tournoi'),'Place','Points',t('Earnings','Gains')],
        awards.map(a=>row([seasonLink(a.s),eventLink(a.s,a.e),a.place,a.points??none,money(a.prize)]))) : noData())+
      '</div><aside class="rlc-wiki-infobox">'+(typeof crest==='function'?crest(team,'big'):'')+heading(esc(team.name))+
      '<dl>'+tuple(t('Region','Région'),region)+tuple('Tag',team.abbrev||team.tag||team.abbr)+
      tuple(t('Titles','Titres'),awards.filter(a=>a.place===1).length)+
      tuple(t('Recorded winnings','Gains enregistrés'),totalPrize(awards))+'</dl></aside></div></article>';
  }
  function seasonProfile(s) {
    const events=s.events.slice().sort((a,b)=>String(a.start).localeCompare(String(b.start)));
    return '<article class="rlc-wiki-profile"><header><h2>RLCS · '+seasonName(s)+'</h2></header>'+
      heading(t('Calendar and results','Calendrier et résultats'))+
      (events.length ? grid([t('Event','Épreuve'),'Date',t('Stage','Phase'),'Champion',t('Prize money awarded','Gains distribués')],
        events.map(e=>row([eventLink(s,e),date(e.start),esc(e.stage||e.kind||none),teamLink(e.champion,s),totalPrize(e.placings)]))) : noData())+
      '</article>';
  }

  function playoffTree(season,event) {
    const state=C();
    const archive=season.season===state.season?state:state.seasonHistory?.find(s=>s.season===season.season);
    const original=archive?.events?.find(e=>e.id===event.id);
    const slots=event.slots?.length?event.slots:(original?.slots||[]).filter(s=>String(s.id).startsWith('E'+event.id+'P-'));
    const games=[...event.results,...(event.upcoming||[])];
    const rounds=new Map();
    const nodes=slots.map(s=>{
      const fixture=s.fixtureId==null?null:archive?.fixtures?.find(f=>f.id===s.fixtureId);
      const game=games.find(g=>s.fixtureId!=null && g.id===s.fixtureId);
      const a=s.teamA??game?.home??fixture?.homeId,b=s.teamB??game?.away??fixture?.awayId;
      const score=id=>{
        if (game?.homeWins!=null) return game.home===id?game.homeWins:game.awayWins;
        if (fixture?.played) return fixture.homeId===id?fixture.homeWins:fixture.awayWins;
        return s.winner==null?null:s.winner===id?s.winsW:s.winsL;
      };
      return {id:s.id,a,b,x:score(a),y:score(b),winner:s.winner,
        label:game?.stage||fixture?.stage||s.stage||String(s.id).split('P-').pop(),
        from:[s.a?.from,s.b?.from].filter(Boolean)};
    });
    if (!nodes.length) {
      for (const g of games.slice().sort((a,b)=>String(a.date).localeCompare(String(b.date)))) {
        const label=g.stage||'';
        if (!/playoff|hybrid|upper|lower|final|quarter|semi|^(qf|sf|gf|r16|ubr|lbr|round of)/i.test(label)) continue;
        if (!rounds.has(label)) rounds.set(label,rounds.size);
        const col=rounds.get(label);
        const from=[g.home,g.away].map(id=>id==null?null:nodes.findLast(n=>n.col<col && (n.a===id||n.b===id))?.id).filter(Boolean);
        nodes.push({id:'m'+nodes.length,col,label,from,a:g.home,b:g.away,x:g.homeWins,y:g.awayWins});
      }
    }
    if (!nodes.length) return '<p class="rlc-wiki-muted">'+t('No playoff draw recorded yet.','Aucun tableau de playoffs enregistré.')+'</p>';
    const index=new Map(nodes.map(n=>[n.id,n]));
    function depth(n) {
      if (n.col!=null) return n.col;
      n.col=0;
      return n.col=Math.max(0,...n.from.filter(id=>index.has(id)).map(id=>1+depth(index.get(id))));
    }
    const cols=[];
    for (const n of nodes) (cols[depth(n)]??=[]).push(n);
    const height=92*Math.max(...cols.map(c=>c.length)),width=cols.length*226-32;
    for (const col of cols) col.forEach((n,i)=>{n.left=n.col*226;n.top=Math.round(height*(i+.5)/col.length)-32;});
    const paths=nodes.flatMap(n=>n.from.map(id=>{
      const prev=index.get(id);
      if (!prev || prev.col>=n.col) return '';
      return '<path d="M'+(prev.left+194)+' '+(prev.top+36)+' H'+(n.left-16)+' V'+(n.top+36)+' H'+n.left+'"/>';
    })).join('');
    return '<div class="rlc-wiki-scroll"><div class="wiki-tree" style="width:'+width+'px;height:'+height+'px">'+
      '<svg width="'+width+'" height="'+height+'" aria-hidden="true" fill="none" stroke="#6794b8">'+paths+'</svg>'+
      nodes.map(n=>{
        const line=(id,score,other)=>'<div class="'+(id!=null && (n.winner===id||score>other)?'won':'')+'">'+
          (id==null?'TBD':teamLink(id,season))+'<b>'+(score??none)+'</b></div>';
        return '<section style="left:'+n.left+'px;top:'+n.top+'px"><small>'+esc(n.label)+'</small>'+
          line(n.a,n.x,n.y)+line(n.b,n.y,n.x)+'</section>';
      }).join('')+'</div></div>';
  }

  function eventProfile(season,event) {
    const participants=Object.entries(event.players||{}).map(([id,clubs])=>{
      const p=lookup(C().players,id);
      return p ? row([clubs.map(id=>teamLink(id,season)).join(', '),link('player',id,p.name)]) : '';
    }).filter(Boolean);
    return `<article class="rlc-wiki-profile"><header><div><h2>${esc(event.name)}</h2>
      <p>${t('Season','Saison')} ${season.season} · ${date(event.start)} – ${date(event.end)}</p></div></header>
      <p>RLCS / ${seasonLink(season)} · ${esc(event.kind||none)} · ${t('Prize money awarded','Gains distribués')} <strong>${totalPrize(event.placings)}</strong></p>
      ${event.champion == null ? '' : '<p><strong>Champion</strong> · '+teamLink(event.champion,season)+'</p>'}
      ${!event.start && !event.results.length ? '<p>'+t('Partial archive','Archive partielle')+'</p>' : ''}
      ${heading(t('Playoff bracket','Tableau des playoffs'))+playoffTree(season,event)}
      ${heading(t('Final standings','Classement final'))}
      ${event.placings.length ? grid([t('Place','Place'),t('Club','Club'),'Points',t('Prize money','Dotation')],
        event.placings.map(place => row([place.place,teamLink(place.team,season),place.points??none,money(place.prize)]))) : noData()}
      ${heading(t('Series results','Résultats des séries'))}
      ${event.results.length || event.upcoming?.length ? grid(['Date',t('Stage','Phase'),t('Home','Domicile'),'Score',t('Away','Extérieur'),t('Games','Manches'),'MVP'],
        [...event.results,...(event.upcoming||[])].map(r => {
          const mvp=lookup(C().players,r.mvp);
          return row([date(r.date),esc(r.stage||none),teamLink(r.home,season),
            r.homeWins==null?'vs':r.homeWins+'–'+r.awayWins,teamLink(r.away,season),
            r.games?.map(([h,a,ot])=>h+'–'+a+(ot?' OT':'')).join(' · ')||none,mvp?link('player',mvp.id,mvp.name):none]);
        })) : noData()}
      ${participants.length ? heading('Participants')+grid(['Club',t('Player','Joueur')],participants) : ''}
    </article>`;
  }

  function entries() {
    if (section === 'teams') return (C().teams||[]).map(team=>({
      id:String(team.id),title:team.name,subtitle:team.abbrev||team.tag,detail:()=>teamProfile(team)
    })).sort((a,b)=>a.title.localeCompare(b.title));
    if (section === 'events') return seasons().map(s=>({
      id:String(s.season),title:seasonName(s),subtitle:s.events.length+t(' events',' tournois'),
      keywords:s.events.map(e=>e.name).join(' '),detail:()=>{
        const event=s.events.find(e=>eventKey(s,e)===selected);
        return event?eventProfile(s,event):seasonProfile(s);
      }
    }));
    if (section === 'coaches') return coachList().map(coach => ({
      id:String(coach.id),title:coach.name,subtitle:coach.club || coach.region,detail:() => coachProfile(coach)
    })).sort((a,b)=>a.title.localeCompare(b.title));
    if (section === 'creators') return ranked.extras(C(),'creator').map(player => ({
      id:String(player.id),title:player.name,subtitle:t('Content creator','Créateur de contenu'),
      detail:() => creatorProfile(rankedPerson(player.name) || player,player)
    })).sort((a,b)=>a.title.localeCompare(b.title));
    return (C().players || []).map(player => ({
      id:String(player.id),title:player.name,subtitle:player.retired ? t('Retired','Retraité') : club(player.teamId),
      keywords:identity(player),detail:() => playerProfile(player)
    })).sort((a,b)=>a.title.localeCompare(b.title));
  }

  BIG_LISTS.rlcWiki = { title:name, render() {
    if (save !== S.saveId) { save = S.saveId; section='players'; search=selected=''; page=0; article='overview'; }
    const roster = entries();
    const query = clean(search.trim());
    const filtered = roster.filter(entry => clean([entry.title,entry.subtitle,entry.keywords].join(' ')).includes(query));
    const max = Math.max(0,Math.ceil(filtered.length/16)-1);
    page = Math.max(0,Math.min(max,page));
    const key=section==='events'?selected.split(':')[0]:selected;
    const profile = filtered.find(entry => entry.id === key) ||
      (!page && section==='players' && filtered.find(e=>e.id===String(C().userPlayerId))) || filtered[page*16];
    return `<div class="rlc-wiki">
      <nav class="rlc-wiki-nav"><strong>RL / WIKI</strong>${[['players','Players','Joueurs'],['teams','Teams','Équipes'],['coaches','Coaches','Coachs'],['creators','Creators','Créateurs'],['events','RLCS','RLCS']].map(([key,en,fr]) =>
        '<button type="button" class="btn sm '+(section===key?'primary':'ghost')+'" data-rlc-wiki-tab="'+key+
        '" aria-pressed="'+(section===key)+'">'+t(en,fr)+'</button>').join('')}</nav>
      <div class="rlc-wiki-layout"><aside class="rlc-wiki-index">
        <form data-wiki-search><label>${t('Search','Rechercher')} <input type="search" name="query" value="${esc(search)}"></label>
          <button type="submit" class="btn sm">${t('Find','OK')}</button></form>
        <ol>${filtered.slice(page*16,(page+1)*16).map(entry => '<li aria-current="'+(entry===profile)+'">'+open(entry.id,entry.title)+
          '<small>'+esc(entry.subtitle||'')+'</small></li>').join('')}</ol>
        ${filtered.length ? '<div class="rlc-wiki-nav"><button type="button" class="btn sm" data-wiki-page="-1" '+(!page?'disabled':'')+'>‹</button>'+
          '<span>'+(page+1)+' / '+(max+1)+'</span><button type="button" class="btn sm" data-wiki-page="1" '+
          (page===max?'disabled':'')+'>›</button></div>' : noData()}
      </aside>${profile ? profile.detail() : '<p class="rlc-wiki-muted">'+t('Select a profile or event.','Sélectionne un profil ou un événement.')+'</p>'}</div>
    </div>`;
  }};

  if (typeof playerModalHtml==='function') {
    const modal=playerModalHtml;
    playerModalHtml=Object.assign(function(player,...args) {
      const html=modal.call(this,player,...args);
      if (!S?.career || !lookup(C().players,player?.id)) return html;
      const view=document.createElement('template');
      view.innerHTML=html;
      const head=view.content.querySelector('.pp-head') || view.content.firstElementChild;
      if (!head) return html;
      head.insertAdjacentHTML('beforeend','<button type="button" class="btn sm ghost" data-wiki-player="'+esc(String(player.id))+'">'+name()+' ↗</button>');
      return view.innerHTML;
    },modal);
  }

  const home = homeHtml;
  homeHtml = function (...args) {
    const html = home.apply(this,args);
    if (!S?.career) return html;
    const view = document.createElement('template');
    view.innerHTML = html;
    const column = view.content.querySelector('.home-left');
    if (!column) return html;
    const world=C();
    const button='<button type="button" class="rlc-library" data-action="see-all" data-key="rlcWiki">'+
      ((typeof FT!=='undefined' && FT?.chart) ||
        '<svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true"><path d="M3 26h26v3H3zM4 17h5v7H4zm9-6h5v13h-5zm9-7h5v20h-5z"/></svg>')+
      '<span><strong>'+name()+'</strong><span class="library-counts">'+
      [[world.players?.length,t('Players','Joueurs')],[world.teams?.length,t('Teams','Équipes')],[world.season,t('Season','Saison')]]
        .map(([n,label])=>'<span><b>'+esc(String(n??'—'))+'</b>'+label+'</span>').join('')+'</span></span></button>';
    const training=view.content.querySelector('.home-right > [data-key="training"]');
    if (training) training.insertAdjacentHTML('afterend',button);
    else column.insertAdjacentHTML('beforeend',button);
    return view.innerHTML;
  };

  document.addEventListener('submit', event => {
    if (bigList !== 'rlcWiki' || !event.target.matches('[data-wiki-search]')) return;
    event.preventDefault();
    search=event.target.elements.query.value;
    selected=''; article='overview';
    page=0;
    renderWindows();
  });
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-rlc-wiki-tab],[data-wiki-open],[data-wiki-page],[data-wiki-event],[data-wiki-article],[data-wiki-team],[data-wiki-player],[data-wiki-season],[data-key="rlcWiki"]');
    if (!button || button.disabled) return;
    const d=button.dataset;
    if (d.key==='rlcWiki') { current=null; return; }
    if (d.wikiPlayer!=null || d.wikiTeam!=null || d.wikiSeason!=null) {
      if (d.wikiPlayer!=null && !button.closest?.('.rlc-wiki')) {
        if (typeof closeModal==='function') closeModal();
        if (typeof officeOpen!=='undefined') officeOpen=false;
        if (typeof standWindowOpen!=='undefined') standWindowOpen=false;
        bigList='rlcWiki'; save=S.saveId; current=null;
      }
      section=d.wikiTeam!=null?'teams':d.wikiSeason!=null?'events':'players';
      selected=d.wikiTeam??d.wikiPlayer??d.wikiSeason;
      search=''; article='overview'; page=0;
    }
    else if (bigList!=='rlcWiki') return;
    else if (button.dataset.rlcWikiTab) { section=button.dataset.rlcWikiTab; selected=search=''; page=0; article='overview'; }
    else if (button.dataset.wikiOpen) { selected=button.dataset.wikiOpen; article='overview'; }
    else if (button.dataset.wikiArticle) article=button.dataset.wikiArticle;
    else if (button.dataset.wikiEvent) { section='events'; selected=button.dataset.wikiEvent; search=''; page=0; }
    else { page+=Number(button.dataset.wikiPage); selected=''; article='overview'; }
    renderWindows();
  });

  const style = document.createElement('style');
  style.id = 'rlc-wiki-style';
  style.textContent = `

    .grid-home .rlc-library {display:flex;align-items:center;text-align:left;width:100%;cursor:pointer;font:inherit;color:var(--text)}
    .rlc-library>span {flex:1;min-width:0}
    .rlc-library .library-counts {display:grid;grid-template-columns:repeat(3,1fr);margin-top:10px}
    .library-counts>span {display:grid;gap:2px;color:var(--text-dim);font-size:var(--f-small)}
    .library-counts>span+span {border-left:1px solid var(--rule);padding-left:clamp(7px,1vw,18px)}
    .library-counts b {font-weight:750;color:var(--text);font-size:1.28rem;line-height:1.1}
    .rlc-wiki,.rlc-wiki-profile { display:grid; gap:12px; min-width:0; }
    .rlc-wiki h2,.rlc-wiki h3,.rlc-wiki p { margin:0; }
    .rlc-wiki-nav,.rlc-wiki-index form { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
    .rlc-wiki-layout { display:grid; grid-template-columns:minmax(190px,1fr) minmax(0,3fr); gap:16px; }
    .rlc-wiki-index,.rlc-wiki-profile { align-self:start; border:1px solid var(--line); background:var(--panel);
      border-radius:6px; padding:14px; }
    .rlc-wiki-index ol { list-style:none; margin:10px 0; padding:0; }
    .rlc-wiki-index li { padding:5px 0; border-block-end:1px solid var(--rule); }
    .rlc-wiki-index small { display:block; color:var(--text-dim); }
    .rlc-wiki-index input { width:100%; min-width:0; padding:6px; font:inherit;
      background:var(--panel-2); color:var(--text); border:1px solid var(--line); }
    .rlc-wiki-index label { flex:1 1 100%; }
    .rlc-wiki-profile header { display:flex; align-items:center; gap:12px; padding:12px 0; border-block-end:1px solid var(--rule); }
    .rlc-wiki-article { display:grid; grid-template-columns:minmax(0,1fr) minmax(170px,29%); gap:16px; }
    .rlc-wiki-content,.rlc-wiki-infobox { display:grid; gap:9px; align-self:start; min-width:0; }
    .rlc-wiki-content h3 { margin-block-start:5px; padding-block-end:5px; border-block-end:1px solid var(--rule); }
    .rlc-wiki-infobox { background:var(--panel-2); padding:10px; border:1px solid var(--rule); border-radius:5px; }
    .rlc-wiki-infobox h3 { background:var(--raise); padding:6px; font-size:1em; }
    .rlc-wiki-infobox dl { grid-template-columns:1fr; gap:2px; }
    .rlc-wiki-infobox dl div { padding:5px; display:flex; gap:6px; justify-content:space-between; }
    .rlc-wiki-infobox dd { margin:0; text-align:end; }
    .rlc-wiki-infobox .rlc-wiki-photo { width:min(80%,138px); height:auto; aspect-ratio:1; justify-self:center; }
    .rlc-wiki-infobox ul { padding-inline-start:18px; margin:0; }
    .rlc-wiki-place { background:var(--raise); border-radius:4px; padding:2px 6px; }
    .rlc-wiki-place[data-place="1"] { color:var(--gold); }
    @media (max-width:980px) { .rlc-wiki-article { grid-template-columns:minmax(0,1fr); } .rlc-wiki-infobox { grid-row:1; } }
    .rlc-wiki-photo { inline-size:58px; block-size:58px; object-fit:cover; border-radius:6px; }
    .rlc-wiki-profile dl { display:grid; gap:8px; grid-template-columns:repeat(auto-fit,minmax(120px,1fr)); margin:0; }
    .rlc-wiki-profile dl div { background:var(--panel-2); border-radius:4px; padding:8px; }
    .rlc-wiki-profile dd { margin:3px 0 0; font-weight:700; }
    .rlc-wiki .wiki-tree { position:relative; isolation:isolate; }
    .rlc-wiki .wiki-tree section { position:absolute; width:194px; font-size:13px; }
    .wiki-tree small { display:block; line-height:18px; color:#add2ee; }
    .wiki-tree section div { display:flex; justify-content:space-between; align-items:center; background:#142131; padding:0 8px; height:24px; border:1px solid #405871; }
    .wiki-tree section .won { background:#294969; color:#fff; }
    .wiki-tree :is(small,button) { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .wiki-tree b { margin-left:6px; }
    .rlc-wiki-scroll { overflow:auto; }
    .rlc-wiki-scroll .tbl { table-layout:auto; }
    .rlc-wiki-scroll :is(th,td) { text-align:start; white-space:nowrap; padding:6px 8px; }
    .rlc-wiki-link { border:0; background:none; color:var(--accent); text-align:start; font:inherit; font-weight:650; cursor:pointer; padding:0; }
    .rlc-wiki-link:is(:hover,:focus-visible) { text-decoration:underline; }
    .rlc-wiki-muted,.rlc-wiki-profile dt { color:var(--text-dim); }
    .rlc-wiki { font:14px/1.45 "Segoe UI",sans-serif; background:#142131; padding:0 16px 18px; }
    .rlc-wiki>.rlc-wiki-nav { margin:0 -16px; padding:0 18px; background:linear-gradient(100deg,#123d66,#1c3048); border-bottom:2px solid #65b9ea; }
    .rlc-wiki>.rlc-wiki-nav strong { letter-spacing:.13em; color:white; margin-right:20px; font-size:17px }
    .rlc-wiki>.rlc-wiki-nav .btn { padding:14px; background:transparent!important; color:#d5e7fa!important; border:0!important; border-radius:0; box-shadow:none; }
    .rlc-wiki>.rlc-wiki-nav .btn:is(:hover,[aria-pressed=true]) { background:#29557d!important; box-shadow:inset 0 -3px #8cd7ff; }
    .rlc-wiki .rlc-wiki-profile { grid-template-columns:minmax(0,1fr); padding:18px; background:#1b2a3c; }
    .rlc-wiki .rlc-wiki-index { background:#18273a; }
    .rlc-wiki .rlc-wiki-index li { padding:5px 9px; }
    .rlc-wiki-index li[aria-current=true] { background:#243e59; box-shadow:inset 3px 0 #72c6ff; }
    .rlc-wiki .rlc-wiki-link { color:#8dceff; font-weight:500; text-transform:none; }
    .rlc-wiki .rlc-wiki-profile h2 { font:600 29px/1.2 "Segoe UI",sans-serif; text-transform:none; }
    .rlc-wiki .rlc-wiki-profile h3 { font:600 18px/1.35 "Segoe UI",sans-serif; text-transform:none; border-bottom:1px solid #48627d; padding:6px 0; }
    .rlc-wiki .rlc-wiki-infobox h3,.rlc-wiki .rlc-wiki-scroll .tbl th { background:#31516f!important; color:#f0f7ff!important; padding:6px 9px; }
    .rlc-wiki .rlc-wiki-infobox h3 { text-align:center; font-size:15px; }
    .rlc-wiki .rlc-wiki-infobox dl { grid-template-columns:minmax(0,1fr); gap:1px; }
    .rlc-wiki .rlc-wiki-infobox dl div { padding:5px; border-bottom:1px solid #384e66; overflow-wrap:anywhere; }
    .rlc-wiki-infobox .crest { justify-self:center; width:100px; height:100px; }
    .rlc-wiki .rlc-wiki-scroll .tbl { width:100%; border-collapse:collapse; font:inherit; }
    .rlc-wiki .rlc-wiki-scroll tr:nth-child(even) { background:#23374c; }
    .rlc-wiki .rlc-wiki-scroll td { border:1px solid #344961; }
    @media (max-width:760px) { .rlc-wiki-layout { grid-template-columns:minmax(0,1fr); } .rlc-wiki-index ol { max-height:190px; overflow:auto; } }
  `;
  document.head.append(style);
  if (S?.career && tab === 'home') render();
}

module.exports={installCareerWikiUi};
