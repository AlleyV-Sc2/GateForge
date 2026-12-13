"use strict";
/* ============================================================ INFO PANEL: language · themes · shortcuts
   Themes are CSS custom properties on :root. Presets + a user-editable custom theme,
   both persisted in localStorage (gf.theme). Language choice persists too (gf.lang). */
const THEME_VARS=['--bg','--panel','--panel2','--line','--ink','--muted','--gold','--orange'];
const THEME_PRESETS={
  dark:      {label:{es:'Oscuro',   en:'Dark'},      vars:{'--bg':'#14171c','--panel':'#1c2026','--panel2':'#23282f','--line':'#333b45','--ink':'#e6e9ee','--muted':'#8b95a3','--gold':'#e8b54b','--orange':'#e07b39'}},
  light:     {label:{es:'Claro',    en:'Light'},     vars:{'--bg':'#e9e6df','--panel':'#f4f1ea','--panel2':'#e2ded4','--line':'#c4bcab','--ink':'#2a2a28','--muted':'#6d6a60','--gold':'#a9782a','--orange':'#c05f1e'}},
  midnight:  {label:{es:'Medianoche',en:'Midnight'}, vars:{'--bg':'#0b1020','--panel':'#121a30','--panel2':'#1a2440','--line':'#28355c','--ink':'#dfe6f5','--muted':'#7f8db0','--gold':'#5aa7e8','--orange':'#3f7fd6'}},
  forest:    {label:{es:'Bosque',   en:'Forest'},    vars:{'--bg':'#101713','--panel':'#17221b','--panel2':'#1e2c23','--line':'#2f4636','--ink':'#e2ece4','--muted':'#8aa793','--gold':'#8fbf5f','--orange':'#5f9f4e'}},
  parchment: {label:{es:'Pergamino',en:'Parchment'}, vars:{'--bg':'#efe4c8','--panel':'#f7eeda','--panel2':'#e8dcbd','--line':'#c9b78c','--ink':'#3a3020','--muted':'#7d6e50','--gold':'#9c6f1f','--orange':'#a85a20'}},
};
function applyThemeVars(vars){ for(const k of THEME_VARS){ if(vars[k]) document.documentElement.style.setProperty(k,vars[k]); } }
function currentThemeVars(){ const cs=getComputedStyle(document.documentElement); const o={}; for(const k of THEME_VARS) o[k]=cs.getPropertyValue(k).trim(); return o; }
function saveTheme(name,vars){ try{ localStorage.setItem('gf.theme', JSON.stringify({name,vars})); }catch(_e){} }
function loadSavedTheme(){
  try{ const raw=localStorage.getItem('gf.theme'); if(!raw) return;
    const t=JSON.parse(raw);
    if(t.name!=='custom' && THEME_PRESETS[t.name]) applyThemeVars(THEME_PRESETS[t.name].vars);
    else if(t.vars) applyThemeVars(t.vars);
  }catch(_e){}
}
function loadSavedLang(){ try{ const l=localStorage.getItem('gf.lang'); if(l==='es'||l==='en') state.lang=l; }catch(_e){} }
loadSavedTheme(); loadSavedLang();
// language switch on the start screen (the same setLang as the Information window)
function bindCoverLang(){
  document.querySelectorAll('#empty [data-setlang]').forEach(b=>{ b.dataset.active= b.dataset.setlang===state.lang?'1':'0'; b.onclick=()=>setLang(b.dataset.setlang); });
}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',bindCoverLang); else bindCoverLang();

const VAR_LABELS={'--bg':{es:'Fondo',en:'Background'},'--panel':{es:'Panel',en:'Panel'},'--panel2':{es:'Panel 2',en:'Panel 2'},
  '--line':{es:'Líneas',en:'Lines'},'--ink':{es:'Texto',en:'Text'},'--muted':{es:'Texto tenue',en:'Muted text'},
  '--gold':{es:'Acento',en:'Accent'},'--orange':{es:'Acento 2',en:'Accent 2'}};

function showInfo(){
  const L=state.lang, T=(es,en)=>L==='es'?es:en;
  const cur=currentThemeVars();
  const presetBtns=Object.entries(THEME_PRESETS).map(([k,p])=>
    `<button class="tb-btn" data-theme="${k}">${p.label[L]||p.label.en}</button>`).join(' ');
  const pickers=THEME_VARS.map(k=>
    `<label style="display:inline-flex;align-items:center;gap:6px;margin:4px 12px 4px 0">
       <input type="color" data-var="${k}" value="${cur[k]||'#000000'}">${(VAR_LABELS[k]||{})[L]||k}</label>`).join('');
  const b=mdlModal('ℹ️ '+T('Información','Information'), `
    <h3 style="margin:6px 0">${T('Idioma','Language')}</h3>
    <button class="tb-btn" data-setlang="es" data-active="${L==='es'?1:0}">🇪🇸 Español</button>
    <button class="tb-btn" data-setlang="en" data-active="${L==='en'?1:0}">🇬🇧 English</button>
    <h3 style="margin:16px 0 6px">${T('Tema','Theme')}</h3>
    <div>${presetBtns}</div>
    <div style="margin-top:10px">${pickers}</div>
    <div style="margin-top:8px">
      <button class="tb-btn" id="themeSave">💾 ${T('Guardar tema personalizado','Save custom theme')}</button>
      <button class="tb-btn" id="themeReset">↺ ${T('Restablecer','Reset')}</button>
    </div>
    <h3 style="margin:16px 0 6px">${T('Más','More')}</h3>
    <button class="tb-btn" id="infoKeys">⌨️ ${T('Atajos de teclado','Keyboard shortcuts')}</button>
    <button class="tb-btn" id="infoCredits">👥 ${T('Créditos','Credits')}</button>`);
  b.querySelectorAll('[data-setlang]').forEach(x=>x.onclick=()=>{ setLang(x.dataset.setlang); showInfo(); });
  b.querySelectorAll('[data-theme]').forEach(x=>x.onclick=()=>{ const p=THEME_PRESETS[x.dataset.theme];
    applyThemeVars(p.vars); saveTheme(x.dataset.theme,p.vars); showInfo(); });
  b.querySelectorAll('input[type=color][data-var]').forEach(inp=>inp.oninput=()=>{
    document.documentElement.style.setProperty(inp.dataset.var, inp.value); });
  b.querySelector('#themeSave').onclick=()=>{ saveTheme('custom',currentThemeVars()); toast('✔'); };
  b.querySelector('#themeReset').onclick=()=>{ applyThemeVars(THEME_PRESETS.dark.vars); saveTheme('dark',THEME_PRESETS.dark.vars); showInfo(); };
  b.querySelector('#infoKeys').onclick=showKeys;
  b.querySelector('#infoCredits').onclick=showCredits;
}
$('btnInfo').onclick=showInfo;
