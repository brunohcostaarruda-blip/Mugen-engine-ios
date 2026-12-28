import { inspectCharacterArchive, inspectStageArchive, decodeSffV1Sprite, decodeSffV2Sprite, type ImportedCharacter, type AirBox } from './engine';
import './style.css';
import { drawTrainingStage } from './engine/stage';
import { drawStageBackground, type StageSprite } from './engine/stage-render';
import type { ImportedStage } from './engine/archive';
import type { StageDefinition } from './engine/stage-def';
import { computeCameraPose } from './engine/camera';
import { CmdRecognizer, type CmdDocument } from './engine/cmd';
import { CnsRuntime, type CnsRuntimeContext } from './engine/cns-runtime';
import { resolvePlayerPush } from './engine/player-push';
import type { CmdDocument as P2CmdDocument } from './engine/cmd';
import { guardFlagAllows, hitFlagAllows, parseHitDef, type DefenderPosture } from './engine/hitdef';
import { resolveHitClash } from './engine/hit-clash';
import { isHitAllowed, type HitAttributeFilter } from './engine/hit-attributes';
import { HitOverrideSlots } from './engine/hit-override-slots';
import { decideFighterAI } from './engine/fighter-ai';
import { chooseAttackAction } from './engine/attack-selection';
import { resolveCombatAnimationTransition, shouldApplyCnsAnimation } from './engine/combat-animation';
import { advanceAnimationFrame, getAnimationClock, getAnimationTimeline } from './engine/animation-playback';
import { advanceGroundedRecovery } from './engine/grounded-recovery';
import { advanceFallPhysics } from './engine/fall-physics';
import { resolveHitReaction } from './engine/hit-reaction';
import { interruptAttackOnStateChange } from './engine/attack-interruption';
import { airAttackConnects } from './engine/combat-geometry';
import { shouldAirRecover } from './engine/air-recovery';
import { shouldCpuAirRecover } from './engine/cpu-air-recovery';
import { opponentDistance } from './engine/opponent-distance';
import { saveCharacterArchive, listCharacterArchives, getCharacterArchive, deleteCharacterArchive } from './engine/character-library';

type Fighter = { x: number; y: number; vx: number; color: string; facing: 1 | -1; health: number; attack: number };
type KfmFrame = { canvas: HTMLCanvasElement; x: number; y: number; duration: number; flipH: boolean; flipV: boolean; clsn1: AirBox[]; clsn2: AirBox[] };
type KfmAnimation = { frames: KfmFrame[]; loopStart: number };
const kfmAnimations = new Map<number, KfmAnimation>();
const p2Animations = new Map<number, KfmAnimation>();
let p2CurrentAction = 0;
let p2IdleAction = 0;
let p2FrameIndex = 0;
let p2FrameTicks = 0;
let p2ActionFinished = false;
let kfmCurrentAction = 0;
let kfmFrameIndex = 0;
let kfmFrameTicks = 0;
let kfmActionFinished = false;
let attackHitApplied = false;
let activeCommands: CmdDocument | undefined;
let selectedSkillCommands: string[] = ['', '', '', ''];
let activeCnsRuntime: CnsRuntime | undefined;
let cnsContext: CnsRuntimeContext | undefined;
let activeHitDef: Record<string, string> | undefined;
const p1HitOverrides = new HitOverrideSlots();
const p2HitOverrides = new HitOverrideSlots();
let p1HitByFilter: HitAttributeFilter | undefined;
let p1NotHitByFilter: HitAttributeFilter | undefined;
let p2HitByFilter: HitAttributeFilter | undefined;
let p2NotHitByFilter: HitAttributeFilter | undefined;
let p2Hitstun = 0;
let p2Knockback = 0;
let p2HitFlash = 0;
let p2VerticalVelocity = 0;
let p2Falling = false;
type P2CombatState = 'idle' | 'hitstun' | 'knockdown' | 'recovery';
let p2CombatState: P2CombatState = 'idle';
let p2DownTimer = 0;
let p2RecoveryTimer = 0;
let p2Guarding = false;
let p2AttackHitApplied = false;
let p2CnsRuntime: CnsRuntime | undefined;
let p2CnsContext: CnsRuntimeContext | undefined;
let p1PlayerPush = true;
let p2PlayerPush = true;
let p2ActiveHitDef: Record<string, string> | undefined;
let p2ActiveCommands: P2CmdDocument | undefined;
const p2CommandRecognizer = new CmdRecognizer();
let p1Hitstun = 0;
let p1Knockback = 0;
let p1Falling = false;
let p1VerticalVelocity = 0;
let p1CanAirRecover = false;
let p2CanAirRecover = false;
let p1FallStartFrame = 0;
let p2FallStartFrame = 0;
type P1CombatState = 'idle' | 'hitstun' | 'knockdown' | 'recovery';
let p1CombatState: P1CombatState = 'idle';
let p1DownTimer = 0;
let p1RecoveryTimer = 0;
let battleMode: 'versus-ai' | 'watch' = 'versus-ai';
let cpuDifficulty = 5;
let matchOver = false;
let hitPauseFrames = 0;
let cameraShakeFrames = 0;
let cameraShakeStrength = 0;
let cameraCenterX = 450;
let cameraCenterY = 255;
let cameraZoom = 1;
let activeStageDefinition: StageDefinition | undefined;
let activeStageSprites = new Map<string, StageSprite>();
let activeStageName = '';
let activeStageAnimations: import('./engine/air').AirDocument['animations'] = [];
let activeStageAnimationMap = new Map<number, import('./engine/air').AirAnimation>();
let stageFrame = 0;
const commandRecognizer = new CmdRecognizer();
let simulationFrame = 0;
let lastDirectionToken = '';
function recordDirectionInput() {
  const horizontal = keys.has('ArrowLeft') ? (p1.facing === 1 ? 'B' : 'F') : keys.has('ArrowRight') ? (p1.facing === 1 ? 'F' : 'B') : '';
  const vertical = keys.has('ArrowDown') ? 'D' : keys.has('ArrowUp') ? 'U' : '';
  const token = vertical && horizontal ? vertical + horizontal : vertical || horizontal;
  if (token && token !== lastDirectionToken) { commandRecognizer.push(token, simulationFrame); reportMatchedCommands(); }
  lastDirectionToken = token;
}
function reportMatchedCommands() {
  if (!activeCommands) return;
  const matched = commandRecognizer.matchedNames(activeCommands, simulationFrame);
  if (matched.length) {
    if (cnsContext) cnsContext.command = matched[0];
    document.querySelector<HTMLElement>('#game-message')!.textContent = 'CMD DETECTADO: ' + matched.join(', ');
  }
}
function prepareKfmAnimations(character: ImportedCharacter): { actions: number; decodedFrames: number } {
  kfmAnimations.clear();
  kfmCurrentAction = 0; kfmFrameIndex = 0; kfmFrameTicks = 0; kfmActionFinished = false;
  const decoded = new Map<number, HTMLCanvasElement>();
  let decodedFrames = 0;
  if (!character.spriteData || !character.sprites || character.sprites.version !== "2.x" || !character.animations) return { actions: 0, decodedFrames: 0 };
  for (const action of character.animations.animations) {
    const frames: KfmFrame[] = [];
    for (const frame of action.frames) {
      const spriteIndex = character.sprites.sprites.findIndex(sprite => sprite.group === frame.group && sprite.image === frame.image);
      if (spriteIndex < 0) continue;
      try {
        let canvas = decoded.get(spriteIndex);
        if (!canvas) {
          const sprite = decodeSffV2Sprite(character.spriteData, spriteIndex);
          canvas = document.createElement("canvas");
          canvas.width = sprite.width; canvas.height = sprite.height;
          const context = canvas.getContext("2d");
          if (!context) continue;
          context.putImageData(new ImageData(sprite.pixels, sprite.width, sprite.height), 0, 0);
          decoded.set(spriteIndex, canvas);
        }
        frames.push({ canvas, x: frame.x - character.sprites.sprites[spriteIndex].axisX,
          y: frame.y - character.sprites.sprites[spriteIndex].axisY, duration: frame.duration,
          flipH: frame.flipH, flipV: frame.flipV, clsn1: frame.clsn1, clsn2: frame.clsn2 });
        decodedFrames++;
      } catch (error) {
        console.warn("Frame AIR/SFF não suportado:", action.action, frame.group, frame.image, error);
      }
    }
    if (frames.length) kfmAnimations.set(action.action, { frames, loopStart: action.loopStart });
  }
  return { actions: kfmAnimations.size, decodedFrames };
}
function playKfmAction(action: number, restart = false, element = 1) {
  if (!kfmAnimations.has(action)) action = 0;
  if (action === kfmCurrentAction && !restart) return;
  kfmCurrentAction = action; kfmFrameIndex = Math.max(0, Math.min(kfmAnimations.get(action)!.frames.length - 1, Math.floor(element) - 1)); kfmFrameTicks = 0; kfmActionFinished = false;
}
function prepareP2Animations(character: ImportedCharacter): { actions: number; decodedFrames: number } {
  p2Animations.clear(); p2CurrentAction = 0; p2IdleAction = 0; p2FrameIndex = 0; p2FrameTicks = 0; p2ActionFinished = false;
  let decodedFrames = 0;
  if (!character.spriteData || !character.sprites || character.sprites.version !== "2.x" || !character.animations) return { actions: 0, decodedFrames: 0 };
  const decoded = new Map<number, HTMLCanvasElement>();
  for (const action of character.animations.animations) {
    const frames: KfmFrame[] = [];
    for (const frame of action.frames) {
      const spriteIndex = character.sprites.sprites.findIndex(sprite => sprite.group === frame.group && sprite.image === frame.image);
      if (spriteIndex < 0) continue;
      try {
        let canvas = decoded.get(spriteIndex);
        if (!canvas) {
          const sprite = decodeSffV2Sprite(character.spriteData, spriteIndex);
          canvas = document.createElement("canvas"); canvas.width = sprite.width; canvas.height = sprite.height;
          const context = canvas.getContext("2d");
          if (!context) continue;
          context.putImageData(new ImageData(sprite.pixels, sprite.width, sprite.height), 0, 0);
          decoded.set(spriteIndex, canvas);
        }
        frames.push({ canvas, x: frame.x - character.sprites.sprites[spriteIndex].axisX,
          y: frame.y - character.sprites.sprites[spriteIndex].axisY, duration: frame.duration,
          flipH: frame.flipH, flipV: frame.flipV, clsn1: frame.clsn1, clsn2: frame.clsn2 });
        decodedFrames++;
      } catch (error) { console.warn("Frame do Player 2 não suportado:", action.action, error); }
    }
    if (frames.length) p2Animations.set(action.action, { frames, loopStart: action.loopStart });
  }
  p2IdleAction = p2Animations.has(0) ? 0 : (p2Animations.keys().next().value ?? -1);
  p2CurrentAction = p2IdleAction;
  return { actions: p2Animations.size, decodedFrames };
}
function currentP2Frame(): KfmFrame | undefined {
  return p2Animations.get(p2CurrentAction)?.frames[p2FrameIndex];
}
function chooseP2AttackAction(button: "x" | "y" | "a" | "b"): number {
  return chooseAttackAction(
    [...p2Animations.entries()].map(([action, animation]) => ({
      action,
      hasHitbox: animation.frames.some(frame => frame.clsn1.length > 0)
    })),
    button,
    p2.y < 300,
    p2IdleAction
  );
}
function p2ActionDuration(action: number): number {
  const frames = p2Animations.get(action)?.frames ?? [];
  return Math.max(1, frames.reduce((total, frame) => total + (frame.duration > 0 ? frame.duration : 1), 0));
}
function playP2Action(action: number, restart = false, element = 1) {
  if (!p2Animations.has(action)) action = -1;
  if (action === p2CurrentAction && !restart) return;
  p2CurrentAction = action; p2FrameIndex = Math.max(0, Math.min(p2Animations.get(action)!.frames.length - 1, Math.floor(element) - 1)); p2FrameTicks = 0; p2ActionFinished = false;
}
function setP2CombatState(state: P2CombatState, forceRestart = false) {
  const transition = resolveCombatAnimationTransition(p2CombatState, state, p2Animations.keys(), p2IdleAction, forceRestart);
  if (!transition.restart) return;
  p2CombatState = state;
  // Standard common MUGEN action numbers are used only when present in this character.
  playP2Action(transition.action, true);
}
function setP1CombatState(state: P1CombatState, forceRestart = false) {
  const transition = resolveCombatAnimationTransition(p1CombatState, state, kfmAnimations.keys(), 0, forceRestart);
  if (!transition.restart) return;
  p1CombatState = state;
  // Use common MUGEN reaction actions when the imported character provides them.
  playKfmAction(transition.action, true);
}

