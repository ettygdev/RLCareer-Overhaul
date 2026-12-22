'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { installInventoryEngine } = require('./src/inventory.cjs');
const { installCareerSession } = require('./src/career-session.cjs');
const { installBotPresets } = require('./src/bot-presets.cjs');
const { readLocalTournamentModules, installTournamentFormats } = require('./src/tournament-formats.cjs');
const { installTournamentFormatsUi } = require('./src/tournament-formats-ui.cjs');
const { installTournamentPresentation } = require('./src/tournament-presentation.cjs');
const { installCareerStoryUi, installStandingsHistory } = require('./src/career-story-ui.cjs');
const { installAgencyUi } = require('./src/agency-ui.cjs');
const { installInventoryUi } = require('./src/inventory-ui.cjs');
const { createThumbnailLoader } = require('./src/thumbnails.cjs');
const { installCameraBridge } = require('./src/camera-bridge.cjs');
const { createLiquipediaCameraLookup } = require('./src/liquipedia-cameras.cjs');

const { installBroadcastResult, showBroadcastResult } = require('./src/broadcast.cjs');
const { installModBadge } = require('./src/version-badge.cjs');
const { installComposure } = require('./src/composure.cjs');
const { installComposureUi } = require('./src/composure-ui.cjs');
const { installCoaches } = require('./src/coaches.cjs');
const { installCoachesUi } = require('./src/coaches-ui.cjs');
const { installWorldStaff } = require('./src/world-staff.cjs');
const { installWorldStaffUi } = require('./src/world-staff-ui.cjs');
const { staffArchiveIndex, coachAudience, coachArchiveKey, installCoachSocial } = require('./src/coach-social.cjs');
const { installPostmatchFrame } = require('./src/postmatch-frame.cjs');

const { installCareerExtras, installCareerSetup, installDesktopShortcut } = require('./src/career-extras.cjs');
const { installHubAudio } = require('./src/hub-audio.cjs');
const { installHubQol } = require('./src/hub-qol.cjs');
const {installLocalAI}=require('./src/local-ai.cjs');
const {installLocalAIUi}=require('./src/local-ai-ui.cjs');
const {installYChat,installYChatUi,createDmRelationships}=require('./src/y-chat.cjs');
const { installCareerInbox, installCareerInboxUi } = require('./src/career-inbox.cjs');
const { rankedCommunityData, installTenacityCreator, installTenacityVisuals, installWorldRanked, installRankedCustomizationUi } = require('./src/ranked-customization.cjs');
const { installWorldPlayerLayouts } = require('./src/world-player-layouts.cjs');
const {installDynamics,installDynamicsUi}=require('./src/career-dynamics.cjs');
const { careerRankedRules, installCareerRanked } = require('./src/career-ranked.cjs');
const { installCareerRankedUi } = require('./src/career-ranked-ui.cjs');
const { careerWikiData, installCareerWiki } = require('./src/career-wiki.cjs');
const { installCareerWikiUi } = require('./src/career-wiki-ui.cjs');

const { steamInputRequestFile, requestSteamProxy, runSteamInputProxy } = require('./src/steam-input.cjs');

const { installCareerUpdate, compareVersions, latestCareerRelease, modifierFileVersion, versionNotices, showVersionNotice, installHubErrors, installHubAlerts } = require('./src/version-check.cjs');

const { quickChatCatalog, installQuickChat, installQuickChatUi } = require('./src/quick-chat.cjs');

const { matchOfficialsRules, installMatchOfficials } = require('./src/match-officials.cjs');
const { installMatchOfficialsUi } = require('./src/match-officials-ui.cjs');
const { recruitmentRules, installRecruitment } = require('./src/recruitment.cjs');
const { installRecruitmentUi } = require('./src/recruitment-ui.cjs');
const { setupGearCatalog, installSetupGear } = require('./src/setup-gear.cjs');
const { installSetupGearUi } = require('./src/setup-gear-ui.cjs');
const { installRatingDials } = require('./src/rating-dials.cjs');
const { installWorldAttributes, installWorldAttributeUi, worldPlayerDefaults, worldCommunityPlayers } = require('./src/world-attributes.cjs');
const { installHomePreview } = require('./src/home-preview.cjs');
const { installHubVisuals } = require('./src/hub-visuals.cjs');
const { installMixedSeries, installMixedSeriesUi } = require('./src/mixed-series.cjs');
const { installCareerLayouts, installPlayerViewLayouts } = require('./src/career-layouts.cjs');
const { installManagerMenus } = require('./src/manager-menus.cjs');
const { installMatchStats } = require('./src/match-stats.cjs');
const { installMatchStatsUi } = require('./src/match-stats-ui.cjs');
const { patchCareerRegionSource, installCareerRegions } = require('./src/career-regions.cjs');

