// hud.js — the side panel: seed, region, quest, true clue, gear and the tactical choice.
import { GEAR, PACK_LIMIT } from './config.js';
import { objectiveText, outcomeLines, tacticalChoices } from './rules.js';
import { regionAt } from './world.js';

const esc = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const bar = (value, max) => '█'.repeat(Math.max(0, Math.round((value / max) * 10))).padEnd(10, '░');

/** Refresh every panel section from game state. Pure presentation; no rules live here. */
export function renderHud(state, elements) {
  const p = state.player;
  const region = regionAt(p.x, p.y);
  const quest = state.world.quest;
  elements.title.textContent = 'WHEN THE MOUNTAIN CALLS';
  elements.subtitle.textContent = `ASCII roguelike · Seed ${state.seed} · Turn ${state.turn} · Region ${region.n}/9 ${region.name}`;
  elements.quest.innerHTML =
    `<h2>QUEST — ${esc(quest.verb)}</h2><p class="objective">${esc(objectiveText(state))}</p>` +
    `<p class="clue">${state.clueRead ? `TRUE CLUE: ${esc(quest.clue)}` : 'Find the clue stone (?) in Region 2 — it always tells the truth.'}</p>` +
    (state.world.changed ? `<p class="changed">PASS CHANGED: avalanche, ice bridge, flood, blizzard moved, wolves migrated.</p>` : '');
  elements.hero.innerHTML =
    `<h2>@ ADVENTURER</h2>` +
    `<p>HP <span class="hp">${bar(p.hp, p.maxHp)}</span> ${p.hp}/${p.maxHp} &nbsp; Stamina ${bar(p.stamina, p.maxStamina)} ${p.stamina}/${p.maxStamina}</p>` +
    `<p>Cold ${bar(p.cold, 10)} ${p.cold}/10 &nbsp; Stones o×${p.stones} &nbsp; Rations %×${p.rations}${p.braced ? ' &nbsp; <b>BRACED</b>' : ''}</p>`;
  const slots = Array.from({ length: PACK_LIMIT }, (_, i) => {
    const id = p.gear[i];
    return id ? `<li><b>${i + 1}. ${GEAR[id].glyph} ${GEAR[id].name}</b> — ${esc(GEAR[id].line.split(': ')[1])}</li>`
      : `<li class="empty">${i + 1}. — empty pack slot —</li>`;
  }).join('');
  elements.gear.innerHTML = `<h2>GEAR — pack ${p.gear.length}/${PACK_LIMIT} (choose 2 of 3)</h2><ul>${slots}</ul>`;
  elements.choice.innerHTML = `<h2>TACTICAL CHOICE</h2><ul>${tacticalChoices(state).map((line) => `<li>${esc(line)}</li>`).join('')}</ul>`;
  elements.log.innerHTML = `<h2>LOG</h2>${state.log.slice(-4).map((line) => `<p>${esc(line)}</p>`).join('')}`;
  elements.outcome.innerHTML = state.phase === 'play' ? '' :
    `<h2>${state.phase === 'won' ? '🏔 HOME' : '✝ DEAD'}</h2>${outcomeLines(state).map((line) => `<p>${esc(line)}</p>`).join('')}<p><b>Press N for a new seed.</b></p>`;
}