function advanceP2Animation() {
  const animation = p2Animations.get(p2CurrentAction);
  if (!animation || !animation.frames.length || p2ActionFinished) return;
  const next = advanceAnimationFrame(animation.frames.map(frame => frame.duration), animation.loopStart,
    { frameIndex: p2FrameIndex, frameTicks: p2FrameTicks, finished: p2ActionFinished });
  p2FrameIndex = next.frameIndex; p2FrameTicks = next.frameTicks; p2ActionFinished = next.finished;
}

function createFighterPortrait(animations: Map<number, KfmAnimation>): string | undefined {
  const animation = animations.get(0) ?? animations.values().next().value as KfmAnimation | undefined;
  const frame = animation?.frames.find(item => item.canvas.width > 0 && item.canvas.height > 0);
  if (!frame) return undefined;
  const portrait = document.createElement('canvas');
  portrait.width = 128; portrait.height = 128;
  const context = portrait.getContext('2d');
  if (!context) return undefined;
  const scale = Math.min(112 / frame.canvas.width, 112 / frame.canvas.height);
  const width = frame.canvas.width * scale, height = frame.canvas.height * scale;
  context.save(); context.translate(64, 64);
  context.scale(frame.flipH ? -1 : 1, frame.flipV ? -1 : 1);
  context.drawImage(frame.canvas, -width / 2, -height / 2, width, height);
  context.restore();
  return portrait.toDataURL('image/png');
}
function updateFighterPreview(slot: 'p1' | 'p2', name: string, animations: Map<number, KfmAnimation>) {
  const image = createFighterPortrait(animations);
  const prefix = slot === 'p1' ? 'fighter-preview-p1' : 'fighter-preview-p2';
  const card = document.getElementById(prefix);
  const avatar = card?.querySelector<HTMLElement>('.fighter-avatar');
  const title = document.getElementById(prefix + '-name');
  const status = document.getElementById(prefix + '-status');
  if (title) title.textContent = name;
  if (status) status.textContent = image ? 'Retrato extraído do SFF' : 'Sprites não renderizáveis';
  if (avatar) {
    avatar.replaceChildren();
    if (image) { const portrait = document.createElement('img'); portrait.src = image; portrait.alt = 'Retrato de ' + name; avatar.append(portrait); }
    else avatar.textContent = slot.toUpperCase();
  }
}
function currentKfmFrame(): KfmFrame | undefined {
  return kfmAnimations.get(kfmCurrentAction)?.frames[kfmFrameIndex];
}
function advanceKfmAnimation() {
  const animation = kfmAnimations.get(kfmCurrentAction);
  if (!animation || kfmActionFinished || !animation.frames.length) return;
  const next = advanceAnimationFrame(animation.frames.map(frame => frame.duration), animation.loopStart,
    { frameIndex: kfmFrameIndex, frameTicks: kfmFrameTicks, finished: kfmActionFinished });
  kfmFrameIndex = next.frameIndex; kfmFrameTicks = next.frameTicks; kfmActionFinished = next.finished;
}

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <header class="topbar"><div class="brand-mark">FW</div><div><strong>FIGHTING WEB ENGINE</strong><small>WEB BUILD · 0.1.0</small></div><span class="status"><i></i> PROTÓTIPO</span></header>
  <main>
    <section class="hero"><div class="eyebrow">SEU UNIVERSO DE LUTA, NO NAVEGADOR</div><h1>Fighting <span>Web Engine</span></h1><p>Uma plataforma independente para organizar personagens, explorar compatibilidade e jogar no celular.</p></section>
    <section class="workspace">
      <div class="section-head"><div><span class="eyebrow">01 / BIBLIOTECA</span><h2>Importar conteúdo</h2></div><span class="tag">ZIP</span></div>
      <label class="dropzone" for="zip-input"><span class="upload-icon">＋</span><strong>Escolher arquivo ZIP</strong><small>Selecione um pacote de personagem ou cenário</small><input id="zip-input" type="file" accept=".zip,application/zip" /></label>
      <div id="import-result" class="import-result">Nenhum arquivo importado ainda.</div>\n      <label class="dropzone secondary-import" for="stage-zip-input"><span class="upload-icon">＋</span><strong>Importar cenário MUGEN</strong><small>ZIP com DEF e SFF do cenário</small><input id="stage-zip-input" type="file" accept=".zip,application/zip" /></label><div id="stage-import-result" class="import-result">Usando cenário de treino original.</div>
      <div class="character-library"><div class="library-heading"><strong>Biblioteca salva</strong><small>Personagens ficam neste navegador após fechar o app.</small></div><div id="character-library-list" class="library-list">Carregando biblioteca…</div></div>
      <div class="section-head game-head"><div><span class="eyebrow">02 / SELEÇÃO</span><h2>Personagem de teste</h2></div><span class="tag live">1 DISPONÍVEL</span></div>
      <div class="roster"><div class="fighter-preview-grid"><div class="fighter-card" id="fighter-preview-p1"><span class="fighter-avatar">P1</span><span><strong id="fighter-preview-p1-name">Player 1</strong><small id="fighter-preview-p1-status">Aguardando personagem</small></span><span class="selected-mark">P1</span></div><div class="fighter-card" id="fighter-preview-p2"><span class="fighter-avatar">P2</span><span><strong id="fighter-preview-p2-name">Player 2</strong><small id="fighter-preview-p2-status">Aguardando personagem</small></span><span class="selected-mark">P2</span></div></div><p class="roster-note">Os retratos são gerados a partir dos frames SFF/AIR decodificados de cada personagem.</p><div class="fighter-picker-grid"><label>ESCOLHER PLAYER 1<select id="roster-p1-select"><option value="">Selecione um personagem salvo</option></select></label><label>ESCOLHER PLAYER 2<select id="roster-p2-select"><option value="">Selecione um personagem salvo</option></select></label></div><p class="roster-note">Escolha os dois lutadores aqui. No Watch Mode, ambos serão controlados pela IA.</p><label class="dropzone secondary-import" for="p2-zip-input"><span class="upload-icon">＋</span><strong>Importar personagem do Player 2</strong><small>ZIP separado · opcional</small><input id="p2-zip-input" type="file" accept=".zip,application/zip" /></label><div id="p2-import-result" class="import-result">Player 2 ainda usa o boneco provisório.</div></div>
      <div class="section-head game-head"><div><span class="eyebrow">03 / LABORATÓRIO</span><h2>Área de combate</h2></div><span class="tag live">INTERATIVO</span></div>
      <div class="battle-mode"><label for="battle-mode">MODO DE LUTA</label><select id="battle-mode"><option value="versus-ai">1P vs CPU · oponente com IA</option><option value="watch">WATCH MODE · CPU vs CPU</option></select><label for="cpu-difficulty">DIFICULDADE DA IA</label><select id="cpu-difficulty"><option value="1">1 · Muito fácil</option><option value="2">2 · Fácil</option><option value="3">3 · Casual</option><option value="4">4 · Normal</option><option value="5" selected>5 · Intermediária</option><option value="6">6 · Difícil</option><option value="7">7 · Muito difícil</option><option value="8">8 · Expert</option></select><small id="battle-mode-note">Você controla o Player 1; o Player 2 luta com IA.</small></div><div class="game-shell"><div class="game-hud"><div><b id="fighter1-name">PLAYER 1</b><div class="health"><i id="hp1"></i></div></div><div class="round">ROUND <strong>01</strong></div><div class="right"><b id="fighter2-name">PLAYER 2</b><div class="health"><i id="hp2"></i></div></div></div><canvas id="arena" width="900" height="420" aria-label="Protótipo de arena de luta 2D"></canvas><div class="game-footer"><span id="game-message">IMPORTE O ZIP DO KFM PARA CARREGAR AS ANIMAÇÕES</span><button id="reset" type="button">REINICIAR</button></div></div>
      <div class="controls"><div class="pad"><button data-action="left" aria-label="Mover para esquerda">←</button><button data-action="right" aria-label="Mover para direita">→</button><button data-action="down" aria-label="Abaixar">↓</button><button data-action="jump" aria-label="Pular">↑</button></div><div class="pad actions"><button data-action="guard">DEF</button><button data-action="x" class="attack">X</button><button data-action="y" class="attack">Y</button><button data-action="a" class="attack">A</button><button data-action="b" class="attack">B</button></div></div>
      <section class="control-settings" aria-label="Configurações dos controles">
        <div class="settings-heading"><div><span class="eyebrow">CONTROLES</span><strong>Configurar habilidades</strong></div><label>Modo <select id="control-mode"><option value="classic">Clássico · combinações</option><option value="mobile">Mobile · botões extras</option></select></label></div>
        <p>Escolha quais comandos CMD serão ligados aos quatro botões extras. Eles só aparecem no modo Mobile. No Watch Mode, os dois lutadores são controlados pela IA.</p>
        <div class="skill-mappings">
          <label>H1 <select data-skill-map="0"><option value="">Importe um personagem</option></select></label>
          <label>H2 <select data-skill-map="1"><option value="">Importe um personagem</option></select></label>
          <label>H3 <select data-skill-map="2"><option value="">Importe um personagem</option></select></label>
          <label>H4 <select data-skill-map="3"><option value="">Importe um personagem</option></select></label>
        </div>
        <div class="pad skill-buttons"><button data-skill-button="0">H1</button><button data-skill-button="1">H2</button><button data-skill-button="2">H3</button><button data-skill-button="3">H4</button></div>
      </section>
    </section>
    <section class="notice"><strong>Compatibilidade em desenvolvimento</strong><p>Os dois slots de personagem aceitam ZIPs independentes, com sprites e AIR próprios; cada um possui um runtime CNS parcial. O modo versus permite jogar contra a CPU e Watch Mode executa os dois lutadores autonomamente. A IA oferece oito níveis de dificuldade prototípicos. HitDef bilateral, vida, hitstun e queda estão implementados parcialmente. AILevel já está disponível como variável de trigger CNS (níveis 0-8), mas a ativação e interpretação completa da IA MUGEN ainda faltam. Também faltam colisão/defesa completas, recuperação autêntica, SND, storyboards e compatibilidade MUGEN integral.</p></section>
  </main><footer>FIGHTING WEB ENGINE <span>PROJETO INDEPENDENTE</span></footer>