process.chdir(__dirname);
fs.mkdirSync('bin', { recursive: true });
fs.mkdirSync('.build', { recursive: true });
const main = '.build/launcher.cjs';
require('./release-assets.cjs');
const source = fs.readFileSync('src/launcher.cjs', 'utf8');
const {initializeExternalAssets,indexExternalPortraits,installExternalPortraits,findExternalTeamLogo,installExternalTeamLogos} = require('./src/external-assets.cjs');
const {installMatchPages}=require('./src/match-pages.cjs');
const {installCareerAddons,installCareerAddonsUi}=require('./src/career-addons.cjs');
const {installModifierSystems}=require('./src/modifier-systems.cjs');
const {installModifierSettings}=require('./src/modifier-settings.cjs');
const hooks = [installModifierSystems,installModifierSettings,installCareerAddons,installCareerAddonsUi,installMatchPages,initializeExternalAssets,indexExternalPortraits,installExternalPortraits,installCareerSession, installModBadge, installInventoryEngine, installInventoryUi, createThumbnailLoader, installCameraBridge, createLiquipediaCameraLookup, installPostmatchFrame, installBroadcastResult, showBroadcastResult, installCareerExtras, installCareerSetup, installCoaches, installCoachesUi, installWorldStaff, installWorldStaffUi, staffArchiveIndex, coachAudience, coachArchiveKey, installCoachSocial, installComposure, installComposureUi, steamInputRequestFile, requestSteamProxy, runSteamInputProxy, compareVersions, latestCareerRelease, modifierFileVersion, versionNotices, showVersionNotice, installCareerUpdate, installQuickChat, installQuickChatUi, matchOfficialsRules, installMatchOfficials, installMatchOfficialsUi, recruitmentRules, installRecruitment, installRecruitmentUi]
  .concat([installHubErrors, installHubAlerts, installDesktopShortcut, findExternalTeamLogo, installExternalTeamLogos])
  .concat(setupGearCatalog,installSetupGear,installSetupGearUi,installRatingDials,installWorldAttributes,installWorldAttributeUi,worldPlayerDefaults,worldCommunityPlayers,installHubVisuals,installCareerLayouts,installPlayerViewLayouts,installMixedSeries,installMixedSeriesUi,installManagerMenus,installHomePreview,installMatchStats,installMatchStatsUi,installHubAudio,installHubQol,installCareerInbox,installCareerInboxUi,installLocalAI,installLocalAIUi,installYChat,installYChatUi,createDmRelationships,careerRankedRules,installCareerRanked,installCareerRankedUi,installDynamics,installDynamicsUi,rankedCommunityData,installWorldRanked,installRankedCustomizationUi,installWorldPlayerLayouts,careerWikiData,installCareerWiki,installCareerWikiUi)
  .concat(patchCareerRegionSource,installCareerRegions,installBotPresets,readLocalTournamentModules,installTournamentFormats,installTournamentFormatsUi,installTournamentPresentation,installCareerStoryUi,installStandingsHistory,installAgencyUi,installTenacityCreator,installTenacityVisuals).map(fn => fn.toString()).join('\n');
fs.writeFileSync(main, source.replace('/* INVENTORY_HOOKS */', () => 'const quickChatCatalog = ' + JSON.stringify(quickChatCatalog) + ';\n' + hooks));
const output = path.resolve('bin/RLCareer-Overhaul.exe');
const config = path.resolve('.build/RLCareer-Overhaul.json');
const coachCatalog = require('./src/coach-catalog.json');
const portraits = require('./assets/coach-portraits/sources.json');
for (const profile of coachCatalog.profiles) {
  const portrait = portraits[profile.id];
  if (portrait) {
    const data = fs.readFileSync(path.join('assets/coach-portraits',portrait.file));
    profile.portrait = 'data:image/jpeg;base64,' + data.toString('base64');
  }
}
const coachAsset = path.resolve('.build/coach-catalog.json');
fs.writeFileSync(coachAsset,JSON.stringify(coachCatalog));
const teamLogos = path.resolve('.build/team-logos.json');
const logoFolder = path.resolve('assets/team-logos');
fs.writeFileSync(teamLogos,JSON.stringify(Object.fromEntries(fs.readdirSync(logoFolder)
  .filter(file=>/\.(?:png|jpe?g|webp)$/i.test(file))
  .map(file=>[file,fs.readFileSync(path.join(logoFolder,file)).toString('base64')]))));