`;

const input = document.querySelector<HTMLInputElement>('#zip-input')!;
const stageInput = document.querySelector<HTMLInputElement>('#stage-zip-input')!;
const stageImportResult = document.querySelector<HTMLDivElement>('#stage-import-result')!;
stageInput.addEventListener('change', async () => {
  const file = stageInput.files?.[0];
  if (!file) return;
  stageImportResult.textContent = 'Lendo cenário e decodificando sprites…';
  try {
    const imported: ImportedStage = await inspectStageArchive(file);
    if (!imported.spriteData || !imported.sprites) throw new Error('O cenário não contém um SFF válido.');
    const requiredSprites = new Set<string>();
    for (const layer of imported.definition.backgrounds) {
      if (layer.sprite && layer.type !== 'anim') requiredSprites.add(layer.sprite[0] + ',' + layer.sprite[1]);
      if (layer.type === 'anim' && layer.action !== undefined) {
        const action = imported.animations?.animations.find(item => item.action === layer.action);
        for (const frame of action?.frames ?? []) requiredSprites.add(frame.group + ',' + frame.image);
      }
    }
    const decoded = new Map<string, StageSprite>();
    for (const key of requiredSprites) {
      const [group, image] = key.split(',').map(Number);
      const index = imported.sprites.sprites.findIndex(sprite => sprite.group === group && sprite.image === image);
      if (index < 0) continue;
      const meta = imported.sprites.sprites[index];
      const pixels = imported.sprites.version === '2.x' ? decodeSffV2Sprite(imported.spriteData, index) : decodeSffV1Sprite(imported.spriteData, index, imported.sprites);
      const spriteCanvas = document.createElement('canvas');
      spriteCanvas.width = pixels.width; spriteCanvas.height = pixels.height;
      const spriteContext = spriteCanvas.getContext('2d');
      if (!spriteContext) continue;
      spriteContext.putImageData(new ImageData(pixels.pixels, pixels.width, pixels.height), 0, 0);
      decoded.set(key, { canvas: spriteCanvas, axisX: meta.axisX, axisY: meta.axisY });
    }
    if (!decoded.size) throw new Error('Nenhum sprite de fundo foi decodificado.');
    activeStageDefinition = imported.definition;
    activeStageSprites = decoded;
    activeStageAnimations = imported.animations?.animations ?? [];
    activeStageAnimationMap = new Map(activeStageAnimations.map(animation => [animation.action, animation]));
    activeStageName = imported.definition.name;
    stageFrame = 0;
    const animatedCount = imported.definition.backgrounds.filter(layer => layer.type === 'anim').length;
    stageImportResult.textContent = 'Cenário carregado: ' + activeStageName + ' · SFF ' + imported.sprites.version + ' · ' + decoded.size + ' sprites · ' + imported.definition.backgrounds.length + ' camadas · ' + animatedCount + ' animadas.';
  } catch (error) {
    stageImportResult.textContent = error instanceof Error ? error.message : 'Falha ao importar cenário.';
  }
});
const p2Input = document.querySelector<HTMLInputElement>('#p2-zip-input')!;
const battleModeSelect = document.querySelector<HTMLSelectElement>('#battle-mode')!;
const battleModeNote = document.querySelector<HTMLElement>('#battle-mode-note')!;
const cpuDifficultySelect = document.querySelector<HTMLSelectElement>('#cpu-difficulty')!;
cpuDifficultySelect.addEventListener('change', () => {
  cpuDifficulty = Math.max(1, Math.min(8, Number(cpuDifficultySelect.value) || 5));
  if (cnsContext) cnsContext.aiLevel = battleMode === 'watch' ? cpuDifficulty : 0;
  if (p2CnsContext) p2CnsContext.aiLevel = cpuDifficulty;
  document.querySelector<HTMLElement>('#game-message')!.textContent = 'DIFICULDADE DA IA ATUALIZADA: ' + cpuDifficulty + '/8';
});
const p2ImportResult = document.querySelector<HTMLDivElement>('#p2-import-result')!;
const result = document.querySelector<HTMLDivElement>('#import-result')!;
const controlMode = document.querySelector<HTMLSelectElement>('#control-mode')!;
const CONTROL_SETTINGS_KEY = 'fighting-web-engine:controls:v1';
function loadControlSettings() {
  try {
    const raw = localStorage.getItem(CONTROL_SETTINGS_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw) as { mode?: string; skills?: unknown };
    if (saved.mode === 'classic' || saved.mode === 'mobile') controlMode.value = saved.mode;
    const savedSkills = saved.skills;
    if (Array.isArray(savedSkills)) {
      selectedSkillCommands = Array.from({ length: 4 }, (_, index) =>
        typeof savedSkills[index] === 'string' ? savedSkills[index] : '');
    }
  } catch {
    // Ignore invalid or unavailable browser storage and keep safe defaults.
  }
}
function saveControlSettings() {
  try {
    localStorage.setItem(CONTROL_SETTINGS_KEY, JSON.stringify({
      mode: controlMode.value,
      skills: selectedSkillCommands
    }));
  } catch {
    // The controls remain usable for this session if storage is unavailable.
  }
}
loadControlSettings();
function renderSkillControls() {
  const commands = activeCommands?.commands ?? [];
  document.querySelectorAll<HTMLSelectElement>('[data-skill-map]').forEach(select => {
    const slot = Number(select.dataset.skillMap);
    const previous = selectedSkillCommands[slot];
    select.innerHTML = commands.length
      ? commands.map(command => '<option value="' + escapeHtml(command.name) + '">' + escapeHtml(command.name) + '</option>').join('')
      : '<option value="">Nenhum comando CMD encontrado</option>';
    if (commands.some(command => command.name === previous)) select.value = previous;
    else selectedSkillCommands[slot] = commands[slot]?.name ?? commands[0]?.name ?? '';
    if (selectedSkillCommands[slot]) select.value = selectedSkillCommands[slot];
    select.disabled = !commands.length;
  });
  document.querySelectorAll<HTMLButtonElement>('[data-skill-button]').forEach(button => {
    const slot = Number(button.dataset.skillButton);
    const command = selectedSkillCommands[slot];
    button.textContent = command || 'H' + (slot + 1);
    button.hidden = controlMode.value !== 'mobile';
    button.disabled = !command;
    button.title = command ? 'Ativar ' + command : 'Importe um personagem com comandos CMD';
  });
}
p2Input.addEventListener('change', async () => {
  const file = p2Input.files?.[0];
  if (!file) return;
  p2ImportResult.textContent = 'Lendo personagem do Player 2…';
  try {
    const imported = await inspectCharacterArchive(file);
    const prepared = prepareP2Animations(imported);
    updateFighterPreview('p2', imported.definition.displayName, p2Animations);
    if (!savedArchiveLoads.has(file)) {
      try { const saved = await saveCharacterArchive(file, imported.definition.displayName, "p2"); await refreshCharacterLibrary(); const picker = document.querySelector<HTMLSelectElement>('#roster-p2-select'); if (picker) picker.value = saved.id; }
      catch (libraryError) { p2ImportResult.textContent = 'Personagem carregado, mas não foi salvo na biblioteca: ' + (libraryError instanceof Error ? libraryError.message : 'armazenamento indisponível'); }
    }
    document.querySelector<HTMLElement>('#fighter2-name')!.textContent = imported.definition.displayName.toUpperCase();
    p2ActiveCommands = imported.commands;
    p2CnsRuntime = new CnsRuntime(imported.stateDocuments);
    p2CnsContext = p2CnsRuntime.hasState(0) ? p2CnsRuntime.start({ stateNo: 0, stateTime: 0, animation: p2IdleAction, x: 680, y: 300, velocityX: 0, velocityY: 0, life: 1000, power: 0, control: true, aiLevel: cpuDifficulty }, 0).context : undefined;
    p2ActiveHitDef = undefined;
    p2CommandRecognizer.clear();
    p2ImportResult.innerHTML = '<div class="import-success">✓ PLAYER 2 CARREGADO</div><strong>' +
      escapeHtml(imported.definition.displayName) + '</strong><small>' +
      prepared.actions + ' ações · ' + prepared.decodedFrames + ' frames renderizáveis · ' + (imported.stateDocuments.reduce((n, d) => n + d.states.length, 0)) + ' estados CNS · ' + (imported.commands?.commands.length ?? 0) + ' comandos CMD · ' +
      (imported.sprites?.spriteCount ?? 0) + ' sprites SFF</small>' +
      (prepared.decodedFrames ? '<p class="muted">Sprites, animações AIR e um runtime CNS independente estão ativos. CMD/HitDef e reações ainda têm cobertura parcial.</p>' :
        '<p class="muted">O pacote foi lido, mas não há frames SFF v2/AIR compatíveis para renderização neste protótipo.</p>');
    if (kfmAnimations.size && p2Animations.size) resetMatch();
    p2Input.dispatchEvent(new CustomEvent('fighter-import-complete', { detail: { slot: 'p2', ok: true } }));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Não foi possível carregar o Player 2.';
    p2ImportResult.textContent = message;
    p2Input.dispatchEvent(new CustomEvent('fighter-import-complete', { detail: { slot: 'p2', ok: false, message } }));
  }
});
battleModeSelect.addEventListener('change', () => {
  if (battleModeSelect.value === 'watch' && (!kfmAnimations.size || !p2Animations.size)) {
    battleModeSelect.value = 'versus-ai';
    battleModeNote.textContent = 'Para Watch Mode, importe um personagem com sprites/AIR em cada slot.';
    return;
  }
  battleMode = battleModeSelect.value === 'watch' ? 'watch' : 'versus-ai';
  const controls = document.querySelector<HTMLElement>('.controls');
  const settings = document.querySelector<HTMLElement>('.control-settings');
  if (controls) controls.hidden = battleMode === 'watch';
  if (settings) settings.hidden = battleMode === 'watch';
  battleModeNote.textContent = battleMode === 'watch'
    ? 'Dois personagens selecionados lutam automaticamente. Toque em Reiniciar para uma nova luta.'
    : 'Você controla o Player 1; o Player 2 luta com IA.';
  document.querySelector<HTMLElement>('#game-message')!.textContent = battleMode === 'watch' ? 'WATCH MODE INICIADO' : 'MODO 1P VS CPU';
});
input.addEventListener('change', async () => {
  const file = input.files?.[0];
  if (!file) return;
  result.textContent = 'Lendo pacote MUGEN…';
  try {
    const imported = await inspectCharacterArchive(file);
    activeCommands = imported.commands;
    renderSkillControls();
    activeCnsRuntime = new CnsRuntime(imported.stateDocuments);
    cnsContext = activeCnsRuntime.hasState(0) ? activeCnsRuntime.start({
      stateNo: 0, stateTime: 0, animation: 0, x: 220, y: 300,
      velocityX: 0, velocityY: 0, life: 1000, power: 0, control: true, aiLevel: battleMode === 'watch' ? cpuDifficulty : 0
    }, 0).context : undefined;
    commandRecognizer.clear(); lastDirectionToken = ''; simulationFrame = 0;
    const prepared = prepareKfmAnimations(imported);
    updateFighterPreview('p1', imported.definition.displayName, kfmAnimations);
    if (!savedArchiveLoads.has(file)) {
      try { const saved = await saveCharacterArchive(file, imported.definition.displayName, "p1"); await refreshCharacterLibrary(); const picker = document.querySelector<HTMLSelectElement>('#roster-p1-select'); if (picker) picker.value = saved.id; }
      catch (libraryError) { result.textContent = 'Personagem carregado, mas não foi salvo na biblioteca: ' + (libraryError instanceof Error ? libraryError.message : 'armazenamento indisponível'); }
    }
    document.querySelector<HTMLElement>('#fighter1-name')!.textContent = imported.definition.displayName.toUpperCase();
    const actions = imported.animations?.animations.length ?? 0;
    const frames = imported.animations?.animations.reduce((sum, action) => sum + action.frames.length, 0) ?? 0;
    const cnsStates = imported.stateDocuments.reduce((sum, document) => sum + document.states.length, 0);
    const cnsControllers = imported.stateDocuments.reduce((sum, document) => sum + document.states.reduce((count, state) => count + state.controllers.length, 0), 0);
    const cnsDiagnostics = imported.stateDocuments.reduce((sum, document) => sum + document.diagnostics.length, 0);
    const spriteCount = imported.sprites?.spriteCount ?? 0;
    const paletteCount = imported.sprites?.paletteCount ?? 0;
    const sffVersion = imported.sprites?.version ?? 'não encontrado';
    const sffWarnings = imported.sprites?.diagnostics.length ?? 0;
    const detected = ['.sff', '.air', '.cmd', '.cns', '.snd'].filter(ext =>
      imported.files.some(path => path.toLowerCase().endsWith(ext)));
    result.innerHTML = '<div class="import-success">✓ PERSONAGEM ANALISADO</div><strong>' +
      escapeHtml(imported.definition.displayName) + '</strong><small>' +
      escapeHtml(imported.definition.author) + ' · ' + imported.files.length +
      ' arquivos · ' + actions + ' ações · ' + frames + ' frames AIR · ' + (imported.commands?.commands.length ?? 0) + ' comandos CMD · ' + cnsStates + ' estados CNS / ' + cnsControllers + ' controllers · ' + cnsDiagnostics + ' avisos CNS · ' + spriteCount + ' sprites SFF (' + sffVersion + ') · ' + paletteCount + ' paletas · ' + sffWarnings + ' avisos</small><div class="file-types">' +
      (detected.length ? detected.map(x => '<span>' + x.toUpperCase() + '</span>').join('') : '<span>Assets adicionais não detectados</span>') +
      '</div>' +
      (imported.missingCharacterFiles.length ? '<p class="muted">Arquivos do personagem ausentes: ' + imported.missingCharacterFiles.map(escapeHtml).join(', ') + '.</p>' : '<p class="muted">Arquivos principais declarados no DEF encontrados no ZIP.</p>') +
      (imported.sharedEngineFiles.length ? '<p class="muted">Dependência compartilhada do motor: ' + imported.sharedEngineFiles.map(escapeHtml).join(', ') + '.</p>' : '') +
      '<p class="muted">' + (prepared.decodedFrames ? prepared.decodedFrames + ' frames AIR decodificados em ' + prepared.actions + ' ações.' : 'Nenhum frame AIR pôde ser renderizado.') + ' O CMD reconhece sequências básicas dos controles e pode acionar estados CNS globais compatíveis; o runtime CNS executa apenas um subconjunto de controllers.</p>';
    if (kfmAnimations.size && p2Animations.size) resetMatch();
    input.dispatchEvent(new CustomEvent('fighter-import-complete', { detail: { slot: 'p1', ok: true } }));
  } catch (characterError) {
    try {
      const stage = await inspectStageArchive(file);
      result.innerHTML = '<div class="import-success">✓ CENÁRIO ANALISADO</div><strong>' +
        escapeHtml(stage.definition.name) + '</strong><small>' +
        escapeHtml(stage.definition.author) + ' · ' + stage.files.length + ' arquivos · ' +
        stage.definition.backgrounds.length + ' camadas de cenário · ' +
        stage.definition.controllers.length + ' controladores de fundo · ' +
        (stage.sprites?.spriteCount ?? 0) + ' sprites SFF</small>' +
        (stage.missingFiles.length ? '<p class="muted">Arquivo ausente: ' + stage.missingFiles.map(escapeHtml).join(', ') + '.</p>' :
          '<p class="muted">DEF e dependência SFF encontrados. O cenário foi analisado, mas ainda não substitui a arena durante a luta.</p>');
      input.dispatchEvent(new CustomEvent('fighter-import-complete', { detail: { slot: 'p1', ok: false, message: 'O arquivo selecionado é um cenário, não um personagem.' } }));
    } catch (stageError) {
      const message = stageError instanceof Error ? stageError.message : characterError instanceof Error ? characterError.message : 'Não foi possível analisar o pacote.';
      result.textContent = message;
      input.dispatchEvent(new CustomEvent('fighter-import-complete', { detail: { slot: 'p1', ok: false, message } }));
    }
  }
});
controlMode.addEventListener('change', () => { saveControlSettings(); renderSkillControls(); });
document.querySelectorAll<HTMLSelectElement>('[data-skill-map]').forEach(select => {
  select.addEventListener('change', () => {
    selectedSkillCommands[Number(select.dataset.skillMap)] = select.value;
    saveControlSettings();
    renderSkillControls();
  });
});
document.querySelectorAll<HTMLButtonElement>('[data-skill-button]').forEach(button => {
  button.addEventListener('click', () => {
    const command = selectedSkillCommands[Number(button.dataset.skillButton)];
    if (!command || !cnsContext) {
      document.querySelector<HTMLElement>('#game-message')!.textContent = 'Importe um personagem com CMD/CNS compatíveis primeiro.';
      return;
    }
    cnsContext.command = command;
    document.querySelector<HTMLElement>('#game-message')!.textContent = 'HABILIDADE SOLICITADA: ' + command;
  });
});
const savedArchiveLoads = new WeakSet<File>();
async function loadCharacterIntoSlot(id: string, slot: 'p1' | 'p2') {
  const entry = await getCharacterArchive(id);
  if (!entry) throw new Error('Este ZIP não está mais na biblioteca.');
  const file = new File([entry.archive], entry.fileName, { type: 'application/zip' });
  savedArchiveLoads.add(file);
  const transfer = new DataTransfer();
  transfer.items.add(file);
  const picker = slot === 'p1' ? input : p2Input;
  picker.files = transfer.files;
  const completed = new Promise<void>((resolve, reject) => {
    const onComplete = (event: Event) => {
      const detail = (event as CustomEvent<{ slot: 'p1' | 'p2'; ok: boolean; message?: string }>).detail;
      if (detail?.slot !== slot) return;
      picker.removeEventListener('fighter-import-complete', onComplete);
      if (detail.ok) resolve(); else reject(new Error(detail.message || 'Não foi possível importar este personagem.'));
    };
    picker.addEventListener('fighter-import-complete', onComplete);
  });
  picker.dispatchEvent(new Event('change'));
  await completed;
}
async function refreshCharacterLibrary() {
  const container = document.querySelector<HTMLDivElement>('#character-library-list');
  if (!container) return;
  try {
    const entries = await listCharacterArchives();
    for (const slot of ['p1', 'p2'] as const) {
      const picker = document.querySelector<HTMLSelectElement>(slot === 'p1' ? '#roster-p1-select' : '#roster-p2-select');
      if (!picker) continue;
      const previous = picker.value;
      const options = entries.map(entry => '<option value="' + escapeHtml(entry.id) + '">' + escapeHtml(entry.displayName) + ' · ' + escapeHtml(entry.fileName) + '</option>').join('');
      picker.innerHTML = '<option value="">Selecione um personagem salvo</option>' + options;
      if (entries.some(entry => entry.id === previous)) picker.value = previous;
      else {
        const latestForSlot = entries.find(entry => entry.slot === slot);
        if (latestForSlot) picker.value = latestForSlot.id;
      }
    }
    container.innerHTML = entries.length ? entries.map(entry =>
      '<div class="library-entry"><span><strong>' + escapeHtml(entry.displayName) + '</strong><small>' +
      (entry.slot === 'p1' ? 'Salvo no slot Player 1' : 'Salvo no slot Player 2') + ' · ' + escapeHtml(entry.fileName) + ' · ' +
      (entry.size / 1048576).toFixed(1) + ' MB</small></span><div class="library-actions"><button type="button" data-load-character="' +
      escapeHtml(entry.id) + '" data-load-slot="p1">Carregar P1</button><button type="button" data-load-character="' +
      escapeHtml(entry.id) + '" data-load-slot="p2">Carregar P2</button><button type="button" data-export-character="' +
      escapeHtml(entry.id) + '">Exportar ZIP</button><button type="button" data-remove-character="' +
      escapeHtml(entry.id) + '" aria-label="Remover ' + escapeHtml(entry.displayName) + '">Remover</button></div></div>'
    ).join('') : '<small>Nenhum personagem salvo. Importe um ZIP para adicioná-lo.</small>';
  } catch (error) {
    container.textContent = error instanceof Error ? error.message : 'Biblioteca indisponível neste navegador.';
  }
}
for (const slot of ['p1', 'p2'] as const) {
  const picker = document.querySelector<HTMLSelectElement>(slot === 'p1' ? '#roster-p1-select' : '#roster-p2-select');
  picker?.addEventListener('change', async () => {
    if (!picker.value) return;
    picker.disabled = true;
    try {
      await loadCharacterIntoSlot(picker.value, slot);
      document.querySelector<HTMLElement>('#game-message')!.textContent = slot === 'p1' ? 'CARREGANDO PLAYER 1…' : 'CARREGANDO PLAYER 2…';
    } catch (error) {
      document.querySelector<HTMLElement>(slot === 'p1' ? '#import-result' : '#p2-import-result')!.textContent = error instanceof Error ? error.message : 'Falha ao carregar personagem.';
    } finally { picker.disabled = false; }
  });
}
document.querySelector<HTMLDivElement>('#character-library-list')?.addEventListener('click', async event => {
  const target = event.target;
  if (!(target instanceof HTMLButtonElement)) return;
  const exportId = target.dataset.exportCharacter;
  if (exportId) {
    target.disabled = true;
    try {
      const entry = await getCharacterArchive(exportId);
      if (!entry) throw new Error('Este ZIP não está mais na biblioteca.');
      const url = URL.createObjectURL(entry.archive);
      const link = document.createElement('a');
      link.href = url;
      link.download = entry.fileName;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (error) {
      document.querySelector<HTMLElement>('#game-message')!.textContent = error instanceof Error ? error.message : 'Não foi possível exportar o ZIP.';
    } finally { target.disabled = false; }
    return;
  }
  const id = target.dataset.loadCharacter;
  if (id) {
    const slot = target.dataset.loadSlot === 'p2' ? 'p2' : 'p1';
    target.disabled = true;
    try {
      await loadCharacterIntoSlot(id, slot);
      const rosterPicker = document.querySelector<HTMLSelectElement>(slot === 'p1' ? '#roster-p1-select' : '#roster-p2-select');
      if (rosterPicker) rosterPicker.value = id;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Não foi possível carregar o ZIP.';
      document.querySelector<HTMLElement>(slot === 'p1' ? '#import-result' : '#p2-import-result')?.replaceChildren(document.createTextNode(message));
    } finally { target.disabled = false; }
    return;
  }
  const removeId = target.dataset.removeCharacter;
  if (!removeId) return;
  target.disabled = true;
  try { await deleteCharacterArchive(removeId); await refreshCharacterLibrary(); }
  catch (error) { target.disabled = false; target.textContent = error instanceof Error ? error.message : 'Erro'; }
});
refreshCharacterLibrary();
renderSkillControls();
function escapeHtml(value: string) { return value.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!)); }

const canvas = document.querySelector<HTMLCanvasElement>('#arena')!;
const ctx = canvas.getContext('2d')!;
const stageCanvas = document.createElement('canvas');
stageCanvas.width = canvas.width;
stageCanvas.height = canvas.height;
const stageContext = stageCanvas.getContext('2d');
if (stageContext) drawTrainingStage(stageContext, stageCanvas.width, stageCanvas.height);
const p1: Fighter = { x: 220, y: 300, vx: 0, color: '#65d6ff', facing: 1, health: 100, attack: 0 };
const p2: Fighter = { x: 680, y: 300, vx: 0, color: '#ff657e', facing: -1, health: 100, attack: 0 };
let jumpVelocity = 0;
let guarding = false;
let keys = new Set<string>();

/** Applies TargetState to the single opponent represented by this prototype. */
function applyTargetState(slot: 'p1' | 'p2', stateNo: number, control?: number): boolean {
  const runtime = slot === 'p1' ? activeCnsRuntime : p2CnsRuntime;
  const context = slot === 'p1' ? cnsContext : p2CnsContext;
  if (!Number.isInteger(stateNo) || !runtime || !context || !runtime.hasState(stateNo)) {
    document.querySelector<HTMLElement>('#game-message')!.textContent =
      'TargetState ignorado: estado ' + stateNo + ' não existe no personagem-alvo.';
    return false;
  }
  const step = runtime.start(context, stateNo);
  const next = step.context;
  if (control === 0 || control === 1) next.control = control === 1;
  if (slot === 'p1') {
    cnsContext = next;
    p1.attack = 0; activeHitDef = undefined; attackHitApplied = false;
    p1CombatState = 'idle'; p1Hitstun = 0; p1Knockback = 0; p1Falling = false;
    p1CanAirRecover = false; p1FallStartFrame = 0; p1DownTimer = 0; p1RecoveryTimer = 0;
    p1.vx = next.velocityX; jumpVelocity = next.velocityY; p1VerticalVelocity = next.velocityY;
    if (next.animation !== undefined) playKfmAction(next.animation, true);
    if (typeof next.life === 'number') { p1.health = Math.max(0, Math.min(100, next.life / 10)); document.querySelector<HTMLElement>('#hp1')!.style.width = p1.health + '%'; }
  } else {
    p2CnsContext = next;
    p2.attack = 0; p2ActiveHitDef = undefined; p2AttackHitApplied = false;
    p2CombatState = 'idle'; p2Hitstun = 0; p2Knockback = 0; p2Falling = false;
    p2CanAirRecover = false; p2FallStartFrame = 0; p2DownTimer = 0; p2RecoveryTimer = 0;
    p2.vx = next.velocityX; p2VerticalVelocity = next.velocityY;
    if (next.animation !== undefined) playP2Action(next.animation, true);
    if (typeof next.life === 'number') { p2.health = Math.max(0, Math.min(100, next.life / 10)); document.querySelector<HTMLElement>('#hp2')!.style.width = p2.health + '%'; }
  }
  return true;
}

function drawFighter(f: Fighter, label: string) {
  const frame = f === p1 ? currentKfmFrame() : currentP2Frame();
  if (frame) {
    ctx.save();
    // AIR H/V flags mirror the sprite around the fighter's local axis;
    // facing is applied independently so character orientation remains correct.
    ctx.translate(f.x, f.y);
    ctx.scale(f.facing * (frame.flipH ? -1 : 1), frame.flipV ? -1 : 1);
    ctx.drawImage(frame.canvas, frame.x, frame.y);
    ctx.restore();
    return;
  }
  ctx.save(); ctx.translate(f.x, f.y); ctx.scale(f.facing, 1);
  ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(0, 8, 38, 9, 0, 0, Math.PI*2); ctx.fill();
  const isP2 = f === p2;
  const downPose = isP2 && p2CombatState === 'knockdown';
  const recoveryPose = isP2 && p2CombatState === 'recovery';
  ctx.fillStyle = isP2 && p2HitFlash > 0 ? '#ffffff' : f.color;
  if (downPose) {
    // Temporary procedural knockdown pose until P2 has real MUGEN state animations.
    ctx.fillRect(-43, -34, 58, 22);
    ctx.beginPath(); ctx.arc(25, -27, 14, 0, Math.PI*2); ctx.fill();
    ctx.fillRect(-42, -12, 27, 9);
    ctx.fillRect(-2, -12, 25, 9);
  } else if (recoveryPose) {
    ctx.fillRect(-17, -57, 34, 37);
    ctx.beginPath(); ctx.arc(0, -70, 15, 0, Math.PI*2); ctx.fill();
    ctx.fillRect(-16, -22, 12, 22); ctx.fillRect(4, -22, 12, 22);
    ctx.fillRect(-31, -54, 16, 9); ctx.fillRect(15, -54, 16, 9);
  } else {
    ctx.fillRect(-18, -82, 36, 50); ctx.beginPath(); ctx.arc(0, -96, 17, 0, Math.PI*2); ctx.fill();
    ctx.fillRect(-15, -34, 12, 34); ctx.fillRect(4, -34, 12, 34);
    if (isP2 && p2CombatState === 'hitstun') {
      ctx.fillRect(-34, -73, 18, 9); ctx.fillRect(16, -73, 18, 9);
    }
    ctx.fillStyle = '#101522'; ctx.fillRect(5, -101, 5, 4);
    if (f.attack > 0) { ctx.strokeStyle = f.color; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(15,-65); ctx.lineTo(65,-62); ctx.stroke(); }
  }
  ctx.restore();
  ctx.fillStyle = '#cbd5e1'; ctx.font = '12px sans-serif'; ctx.fillText(label, f.x-25, 205);
}
function render() {
  const width = canvas.width;
  const height = canvas.height;
  ctx.clearRect(0, 0, width, height);
  if (stageContext) {
    stageContext.clearRect(0, 0, width, height);
    drawTrainingStage(stageContext, width, height);
    if (activeStageDefinition) {
      drawStageBackground(stageContext, activeStageDefinition, activeStageSprites, width, height, {
        cameraX: cameraCenterX - width / 2,
        cameraY: cameraCenterY - height / 2,
        frame: stageFrame,
        animations: activeStageAnimationMap
      });
    }
    ctx.drawImage(stageCanvas, 0, 0);
  } else drawTrainingStage(ctx, width, height);
  const target = computeCameraPose({
    p1X: p1.x, p2X: p2.x, p1Y: p1.y, p2Y: p2.y,
    width, height,
    bounds: activeStageDefinition ? {
      left: Number.isFinite(Number(activeStageDefinition.camera.boundleft)) ? Number(activeStageDefinition.camera.boundleft) : undefined,
      right: Number.isFinite(Number(activeStageDefinition.camera.boundright)) ? Number(activeStageDefinition.camera.boundright) : undefined,
      high: Number.isFinite(Number(activeStageDefinition.camera.boundhigh)) ? Number(activeStageDefinition.camera.boundhigh) : undefined,
      low: Number.isFinite(Number(activeStageDefinition.camera.boundlow)) ? Number(activeStageDefinition.camera.boundlow) : undefined
    } : undefined,
    shakeFrame: 9 - cameraShakeFrames,
    shakeStrength: cameraShakeStrength
  });
  cameraCenterX += (target.centerX - cameraCenterX) * 0.12;
  cameraCenterY += (target.centerY - cameraCenterY) * 0.12;
  cameraZoom += (target.zoom - cameraZoom) * 0.1;
  if (cameraShakeFrames > 0) cameraShakeFrames--;
  else cameraShakeStrength = 0;
  ctx.save();
  ctx.translate(width / 2 + target.shakeX, height / 2 + target.shakeY);
  ctx.scale(cameraZoom, cameraZoom);
  ctx.translate(-cameraCenterX, -cameraCenterY);
  drawFighter(p1, 'PLAYER 1');
  drawFighter(p2, 'PLAYER 2');
  ctx.restore();
}
function attack(button: "x" | "y" | "a" | "b" = "x") {
  commandRecognizer.push(button, simulationFrame);
  reportMatchedCommands();
  if (shouldAirRecover({ falling: p1Falling, recoverable: p1CanAirRecover, airborne: p1.y < 300, inputPressed: true })) {
    p1Falling = false; p1CanAirRecover = false; p1FallStartFrame = 0; p1VerticalVelocity = 0;
    p1Hitstun = 0; p1Knockback = 0; setP1CombatState('recovery');
    p1RecoveryTimer = 12;
    return;
  }
  if (cnsContext && !cnsContext.control) return;
  if (p1Hitstun > 0 || p1CombatState !== 'idle') return;
  if (p1.attack !== 0) return;
  const airborne = p1.y < 300;
  const action = airborne
    ? ({ x: 600, y: 610, a: 630, b: 640 } as const)[button]
    : ({ x: 200, y: 210, a: 230, b: 240 } as const)[button];
  const animation = kfmAnimations.get(action);
  if (!animation) return;
  p1.attack = Math.max(1, animation.frames.reduce((sum, frame) => sum + (frame.duration > 0 ? frame.duration : 1), 0));
  attackHitApplied = false;
  playKfmAction(action, true);
}
function getAnimationTimelineStarts(animation: KfmAnimation): number[] {
  return getAnimationTimeline(animation).elementStarts;
}
function update() {
  if (matchOver) return;
  stageFrame++;
  if (p1.health <= 0 || p2.health <= 0) {
    matchOver = true;
    const message = p1.health <= 0 && p2.health <= 0 ? 'EMPATE' : p1.health <= 0 ? 'PLAYER 2 VENCEU' : 'PLAYER 1 VENCEU';
    document.querySelector<HTMLElement>('#game-message')!.textContent = message + ' · TOQUE EM REINICIAR';
    return;
  }
  if (hitPauseFrames > 0) { hitPauseFrames--; return; }
  simulationFrame++;
  let cnsChangedAnimation = false;
  if (activeCnsRuntime && cnsContext) {
    cnsContext.aiLevel = battleMode === 'watch' ? cpuDifficulty : 0;
    cnsContext.gameTime = simulationFrame;
    const activeAnimation = kfmAnimations.get(kfmCurrentAction);
    if (activeAnimation?.frames.length) {
      const clock = getAnimationClock(activeAnimation, kfmFrameIndex, kfmFrameTicks);
      cnsContext.animationElement = clock.element;
      cnsContext.animationElementStarts = getAnimationTimelineStarts(activeAnimation);
      cnsContext.animationTime = clock.time;
      cnsContext.animationTimeRemaining = clock.remaining;
    } else {
      cnsContext.animationElement = 1;
      cnsContext.animationElementStarts = [0];
      cnsContext.animationTime = 0;
      cnsContext.animationTimeRemaining = 0;
    }
    const opponent = opponentDistance(p1, p2);
    cnsContext.p2BodyDistX = opponent.x;
    cnsContext.p2BodyDistY = opponent.y;
    cnsContext.p2DistX = opponent.x;
    cnsContext.p2DistY = p2.y - p1.y;
    cnsContext.p2Life = Math.max(0, Math.round(p2.health * 10));
    if ((cnsContext.targetCount ?? 0) > 0) {
      cnsContext.targetLife = Math.max(0, Math.round(p2.health * 10));
      cnsContext.targetStateNo = p2CnsContext?.stateNo ?? 0;
    }
    cnsContext.p2StateNo = p2CnsContext?.stateNo ?? (p2CombatState === 'hitstun' ? 5000 : p2CombatState === 'knockdown' ? 5050 : p2CombatState === 'recovery' ? 5060 : 0);
    cnsContext.p2StateType = p2CnsContext?.stateType ?? (p2.y < 300 ? 'A' : 'S');
    cnsContext.p2MoveType = p2CnsContext?.moveType ?? (p2.attack > 0 ? 'A' : p2CombatState !== 'idle' ? 'H' : 'I');
    cnsContext.p2Control = p2CnsContext?.control ?? p2CombatState === 'idle';
    cnsContext.facing = p1.facing;
    cnsContext.p2Facing = p2.facing;
    const step = activeCnsRuntime.tick(cnsContext);
    cnsContext = { ...step.context, moveContact: false, moveHit: false, moveGuarded: false };
    for (const event of step.events) {
      if (event.type === 'position' && Array.isArray(event.value)) { p1.x = event.value[0]; p1.y = event.value[1]; }
      if (event.type === 'velocity' && Array.isArray(event.value)) { p1.vx = event.value[0]; jumpVelocity = event.value[1]; }
      if (event.type === 'life' && typeof event.value === 'number') { p1.health = Math.max(0, Math.min(100, event.value / 10)); document.querySelector<HTMLElement>('#hp1')!.style.width = p1.health + '%'; }
      if (event.type === 'facing' && typeof event.value === 'number') p1.facing = event.value < 0 ? -1 : 1;
      if (event.type === 'player-push' && typeof event.value === 'boolean') p1PlayerPush = event.value;
      if (event.type === 'animation-change' && shouldApplyCnsAnimation(p1CombatState)) {
        if (typeof event.value === 'number') playKfmAction(event.value, true);
        else if (typeof event.value === 'object' && !Array.isArray(event.value) && typeof event.value.action === 'number')
          playKfmAction(event.value.action, true, typeof event.value.elem === 'number' ? event.value.elem : 1);
        cnsChangedAnimation = true;
      }
      if (event.type === 'state-change') {
        const interrupted = interruptAttackOnStateChange();
        p1.attack = interrupted.attackFramesRemaining;
        activeHitDef = undefined;
        attackHitApplied = interrupted.hitApplied;
      }
      if (event.type === 'target-life' && typeof event.value === 'object') {
        const targetLife = Number((event.value as Record<string, number>).life);
        if (Number.isFinite(targetLife)) {
          p2.health = Math.max(0, Math.min(100, targetLife / 10));
          if (p2CnsContext) p2CnsContext.life = targetLife;
          cnsContext.targetLife = targetLife;
          document.querySelector<HTMLElement>('#hp2')!.style.width = p2.health + '%';
        }
      }
      if (event.type === 'target-state' && typeof event.value === 'object') {
        const target = event.value as Record<string, number>;
        applyTargetState('p2', target.stateNo, target.control);
      }
      if (event.type === 'hitdef' && typeof event.value === 'object' && !Array.isArray(event.value)) activeHitDef = event.value as Record<string, string>;
      if (event.type === 'hit-filter' && typeof event.value === 'object') { const filter = event.value as Record<string, string>; const entry = { value: filter.value ?? '', expiresAt: simulationFrame + Math.max(0, Number(filter.time) || 1) }; if (filter.kind === 'hitby') p1HitByFilter = entry; else if (filter.kind === 'nothitby') p1NotHitByFilter = entry; }
      if (event.type === 'hit-override' && typeof event.value === 'object') { const value = event.value as Record<string, string>; p1HitOverrides.register({ slot: Number(value.slot ?? 0), attr: value.attr ?? '', stateNo: Number(value.stateno), expiresAt: simulationFrame + Math.max(0, Number(value.time) || 1) }); }
    }
  }
  if (p2CnsRuntime && p2CnsContext) {
    p2CnsContext.aiLevel = cpuDifficulty;
    p2CnsContext.gameTime = simulationFrame;
    const p2Animation = p2Animations.get(p2CurrentAction);
    if (p2Animation?.frames.length) {
      const clock = getAnimationClock(p2Animation, p2FrameIndex, p2FrameTicks);
      p2CnsContext.animationElement = clock.element;
      p2CnsContext.animationElementStarts = getAnimationTimelineStarts(p2Animation);
      p2CnsContext.animationTime = clock.time;
      p2CnsContext.animationTimeRemaining = clock.remaining;
    } else {
      p2CnsContext.animationElement = 1;
      p2CnsContext.animationElementStarts = [0];
      p2CnsContext.animationTime = 0;
      p2CnsContext.animationTimeRemaining = 0;
    }
    const p1Distance = opponentDistance(p2, p1);
    p2CnsContext.p2BodyDistX = p1Distance.x;
    p2CnsContext.p2BodyDistY = p1Distance.y;
    p2CnsContext.p2DistX = p1Distance.x;
    p2CnsContext.p2DistY = p1.y - p2.y;
    p2CnsContext.p2Life = Math.max(0, Math.round(p1.health * 10));
    if ((p2CnsContext.targetCount ?? 0) > 0) {
      p2CnsContext.targetLife = Math.max(0, Math.round(p1.health * 10));
      p2CnsContext.targetStateNo = cnsContext?.stateNo ?? 0;
    }
    p2CnsContext.p2StateNo = cnsContext?.stateNo ?? (p1CombatState === 'hitstun' ? 5000 : p1CombatState === 'knockdown' ? 5050 : p1CombatState === 'recovery' ? 5060 : 0);
    p2CnsContext.p2StateType = cnsContext?.stateType ?? (p1.y < 300 ? 'A' : 'S');
    p2CnsContext.p2MoveType = cnsContext?.moveType ?? (p1.attack > 0 ? 'A' : p1CombatState !== 'idle' ? 'H' : 'I');
    p2CnsContext.p2Control = cnsContext?.control ?? p1CombatState === 'idle';
    p2CnsContext.facing = p2.facing;
    p2CnsContext.p2Facing = p1.facing;
    const p2Step = p2CnsRuntime.tick(p2CnsContext);
    p2CnsContext = { ...p2Step.context, moveContact: false, moveHit: false, moveGuarded: false };
    for (const event of p2Step.events) {
      if (event.type === 'position' && Array.isArray(event.value)) { p2.x = event.value[0]; p2.y = event.value[1]; }
      if (event.type === 'velocity' && Array.isArray(event.value)) { p2.vx = event.value[0]; p2VerticalVelocity = event.value[1]; }
      if (event.type === 'facing' && typeof event.value === 'number') p2.facing = event.value < 0 ? -1 : 1;
      if (event.type === 'player-push' && typeof event.value === 'boolean') p2PlayerPush = event.value;
      if (event.type === 'animation-change' && shouldApplyCnsAnimation(p2CombatState)) {
        if (typeof event.value === 'number') playP2Action(event.value, true);
        else if (typeof event.value === 'object' && !Array.isArray(event.value) && typeof event.value.action === 'number')
          playP2Action(event.value.action, true, typeof event.value.elem === 'number' ? event.value.elem : 1);
      }
      if (event.type === 'life' && typeof event.value === 'number') { p2.health = Math.max(0, Math.min(100, event.value / 10)); document.querySelector<HTMLElement>('#hp2')!.style.width = p2.health + '%'; }
      if (event.type === 'state-change') {
        const interrupted = interruptAttackOnStateChange();
        p2.attack = interrupted.attackFramesRemaining;
        p2ActiveHitDef = undefined;
        p2AttackHitApplied = interrupted.hitApplied;
      }
      if (event.type === 'target-life' && typeof event.value === 'object') {
        const targetLife = Number((event.value as Record<string, number>).life);
        if (Number.isFinite(targetLife)) {
          p1.health = Math.max(0, Math.min(100, targetLife / 10));
          if (cnsContext) cnsContext.life = targetLife;
          p2CnsContext.targetLife = targetLife;
          document.querySelector<HTMLElement>('#hp1')!.style.width = p1.health + '%';
        }
      }
      if (event.type === 'target-state' && typeof event.value === 'object') {
        const target = event.value as Record<string, number>;
        applyTargetState('p1', target.stateNo, target.control);
      }
      if (event.type === 'hitdef' && typeof event.value === 'object' && !Array.isArray(event.value)) p2ActiveHitDef = event.value as Record<string, string>;
      if (event.type === 'hit-filter' && typeof event.value === 'object') { const filter = event.value as Record<string, string>; const entry = { value: filter.value ?? '', expiresAt: simulationFrame + Math.max(0, Number(filter.time) || 1) }; if (filter.kind === 'hitby') p2HitByFilter = entry; else if (filter.kind === 'nothitby') p2NotHitByFilter = entry; }
      if (event.type === 'hit-override' && typeof event.value === 'object') { const value = event.value as Record<string, string>; p2HitOverrides.register({ slot: Number(value.slot ?? 0), attr: value.attr ?? '', stateNo: Number(value.stateno), expiresAt: simulationFrame + Math.max(0, Number(value.time) || 1) }); }
    }
  }
  const cnsInCustomState = Boolean(cnsContext && cnsContext.stateNo !== 0);
  if (cnsInCustomState && cnsContext) {
    p1.vx = cnsContext.velocityX;
    p1.x = Math.max(35, Math.min(865, p1.x + p1.vx));
    jumpVelocity = cnsContext.velocityY;
    p1.y += jumpVelocity;
    if (p1.y < 300) jumpVelocity += .44;
    else { p1.y = 300; jumpVelocity = 0; }
    cnsContext.x = p1.x;
    cnsContext.y = p1.y;
    cnsContext.velocityX = p1.vx;
    cnsContext.velocityY = jumpVelocity;
  } else {
    const canControl = (!cnsContext || cnsContext.control) && p1Hitstun === 0 && p1CombatState === 'idle';
    p1.vx = canControl ? (keys.has('ArrowLeft') ? -2.4 : 0) + (keys.has('ArrowRight') ? 2.4 : 0) : 0;
    p1.x = Math.max(35,Math.min(865,p1.x+p1.vx));
    if (canControl && keys.has('ArrowUp') && p1.y >= 300) { jumpVelocity = -8.4; playKfmAction(41, true); }
    p1.y += jumpVelocity; jumpVelocity += .44;
    if(p1.y>300){p1.y=300;jumpVelocity=0;}
    if (cnsContext) {
      cnsContext.x = p1.x; cnsContext.y = p1.y;
      cnsContext.velocityX = p1.vx; cnsContext.velocityY = jumpVelocity;
    }
  }
  p1.facing = (p1.x < p2.x ? 1 : -1) as 1 | -1; p2.facing = (p1.facing === 1 ? -1 : 1);
  if (p1CombatState !== 'idle') guarding = false;
  if (p1Hitstun > 0) {
    p1Hitstun--;
    p1.x = Math.max(35, Math.min(865, p1.x + p1Knockback));
    p1Knockback *= .86;
    if (p1CombatState === 'hitstun' && p1Hitstun === 0) setP1CombatState('idle');
  }
  if (p1Falling) {
    const fall = advanceFallPhysics({ y: p1.y, velocityY: p1VerticalVelocity, groundY: 300 });
    p1.y = fall.y; p1VerticalVelocity = fall.velocityY;
    if (fall.landed) {
      p1Falling = false; p1CanAirRecover = false; p1FallStartFrame = 0;
      if (p1CombatState === 'knockdown') p1DownTimer = 48;
    }
  } else {
    const recovery = advanceGroundedRecovery({
      state: p1CombatState, downTimer: p1DownTimer, recoveryTimer: p1RecoveryTimer,
      grounded: p1.y >= 300, recoveryDuration: 18
    });
    p1DownTimer = recovery.downTimer; p1RecoveryTimer = recovery.recoveryTimer;
    if (recovery.changed) setP1CombatState(recovery.state);
  }
  if (battleMode === 'watch' && shouldAirRecover({ falling: p1Falling, recoverable: p1CanAirRecover, airborne: p1.y < 300, inputPressed: shouldCpuAirRecover({ falling: p1Falling, recoverable: p1CanAirRecover, airborne: p1.y < 300, elapsedFrames: simulationFrame - p1FallStartFrame, difficulty: cpuDifficulty }) })) {
    p1Falling = false; p1CanAirRecover = false; p1FallStartFrame = 0; p1VerticalVelocity = 0; p1Hitstun = 0; p1Knockback = 0;
    setP1CombatState('recovery'); p1RecoveryTimer = 12;
  }
  if (battleMode === 'watch') {
    const decision = decideFighterAI({ distance: Math.abs(p2.x - p1.x), selfHealth: p1.health, opponentHealth: p2.health, opponentAttacking: p2.attack > 0 || Boolean(p2ActiveHitDef), selfBusy: p1.attack > 0 || p1Hitstun > 0 || p1CombatState !== 'idle', frame: simulationFrame, difficulty: cpuDifficulty, verticalDistance: Math.abs(p1.y - p2.y), selfAirborne: p1.y < 300, opponentAirborne: p2.y < 300, opponentRecovering: p2CombatState === 'recovery' });
    if (decision.attack && p1Hitstun === 0 && p1CombatState === 'idle') attack(decision.attack);
    const p1ApproachDirection = p1.x <= p2.x ? 1 : -1;
    if (p1CombatState === 'idle' && p1Hitstun === 0) {
      p1.x = Math.max(35, Math.min(865, p1.x + p1ApproachDirection * decision.move * 2.1));
      guarding = decision.guard;
      if (decision.jump && p1.y >= 300) jumpVelocity = -8.4;
    } else guarding = false;
  }
  const p2Decision = decideFighterAI({ distance: Math.abs(p2.x - p1.x), selfHealth: p2.health, opponentHealth: p1.health, opponentAttacking: p1.attack > 0 || Boolean(activeHitDef), selfBusy: p2.attack > 0 || p2Hitstun > 0 || p2CombatState !== 'idle', frame: simulationFrame + 13, difficulty: cpuDifficulty, verticalDistance: Math.abs(p2.y - p1.y), selfAirborne: p2.y < 300, opponentAirborne: p1.y < 300, opponentRecovering: p1CombatState === 'recovery' });
  p2Guarding = p2Decision.guard;
  const p2CustomState = Boolean(p2CnsContext && p2CnsContext.stateNo !== 0);
  // Let the CPU use the same basic jump arc as the player when there is room to approach.
  if (p2Decision.jump && !p2CustomState && p2CombatState === 'idle' && p2.y >= 300) {
    p2VerticalVelocity = -8.4;
    p2Falling = true;
  }
  if (p2CustomState && p2CnsContext) {
    p2.vx = p2CnsContext.velocityX;
    p2.x = Math.max(35, Math.min(865, p2.x + p2.vx));
    p2.y += p2VerticalVelocity;
    if (p2.y < 300) p2VerticalVelocity += .44;
    else { p2.y = 300; p2VerticalVelocity = 0; }
    p2CnsContext.x = p2.x; p2CnsContext.y = p2.y;
    p2CnsContext.velocityX = p2.vx; p2CnsContext.velocityY = p2VerticalVelocity;
  }
  if (p2CombatState === 'idle' && p2Hitstun === 0 && !p2CustomState && (!p2CnsContext || p2CnsContext.control)) {
    const p2ApproachDirection = p2.x >= p1.x ? -1 : 1;
    p2.x = Math.max(35, Math.min(865, p2.x + p2ApproachDirection * p2Decision.move * 1.9));
    if (p2Decision.attack && p2.attack === 0) {
      p2CommandRecognizer.push(p2Decision.attack, simulationFrame);
      const matched = p2ActiveCommands ? p2CommandRecognizer.matchedNames(p2ActiveCommands, simulationFrame) : [];
      if (p2CnsContext && matched.length) p2CnsContext.command = matched[0];
      const action = chooseP2AttackAction(p2Decision.attack);
      if (action >= 0) {
        playP2Action(action);
        p2.attack = p2ActionDuration(action);
        p2AttackHitApplied = false;
      }
    }
  }
  if (p2Hitstun > 0) {
    p2Hitstun--;
    p2.x = Math.max(35, Math.min(865, p2.x + p2Knockback));
    p2Knockback *= 0.86;
    if (p2CombatState === 'hitstun' && p2Hitstun === 0) setP2CombatState('idle');
  }
  if (shouldAirRecover({ falling: p2Falling, recoverable: p2CanAirRecover, airborne: p2.y < 300, inputPressed: shouldCpuAirRecover({ falling: p2Falling, recoverable: p2CanAirRecover, airborne: p2.y < 300, elapsedFrames: simulationFrame - p2FallStartFrame, difficulty: cpuDifficulty }) })) {
    p2Falling = false; p2CanAirRecover = false; p2FallStartFrame = 0; p2VerticalVelocity = 0;
    p2Hitstun = 0; p2Knockback = 0; setP2CombatState('recovery'); p2RecoveryTimer = 12;
  }
  if (p2Falling) {
    const fall = advanceFallPhysics({ y: p2.y, velocityY: p2VerticalVelocity, groundY: 300 });
    p2.y = fall.y; p2VerticalVelocity = fall.velocityY;
    if (fall.landed) {
      p2Falling = false; p2CanAirRecover = false; p2FallStartFrame = 0;
      if (p2CombatState === 'knockdown') p2DownTimer = 48;
    }
  } else {
    const recovery = advanceGroundedRecovery({
      state: p2CombatState, downTimer: p2DownTimer, recoveryTimer: p2RecoveryTimer,
      grounded: p2.y >= 300, recoveryDuration: 18
    });
    p2DownTimer = recovery.downTimer; p2RecoveryTimer = recovery.recoveryTimer;
    if (recovery.changed) setP2CombatState(recovery.state);
  }
  if (p2CnsContext && !p2CustomState) { p2CnsContext.x = p2.x; p2CnsContext.y = p2.y; p2CnsContext.velocityX = p2.vx; p2CnsContext.velocityY = p2VerticalVelocity; }
  const pushResult = resolvePlayerPush({ p1X: p1.x, p2X: p2.x, p1Y: p1.y, p2Y: p2.y, p1Enabled: p1PlayerPush, p2Enabled: p2PlayerPush, leftBound: 35, rightBound: 865 });
  if (pushResult.pushed) { p1.x = pushResult.p1X; p2.x = pushResult.p2X; if (cnsContext) cnsContext.x = p1.x; if (p2CnsContext) p2CnsContext.x = p2.x; }
  if (p2HitFlash > 0) p2HitFlash--;
  advanceP2Animation();
  if (p1.attack > 0) p1.attack--;
  if (p2.attack > 0) { p2.attack--; if (p2.attack === 0) playP2Action(p2IdleAction); }
  const frame = currentKfmFrame();
  const p2Frame = currentP2Frame();
  const p1HitAttempt = Boolean((p1.attack > 0 || activeHitDef) && frame?.clsn1.length && airAttackConnects(p1, frame, p2, p2Frame) && isHitAllowed(activeHitDef?.attr, p2HitByFilter, p2NotHitByFilter, simulationFrame) && hitFlagAllows(parseHitDef(activeHitDef ?? {}).hitFlag, defenderPosture(p2CombatState, p2.y, p2CnsContext?.stateType)));
  const p2HitAttempt = Boolean((p2.attack > 0 || p2ActiveHitDef) && p2Frame?.clsn1.length && airAttackConnects(p2, p2Frame, p1, frame) && isHitAllowed(p2ActiveHitDef?.attr, p1HitByFilter, p1NotHitByFilter, simulationFrame) && hitFlagAllows(parseHitDef(p2ActiveHitDef ?? {}).hitFlag, defenderPosture(p1CombatState, p1.y, cnsContext?.stateType)));
  const hitClash = p1HitAttempt && p2HitAttempt ? resolveHitClash(parseHitDef(activeHitDef ?? {}), parseHitDef(p2ActiveHitDef ?? {})) : undefined;
  if ((p1.attack > 0 || Boolean(activeHitDef)) && !attackHitApplied && frame?.clsn1.length) {
    const hit = p1HitAttempt;
    if (hit && hitClash !== 'p2') {
      const override = p2HitOverrides.find(activeHitDef?.attr, simulationFrame);
      if (override && p2CnsRuntime && p2CnsContext) {
        const step = p2CnsRuntime.start(p2CnsContext, override.stateNo);
        p2CnsContext = step.context; for (const event of step.events) { if (event.type === 'animation-change' && typeof event.value === 'number' && shouldApplyCnsAnimation(p2CombatState)) playP2Action(event.value, true); if (event.type === 'velocity' && Array.isArray(event.value)) { p2.vx = event.value[0]; p2VerticalVelocity = event.value[1]; } }
        p2HitOverrides.consume(override.slot); p2AttackHitApplied = true; attackHitApplied = true; p2.attack = 0; p2ActiveHitDef = undefined;
      } else {
      const hitDef = parseHitDef(activeHitDef ?? {});
      const isGuarded = p2Guarding && guardFlagAllows(hitDef.guardFlag, defenderPosture(p2CombatState, p2.y, p2CnsContext?.stateType));
      if (cnsContext) {
        cnsContext.moveContact = true;
        cnsContext.moveHit = !isGuarded;
        cnsContext.moveGuarded = isGuarded;
      }
      const damage = isGuarded ? hitDef.guardDamage : hitDef.damage;
      p2.health = Math.max(0, p2.health - damage);
      if (!isGuarded && cnsContext) {
        cnsContext.targetCount = 1;
        cnsContext.targetLife = Math.round(p2.health * 10);
        cnsContext.targetStateNo = p2CnsContext?.stateNo ?? 0;
      }
      // A confirmed hit interrupts the defender's current move immediately.
      if (hitClash !== 'trade') {
        p2.attack = 0;
        p2ActiveHitDef = undefined;
        p2Guarding = false;
      }
      p2AttackHitApplied = hitClash !== 'trade';
      const p2WasAirborne = p2.y < 300 || p2CnsContext?.stateType === 'A';
      const reaction = resolveHitReaction(hitDef, { guarded: isGuarded, airborne: p2WasAirborne });
      p2Hitstun = reaction.hitstunFrames;
      setP2CombatState(reaction.state, true);
      p2DownTimer = 0;
      p2RecoveryTimer = 0;
      hitPauseFrames = Math.max(hitPauseFrames, isGuarded ? hitDef.guardPauseTime : hitDef.pauseTime);
      cameraShakeFrames = 9; cameraShakeStrength = isGuarded ? 3 : 7;
      p2Knockback = p1.facing * reaction.horizontalVelocity;
      if (p2CnsContext) {
        p2CnsContext.hitVelocityX = p1.facing * reaction.horizontalVelocity;
        p2CnsContext.hitVelocityY = reaction.verticalVelocity;
      }
      if (reaction.startsFall) {
        p2Falling = true;
        p2FallStartFrame = simulationFrame;
        p2CanAirRecover = reaction.canAirRecover;
        p2VerticalVelocity = reaction.verticalVelocity;
      } else if (!isGuarded && p2WasAirborne) {
        p2VerticalVelocity = reaction.verticalVelocity;
      } else if (isGuarded || !p2WasAirborne) {
        p2Falling = false;
        p2VerticalVelocity = 0;
      }
      p2HitFlash = 7;
      document.querySelector<HTMLElement>('#hp2')!.style.width = p2.health + '%';
      document.querySelector<HTMLElement>('#game-message')!.textContent = guarding ? 'GOLPE DEFENDIDO · ' + damage + ' DE DANO' : 'HIT CONFIRMADO · ' + damage + ' DE DANO';
      attackHitApplied = true;
      }
    }
  }
  if ((p2.attack > 0 || Boolean(p2ActiveHitDef)) && !p2AttackHitApplied && p2Frame?.clsn1.length) {
    const p2Hit = p2HitAttempt;
    if (p2Hit && hitClash !== 'p1') {
      const override = p1HitOverrides.find(p2ActiveHitDef?.attr, simulationFrame);
      if (override && activeCnsRuntime && cnsContext) {
        const step = activeCnsRuntime.start(cnsContext, override.stateNo);
        cnsContext = step.context; for (const event of step.events) { if (event.type === 'animation-change' && typeof event.value === 'number' && shouldApplyCnsAnimation(p1CombatState)) playKfmAction(event.value, true); if (event.type === 'velocity' && Array.isArray(event.value)) { p1.vx = event.value[0]; jumpVelocity = event.value[1]; } }
        p1HitOverrides.consume(override.slot); attackHitApplied = true; p2AttackHitApplied = true; p1.attack = 0; activeHitDef = undefined;
      } else {
      const p2HitDef = parseHitDef(p2ActiveHitDef ?? {});
      const isP1Guarding = guarding && guardFlagAllows(p2HitDef.guardFlag, defenderPosture(p1CombatState, p1.y, cnsContext?.stateType));
      if (p2CnsContext) {
        p2CnsContext.moveContact = true;
        p2CnsContext.moveHit = !isP1Guarding;
        p2CnsContext.moveGuarded = isP1Guarding;
      }
      const damage = isP1Guarding ? p2HitDef.guardDamage : p2HitDef.damage;
      p1.health = Math.max(0, p1.health - damage);
      if (!isP1Guarding && p2CnsContext) {
        p2CnsContext.targetCount = 1;
        p2CnsContext.targetLife = Math.round(p1.health * 10);
        p2CnsContext.targetStateNo = cnsContext?.stateNo ?? 0;
      }
      if (cnsContext) cnsContext.life = p1.health * 10;
      // Cancel Player 1's active move when the opponent lands a hit.
      p1.attack = 0;
      attackHitApplied = true;
      activeHitDef = undefined;
      guarding = false;
      const p1WasAirborne = p1.y < 300 || cnsContext?.stateType === 'A';
      const reaction = resolveHitReaction(p2HitDef, { guarded: isP1Guarding, airborne: p1WasAirborne });
      p1Hitstun = reaction.hitstunFrames;
      setP1CombatState(reaction.state, true);
      p1DownTimer = 0; p1RecoveryTimer = 0;
      p1Knockback = p2.facing * reaction.horizontalVelocity;
      if (cnsContext) {
        cnsContext.hitVelocityX = p2.facing * reaction.horizontalVelocity;
        cnsContext.hitVelocityY = reaction.verticalVelocity;
      }
      if (reaction.startsFall) {
        p1Falling = true;
        p1FallStartFrame = simulationFrame;
        p1CanAirRecover = reaction.canAirRecover;
        p1VerticalVelocity = reaction.verticalVelocity;
      } else if (!isP1Guarding && p1WasAirborne) {
        p1VerticalVelocity = reaction.verticalVelocity;
      } else if (isP1Guarding || !p1WasAirborne) {
        p1Falling = false;
        p1VerticalVelocity = 0;
      }
      hitPauseFrames = Math.max(hitPauseFrames, isP1Guarding ? p2HitDef.guardPauseTime : p2HitDef.pauseTime);
      cameraShakeFrames = 9; cameraShakeStrength = isP1Guarding ? 3 : 7;
      document.querySelector<HTMLElement>('#hp1')!.style.width = p1.health + '%';
      document.querySelector<HTMLElement>('#game-message')!.textContent = guarding ? 'PLAYER 1 DEFENDEU O ATAQUE' : 'PLAYER 1 RECEBEU ' + damage + ' DE DANO';
      p2AttackHitApplied = true;
      }
    }
  }
  if (p1CombatState === 'idle' && !cnsChangedAnimation && !cnsInCustomState && p1.attack === 0 && kfmCurrentAction >= 200 && kfmCurrentAction < 5000) playKfmAction(0);
  else if (p1CombatState === 'idle' && !cnsChangedAnimation && !cnsInCustomState && p1.attack === 0 && p1.y < 300) { if (kfmCurrentAction !== 41) playKfmAction(41); }
  else if (p1CombatState === 'idle' && !cnsChangedAnimation && !cnsInCustomState && p1.attack === 0 && p1.y >= 300 && p1.vx !== 0) playKfmAction(p1.vx * p1.facing >= 0 ? 20 : 21);
  else if (p1CombatState === 'idle' && !cnsChangedAnimation && !cnsInCustomState && p1.attack === 0 && p1.y >= 300 && p1.vx === 0 && kfmCurrentAction !== 0) playKfmAction(0);
  advanceKfmAnimation();
  if (kfmActionFinished && p1.attack === 0 && p1CombatState === 'idle') playKfmAction(0);

}

let lastFrameTime = 0;
let tickAccumulator = 0;
function frameLoop(now: number) {
  if (lastFrameTime === 0) lastFrameTime = now;
  tickAccumulator += Math.min(100, now - lastFrameTime);
  lastFrameTime = now;
  const tickDuration = 1000 / 60;
  while (tickAccumulator >= tickDuration) { update(); tickAccumulator -= tickDuration; }
  render();
  requestAnimationFrame(frameLoop);
}

window.addEventListener('keydown', e => { keys.add(e.key); if(e.key.toLowerCase()==='g') guarding=true; recordDirectionInput(); if(e.key===' '){attack('x');e.preventDefault();} else if(['x','y','a','b'].includes(e.key.toLowerCase())) { attack(e.key.toLowerCase() as 'x'|'y'|'a'|'b'); } });
window.addEventListener('keyup', e => {
  keys.delete(e.key);
  if(e.key.toLowerCase()==='g') guarding=false;
  const key = e.key.toLowerCase();
  if (['x','y','a','b'].includes(key)) { commandRecognizer.pushRelease(key, simulationFrame); reportMatchedCommands(); }
  const releasedDirection = e.key === 'ArrowDown' ? 'D' : e.key === 'ArrowUp' ? 'U'
    : e.key === 'ArrowLeft' ? (p1.facing === 1 ? 'B' : 'F')
    : e.key === 'ArrowRight' ? (p1.facing === 1 ? 'F' : 'B') : '';
  if (releasedDirection) { commandRecognizer.pushRelease(releasedDirection, simulationFrame); reportMatchedCommands(); }
  recordDirectionInput();
});
document.querySelectorAll<HTMLButtonElement>('[data-action]').forEach(button => {
  const action=button.dataset.action!;
  const directionKey = action==='left'?'ArrowLeft':action==='right'?'ArrowRight':action==='down'?'ArrowDown':action==='jump'?'ArrowUp':undefined;
  const start=(e: Event)=>{
    e.preventDefault();
    if(['x','y','a','b'].includes(action)) attack(action as 'x'|'y'|'a'|'b');
    else if(action==='guard') guarding=true;
    else if(directionKey) { keys.add(directionKey); recordDirectionInput(); }
  };
  const stop=()=>{
    if(action==='guard') guarding=false;
    if(['x','y','a','b'].includes(action)) { commandRecognizer.pushRelease(action, simulationFrame); reportMatchedCommands(); }
    if(directionKey) {
      keys.delete(directionKey);
      const releasedDirection = action==='down' ? 'D' : action==='jump' ? 'U'
        : action==='left' ? (p1.facing === 1 ? 'B' : 'F')
        : action==='right' ? (p1.facing === 1 ? 'F' : 'B') : '';
      if (releasedDirection) { commandRecognizer.pushRelease(releasedDirection, simulationFrame); reportMatchedCommands(); }
      recordDirectionInput();
    }
  };
  button.addEventListener('pointerdown',start); button.addEventListener('pointerup',stop); button.addEventListener('pointercancel',stop); button.addEventListener('pointerleave',stop);
});
function defenderPosture(combatState: string, y: number, stateType?: string): DefenderPosture {
  if (combatState === 'knockdown') return 'down';
  if (combatState === 'recovery') return 'falling';
  if (combatState === 'hitstun') return y < 300 ? 'falling' : 'standing';
  if (y < 300 || stateType?.toUpperCase() === 'A') return 'air';
  if (stateType?.toUpperCase() === 'C') return 'crouching';
  return 'standing';
}
function resetMatch() {
  matchOver = false; simulationFrame = 0; hitPauseFrames = 0; stageFrame = 0;
  p1HitByFilter = undefined; p1NotHitByFilter = undefined; p2HitByFilter = undefined; p2NotHitByFilter = undefined; p1HitOverrides.clear(); p2HitOverrides.clear();
  p1PlayerPush = true; p2PlayerPush = true;
  cameraShakeFrames = 0; cameraShakeStrength = 0; cameraCenterX = 450; cameraCenterY = 255; cameraZoom = 1;
  commandRecognizer.clear(); p2CommandRecognizer.clear(); lastDirectionToken = ''; keys.clear();
  p1.x = 220; p1.y = 300; p1.vx = 0; p1.facing = 1; p1.health = 100; p1.attack = 0;
  jumpVelocity = 0; guarding = false; p1Hitstun = 0; p1Knockback = 0; p1Falling = false; p1VerticalVelocity = 0; p1CanAirRecover = false; p1FallStartFrame = 0;
  p1CombatState = 'idle'; p1DownTimer = 0; p1RecoveryTimer = 0; attackHitApplied = false; activeHitDef = undefined;
  cnsContext = activeCnsRuntime?.hasState(0) ? activeCnsRuntime.start({ stateNo: 0, stateTime: 0, animation: 0, x: 220, y: 300, velocityX: 0, velocityY: 0, life: 1000, power: 0, control: true, aiLevel: battleMode === 'watch' ? cpuDifficulty : 0 }, 0).context : undefined;
  playKfmAction(0, true);
  p2.x = 680; p2.y = 300; p2.vx = 0; p2.facing = -1; p2.health = 100; p2.attack = 0;
  p2Hitstun = 0; p2Knockback = 0; p2HitFlash = 0; p2VerticalVelocity = 0; p2Falling = false; p2CanAirRecover = false; p2FallStartFrame = 0;
  p2CombatState = 'idle'; p2DownTimer = 0; p2RecoveryTimer = 0; p2Guarding = false; p2AttackHitApplied = false; p2ActiveHitDef = undefined;
  p2CnsContext = p2CnsRuntime?.hasState(0) ? p2CnsRuntime.start({ stateNo: 0, stateTime: 0, animation: p2IdleAction, x: 680, y: 300, velocityX: 0, velocityY: 0, life: 1000, power: 0, control: true, aiLevel: cpuDifficulty }, 0).context : undefined;
  playP2Action(p2IdleAction);
  document.querySelector<HTMLElement>('#hp1')!.style.width = '100%';
  document.querySelector<HTMLElement>('#hp2')!.style.width = '100%';
  document.querySelector<HTMLElement>('#game-message')!.textContent = battleMode === 'watch' ? 'WATCH MODE REINICIADO' : 'ARENA REINICIADA';
}
document.querySelector<HTMLButtonElement>('#reset')!.addEventListener('click', resetMatch);
requestAnimationFrame(frameLoop);