const filstaUi = [
  'tier-ui','matches-ui','ux-ui','ux-season-ui','ux-awards-ui',
  'double-groups-ui','u64-ui','ux-standings-ui','ux-bracket-path-ui','player-agency-ui'
];
const filstaRenderer = path.resolve('.build/filsta-renderer.js');
const filstaTrophies = JSON.parse(fs.readFileSync(path.resolve('vendor/filsta/tournaments.json'),'utf8'))['ux-trophies.js'];
fs.writeFileSync(filstaRenderer,'(function(){const module={exports:{}};\n'+filstaTrophies+
  '\nwindow.__cabinetRules=module.exports;})();\n'+filstaUi.map(name => {
  let source = fs.readFileSync(path.resolve('vendor/filsta/ui',name+'.js'),'utf8');
  if (name==='ux-awards-ui') {
    const trophy = source.indexOf('  // ---------- trophy room ----------');
    if (trophy < 0) throw new Error('Filsta trophy-room section not found.');
    source = source.slice(0,trophy).replace(/<button[^>]*data-action="ux-awards-open"[^>]*>[\s\S]*?<\/button>/g,'') +
      '\n  try { render(); } catch {}\n})();\n';
  }
  return 'try {\n'+source+'\n} catch (error) { console.error("[Filsta port] '+name+':", error); }';
}).join('\n'));
const ext=require('./src/modifier-bundle.cjs').modifierBundle();
const extFile=path.resolve('.build/modifier-ui.js'), formatsFile=path.resolve('.build/formats.json');
fs.writeFileSync(extFile,ext.ui);
fs.writeFileSync(formatsFile,JSON.stringify({...require('./vendor/filsta/tournaments.json'),extensions:ext.files}));
const assets = {
  modifierUi:extFile,
  modIcon:path.resolve('assets/mod-icon.png'),
  tenacityBanner:path.resolve('assets/tenacity-banner.svg'),
  tenacityAvatar: path.resolve('assets/tenacity-avatar.jpg'),
  retalsAvatar: path.resolve('assets/retals-avatar.jpg'),
  filstaCredits: path.resolve('vendor/filsta/CREDITS.md'),
  filstaRenderer,
  filstaTournaments: formatsFile,
  homeArena: path.resolve('assets/home-arena.jpg'),
  aiLicense:path.resolve('vendor/llama-b13331/LICENSE'),
  aiServer:path.resolve('vendor/llama-b13331/llama-server.exe'),
  aiServerImpl:path.resolve('vendor/llama-b13331/llama-server-impl.dll'),
  aiMtmd:path.resolve('vendor/llama-b13331/mtmd.dll'),
  overhaulLicense: path.resolve('LICENSE'),
  releaseReadme: path.resolve('README.md'),
  releaseNotes: path.resolve('RELEASE-NOTES.md'),
  contributors:path.resolve('CREDITS.md'),
  thirdPartyNotices:path.resolve('THIRD-PARTY-NOTICES.txt'),
  inventoryTitles: path.resolve('src/title-catalog.json'),
  rankedPlayerMmr: path.resolve('src/ranked-player-mmr.json'),
  careerShopDefaults: path.resolve('src/career-shop-defaults.json'),
  cameraProfiles: path.resolve('src/camera-profiles.json'),
  playerAttributes: path.resolve('src/player-attributes.json'),
  ...Object.fromEntries(fs.readdirSync('vendor/vgm').map(name=>['vgm/'+name,path.resolve('vendor/vgm',name)])),
  sponsorBrands:path.resolve('assets/sponsor-brands.json'),
  gearBrandLogos: path.resolve('src/gear-brand-logos.json'),
  coachCatalog: coachAsset,
  teamLogos,
  retiredTeamLogos: path.resolve('assets/team-logos/retired.json'),
  hudArt: path.resolve('src/hud-art.json'),
  hudGlyphs: path.resolve('src/hud-glyphs.json'),
  botStyleInstaller: path.resolve('install-bot-style.py'),
  quickChatInstaller: path.resolve('install-quick-chat.py'),
  botStyle: path.resolve('src/rlc_bot_style.py'),
  advancedMoves: path.resolve('src/rlc_advanced_moves.py'),
  quickChat: path.resolve('src/rlc_quick_chat.py'),
  careerTitleProbe: path.resolve('bin/rlctitleprobe.dll'),
  careerSessionPlugin: path.resolve('bin/rlccareersession.dll'),
  nativeTitlesPlugin: path.resolve('bin/rlcnativetitles.dll'),
  nativeRankedPlugin: path.resolve('bin/rlcnativeranked.dll'),
  cameraPlugin: path.resolve('bin/rlcareercameras.dll'),
  intermissionMusic: path.resolve('assets/rl-music-background.wav'),
  timeoutMusic: path.resolve('assets/timeout-background.wav')
};
fs.writeFileSync(config, JSON.stringify({ main, output, assets, disableExperimentalSEAWarning: true }));
execFileSync(process.execPath, ['--build-sea=' + config], { stdio: 'inherit' });
if (process.platform === 'win32') {
  execFileSync('python', ['set-launcher-icon.py', output, 'assets/mod-icon.ico', source.match(/const version = '([\d.]+)'/)[1]], { stdio: 'inherit' });
}
execFileSync(output, ['--version'], { stdio: 'inherit' });
if (!execFileSync(output, ['--license']).equals(fs.readFileSync(assets.overhaulLicense))) {
  throw new Error('The launcher license differs from the release license.');
}
