
'use strict';
(function () {
  const $ = (id) => document.getElementById(id);
  const state = { token: '', user: null, view: document.body.dataset.view, page: '', tickets: [], branchList: [] };
  const PORTAL = 'portal';
  const ICONS = {chat:'message',dashboard:'grid', tickets:'ticket', inventario:'computer', redes:'network', bitacora:'activity', mantenimientos:'tool', seguridad:'shield', usuarios:'users', sucursales:'building', proyectos:'folder', reportes:'chart', config:'settings'};
  const LABELS = {chat:'Chat TI',dashboard:'Dashboard',tickets:'Tickets TI',inventario:'Inventario tecnológico',redes:'Redes y enlaces',bitacora:'Bitácora TI',mantenimientos:'Mantenimientos',seguridad:'Seguridad TI',usuarios:'Usuarios y permisos',sucursales:'Sucursales',proyectos:'Proyectos y compras',reportes:'Reportes',config:'Configuración'};
  const STAGES = {inventario:3,redes:3,seguridad:4,proyectos:4,reportes:5};
  const ROLES = {ADMIN_TI:'Administrador TI',TECNICO_TI:'Técnico TI',SUPERVISOR:'Supervisor',COLABORADOR:'Colaborador',AUDITOR:'Auditor'};
  let lastToast;
  let mtActiveDetailModal = null;

  function element(tag, cls, content) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (content !== undefined) n.textContent = String(content);
    return n;
  }
  function icon(name) { const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('class','ic');const use=document.createElementNS('http://www.w3.org/2000/svg','use');use.setAttribute('href','#ico-'+name);s.appendChild(use);return s; }
  function call(name, ...args) {
    return new Promise((resolve, reject) => {
      mtHttpBridge("mtPuente",name, args).then(resolve,reject);
    });
  }
  function toast(message, error) {
    const node = $('toast');
    node.textContent = String(message);
    node.classList.toggle('error', !!error);
    node.hidden = false;
    window.clearTimeout(lastToast);
    lastToast = window.setTimeout(() => {node.hidden = true;}, 5200);
  }
  function cleanError(e) {
    const msg = e && e.message ? e.message : 'Error inesperado.';
    if (/sesión.*(expiró|inválida)|inicia sesión|cuenta deshabilitada/i.test(msg)) {
      dropSession();
      showLogin();
    }
    toast(msg, true);
  }
  function setBusy(button, busy, text) { if(!button)return;button.disabled=busy;if(text)button.textContent=text; }
  function dropSession() { closeDetailModal();stopChatPolling();stopChatBadgePolling();setChatUnreadBadge(0);state.token='';state.user=null;try{sessionStorage.removeItem('marem_ti_unificado_piloto_token');}catch(e){} }
  function storeSession(token) { state.token=token;try{sessionStorage.setItem('marem_ti_unificado_piloto_token',token);}catch(e){} }
  function loadSession() { try{return sessionStorage.getItem('marem_ti_unificado_piloto_token')||'';}catch(e){return '';} }
  function showLogin() {
    $('loginScreen').hidden=false;$('adminShell').hidden=true;$('portalShell').hidden=true;$('passModal').hidden=true;
    $('loginDescriptor').textContent='Accede a MAREM TI con tu cuenta. El sistema seleccionará tu perfil.';
    $('loginPassword').value='';$('loginError').textContent='';
  }
  function showApp() {
    $('loginScreen').hidden=true;
    if(state.view===PORTAL){$('portalShell').hidden=false;$('adminShell').hidden=true;goPortal('home');}
    else {$('adminShell').hidden=false;$('portalShell').hidden=true;$('sideName').textContent=state.user.nombre;$('sideRole').textContent=ROLES[state.user.rol]||state.user.rol;$('topUser').textContent=state.user.nombre;document.querySelectorAll('.admin-only').forEach(n=>n.hidden=state.user.rol!=='ADMIN_TI');goAdmin('dashboard');}
    startChatBadgePolling();
  }
  async function applySession() {
    if(!state.token)return showLogin();
    try {
      const data=await call('apiSesion',state.token);
      state.user=data.usuario;state.branchList=data.sucursales;
      if (!['ADMIN_TI','COLABORADOR','SUPERVISOR'].includes(state.user.rol)) {dropSession();showLogin();return;}
      state.view=state.user.rol==='ADMIN_TI'?'admin':PORTAL;document.body.dataset.view=state.view;
      if(state.user.cambiarClave){$('loginScreen').hidden=true;$('adminShell').hidden=true;$('portalShell').hidden=true;openPassword(true);}
      else showApp();
    } catch(e){dropSession();showLogin();}
  }
  async function doLogin(e) {
    e.preventDefault();const btn=$('loginBtn');$('loginError').textContent='';setBusy(btn,true,'Validando credenciales…');
    try {
      const res=await call('apiLogin',$('loginUser').value,$('loginPassword').value);
      storeSession(res.token);state.user=res.usuario;$('loginPassword').value='';
      await applySession();
    } catch(err){$('loginError').textContent=err.message;} finally{setBusy(btn,false,'Ingresar al sistema');}
  }
  async function logout() {
    const token=state.token;dropSession();showLogin();if(token)call('apiSalir',token).catch(()=>{});
  }
  function openPassword(forced) {
    $('passModal').hidden=false;
    $('passModalTitle').textContent=forced?'Actualización de contraseña obligatoria':'Cambiar contraseña';
    $('passwordError').textContent='';$('changePasswordForm').reset();
    $('cancelPassword').textContent=forced?'Salir de mi cuenta':'Cancelar';
    $('passModal').dataset.forced=forced?'1':'0';
  }
  async function changePassword(e) {
    e.preventDefault();const old=$('oldPassword').value,next=$('newPassword').value,repeated=$('repeatPassword').value;
    if(next!==repeated){$('passwordError').textContent='Las contraseñas nuevas no coinciden.';return;}
    const btn=e.target.querySelector('[type=submit]');setBusy(btn,true,'Actualizando…');
    try {const result=await call('apiCambiarClave',state.token,old,next);dropSession();showLogin();toast(result.mensaje);}
    catch(err){$('passwordError').textContent=err.message;}
    finally{setBusy(btn,false,'Actualizar y cerrar sesión');}
  }
function stat(title, number, kind, detail, symbol, max) {
  const card=element('article','stat-card stat-card--'+(kind||'primary'));
  const head=element('div','stat-card-head');
  const mark=element('span','stat-card-icon');mark.append(icon(symbol||'ticket'));
  head.append(mark,element('span','stat-card-trend','TI'));
  const value=element('div','stat-value',number);
  const text=element('div','stat-label',title);
  const note=element('p','stat-note',detail||'');
  const meter=element('div','stat-meter');
  const fill=element('span','stat-meter-fill');
  const amount=Math.max(0,Number(number)||0),total=Math.max(0,Number(max)||0);
  fill.style.width=(total ? Math.min(100,Math.round(100*amount/total)) : 0)+'%';
  meter.append(fill);card.append(head,value,text,note,meter);
  return card;
}

    function panel(title){const wrap=element('div','panel');if(title)wrap.append(element('h2','',title));return wrap;}
  function empty(message){const n=element('div','empty');n.append(icon('ticket'),element('div','',message));return n;}
  function pill(value){const l=String(value||'').toLowerCase();return element('span','pill '+l,l.replaceAll('_',' '));}
  function action(label,fn,css){const b=element('button','btn '+(css||''),label);b.type='button';b.addEventListener('click',fn);return b;}
  function clearNode(node){node.replaceChildren();}

// MAREM TI 3.1.1 · Ventana flotante común para fichas y formularios.
// Se renderiza una sola instancia y se destruye al navegar o cerrar sesión.
function closeDetailModal() {
  if (!mtActiveDetailModal) return;
  const old = mtActiveDetailModal;
  mtActiveDetailModal = null;
  document.removeEventListener('keydown', old.onKeydown, true);
  old.layer.remove();
  document.body.classList.remove('mt-detail-lock');
  if (old.previousFocus && old.previousFocus.isConnected && typeof old.previousFocus.focus === 'function') {
    try { old.previousFocus.focus({preventScroll:true}); } catch(_ignored) {}
  }
}
function showDetailModal(title, subtitle) {
  closeDetailModal();
  const previousFocus = document.activeElement;
  const layer = element('div','mt-detail-layer');
  const shade = element('div','mt-detail-shade');
  shade.setAttribute('aria-hidden','true');
  const dialog = element('section','mt-detail-dialog');
  dialog.setAttribute('role','dialog');
  dialog.setAttribute('aria-modal','true');
  dialog.setAttribute('aria-labelledby','mt-detail-title');
  const head = element('header','mt-detail-head');
  const heading = element('div','mt-detail-heading');
  heading.append(element('small','mt-detail-kicker','MAREM TI · CENTRO DE ADMINISTRACIÓN'));
  const titleNode = element('h2','',title || 'Detalle');
  titleNode.id = 'mt-detail-title';
  heading.append(titleNode);
  if (subtitle) heading.append(element('p','',subtitle));
  const close = element('button','mt-detail-close','×');
  close.type = 'button';
  close.setAttribute('aria-label','Cerrar ventana');
  close.title = 'Cerrar ventana';
  close.addEventListener('click', closeDetailModal);
  head.append(heading,close);
  const content = element('div','mt-detail-content');
  content.setAttribute('tabindex','-1');
  dialog.append(head,content);
  layer.append(shade,dialog);
  const onKeydown = (event) => {
    if (!mtActiveDetailModal || mtActiveDetailModal.layer !== layer) return;
    if (event.key === 'Escape') { event.preventDefault(); closeDetailModal(); return; }
    if (event.key !== 'Tab') return;
    const focusable = Array.from(dialog.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex]:not([tabindex="-1"])'))
      .filter(node => node.getClientRects().length && !node.closest('[hidden]'));
    if (!focusable.length) { event.preventDefault(); close.focus(); return; }
    const first=focusable[0], last=focusable[focusable.length-1];
    if(event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if(!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    else if(!dialog.contains(document.activeElement)) { event.preventDefault(); first.focus(); }
  };
  document.body.append(layer);
  document.body.classList.add('mt-detail-lock');
  mtActiveDetailModal = {layer,onKeydown,previousFocus};
  document.addEventListener('keydown',onKeydown,true);
  close.focus({preventScroll:true});
  return {content,dialog,close:closeDetailModal};
}

  function createTable(headers, rows) {
    const wrap=element('div','table-wrap'),table=element('table','data-table'),thead=element('thead'),tr=element('tr');
    headers.forEach(h=>tr.appendChild(element('th','',h)));thead.appendChild(tr);table.appendChild(thead);
    const tbody=element('tbody');rows.forEach(cells=>{const row=element('tr');cells.forEach(item=>{const td=element('td');if(item instanceof Node)td.appendChild(item);else td.textContent=String(item===null||item===undefined?'':item);row.appendChild(td);});tbody.appendChild(row);});
    table.appendChild(tbody);wrap.appendChild(table);return wrap;
  }
  function configureHeader(page){$('currentPageLabel').textContent=LABELS[page]||page;$('workspaceTitle').textContent=page==='dashboard'?'Panel general':LABELS[page];$('workspaceDesc').textContent=page==='dashboard'?'Supervisión y control de las operaciones TI':'MAREM TI · Gestión centralizada';}
  async function goAdmin(page) {
    if(!state.user)return;
    closeDetailModal();stopChatPolling();if(page!=='redes')state.redTab='enlaces';state.page=page;configureHeader(page);
    document.querySelectorAll('#adminNav .nav-item').forEach(n=>n.classList.toggle('selected',n.dataset.page===page));
    $('sidebar').classList.remove('is-open');$('sidebarOverlay').hidden=true;
    const root=$('adminContent');clearNode(root);root.appendChild(element('div','info-note','Cargando datos de MAREM TI…'));
    try {
      if(page==='chat')await renderAdminChat();
      else if(page==='dashboard')await renderDashboard();
      else if(page==='tickets')await renderTickets();
      else if(page==='inventario')await renderInventario();
       else if(page==='redes')await renderRedes();
      else if(page==='mantenimientos')await renderMantenimientos();
      else if(page==='reportes')await renderReportes();
       else if(page==='bitacora')await renderBitacora();
      else if(page==='usuarios')await renderUsers();
      else if(page==='sucursales')await renderBranches();
      else if(page==='config')renderConfig();
      else renderPlaceholder(page);
    } catch(e){clearNode(root);root.appendChild(empty('No se pudo cargar el módulo.'));cleanError(e);}
  }
  // MAREM TI 3.6.0 · Dashboard integral · estilos encapsulados (no toca Styles.html).
  function mtDash36Styles(){
    if(document.getElementById('mt-dashboard36-css'))return;
    const style=element('style');style.id='mt-dashboard36-css';
    style.textContent=`
      .dash36{display:grid;gap:20px;min-width:0;font-size:13px;color:#e5f4ff}
      .dash36 *{box-sizing:border-box}.dash36 button{white-space:normal}
      .dash36-hero{position:relative;overflow:hidden;display:flex;gap:22px;justify-content:space-between;align-items:center;background:linear-gradient(113deg,#124365,#0c2947 60%,#0b3951);border:1px solid #246e8e;padding:25px 28px;border-radius:20px;min-height:154px}
      .dash36-hero:after{content:'';position:absolute;right:-70px;top:-110px;width:270px;height:270px;border:1px solid #318db455;border-radius:50%;box-shadow:0 0 0 46px #1b638025,0 0 0 95px #1b638014;pointer-events:none}
      .dash36-hero h2{font-size:clamp(20px,2.2vw,29px);margin:7px 0 9px;font-weight:850;letter-spacing:-.03em}
      .dash36-eyebrow{font-size:10px;letter-spacing:.14em;font-weight:850;color:#48d0ff;text-transform:uppercase}
      .dash36-hero p{max-width:680px;line-height:1.5;color:#b4d8ed;margin:0;font-size:12px}
      .dash36-actions{position:relative;z-index:1;display:flex;gap:8px;align-items:center;flex-wrap:wrap;flex-shrink:0}
      .dash36-btn{border:1px solid #3380a4;background:#114463;color:#d6f4ff;border-radius:10px;padding:10px 13px;font-weight:750;font-size:11px}
      .dash36-btn:hover{background:#18618a;color:white}.dash36-btn.primary{background:#0eaad5;border-color:#27caef;color:#052438}
      .dash36-controls{display:flex;gap:12px;align-items:flex-end;justify-content:space-between;flex-wrap:wrap;background:#0b2944cc;border:1px solid #245575;border-radius:15px;padding:13px 17px}
      .dash36-fieldset{display:flex;align-items:flex-end;gap:13px;flex-wrap:wrap}
      .dash36-field{display:grid;gap:5px}.dash36-field label{margin:0;color:#9dc6de;font-size:10px;letter-spacing:.03em}
      .dash36-field select{font-size:12px;padding:10px 29px 10px 11px;max-width:280px;min-width:144px;background:#0a223a}
      .dash36-updated{font-size:10px;color:#8fb7cc;line-height:1.5}
      .dash36-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:13px}
      .dash36-kpi{background:linear-gradient(145deg,#123552,#0d2943);border:1px solid #2a5876;border-radius:15px;min-width:0;padding:17px;position:relative;overflow:hidden}
      .dash36-kpi:before{content:'';position:absolute;inset:0 auto 0 0;width:3px;background:var(--accent,#35c7f5)}
      .dash36-kpi-top{display:flex;align-items:center;justify-content:space-between;gap:7px}
      .dash36-kpi-title{font-size:11px;color:#a8c9dd;font-weight:700;line-height:1.35}
      .dash36-kpi-icon{width:32px;height:32px;display:grid;place-items:center;border-radius:9px;background:#164463;border:1px solid #2a7396;color:var(--accent,#52d2ff)}
      .dash36-kpi-icon .ic{width:17px;height:17px}.dash36-kpi-number{font-size:35px;font-weight:850;letter-spacing:-.045em;margin:8px 0 5px;line-height:1.1}
      .dash36-kpi-note{font-size:10px;color:#8aaec5;line-height:1.45;min-height:14px}
      .dash36-row{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(310px,1fr);gap:17px;min-width:0}
      .dash36-row.equal{grid-template-columns:repeat(2,minmax(0,1fr))}
      .dash36-card{padding:21px;border:1px solid #235475;border-radius:17px;background:linear-gradient(145deg,#102e4b,#0b243d);min-width:0;overflow:hidden}
      .dash36-card-title{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin:0 0 20px}
      .dash36-card-title h3{margin:5px 0 0;font-size:16px;font-weight:820;letter-spacing:-.02em}
      .dash36-card-title small{font-size:10px;color:#7faac2;line-height:1.4}
      .dash36-legend{display:flex;align-items:center;gap:12px;flex-wrap:wrap;font-size:10px;color:#c2dcee}
      .dash36-legend span{display:inline-flex;align-items:center;gap:5px}.dash36-legend i{width:8px;height:8px;border-radius:50%;display:inline-block}
      .dash36-linechart{width:100%;height:auto;display:block;overflow:visible}
      .dash36-axis{font-size:11px;fill:#82a9c2}.dash36-gridline{stroke:#2a536c;stroke-width:1;stroke-dasharray:3 6}
      .dash36-donutarea{display:flex;align-items:center;gap:22px;min-height:210px}
      .dash36-ring{width:185px;max-width:48%;flex-shrink:0}.dash36-ring svg{width:100%}
      .dash36-ring-total{font-size:26px;font-weight:850;fill:#eef9ff;text-anchor:middle}.dash36-ring-label{font-size:9px;fill:#8eb4cd;text-anchor:middle}
      .dash36-breakdown{display:grid;flex:1;gap:10px;min-width:0}
      .dash36-breakdown-row{display:flex;justify-content:space-between;gap:8px;color:#d5eaf7;font-size:11px;align-items:center}
      .dash36-breakdown-row .dot{width:9px;height:9px;display:inline-block;border-radius:50%;margin-right:7px}
      .dash36-hbars{display:grid;gap:14px}.dash36-hbar-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:6px;font-size:11px}
      .dash36-hbar-head span{color:#d9edf9;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:80%}
      .dash36-hbar-head strong{color:#ddf8ff}.dash36-hbar-track{height:7px;border-radius:9px;background:#062038;overflow:hidden}
      .dash36-hbar-fill{height:100%;border-radius:9px;background:linear-gradient(90deg,#0b80ac,var(--bar,#35cbf5));min-width:0}
      .dash36-empty{border:1px dashed #326586;background:#0a2b46;padding:25px 15px;border-radius:12px;color:#95b6c9;font-size:12px;text-align:center}
      .dash36-recent{display:grid;gap:8px}
      .dash36-event{display:flex;align-items:center;gap:11px;padding:11px 12px;border:1px solid #245372;background:#0c2c47;border-radius:11px;text-align:left;color:inherit;width:100%;font-size:11px}
      .dash36-event:hover{background:#12405e;border-color:#2f7da0}
      .dash36-event-icon{display:grid;place-items:center;flex-shrink:0;background:#155074;border:1px solid #23789c;border-radius:9px;width:34px;height:34px;color:#59cfff}
      .dash36-event-icon .ic{width:17px;height:17px}.dash36-event-main{min-width:0;flex:1;display:grid;gap:4px}
      .dash36-event-title{font-weight:780;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .dash36-event-sub{color:#85b5cf;font-size:10px;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
      .dash36-event-date{font-size:10px;color:#8aaeca;white-space:nowrap}
      .dash36-nav{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px}
      .dash36-nav-btn{display:flex;align-items:center;gap:9px;padding:12px 10px;border:1px solid #276287;background:#103653;border-radius:12px;color:#d8effb;text-align:left;font-size:11px;font-weight:750;min-width:0}
      .dash36-nav-btn:hover{background:#155477}.dash36-nav-btn .ic{width:18px;height:18px;flex-shrink:0;color:#57cfff}
      .dash36-footnote{color:#83aac3;font-size:10px;line-height:1.6;margin:0}
      @media(max-width:1280px){.dash36-nav{grid-template-columns:repeat(3,minmax(0,1fr))}.dash36-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
      @media(max-width:1050px){.dash36-row,.dash36-row.equal{grid-template-columns:1fr}.dash36-hero{flex-wrap:wrap}.dash36-donutarea{justify-content:flex-start}}
      @media(max-width:540px){.dash36{gap:13px}.dash36-hero{padding:18px}.dash36-hero h2{font-size:22px}.dash36-card{padding:15px}.dash36-kpis{gap:9px}.dash36-kpi{padding:12px}.dash36-kpi-number{font-size:27px}.dash36-kpi-title{font-size:10px}.dash36-fieldset,.dash36-field,.dash36-field select{width:100%;max-width:none}.dash36-nav{grid-template-columns:repeat(2,minmax(0,1fr))}.dash36-ring{width:130px;max-width:43%}.dash36-donutarea{gap:12px}.dash36-breakdown-row{font-size:10px}.dash36-controls{padding:12px}}
    `;
    document.head.append(style);
  }
  function mtDash36Svg(tag,attrs){
    const n=document.createElementNS('http://www.w3.org/2000/svg',tag);
    Object.entries(attrs||{}).forEach(([name,value])=>n.setAttribute(name,String(value)));
    return n;
  }
  function mtDash36Line(serie){
    if(!serie.length)return element('div','dash36-empty','No hay movimientos para este período.');
    const s=mtDash36Svg('svg',{viewBox:'0 0 740 245',class:'dash36-linechart',role:'img','aria-label':'Tendencia de Tickets, Bitácora y Mantenimientos'});
    const left=36,right=720,top=18,bottom=197;
    const all=serie.flatMap(x=>[x.tickets,x.manuales,x.mantenimientos]);
    const max=Math.max(1,...all);const topVal=max<=4?4:Math.ceil(max/4)*4;
    for(let i=0;i<=4;i++){
      const y=bottom-(bottom-top)*i/4;
      s.append(mtDash36Svg('line',{x1:left,y1:y,x2:right,y2:y,class:'dash36-gridline'}));
      const tick=mtDash36Svg('text',{x:27,y:y+4,'text-anchor':'end',class:'dash36-axis'});tick.textContent=String(Math.round(topVal*i/4));s.append(tick);
    }
    const colors=[['tickets','#22c4ff'],['manuales','#4be1ad'],['mantenimientos','#f7c46d']];
    colors.forEach(([key,color])=>{
      const pts=serie.map((d,i)=>[left+(right-left)*(serie.length===1?0:i/(serie.length-1)),bottom-(bottom-top)*Number(d[key]||0)/topVal]);
      if(pts.length===1){pts.push([right,pts[0][1]]);}
      const line=mtDash36Svg('polyline',{points:pts.map(p=>p.join(',')).join(' '),stroke:color,fill:'none','stroke-width':3,'stroke-linejoin':'round','stroke-linecap':'round'});s.append(line);
      pts.slice(0,serie.length).forEach((p,i)=>{
        const dot=mtDash36Svg('circle',{cx:p[0],cy:p[1],r:4,fill:color,stroke:'#0b2c48','stroke-width':2});
        const title=mtDash36Svg('title');title.textContent=serie[i].intervalo+' · '+key+': '+serie[i][key];dot.append(title);s.append(dot);
      });
    });
    serie.forEach((d,i)=>{
      const label=mtDash36Svg('text',{x:left+(right-left)*(serie.length===1?0:i/(serie.length-1)),y:221,'text-anchor':'middle',class:'dash36-axis'});
      label.textContent=d.etiqueta;s.append(label);
    });
    return s;
  }
  function mtDash36Card(label,detail){
    const card=element('section','dash36-card'),head=element('div','dash36-card-title');
    const wrap=element('div');wrap.append(element('span','dash36-eyebrow',detail||'INDICADORES'),element('h3','',label));head.append(wrap);card.append(head);return card;
  }
  function mtDash36Bars(items,colors){
    const holder=element('div','dash36-hbars');
    const rows=(items||[]).filter(x=>Number(x.total)>0);
    if(!rows.length)return element('div','dash36-empty','Todavía no hay registros en este apartado.');
    const top=Math.max(1,...rows.map(x=>Number(x.total)));
    rows.forEach((it,i)=>{
      const row=element('div'),head=element('div','dash36-hbar-head');head.append(element('span','',it.nombre),element('strong','',it.total));
      const track=element('div','dash36-hbar-track'),bar=element('div','dash36-hbar-fill');
      bar.style.width=(100*Number(it.total)/top)+'%';bar.style.setProperty('--bar',(colors&&colors[i%colors.length])||'#45b7ed');
      track.append(bar);row.append(head,track);holder.append(row);
    });
    return holder;
  }
  function mtDash36Donut(states,total){
    const palette=['#40c6ff','#ffce71','#56dfb8','#238bce'];
    const area=element('div','dash36-donutarea'),ring=element('div','dash36-ring');
    const svg=mtDash36Svg('svg',{viewBox:'0 0 180 180',role:'img','aria-label':'Distribución de estados de tickets'});
    const C=2*Math.PI*61;
    svg.append(mtDash36Svg('circle',{cx:90,cy:90,r:61,fill:'none',stroke:'#1e4862','stroke-width':18}));
    let offset=0;
    (states||[]).forEach((s,i)=>{
      const value=Number(s.total)||0;
      if(!value||!total)return;
      const len=C*value/total;
      const c=mtDash36Svg('circle',{cx:90,cy:90,r:61,fill:'none',stroke:palette[i],
        'stroke-width':18,'stroke-dasharray':len+' '+(C-len),'stroke-dashoffset':-offset,
        transform:'rotate(-90 90 90)'});
      const tip=mtDash36Svg('title');tip.textContent=s.nombre+': '+value;c.append(tip);svg.append(c);offset+=len;
    });
    const num=mtDash36Svg('text',{x:90,y:89,class:'dash36-ring-total'});num.textContent=String(total);
    const tag=mtDash36Svg('text',{x:90,y:108,class:'dash36-ring-label'});tag.textContent='TICKETS';svg.append(num,tag);ring.append(svg);
    const breakdown=element('div','dash36-breakdown');
    (states||[]).forEach((s,i)=>{
      const row=element('div','dash36-breakdown-row'),label=element('span'),dot=element('i','dot');dot.style.background=palette[i];
      label.append(dot,document.createTextNode(s.nombre));row.append(label,element('strong','',s.total));breakdown.append(row);
    });
    area.append(ring,breakdown);return area;
  }
  function mtDash36Kpi(label,value,note,ico,accent){
    const box=element('article','dash36-kpi');box.style.setProperty('--accent',accent);
    const top=element('div','dash36-kpi-top'),mark=element('span','dash36-kpi-icon');mark.append(icon(ico));
    top.append(element('span','dash36-kpi-title',label),mark);
    box.append(top,element('div','dash36-kpi-number',value),element('div','dash36-kpi-note',note));return box;
  }
  async function renderDashboard(){
    mtDash36Styles();
    const root=$('adminContent');clearNode(root);
    const page=element('div','dash36');root.append(page);
    const hero=element('section','dash36-hero'),intro=element('div');
    intro.append(element('span','dash36-eyebrow','MAREM TI · VISIÓN INTEGRAL'),element('h2','','Centro de operaciones TI'),
      element('p','','Indicadores de soporte, actividades, mantenimientos e infraestructura de las sucursales. Datos consultados directamente de los registros del sistema.'));
    const heroActions=element('div','dash36-actions');
    const refresh=action('Actualizar datos',()=>load(),'dash36-btn primary');
    heroActions.append(refresh,action('Centro de Reportes',()=>goAdmin('reportes'),'dash36-btn'));
    hero.append(intro,heroActions);page.append(hero);
    const controls=element('div','dash36-controls'),set=element('div','dash36-fieldset');
    const periodField=element('div','dash36-field'),period=element('select');
    period.setAttribute('aria-label','Período del Dashboard');
    [[7,'Últimos 7 días'],[30,'Últimos 30 días'],[90,'Últimos 90 días'],[365,'Últimos 365 días']]
      .forEach(([days,label])=>{const opt=element('option','',label);opt.value=days;period.append(opt);});
    period.value=String(state.dashboardDias||30);periodField.append(element('label','','Período de actividad'),period);
    const branchField=element('div','dash36-field'),branch=element('select');branch.setAttribute('aria-label','Sucursal del Dashboard');
    const all=element('option','','Todas las sucursales');all.value='';branch.append(all);
    (state.branchList||[]).forEach(s=>{if(!s.id||!s.nombre)return;const op=element('option','',s.nombre);op.value=s.id;branch.append(op);});
    branch.value=state.dashboardSucursal||'';branchField.append(element('label','','Sucursal'),branch);
    set.append(periodField,branchField);const updated=element('span','dash36-updated','Esperando primera consulta...');
    controls.append(set,updated);page.append(controls);
    const content=element('div','dash36');page.append(content);
    let request=0;
    period.addEventListener('change',()=>{state.dashboardDias=Number(period.value);load();});
    branch.addEventListener('change',()=>{state.dashboardSucursal=branch.value;load();});
    async function load(){
      const current=++request;
      refresh.disabled=true;refresh.textContent='Consultando…';
      clearNode(content);content.append(element('div','dash36-empty','Consultando Tickets, Bitácora, Mantenimientos, Inventario y Redes…'));
      try{
        const data=await new Promise((resolve,reject)=>{
          mtHttpBridge("mtDashboardPuente",'resumen',[state.token,{dias:Number(period.value),sucursal_id:branch.value}]).then(resolve,reject);
        });
        if(current!==request||state.page!=='dashboard'||!page.isConnected)return;
        updated.textContent='Consultado: '+data.alcance.consultado+' · '+data.alcance.sucursal;
        show(data);
      }catch(err){
        if(current!==request||!page.isConnected)return;
        clearNode(content);content.append(element('div','dash36-empty','No se pudo cargar el Dashboard. '+err.message));
        toast('Error en Dashboard: '+err.message,true);
      }finally{if(current===request&&page.isConnected){refresh.disabled=false;refresh.textContent='Actualizar datos';}}
    }
    function show(data){
      clearNode(content);const d=data.indicadores;
      const kpis=element('div','dash36-kpis');
      [
        ['Tickets recibidos',d.tickets,'Creados en el período','ticket','#35c9fb'],
        ['Pendientes',d.pendientes,'De esos tickets, aún abiertos o en proceso','activity','#ffcc6a'],
        ['Finalizados',d.finalizados,d.tasa_finalizacion+' % de los recibidos en el período','shield','#49dba5'],
        ['Actividades manuales',d.manuales,'Registradas en Bitácora TI','folder','#9d9cff'],
        ['Horas registradas',d.horas_manual,'Tiempo acumulado de actividades manuales','tool','#41bff5'],
        ['Mantenimientos',d.mantenimientos,d.mantenimientos_completados+' completados actualmente','tool','#ffbf78'],
        ['Equipos inventariados',d.inventario,'Catálogo vigente · no histórico','computer','#69dbcc'],
        ['Enlaces documentados',d.enlaces,'Catálogo vigente · no indica disponibilidad','network','#78b8ff']
      ].forEach(([label,value,note,ico,c])=>kpis.append(mtDash36Kpi(label,value,note,ico,c)));
      content.append(kpis);
      const upper=element('div','dash36-row');
      const trend=mtDash36Card('Evolución de la actividad','TENDENCIA · '+data.alcance.dias+' DÍAS');
      const legend=element('div','dash36-legend');[['Tickets','#22c4ff'],['Bitácora manual','#4be1ad'],['Mantenimientos','#f7c46d']]
        .forEach(([txt,c])=>{const item=element('span');const dot=element('i');dot.style.background=c;item.append(dot,document.createTextNode(txt));legend.append(item);});
      trend.append(mtDash36Line(data.tendencias),legend);
      const dist=mtDash36Card('Estado actual de tickets','TICKETS DEL PERÍODO');dist.append(mtDash36Donut(data.estados,d.tickets));
      upper.append(trend,dist);content.append(upper);
      const middle=element('div','dash36-row equal');
      const byBranch=mtDash36Card('Actividad por sucursal','TICKETS + ACTIVIDADES MANUALES');
      byBranch.append(mtDash36Bars(data.top_sucursales,['#29caff','#3cd9ab','#9c9bff','#f6bd68']));
      const categories=mtDash36Card('Categorías de tickets','DISTRIBUCIÓN EN EL PERÍODO');
      categories.append(mtDash36Bars(data.categorias,['#34bfff','#4adbac','#f1c875']));
      middle.append(byBranch,categories);content.append(middle);
      const lower=element('div','dash36-row equal');
      const assets=mtDash36Card('Inventario por tipo','FOTOGRAFÍA ACTUAL');
      assets.append(mtDash36Bars(data.inventario_tipos,['#3dbbff','#58d9ae','#a7a0ff']));
      const maint=mtDash36Card('Mantenimientos por estado','ÓRDENES DEL PERÍODO · ESTADO ACTUAL');
      maint.append(mtDash36Bars(data.mantenimiento_estados,['#36c4ff','#f3cb7c','#58dfae']));
      lower.append(assets,maint);content.append(lower);
      const act=mtDash36Card('Movimientos recientes','ÚLTIMOS REGISTROS DEL PERÍODO');
      const events=element('div','dash36-recent');
      if(!(data.recientes||[]).length)events.append(element('div','dash36-empty','No se encontraron actividades en el período.'));
      (data.recientes||[]).forEach(ev=>{
        const pageName=ev.tipo==='TICKET'?'tickets':ev.tipo==='BITACORA'?'bitacora':'mantenimientos';
        const ico=ev.tipo==='TICKET'?'ticket':ev.tipo==='BITACORA'?'activity':'tool';
        const btn=element('button','dash36-event');btn.type='button';btn.title='Abrir módulo '+pageName;
        const img=element('span','dash36-event-icon');img.append(icon(ico));
        const copy=element('span','dash36-event-main');copy.append(element('span','dash36-event-title',ev.titulo),element('span','dash36-event-sub',ev.detalle+' · '+ev.tipo+' · '+ev.estado));
        btn.append(img,copy,element('span','dash36-event-date',ev.fecha));
        btn.addEventListener('click',()=>goAdmin(pageName));events.append(btn);
      });act.append(events);content.append(act);
      const nav=element('div','dash36-nav');
      [['Tickets','tickets','ticket'],['Bitácora','bitacora','activity'],['Inventario','inventario','computer'],
        ['Mantenimientos','mantenimientos','tool'],['Redes y enlaces','redes','network'],['Reportes','reportes','chart']]
        .forEach(([label,path,ico])=>{const b=element('button','dash36-nav-btn');b.type='button';b.append(icon(ico),element('span','',label));b.addEventListener('click',()=>goAdmin(path));nav.append(b);});
      content.append(nav,element('p','dash36-footnote',
        'Criterios: tickets y mantenimientos por fecha de creación; actividades manuales por fecha de actividad. '+
        'Los estados de los tickets y órdenes son los actuales. Las horas corresponden al tiempo acumulado en los registros manuales y pueden incluir trabajos posteriores al período. '+
        'Inventario y enlaces representan el catálogo vigente. Los enlaces no se supervisan en tiempo real.'));
    }
    await load();
  }

  async function renderTickets() {
  state.tickets=await call('apiListarTickets',state.token);if(state.page!=='tickets')return;
  const root=$('adminContent');clearNode(root);
  const overview=element('div','tickets-overview');
  const overviewData=[
    ['Registrados',state.tickets.length,'ticket','all'],
    ['Abiertos',state.tickets.filter(t=>t.estado==='ABIERTO').length,'folder','open'],
    ['En proceso',state.tickets.filter(t=>t.estado==='EN_PROCESO').length,'activity','working'],
    ['Finalizados',state.tickets.filter(t=>['RESUELTO','CERRADO'].includes(t.estado)).length,'shield','closed']
  ];
  overviewData.forEach(([label,value,ico,kind])=>{
    const box=element('div','tickets-overview-card '+kind),mark=element('span','tickets-overview-icon');mark.append(icon(ico));
    box.append(mark,element('span','tickets-overview-count',value),element('span','tickets-overview-label',label));overview.append(box);
  });root.append(overview);

  const box=panel();box.classList.add('ticket-list-panel');
  const header=element('div','panel-title-row');const heading=element('div','panel-heading');
  heading.append(element('span','panel-kicker','CONTROL DE SOLICITUDES'),element('h2','','Bandeja de tickets'),element('p','muted-small','Consulta los casos y gestiona su seguimiento.'));
  header.append(heading,action('Actualizar',()=>goAdmin('tickets'),'btn-small'));box.append(header);
  const controls=element('div','form-grid ticket-toolbar');
  const filterText=element('input');filterText.placeholder='Buscar ticket, asunto o solicitante';filterText.setAttribute('aria-label','Buscar tickets');
  const filterStatus=element('select');filterStatus.setAttribute('aria-label','Filtrar por estado');
  [['','Todos los estados'],['ABIERTO','Abiertos'],['EN_PROCESO','En proceso'],['RESUELTO','Resueltos'],['CERRADO','Cerrados']].forEach(([v,label])=>{const o=element('option','',label);o.value=v;filterStatus.append(o);});
  const filterArea=element('div','ticket-search');filterArea.append(filterText);const selectArea=element('div','ticket-filter');selectArea.append(filterStatus);controls.append(filterArea,selectArea);box.append(controls);
  const counter=element('p','ticket-filter-count');box.append(counter);
  const tableTarget=element('div');box.append(tableTarget);
  const edit=element('div','panel ticket-detail-panel');edit.id='ticketEditPanel';
  function showList(){
    clearNode(tableTarget);const text=filterText.value.trim().toLowerCase(),status=filterStatus.value;
    const filtered=state.tickets.filter(t=>(!status||t.estado===status)&&(!text||[t.id,t.asunto,t.solicitante].some(x=>String(x||'').toLowerCase().includes(text))));
    counter.textContent='Mostrando '+filtered.length+' de '+state.tickets.length+' solicitudes';
    if(!filtered.length)return tableTarget.appendChild(empty('No hay tickets para esos filtros.'));
    tableTarget.append(createTable(['Código','Solicitud','Sucursal','Solicitante','Prioridad','Estado','Acción'],filtered.map(t=>{
      const canEdit=['ADMIN_TI','TECNICO_TI'].includes(state.user.rol)&&t.estado!=='CERRADO';
      const b=action(canEdit?'Gestionar':'Ver detalle',()=>openEdit(t),'btn-small');
      const title=element('div','ticket-title-cell');title.append(element('strong','',t.asunto),element('small','',t.id));
      const code=element('span','ticket-code',t.id);
      return [code,title,t.sucursal,t.solicitante,pill(t.prioridad),pill(t.estado),b];
    })));
  }
  function openEdit(t){
    const modal=showDetailModal('Ticket TI · '+t.id,t.asunto);
    clearNode(edit);modal.content.append(edit);
    const head=element('div','ticket-detail-head');const copy=element('div');
    copy.append(element('span','panel-kicker','DETALLE DE SOLICITUD'),element('h2','','Gestión de ticket'),element('p','ticket-detail-code',t.id));
    const badges=element('div','ticket-detail-badges');badges.append(pill(t.estado),pill(t.prioridad));head.append(copy,badges);
    edit.append(head,element('h3','ticket-detail-subject',t.asunto));
    const next={ABIERTO:'EN_PROCESO',EN_PROCESO:'RESUELTO',RESUELTO:'CERRADO'}[t.estado];
    const steps=element('div','ticket-stage-track');
    const order=['ABIERTO','EN_PROCESO','RESUELTO','CERRADO'];const current=order.indexOf(t.estado);
    order.forEach((s,i)=>{const stage=element('div','ticket-stage'+(i<=current?' done':'')+(i===current?' current':''));stage.append(element('span','ticket-stage-number',i+1),element('span','',s.replaceAll('_',' ')));steps.append(stage);});edit.append(steps);
    edit.append(element('p','muted-small',next?'Próximo estado: '+next.replaceAll('_',' '):'El ticket ya no tiene transiciones pendientes.'));
    const canChange=!!next&&['ADMIN_TI','TECNICO_TI'].includes(state.user.rol);
    if(canChange){
      const form=element('form','ticket-followup-form'),lab=element('label','','Comentario de seguimiento'),comment=element('textarea');
      comment.placeholder='Describe las acciones realizadas. Obligatorio al resolver o cerrar.';
      const save=element('button','btn btn-primary','Cambiar a '+next.replaceAll('_',' '));save.type='submit';
      form.append(lab,comment,save);
      form.addEventListener('submit',async ev=>{ev.preventDefault();setBusy(save,true,'Guardando…');try{await call('apiActualizarTicket',state.token,t.id,next,comment.value);toast('Ticket actualizado correctamente.');goAdmin('tickets');}catch(e){cleanError(e);}finally{setBusy(save,false,'Cambiar a '+next.replaceAll('_',' '));}});
      edit.append(form);
    }
    renderEvidencias(edit,t.id,t.estado!=='CERRADO'&&state.user.rol!=='AUDITOR').catch(cleanError);
    // La ficha permanece visible en el panel flotante.
  }
  filterText.addEventListener('input',showList);filterStatus.addEventListener('change',showList);showList();root.append(box);
}

    async function renderUsers() {
    if(state.user.rol!=='ADMIN_TI')throw new Error('Acceso reservado al administrador.');
    const [users,branches]=await Promise.all([call('apiListarUsuarios',state.token),call('apiSucursales',state.token)]);if(state.page!=='usuarios')return;
    const root=$('adminContent');clearNode(root);const split=element('div','panel-split');const formPanel=panel('Nuevo usuario');const form=element('form');const grid=element('div','form-grid');
    const nameField=field('Nombre y apellido','text','Nombre completo',true,'nombre');nameField.classList.add('full');
    const userField=field('Nombre de usuario','text','ej. sucursal.cajero',true,'usuario');userField.classList.add('full');
    const correoField=field('Correo empresarial individual','email','nombre@inversionesmarem.com',true,'correo');correoField.classList.add('full');correoField.querySelector('input').autocomplete='email';
    const passField=field('Contraseña temporal','password','Mínimo 12 caracteres',true,'clave');passField.classList.add('full');passField.querySelector('input').minLength=12;passField.querySelector('input').maxLength=72;
    const roleField=selectField('Rol','rol',[['COLABORADOR','Colaborador'],['SUPERVISOR','Supervisor'],['TECNICO_TI','Técnico TI'],['ADMIN_TI','Administrador TI'],['AUDITOR','Auditor']]);
    const branchField=selectField('Sucursal','sucursalId',branches.map(b=>[b.id,b.nombre]));
    grid.append(nameField,userField,correoField,passField,roleField,branchField);form.append(grid,element('p','muted-small','El usuario tendrá que cambiar su contraseña en su primer ingreso.'));
    const save=element('button','btn btn-primary btn-full','Crear usuario');save.type='submit';form.append(save);form.addEventListener('submit',async e=>{
      e.preventDefault();const fd=new FormData(form),info=Object.fromEntries(fd.entries());setBusy(save,true,'Creando…');
      try{const res=await call('apiAltaUsuario',state.token,info);toast('Usuario creado: '+res.usuario);goAdmin('usuarios');}
      catch(e){cleanError(e);}finally{setBusy(save,false,'Crear usuario');}
    });formPanel.append(form);
    const listPanel=panel('Cuentas registradas');const records=users.map(u=>{const button=action(u.activo?'Desactivar':'Activar',async()=>{
      if(!window.confirm((u.activo?'¿Desactivar':'¿Activar')+' la cuenta '+u.usuario+'?'))return;
      try{await call('apiCambiarEstadoUsuario',state.token,u.id,!u.activo);toast('Cuenta actualizada.');goAdmin('usuarios');}catch(e){cleanError(e);}
    },'btn-small');if(u.id===state.user.id)button.disabled=true;
      return [u.nombre,u.usuario,u.correo||'Sin configurar',ROLES[u.rol]||u.rol,u.sucursal,u.activo?pill('Activo'):pill('Inactivo'),button];});
    listPanel.append(createTable(['Nombre','Usuario','Correo empresarial','Rol','Sucursal','Estado','Acción'],records));
    const mailForm=element('form');mailForm.className='form-grid';const mailSelect=selectField('Asignar correo a','usuarioId',users.map(u=>[u.id,u.nombre+' ('+u.usuario+')']));const mailInput=field('Correo empresarial individual','email','nombre@inversionesmarem.com',true,'correo');const mailButton=element('button','btn btn-small','Guardar correo empresarial');mailButton.type='submit';mailButton.style.alignSelf='end';mailForm.append(mailSelect,mailInput,mailButton);
    mailSelect.querySelector('select').addEventListener('change',()=>{const u=users.find(x=>x.id===mailSelect.querySelector('select').value);mailInput.querySelector('input').value=u?u.correo||'':'';});mailSelect.querySelector('select').dispatchEvent(new Event('change'));
    mailForm.addEventListener('submit',async e=>{e.preventDefault();const fd=new FormData(mailForm);setBusy(mailButton,true,'Guardando…');try{await call('apiAsignarCorreoUsuario',state.token,fd.get('usuarioId'),fd.get('correo'));toast('Correo empresarial actualizado.');goAdmin('usuarios');}catch(e){cleanError(e);}finally{setBusy(mailButton,false,'Guardar correo empresarial');}});
    listPanel.append(element('h3','','Correos empresariales'),element('p','muted-small','Cada cuenta debe tener su propio correo. Asigna aquí los correos de usuarios existentes; no se modifican sus contraseñas.'),mailForm);
    const resetForm=element('form');resetForm.className='form-grid';const resetSelect=selectField('Restablecer contraseña de','usuarioId',users.map(u=>[u.id,u.nombre+' ('+u.usuario+')']));const resetPass=field('Nueva contraseña temporal','password','Mínimo 12 caracteres',true,'nuevaClave');resetPass.querySelector('input').minLength=12;resetPass.querySelector('input').maxLength=72;
    const resetButton=element('button','btn btn-small','Restablecer contraseña');resetButton.type='submit';resetButton.style.marginTop='15px';resetForm.append(resetSelect,resetPass,resetButton);
    resetForm.addEventListener('submit',async e=>{e.preventDefault();const fd=new FormData(resetForm);if(!window.confirm('Esto cerrará todas las sesiones del usuario. ¿Continuar?'))return;setBusy(resetButton,true,'Restableciendo…');try{await call('apiRestablecerClave',state.token,fd.get('usuarioId'),fd.get('nuevaClave'));resetForm.reset();toast('Contraseña restablecida. Solicitar cambio en siguiente inicio.');}catch(e){cleanError(e);}finally{setBusy(resetButton,false,'Restablecer contraseña');}});
    listPanel.append(element('h3','', 'Restablecer acceso'),resetForm);split.append(formPanel,listPanel);root.append(split);
  }
  function field(label,type,placeholder,required,name){const w=element('div');const l=element('label','',label),i=element('input');i.name=name;i.type=type;i.required=!!required;i.placeholder=placeholder;w.append(l,i);return w;}
  function selectField(label,name,options){const w=element('div'),l=element('label','',label),s=element('select');s.name=name;s.required=true;options.forEach(([v,t])=>{const o=element('option','',t);o.value=v;s.append(o);});w.append(l,s);return w;}
  async function renderBranches(){const branches=await call('apiSucursales',state.token);if(state.page!=='sucursales')return;const root=$('adminContent');clearNode(root);
    const p=panel('Sucursales registradas');p.append(createTable(['Código','Sucursal'],branches.map(b=>[b.id,b.nombre])));root.append(p);
    if(state.user.rol==='ADMIN_TI'){const add=panel('Registrar nueva sucursal'),form=element('form');form.className='form-grid';const name=field('Nombre de sucursal','text','Ej. Sucursal norte',true,'nombre');const submit=element('button','btn btn-primary','Guardar sucursal');submit.type='submit';submit.style.alignSelf='end';form.append(name,submit);form.addEventListener('submit',async e=>{e.preventDefault();setBusy(submit,true,'Guardando…');try{await call('apiAltaSucursal',state.token,name.querySelector('input').value);toast('Sucursal creada.');goAdmin('sucursales');}catch(e){cleanError(e);}finally{setBusy(submit,false,'Guardar sucursal');}});add.append(form);root.append(add);}
  }
  // MAREM TI 3.4.1 · Bitácora general: Tickets en vivo + actividades manuales.
  const BIT_CATEGORIAS = {
    INSTALACION:'Instalación',SOPORTE:'Soporte técnico',REDES:'Redes e internet',
    MANTENIMIENTO:'Mantenimiento',SEGURIDAD:'Seguridad TI',INVENTARIO:'Inventario',
    VISITA:'Visita técnica',GESTION:'Gestión y proveedores',OTRO:'Otros',
    EQUIPO:'Equipo',RED:'Red',IMPRESORA:'Impresora',POS:'POS',SOFTWARE:'Software',ACCESO:'Accesos'
  };
  const BIT_ESTADOS = {PENDIENTE:'Pendiente',EN_PROCESO:'En proceso',COMPLETADO:'Completada',
    CANCELADO:'Cancelada',ABIERTO:'Abierto',RESUELTO:'Resuelto',CERRADO:'Cerrado'};
  const BIT_MANUALES = ['PENDIENTE','EN_PROCESO','COMPLETADO','CANCELADO'];
  function bitCall(accion,...args) {
    return new Promise((resolve,reject)=>{
      mtHttpBridge("mtBitacoraPuente",accion,args).then(resolve,reject);
    });
  }
  function bitFecha(value,conHora){
    if(!value)return '—';
    const v=String(value),date=new Date(v.length===10?v+'T12:00:00':v);
    return isNaN(date.getTime())?v:(conHora?date.toLocaleString('es-SV'):date.toLocaleDateString('es-SV'));
  }
  function bitEstado(estado){
    const span=element('span','bit-state',BIT_ESTADOS[estado]||estado||'Sin estado');
    span.dataset.estado=String(estado||'');return span;
  }
  function bitCampo(label,name,config){
    const wrap=element('div','bit-field'),caption=element('label','',label);
    let control;
    if(config&&config.opciones){
      control=element('select');config.opciones.forEach(([v,t])=>{
        const opt=element('option','',t);opt.value=String(v);control.append(opt);
      });
    }else if(config&&config.multiline){control=element('textarea');control.rows=config.rows||3;}
    else {control=element('input');control.type=config&&config.tipo||'text';}
    control.name=name;control.required=!!(config&&config.requerido);
    if(config&&config.min)control.minLength=config.min;
    if(config&&config.max)control.maxLength=config.max;
    if(config&&config.placeholder)control.placeholder=config.placeholder;
    if(config&&config.minNumero!==undefined)control.min=String(config.minNumero);
    if(config&&config.maxNumero!==undefined)control.max=String(config.maxNumero);
    if(config&&config.valor!==undefined)control.value=String(config.valor);
    caption.append(control);wrap.append(caption);
    if(config&&config.ancho)wrap.classList.add('bit-span');
    return wrap;
  }
  function bitHoy(){
    const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),
      String(d.getDate()).padStart(2,'0')].join('-');
  }
  function bitCSV(rows){
    const columns=[['Fecha','fecha'],['Origen','origen'],['Código','codigo'],['Actividad','titulo'],
      ['Categoría','categoria'],['Sucursal','sucursal'],['Estado','estado'],['Responsable','responsable'],
      ['Tiempo (min)','tiempo_min'],['Descripción','descripcion']];
    const safe=v=>{let x=String(v??'');if(/^[=+@\-\t\r]/.test(x.trimStart()))x="'"+x;
      return '"'+x.replace(/"/g,'""')+'"';};
    const csv='\ufeff'+[columns.map(x=>safe(x[0])).join(','),
      ...rows.map(r=>columns.map(([_,key])=>safe(r[key])).join(','))].join('\r\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));
    const a=document.createElement('a');a.href=url;a.download='MAREM_TI_Bitacora_'+bitHoy()+'.csv';
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
  }
  const bitacoraCss=element('style');
  bitacoraCss.id='mt-bitacora-css';
  bitacoraCss.textContent=`
  .bit-page{display:flex;flex-direction:column;gap:20px;color:#dff2ff;padding-bottom:28px}
  .bit-hero{background:linear-gradient(118deg,#0b3355,#12557a 58%,#0b3b58);border:1px solid #347694;
    border-radius:18px;padding:25px;display:flex;justify-content:space-between;gap:18px;align-items:center;flex-wrap:wrap}
  .bit-hero .bit-kicker,.bit-kicker{font-size:11px;letter-spacing:1.2px;font-weight:800;color:#7bdaff}
  .bit-hero h2{font-size:clamp(22px,2.6vw,30px);margin:6px 0;color:#fff;line-height:1.22}
  .bit-hero p{margin:0;line-height:1.5;color:#b7d5e7;max-width:620px;font-size:13px}
  .bit-hero-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
  .bit-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
  .bit-metric{border:1px solid #285370;background:#0b2b46;border-radius:14px;padding:18px;min-width:0}
  .bit-metric small{display:block;color:#a0c2d8;font-size:11px;font-weight:600}
  .bit-metric strong{display:block;margin:6px 0 0;font-size:27px;line-height:1.1;color:#fff}
  .bit-list{background:#0a2741;border:1px solid #29526d;border-radius:15px;padding:18px}
  .bit-list-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:16px}
  .bit-list-head h3{margin:0;font-size:18px;color:#f5fcff}
  .bit-period{display:flex;align-items:center;gap:8px;flex-wrap:wrap;color:#b5d3e7;font-size:12px}
  .bit-period input{background:#0d3a5b;border:1px solid #317ba2;border-radius:9px;color:#fff;padding:9px 11px;max-width:180px}
  .bit-filterbar{display:grid;grid-template-columns:minmax(180px,2fr) repeat(3,minmax(120px,1fr));gap:10px;margin-bottom:14px}
  .bit-filterbar input,.bit-filterbar select{min-width:0;width:100%;background:#0c3453;color:#e3f7ff;
    border:1px solid #315b79;border-radius:10px;padding:11px;font-size:12px}
  .bit-list-counter{font-size:12px;color:#9dbdd2;margin:8px 0 13px}
  .bit-entries{display:flex;flex-direction:column;gap:9px}
  .bit-item{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:14px;
    background:#0c3250;border:1px solid #285574;border-radius:12px;transition:background .15s}
  .bit-item:hover{background:#104164}
  .bit-item-main{flex:1;min-width:0}
  .bit-item-title{display:block;font-weight:750;font-size:14px;color:#f4fcff;overflow-wrap:anywhere}
  .bit-item-meta{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0;color:#a8c9dc;font-size:11px}
  .bit-item-foot{display:flex;gap:8px;align-items:center;flex-wrap:wrap;color:#9cb9cb;font-size:11px}
  .bit-origin{border-radius:6px;padding:4px 7px;font-weight:750;font-size:10px;letter-spacing:.3px;background:#144d70;color:#91e3fc}
  .bit-origin.manual{background:#253e66;color:#c8c5ff}
  .bit-item-side{display:flex;align-items:center;gap:9px;flex-shrink:0;flex-wrap:wrap}
  .bit-state{display:inline-flex;align-items:center;font-weight:700;font-size:11px;border-radius:99px;padding:6px 9px;
    background:#294459;color:#c9e6f6;white-space:nowrap}
  .bit-state[data-estado="COMPLETADO"],.bit-state[data-estado="RESUELTO"],.bit-state[data-estado="CERRADO"]{background:#134c41;color:#8cf5ce}
  .bit-state[data-estado="EN_PROCESO"]{background:#55411f;color:#ffdc92}
  .bit-state[data-estado="ABIERTO"],.bit-state[data-estado="PENDIENTE"]{background:#1e496d;color:#9ed8ff}
  .bit-state[data-estado="CANCELADO"]{background:#5d303a;color:#ffc6cc}
  .bit-empty{padding:30px 15px;text-align:center;color:#b3cfe0;border:1px dashed #43657c;border-radius:11px}
  .bit-detail{display:flex;flex-direction:column;gap:17px;color:#e6f7ff;min-width:0}
  .bit-detail h3,.bit-detail h4{color:#fff;margin:0 0 9px}
  .bit-facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
  .bit-fact{padding:11px;background:#0c304d;border:1px solid #315a75;border-radius:10px;min-width:0}
  .bit-fact small{display:block;font-size:11px;color:#9ac2d8;margin-bottom:6px}
  .bit-fact strong{display:block;font-size:12px;font-weight:650;overflow-wrap:anywhere;color:#f0faff}
  .bit-detail-text{white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px;line-height:1.6;color:#c8e0f0}
  .bit-timeline{border-left:2px solid #296d94;margin-left:6px;display:flex;flex-direction:column;gap:12px}
  .bit-event{position:relative;margin-left:15px;padding:10px 12px;background:#0e3452;border:1px solid #315a7a;border-radius:10px}
  .bit-event:before{content:"";position:absolute;left:-22px;top:17px;background:#70d6fd;border:2px solid #0b2540;width:9px;height:9px;border-radius:50%}
  .bit-event-head{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;color:#aad3eb;font-size:11px;margin-bottom:6px}
  .bit-event p{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;color:#e2f3ff;margin:4px 0}
  .bit-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
  .bit-field{min-width:0}.bit-field label{display:flex;flex-direction:column;gap:7px;color:#c8e2f3;font-size:12px;font-weight:650}
  .bit-field input,.bit-field select,.bit-field textarea{width:100%;min-width:0;background:#0b304d!important;
    border:1px solid #366480!important;border-radius:9px!important;color:#f0fbff!important;
    font:inherit;font-size:13px!important;padding:11px!important;box-sizing:border-box}
  .bit-field textarea{resize:vertical;min-height:75px}.bit-span{grid-column:1/-1}
  .bit-actions{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
  .bit-help{margin:0;font-size:12px;color:#a7c6d9;line-height:1.5}
  .bit-files{display:flex;flex-direction:column;gap:8px}
  .bit-file{display:flex;justify-content:space-between;gap:9px;align-items:center;flex-wrap:wrap;
    padding:10px;border:1px solid #295878;border-radius:9px;background:#103650}
  .bit-file span{overflow-wrap:anywhere;font-size:12px;color:#d6f2ff}
  @media(max-width:1100px){.bit-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}
    .bit-filterbar{grid-template-columns:repeat(2,minmax(0,1fr))}}
  @media(max-width:650px){.bit-hero{padding:17px}.bit-metric{padding:13px}
    .bit-list{padding:12px}.bit-filterbar{grid-template-columns:1fr}.bit-item{align-items:flex-start;flex-direction:column}
    .bit-item-side{width:100%;justify-content:space-between}.bit-facts,.bit-form{grid-template-columns:1fr}
    .bit-span{grid-column:auto}.bit-detail{gap:13px}}
  `;
  document.head.append(bitacoraCss);

  async function renderBitacora(){
    if(!state.user||!['ADMIN_TI','TECNICO_TI','AUDITOR'].includes(state.user.rol))
      throw new Error('Acceso a la Bitácora reservado al Departamento de TI.');
    if(state.bitacoraMes===undefined)state.bitacoraMes=bitHoy().slice(0,7);
    const data=await bitCall('listar',state.token,state.bitacoraMes);
    if(state.page!=='bitacora')return;
    const records=Array.isArray(data.registros)?data.registros:[];
    const root=$('adminContent');clearNode(root);
    const page=element('div','bit-page');root.append(page);
    const head=element('section','bit-hero'),copy=element('div');
    copy.append(element('span','bit-kicker','CONTROL DE ACTIVIDADES · MAREM TI 3.4.1'),
      element('h2','','Bitácora General TI'),
      element('p','','Tickets del sistema y trabajos manuales en un único historial. Los tickets se consultan sin duplicarlos.'));
    const commands=element('div','bit-hero-actions');
    if(state.user.rol!=='AUDITOR'){
      const create=action('+ Registrar actividad',()=>bitNuevo(data.sucursales),'btn-primary');
      commands.append(create);
    }
    commands.append(action('Actualizar registros',()=>goAdmin('bitacora'),'btn-small'));
    head.append(copy,commands);page.append(head);
    const metrics=element('div','bit-metrics');
    [['Actividades totales',data.total],['Desde Tickets TI',data.tickets],
      ['Registros manuales',data.manuales],['Pendientes',data.pendientes]].forEach(([name,n])=>{
      const box=element('div','bit-metric');box.append(element('small','',name),element('strong','',n));metrics.append(box);
    });page.append(metrics);
    const list=element('section','bit-list'),listHead=element('div','bit-list-head');
    listHead.append(element('h3','','Registro de actividades'));
    const period=element('div','bit-period');period.append(element('span','','Período:'));
    const month=element('input');month.type='month';month.setAttribute('aria-label','Filtrar por mes');
    month.value=state.bitacoraMes||'';period.append(month);
    const all=action(state.bitacoraMes?'Ver histórico':'Mes actual',()=>{
      state.bitacoraMes=state.bitacoraMes?'':bitHoy().slice(0,7);goAdmin('bitacora');
    },'btn-small');period.append(all);
    month.addEventListener('change',()=>{state.bitacoraMes=month.value||'';goAdmin('bitacora');});
    listHead.append(period);list.append(listHead);
    if(data.limitado)list.append(element('p','bit-help','Resultado parcial: se muestran los últimos '+records.length+
      ' registros. Filtra por mes para ver un período completo.'));
    const filters=element('div','bit-filterbar');
    const search=element('input');search.type='search';search.placeholder='Buscar actividad, código, sucursal o responsable';
    search.setAttribute('aria-label','Buscar en bitácora');
    const origen=element('select'),estado=element('select'),sucursal=element('select');
    function opts(control,values){values.forEach(([value,label])=>{
      const op=element('option','',label);op.value=value;control.append(op);
    });}
    opts(origen,[['','Todos los orígenes'],['TICKET','Desde tickets'],['MANUAL','Manuales']]);
    opts(estado,[['','Todos los estados'],['PENDIENTE','Pendiente'],['ABIERTO','Abierto'],
      ['EN_PROCESO','En proceso'],['COMPLETADO','Completado'],['RESUELTO','Resuelto'],
      ['CERRADO','Cerrado'],['CANCELADO','Cancelado']]);
    opts(sucursal,[['','Todas las sucursales'],...(data.sucursales||[]).map(x=>[x.id,x.nombre])]);
    [search,origen,estado,sucursal].forEach(x=>filters.append(x));list.append(filters);
    const counter=element('div','bit-list-counter'),items=element('div','bit-entries');
    list.append(counter,items);page.append(list);
    const exportRow=element('div','bit-actions');
    const exportBtn=action('Exportar registros visibles (CSV)',()=>bitCSV(visible),'btn-small');
    exportRow.append(exportBtn);page.append(exportRow);
    let visible=records;
    function repaint(){
      const q=search.value.trim().toLocaleLowerCase();
      visible=records.filter(r=>(!origen.value||r.origen===origen.value)&&
        (!estado.value||r.estado===estado.value)&&(!sucursal.value||r.sucursal_id===sucursal.value)&&
        (!q||[r.codigo,r.titulo,r.descripcion,r.sucursal,r.responsable,r.categoria,r.solicitante]
          .join(' ').toLocaleLowerCase().includes(q)));
      counter.textContent=visible.length+' registros visibles de '+data.total+' en el período seleccionado';
      clearNode(items);
      if(!visible.length){items.append(element('div','bit-empty','No hay actividades que coincidan con esos filtros.'));return;}
      visible.forEach(r=>{
        const card=element('article','bit-item'),main=element('div','bit-item-main');
        const label=element('strong','bit-item-title',r.titulo);
        const meta=element('div','bit-item-meta'),source=element('span','bit-origin'+(r.origen==='MANUAL'?' manual':''),
          r.origen==='MANUAL'?'ACTIVIDAD MANUAL':'TICKET TI');
        meta.append(source,element('span','',r.codigo),element('span','',bitFecha(r.fecha)));
        const foot=element('div','bit-item-foot');
        foot.append(element('span','',r.sucursal),element('span','','· '+(BIT_CATEGORIAS[r.categoria]||r.categoria)));
        if(r.origen==='MANUAL')foot.append(element('span','','· '+r.tiempo_min+' min'));
        main.append(label,meta,foot);
        const side=element('div','bit-item-side');
        side.append(bitEstado(r.estado),action('Ver detalle',()=>r.origen==='MANUAL'?bitManualDetalle(r.id):bitTicketDetalle(r),'btn-small'));
        card.append(main,side);items.append(card);
      });
    }
    [search,origen,estado,sucursal].forEach(el=>el.addEventListener(el===search?'input':'change',repaint));
    repaint();
  }

  function bitNuevo(branches){
    const modal=showDetailModal('Registrar actividad manual','Para instalaciones, visitas y trabajos sin ticket.');
    const card=element('section','bit-detail');modal.content.append(card);
    card.append(element('p','bit-help','La actividad aparecerá junto a los tickets, sin crear una solicitud adicional.'));
    const form=element('form','bit-form');
    form.append(
      bitCampo('Actividad *','titulo',{requerido:true,min:6,max:140,ancho:true,placeholder:'Ej. Instalación de cámara en caja'}),
      bitCampo('Sucursal *','sucursal_id',{requerido:true,opciones:branches.map(s=>[s.id,s.nombre])}),
      bitCampo('Categoría *','categoria',{requerido:true,opciones:Object.entries(BIT_CATEGORIAS)
        .filter(([code])=>['INSTALACION','SOPORTE','REDES','MANTENIMIENTO','SEGURIDAD','INVENTARIO','VISITA','GESTION','OTRO'].includes(code))}),
      bitCampo('Fecha de la actividad *','fecha_actividad',{tipo:'date',valor:bitHoy(),requerido:true}),
      bitCampo('Estado *','estado',{requerido:true,opciones:BIT_MANUALES.map(x=>[x,BIT_ESTADOS[x]])}),
      bitCampo('Descripción del trabajo *','descripcion',{requerido:true,min:10,max:1500,multiline:true,ancho:true,rows:4,
        placeholder:'Indica dónde, qué se solicitó y cuál fue el propósito del trabajo.'}),
      bitCampo('Trabajo realizado','trabajo_realizado',{max:1800,multiline:true,ancho:true,rows:3,
        placeholder:'Ej. Instalación física, conexión de red, pruebas y configuración.'}),
      bitCampo('Tiempo invertido (minutos)','tiempo_min',{tipo:'number',minNumero:0,maxNumero:1440,valor:0}),
      bitCampo('Referencia / ticket de proveedor','referencia',{max:100,placeholder:'Opcional: II00007934'})
    );
    const evidence=element('div','bit-span'),picker=makeEvidPicker(6,'bitácora');
    evidence.append(element('h4','','Evidencias privadas (opcional)'),
      element('p','bit-help','Fotografías o PDF. Hasta 6 archivos y 3 MB por archivo procesado.'),picker.wrap);
    form.append(evidence);
    const progress=element('p','bit-help bit-span');progress.setAttribute('role','status');
    const actions=element('div','bit-actions bit-span');
    const save=element('button','btn btn-primary','Guardar actividad');save.type='submit';
    actions.append(save,action('Cancelar',closeDetailModal,'btn-small'));form.append(progress,actions);
    form.addEventListener('submit',async ev=>{
      ev.preventDefault();const data=Object.fromEntries(new FormData(form).entries());
      setBusy(save,true,'Guardando…');
      try{
        const done=await bitCall('crear',state.token,data);
        let failures=[];
        for(const [i,file] of picker.files.entries()){
          progress.textContent='Adjuntando evidencia '+(i+1)+' de '+picker.files.length;
          try{await bitCall('subir',state.token,done.id,await evidPayload(file));}
          catch(err){failures.push(file.name+': '+err.message);}
        }
        closeDetailModal();await goAdmin('bitacora');
        if(failures.length)toast('Actividad guardada; revisa las evidencias: '+failures.join(' | '),true);
        else toast('Actividad '+done.codigo+' guardada correctamente.');
      }catch(err){cleanError(err);setBusy(save,false,'Guardar actividad');}
    });
    card.append(form);
  }

  async function bitManualDetalle(id){
    const modal=showDetailModal('Actividad de Bitácora','Historial, seguimiento y evidencias.');
    const host=element('div','bit-detail');modal.content.append(host);
    host.append(element('p','bit-help','Cargando información…'));
    try{
      const data=await bitCall('detalle',state.token,id);
      if(!host.isConnected||state.page!=='bitacora')return;
      clearNode(host);
      const r=data.actividad;
      host.append(element('span','bit-kicker',r.codigo+' · ACTIVIDAD MANUAL'),element('h3','',r.titulo));
      const facts=element('div','bit-facts');
      [['Sucursal',r.sucursal],['Fecha',bitFecha(r.fecha)],['Categoría',BIT_CATEGORIAS[r.categoria]||r.categoria],
        ['Estado',BIT_ESTADOS[r.estado]||r.estado],['Registrado por',r.responsable],
        ['Tiempo acumulado',r.tiempo_min+' minutos'],['Referencia',r.referencia||'—']]
        .forEach(([key,value])=>{const f=element('div','bit-fact');f.append(element('small','',key),element('strong','',value));facts.append(f);});
      host.append(facts,element('h4','','Descripción'),element('p','bit-detail-text',r.descripcion));
      if(r.trabajo_realizado)host.append(element('h4','','Trabajo realizado'),element('p','bit-detail-text',r.trabajo_realizado));
      const history=element('div');history.append(element('h4','','Historial de intervenciones'));
      const timeline=element('div','bit-timeline');
      data.historial.forEach(entry=>{
        const ev=element('div','bit-event'),head=element('div','bit-event-head');
        head.append(element('strong','',entry.autor),element('span','',bitFecha(entry.fecha,true)));
        ev.append(head,element('p','',entry.detalle));
        if(entry.minutos)ev.append(element('small','',entry.minutos+' minutos registrados'));
        if(entry.estado_nuevo&&entry.estado_anterior!==entry.estado_nuevo)
          ev.append(element('small','',' · Estado: '+(BIT_ESTADOS[entry.estado_nuevo]||entry.estado_nuevo)));
        timeline.append(ev);
      });
      history.append(timeline);host.append(history);
      const files=element('div','bit-files');host.append(element('h4','','Fotografías y documentos'),files);
      if(!data.archivos.length)files.append(element('p','bit-help','Sin evidencias adjuntas.'));
      data.archivos.forEach(f=>{
        const file=element('div','bit-file'),label=element('span','',f.nombre+' · '+Math.ceil(f.tamano/1024)+' KB');
        const button=action(f.mime.startsWith('image/')?'Ver imagen':'Descargar PDF',async()=>{
          setBusy(button,true,'Abriendo…');
          try{
            const payload=await bitCall('descargar',state.token,f.id),url=URL.createObjectURL(evidBlob(payload));
            if(payload.mime.startsWith('image/'))evidMostrarImagen(url);
            else{const a=document.createElement('a');a.href=url;a.download=payload.nombre||'bitacora.pdf';
              document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
          }catch(err){cleanError(err);}finally{setBusy(button,false,f.mime.startsWith('image/')?'Ver imagen':'Descargar PDF');}
        },'btn-small');file.append(label,button);files.append(file);
      });
      if(state.user.rol!=='AUDITOR'){
        const follow=element('section','bit-detail');follow.append(element('h4','','Agregar seguimiento'));
        const form=element('form','bit-form');
        form.append(bitCampo('Acción / seguimiento *','detalle',{multiline:true,requerido:true,min:8,max:1500,ancho:true,rows:3,
          placeholder:'Describe las tareas realizadas o el estado actual del trabajo.'}),
          bitCampo('Tiempo adicional (minutos)','tiempo_min',{tipo:'number',minNumero:0,maxNumero:1440,valor:0}),
          bitCampo('Estado','estado',{opciones:BIT_MANUALES.map(x=>[x,BIT_ESTADOS[x]]),valor:r.estado}));
        const submit=element('button','btn btn-primary bit-span','Guardar seguimiento');submit.type='submit';form.append(submit);
        form.addEventListener('submit',async ev=>{
          ev.preventDefault();setBusy(submit,true,'Guardando…');
          try{
            await bitCall('seguimiento',state.token,id,{...Object.fromEntries(new FormData(form).entries()),version:data.version});
            closeDetailModal();await goAdmin('bitacora');toast('Seguimiento guardado en la bitácora.');
          }catch(err){cleanError(err);setBusy(submit,false,'Guardar seguimiento');}
        });follow.append(form);host.append(follow);
        if(data.archivos.length<6){
          const picker=makeEvidPicker(6-data.archivos.length,'bitácora');
          const upload=action('Adjuntar evidencias',async()=>{
            if(!picker.files.length)return toast('Selecciona al menos un archivo.',true);
            setBusy(upload,true,'Adjuntando…');
            let errors=[];
            for(const file of picker.files){
              try{await bitCall('subir',state.token,id,await evidPayload(file));}
              catch(err){errors.push(file.name+': '+err.message);}
            }
            if(errors.length){toast('Algunos archivos no se guardaron: '+errors.join(' | '),true);
              setBusy(upload,false,'Adjuntar evidencias');}
            else{closeDetailModal();await goAdmin('bitacora');toast('Evidencias guardadas.');}
          },'btn-small');
          host.append(element('h4','','Agregar fotografías o PDF'),picker.wrap,upload);
        }
      }
    }catch(err){if(host.isConnected){clearNode(host);host.append(element('p','bit-help','No se pudo cargar la actividad.'));cleanError(err);}}
  }

  async function bitTicketDetalle(r){
    const modal=showDetailModal('Ticket en Bitácora','Datos sincronizados directamente con Tickets TI.');
    const host=element('div','bit-detail');modal.content.append(host);
    host.append(element('span','bit-kicker',r.codigo+' · TICKET TI'),element('h3','',r.titulo));
    const facts=element('div','bit-facts');
    [['Sucursal',r.sucursal],['Estado',BIT_ESTADOS[r.estado]||r.estado],
      ['Fecha de creación',bitFecha(r.creado_en,true)],['Solicitante',r.solicitante],
      ['Técnico asignado',r.responsable],['Prioridad',r.prioridad||'—']]
      .forEach(([k,v])=>{const card=element('div','bit-fact');card.append(element('small','',k),element('strong','',v));facts.append(card);});
    host.append(facts,element('h4','','Descripción del reporte'),element('p','bit-detail-text',r.descripcion));
    host.append(element('h4','','Seguimiento registrado en Tickets TI'));
    const timeline=element('div','bit-timeline');timeline.append(element('p','bit-help','Consultando comentarios…'));host.append(timeline);
    host.append(element('p','bit-help','Los cambios de estado y los comentarios se administran en Tickets TI, no en la Bitácora.'));
    host.append(action('Ir a Tickets TI',()=>goAdmin('tickets'),'btn-primary'));
    try{
      const comments=await call('apiComentariosTicket',state.token,r.id);
      if(!timeline.isConnected||state.page!=='bitacora')return;
      clearNode(timeline);
      if(!comments.length)timeline.append(element('p','bit-help','Aún no hay comentarios de seguimiento.'));
      comments.forEach(c=>{
        const ev=element('div','bit-event'),head=element('div','bit-event-head');
        head.append(element('strong','',c.autor||'TI'),element('span','',bitFecha(c.fecha,true)));
        ev.append(head,element('p','',c.mensaje));timeline.append(ev);
      });
    }catch(err){if(timeline.isConnected){clearNode(timeline);
      timeline.append(element('p','bit-help','No fue posible consultar los comentarios del ticket.'));}}
  }

  function renderConfig(){const root=$('adminContent');clearNode(root);const box=panel('Mi cuenta');box.append(element('p','muted','Usuario: '+state.user.usuario+' · Rol: '+(ROLES[state.user.rol]||state.user.rol)));box.append(action('Cambiar mi contraseña',()=>openPassword(false)));box.append(element('p','muted-small','Versión 1.3 piloto · Operaciones administrativas sensibles bloqueadas en el servidor.'));root.append(box);}
  // MAREM TI 3.5.0 · Centro de Reportes con PDF y Excel reales.
  // Un único servidor de consulta. No modifica datos de módulos operativos.
  const REP_TIPOS = {
    GERENCIAL:'Informe gerencial consolidado', TICKETS:'Tickets TI',
    BITACORA:'Bitácora General', MANTENIMIENTOS:'Mantenimientos',
    INVENTARIO:'Inventario actual', REDES:'Redes y enlaces'
  };
  const REP_INFO = {
    GERENCIAL:['chart','Todos los módulos en un informe para gerencia.'],
    TICKETS:['ticket','Solicitudes creadas por período, estado y sucursal.'],
    BITACORA:['activity','Tickets y actividades manuales, sin duplicados.'],
    MANTENIMIENTOS:['tool','Órdenes registradas y estado de ejecución.'],
    INVENTARIO:['computer','Equipos existentes por sucursal y estado actual.'],
    REDES:['network','Enlaces principales y de respaldo documentados.']
  };
  function repCall(accion, opciones) {
    return new Promise((resolve,reject)=>{
      mtHttpBridge("mtReportesPuente",accion,[state.token,opciones]).then(resolve,reject);
    });
  }
  function repDateLocal(d){
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  }
  function repPreset(type) {
    const now=new Date(),first=new Date(now.getFullYear(),now.getMonth(),1);
    if(type==='anterior'){
      const start=new Date(now.getFullYear(),now.getMonth()-1,1);
      const end=new Date(now.getFullYear(),now.getMonth(),0);
      return {desde:repDateLocal(start),hasta:repDateLocal(end)};
    }
    if(type==='semana'){
      const start=new Date(now.getFullYear(),now.getMonth(),now.getDate()-6);
      return {desde:repDateLocal(start),hasta:repDateLocal(now)};
    }
    return {desde:repDateLocal(first),hasta:repDateLocal(now)};
  }
  function repStyles(){
    if(document.getElementById('mt-reportes-css'))return;
    const el=element('style');el.id='mt-reportes-css';
    el.textContent=`
      .rep-main{display:flex;flex-direction:column;gap:20px;color:#e8f6fe;min-width:0}
      .rep-banner{display:flex;justify-content:space-between;align-items:center;gap:20px;padding:24px 26px;border:1px solid #267298;border-radius:17px;background:linear-gradient(115deg,#0c3455,#0e5572 100%)}
      .rep-kicker{font-size:10px;font-weight:800;letter-spacing:1.3px;color:#59d8fb}
      .rep-banner h2{font-size:25px;line-height:1.25;margin:8px 0}
      .rep-banner p{font-size:12px;color:#c3e6f6;line-height:1.7;max-width:660px;margin:0}
      .rep-banner-icon{display:flex;align-items:center;justify-content:center;width:64px;height:64px;border-radius:16px;border:1px solid #409bc0;background:#115b7d;flex:none}
      .rep-banner-icon .ic{width:31px;height:31px;stroke:#a6eaff}
      .rep-card{background:linear-gradient(130deg,#0a2943,#0d3554);border:1px solid #265779;border-radius:16px;padding:21px;min-width:0}
      .rep-card h3{margin:0 0 6px;font-size:16px}
      .rep-caption{color:#a4c7dc;font-size:12px;line-height:1.6}
      .rep-form{display:grid;grid-template-columns:1.5fr 1fr 1fr 1.5fr;gap:12px;margin-top:17px;align-items:end}
      .rep-field{display:flex;flex-direction:column;gap:7px;min-width:0}
      .rep-field label{font-size:11px;font-weight:700;color:#a9d7ec}
      .rep-field select,.rep-field input{width:100%;padding:12px 11px;background:#0d304e;border:1px solid #347398;border-radius:9px;color:#fff;font:inherit;min-height:44px;color-scheme:dark}
      .rep-field input:focus,.rep-field select:focus{border-color:#42bde7;outline:2px solid #1c7192;outline-offset:1px}
      .rep-controls{display:flex;gap:10px;flex-wrap:wrap;margin-top:15px;align-items:center}
      .rep-btn{border:1px solid #3986ad;background:#134766;color:#e9f8ff;border-radius:9px;padding:11px 17px;font-size:12px;font-weight:800;cursor:pointer;min-height:41px}
      .rep-btn:hover:not(:disabled){background:#176288;border-color:#63d4ff}
      .rep-btn.primary{background:#0aa5d5;border-color:#52cced;color:white}
      .rep-btn:disabled{opacity:.5;cursor:wait}
      .rep-help{font-size:11px;color:#9fc3d9;line-height:1.65;margin:8px 0 0}
      .rep-status{font-size:11px;color:#a5d6e7;min-height:18px}
      .rep-status.is-error{color:#ffc8bf}
      .rep-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:13px}
      .rep-kpi{background:#103855;border:1px solid #306383;border-radius:14px;padding:17px;min-width:0}
      .rep-kpi b{display:block;color:white;font-size:28px;line-height:1.2;margin:4px 0}
      .rep-kpi small{color:#a8cee3;font-size:11px;line-height:1.45}
      .rep-kpi span{font-size:10px;letter-spacing:.6px;text-transform:uppercase;color:#65d8f8;font-weight:800}
      .rep-chart-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
      .rep-chart{display:flex;flex-direction:column;gap:13px;margin-top:16px}
      .rep-chart-line{display:grid;grid-template-columns:minmax(80px,1fr) minmax(60px,2fr) 40px;gap:10px;align-items:center;font-size:12px}
      .rep-chart-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#c6e2ef}
      .rep-bar{height:10px;border-radius:9px;background:#08243c;overflow:hidden}
      .rep-bar i{display:block;background:linear-gradient(90deg,#088fbc,#47cdec);height:100%;border-radius:9px}
      .rep-chart-number{text-align:right;color:#fff;font-weight:800;font-variant-numeric:tabular-nums}
      .rep-empty{font-size:12px;color:#a7c4d7;line-height:1.6;margin:12px 0}
      .rep-preview-wrap{overflow:auto;margin-top:15px;border:1px solid #285b7a;border-radius:10px}
      .rep-table{width:100%;border-collapse:collapse;font-size:11px;min-width:550px}
      .rep-table th{background:#10425f;text-align:left;color:#87dbf5;padding:11px;white-space:nowrap;font-size:10px}
      .rep-table td{padding:10px 11px;color:#d3eaf6;vertical-align:top;border-top:1px solid #24506b;max-width:290px;overflow-wrap:anywhere}
      .rep-table tr:nth-child(even) td{background:#0e3450}
      .rep-downloads{display:flex;justify-content:space-between;gap:16px;align-items:center;flex-wrap:wrap}
      .rep-downloads p{margin:5px 0 0}
      .rep-download-buttons{display:flex;gap:9px;flex-wrap:wrap}
      .rep-chips{display:flex;gap:8px;flex-wrap:wrap;margin-top:13px}
      .rep-type-head{font-size:15px;font-weight:800;margin:0 0 13px;color:#edfaff}
      .rep-type-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
      .rep-type-option{display:flex;align-items:flex-start;gap:10px;text-align:left;min-width:0;cursor:pointer;background:#0c304d;color:#e5f5ff;border:1px solid #306483;border-radius:12px;padding:14px;min-height:87px;font:inherit}
      .rep-type-option:hover{border-color:#62c7eb;background:#12415f}
      .rep-type-option.is-active{border:2px solid #19b8e7;background:#0d4b6e;padding:13px}
      .rep-type-option .ic{width:20px;height:20px;color:#68d5f4;flex:none;margin-top:1px}
      .rep-type-option strong{display:block;font-size:12px;line-height:1.45}
      .rep-type-option small{display:block;font-size:10px;line-height:1.5;color:#a9d1e7;margin-top:4px}
      .rep-type-option:focus-visible{outline:3px solid #8ce6ff;outline-offset:2px}
      .rep-field[hidden],.rep-controls[hidden]{display:none!important}
      .rep-form.rep-snapshot{grid-template-columns:1fr 1fr}
      .rep-subject{font-size:15px;font-weight:800;color:#effaff;margin:0 0 5px}
      .rep-scope-note{margin-top:11px;padding:9px 12px;border:1px solid #2c6b8c;border-radius:9px;font-size:11px;color:#bfe8f9;background:#103d5b}
      .rep-scope-note[hidden]{display:none!important}
      .rep-chip{padding:7px 10px;border-radius:20px;border:1px solid #2d6483;color:#b9d9ea;font-size:11px}
      @media(max-width:1050px){.rep-form{grid-template-columns:repeat(2,minmax(0,1fr))}.rep-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.rep-type-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
      @media(max-width:720px){.rep-banner{padding:18px}.rep-banner h2{font-size:20px}.rep-banner-icon{display:none}.rep-card{padding:15px}.rep-form,.rep-form.rep-snapshot{grid-template-columns:1fr}.rep-type-grid{grid-template-columns:1fr}.rep-type-option{min-height:70px}.rep-chart-grid{grid-template-columns:1fr}.rep-kpis{gap:9px}.rep-kpi{padding:12px}.rep-kpi b{font-size:23px}}
    `;
    document.head.append(el);
  }
  function repSelect(label,items,value){
    const div=element('div','rep-field'),lab=element('label','',label),s=element('select');
    items.forEach(([v,t])=>{const o=element('option','',t);o.value=v;s.append(o);});s.value=value||'';
    div.append(lab,s);return {div,input:s};
  }
  function repDateInput(label,value){
    const div=element('div','rep-field'),lab=element('label','',label),i=element('input');
    i.type='date';i.required=true;i.value=value;div.append(lab,i);return {div,input:i};
  }
  function repKpi(title,value,note){
    const box=element('article','rep-kpi');box.append(element('span','',title),element('b','',String(value)),element('small','',note));return box;
  }
  function repChart(title,description,items){
    const card=element('article','rep-card');card.append(element('h3','',title),element('p','rep-caption',description));
    const graph=element('div','rep-chart');const list=Array.isArray(items)?items:[];
    if(!list.length)graph.append(element('p','rep-empty','No hay registros para estos filtros.'));
    const max=Math.max(1,...list.map(v=>Number(v.total)||0));
    list.slice(0,9).forEach(item=>{
      const row=element('div','rep-chart-line');const bar=element('div','rep-bar');
      const fill=element('i');fill.style.width=(Math.max(0,Number(item.total)||0)/max*100)+'%';bar.append(fill);
      row.append(element('span','rep-chart-name',item.nombre),bar,element('strong','rep-chart-number',item.total));graph.append(row);
    });
    card.append(graph);return card;
  }
  function repPreviewTable(data){
    const mapping=[
      ['tickets','Tickets del período',['codigo','fecha','asunto','sucursal','estado']],
      ['bitacora','Actividades manuales del período',['codigo','fecha','titulo','sucursal','estado']],
      ['mantenimientos','Mantenimientos registrados',['codigo','fecha','titulo','sucursal','estado']],
      ['inventario','Inventario actual',['codigo','nombre','tipo','sucursal','estado']],
      ['enlaces','Enlaces documentados',['circuito','sucursal','tipo','proveedor','estado']]
    ];
    const container=element('div');
    mapping.forEach(([key,title,cols])=>{
      if(!Object.prototype.hasOwnProperty.call(data.preview||{},key))return;
      const items=data.preview[key]||[],card=element('section','rep-card');
      card.append(element('h3','',title),element('p','rep-caption','Vista previa de hasta ocho registros. Exporta Excel para consultar el detalle.'));
      if(!items.length)card.append(element('p','rep-empty','Sin registros para este conjunto.'));
      else{
        const holder=element('div','rep-preview-wrap'),table=element('table','rep-table');
        const tr=element('tr');cols.forEach(c=>tr.append(element('th','',({codigo:'Código',fecha:'Fecha',asunto:'Asunto',titulo:'Actividad',sucursal:'Sucursal',estado:'Estado',nombre:'Equipo',tipo:'Tipo',circuito:'Circuito',proveedor:'Proveedor'})[c]||c)));
        const head=element('thead');head.append(tr);table.append(head);
        const body=element('tbody');items.forEach(item=>{const row=element('tr');cols.forEach(c=>row.append(element('td','',item[c]===undefined?'—':item[c])));body.append(row);});
        table.append(body);holder.append(table);card.append(holder);
      }
      container.append(card);
    });
    return container;
  }
  function repDownload(file){
    if(!file||!file.base64||!file.mime||!file.nombre)throw new Error('Archivo de reporte inválido.');
    const binary=atob(file.base64),parts=[];
    for(let start=0;start<binary.length;start+=32768){
      const chunk=binary.slice(start,start+32768),arr=new Uint8Array(chunk.length);
      for(let j=0;j<chunk.length;j++)arr[j]=chunk.charCodeAt(j);
      parts.push(arr);
    }
    const blob=new Blob(parts,{type:file.mime}),url=URL.createObjectURL(blob);
    const a=document.createElement('a');a.href=url;a.download=file.nombre;document.body.append(a);a.click();a.remove();
    window.setTimeout(()=>URL.revokeObjectURL(url),45000);
  }
  async function renderReportes(){
    if(!state.user||!['ADMIN_TI','TECNICO_TI','AUDITOR'].includes(state.user.rol))
      throw new Error('Reportes está reservado al personal autorizado de TI.');
    repStyles();
    const root=$('adminContent');clearNode(root);
    const shell=element('div','rep-main');root.append(shell);
    const banner=element('div','rep-banner'),copy=element('div');
    copy.append(element('span','rep-kicker','MAREM TI 3.5 · INTELIGENCIA OPERATIVA'),
      element('h2','','Centro de Reportes'),
      element('p','','Genera informes gerenciales y exportaciones detalladas de Tickets, Bitácora, Mantenimientos, Inventario y Redes, usando los registros reales del sistema.'));
    const mark=element('div','rep-banner-icon');mark.append(icon('chart'));banner.append(copy,mark);shell.append(banner);
    const initial=state.repOpciones||{tipo:'GERENCIAL',sucursal_id:'',...repPreset('mes')};
    const picker=element('section','rep-card');
    picker.append(element('h3','rep-type-head','¿Qué tipo de reporte necesitas?'));
    const typeGrid=element('div','rep-type-grid'),typeButtons={};
    Object.entries(REP_TIPOS).forEach(([key,label])=>{
      const btn=element('button','rep-type-option');btn.type='button';
      btn.setAttribute('aria-pressed','false');btn.append(icon(REP_INFO[key][0]));
      const text=element('span');text.append(element('strong','',label),element('small','',REP_INFO[key][1]));btn.append(text);
      typeGrid.append(btn);typeButtons[key]=btn;
    });picker.append(typeGrid);shell.append(picker);
    const controls=element('section','rep-card');
    controls.append(element('h3','','Filtros del reporte'),element('p','rep-caption','Escoge sucursal y, cuando corresponda, el período. Los reportes de Inventario y Redes reflejan el catálogo vigente.'));
    const form=element('form','rep-form');
    const type=repSelect('Tipo de reporte',Object.entries(REP_TIPOS),initial.tipo);
    const from=repDateInput('Fecha inicial',initial.desde),to=repDateInput('Fecha final',initial.hasta);
    const branches=repSelect('Sucursal',[['','Todas las sucursales']],initial.sucursal_id);
    form.append(type.div,from.div,to.div,branches.div);controls.append(form);
    const actions=element('div','rep-controls');
    const month=element('button','rep-btn','Mes actual'),previous=element('button','rep-btn','Mes anterior'),week=element('button','rep-btn','Últimos 7 días');
    [month,previous,week].forEach(b=>{b.type='button';});
    actions.append(month,previous,week);controls.append(actions);
    const note=element('p','rep-help','Los tickets se filtran por fecha de creación. Las actividades manuales, por fecha de actividad. El inventario y los enlaces corresponden al estado documental actual.');
    const scopeNote=element('p','rep-scope-note','');controls.append(note,scopeNote);
    const feedback=element('p','rep-status');feedback.setAttribute('aria-live','polite');controls.append(feedback);
    const bottom=element('section','rep-card rep-downloads'),intro=element('div');
    const downloadTitle=element('h3','','Descargar informe');
    const downloadNote=element('p','rep-caption','PDF y Excel del tipo de reporte seleccionado.');
    intro.append(downloadTitle,downloadNote);
    const downloadButtons=element('div','rep-download-buttons');
    const pdf=element('button','rep-btn primary','Generar PDF'),xlsx=element('button','rep-btn','Exportar Excel (.xlsx)');
    pdf.type=xlsx.type='button';downloadButtons.append(pdf,xlsx);bottom.append(intro,downloadButtons);
    const dashboard=element('div','rep-main');shell.append(controls,dashboard,bottom);
    let request=0,currentValid=false;
    const reportOptions=()=>({tipo:type.input.value,desde:from.input.value,hasta:to.input.value,sucursal_id:branches.input.value});
    const isSnapshot=()=>['INVENTARIO','REDES'].includes(type.input.value);
    function syncTypeView(){
      const selected=type.input.value,snapshot=isSnapshot();
      Object.entries(typeButtons).forEach(([key,btn])=>{
        btn.classList.toggle('is-active',key===selected);btn.setAttribute('aria-pressed',String(key===selected));
      });
      from.div.hidden=to.div.hidden=snapshot;actions.hidden=snapshot;
      form.classList.toggle('rep-snapshot',snapshot);
      const scope={
        GERENCIAL:'Resumen de todos los módulos; Inventario y Redes representan el estado vigente.',
        TICKETS:'Solo tickets creados entre las fechas elegidas; el estado mostrado es el actual.',
        BITACORA:'Tickets y actividades manuales del período en el mismo informe, sin duplicados.',
        MANTENIMIENTOS:'Órdenes registradas dentro del período, con su estado actual.',
        INVENTARIO:'Catálogo actual de activos. Las fechas no aplican: filtra por sucursal.',
        REDES:'Catálogo actual de enlaces principales y backup. Las fechas no aplican: filtra por sucursal.'
      };
      note.textContent=scope[selected]||'';
      scopeNote.textContent=snapshot?'Informe de corte vigente: no representa los cambios ocurridos entre fechas.':'';
      scopeNote.hidden=!snapshot;
      downloadTitle.textContent='Descargar: '+REP_TIPOS[selected];
      downloadNote.textContent='Se exportará únicamente '+(selected==='GERENCIAL'?'el informe integral':'la información de '+REP_TIPOS[selected])+'. PDF para consulta y Excel para análisis.';
    }
    function valid(){
      const opts=reportOptions(),d1=new Date(opts.desde+'T12:00:00'),d2=new Date(opts.hasta+'T12:00:00');
      return /^\d{4}-\d{2}-\d{2}$/.test(opts.desde)&&/^\d{4}-\d{2}-\d{2}$/.test(opts.hasta)&&
        !isNaN(d1.getTime())&&!isNaN(d2.getTime())&&d2>=d1&&(d2-d1)<=365*86400000;
    }
    function markLoading(v){pdf.disabled=xlsx.disabled=v||!currentValid;}
    async function reload(){
      const id=++request;currentValid=false;markLoading(true);
      clearNode(dashboard);
      if(!valid()){feedback.textContent='Selecciona fechas válidas: la inicial no debe superar la final y el rango máximo es de 366 días.';feedback.classList.add('is-error');return;}
      feedback.classList.remove('is-error');feedback.textContent='Consultando registros…';
      const opts=reportOptions();state.repOpciones={...opts};
      try{
        const data=await repCall('resumen',opts);
        if(id!==request||state.page!=='reportes'||!dashboard.isConnected)return;
        const r=data.resumen;feedback.textContent='Datos consultados: '+data.sucursal+(isSnapshot()?' · catálogo vigente':' · '+opts.desde+' a '+opts.hasta);
        // Conserva el valor seleccionado; solo añade sucursales oficiales del servidor.
        clearNode(branches.input);const all=element('option','','Todas las sucursales');all.value='';branches.input.append(all);
        data.sucursales.forEach(b=>{const opt=element('option','',b.nombre);opt.value=b.id;branches.input.append(opt);});
        branches.input.value=opts.sucursal_id;
        const stats=element('div','rep-kpis'),grid=element('div','rep-chart-grid');
        const chosen=opts.tipo;
        if(chosen==='GERENCIAL'){
          stats.append(repKpi('Tickets recibidos',r.tickets,'Creados dentro del rango'),
            repKpi('Actividades manuales',r.manuales,'Sin tickets duplicados'),
            repKpi('Mantenimientos',r.mantenimientos,'Órdenes registradas'),
            repKpi('Horas en bitácora',r.horas_manual,'Tiempo acumulado de actividades'));
          grid.append(repChart('Tickets por estado','Estado actual de los tickets.',r.ticket_estados),
            repChart('Tickets por sucursal','Solicitudes del período por sede.',r.ticket_sucursales),
            repChart('Actividades manuales por categoría','Bitácora del período.',r.manual_categorias),
            repChart('Mantenimientos por estado','Estado actual de las órdenes.',r.mantenimiento_estados));
        }else if(chosen==='TICKETS'){
          stats.append(repKpi('Tickets recibidos',r.tickets,'Fecha de creación dentro del rango'),
            repKpi('Abiertos / en proceso',r.tickets_abiertos,'Estado actual'),
            repKpi('Resueltos / cerrados',r.tickets_finalizados,'Estado actual'));
          grid.append(repChart('Tickets por estado','Estado actual de los tickets.',r.ticket_estados),
            repChart('Tickets por sucursal','Solicitudes registradas por sede.',r.ticket_sucursales),
            repChart('Tickets por prioridad','Prioridad registrada de los tickets.',r.ticket_prioridades),
            repChart('Tickets por categoría','Categorías de las solicitudes.',r.ticket_categorias));
        }else if(chosen==='BITACORA'){
          stats.append(repKpi('Entradas totales',r.actividades_total,'Tickets + actividades manuales'),
            repKpi('Desde Tickets TI',r.tickets,'No se duplican registros'),
            repKpi('Actividades manuales',r.manuales,'Registradas por TI'),
            repKpi('Horas acumuladas',r.horas_manual,'Actividades manuales seleccionadas'));
          grid.append(repChart('Actividades por categoría','Registros manuales por categoría.',r.manual_categorias),
            repChart('Actividades por sucursal','Trabajos realizados por sede.',r.manual_sucursales));
        }else if(chosen==='MANTENIMIENTOS'){
          stats.append(repKpi('Órdenes registradas',r.mantenimientos,'Creadas dentro del período'),
            repKpi('Completadas',r.mantenimientos_completados,'Estado actual'));
          grid.append(repChart('Mantenimientos por estado','Situación de las órdenes.',r.mantenimiento_estados),
            repChart('Mantenimientos por tipo','Preventivos y correctivos.',r.mantenimiento_tipos));
        }else if(chosen==='INVENTARIO'){
          stats.append(repKpi('Equipos registrados',r.inventario,'Catálogo vigente, no histórico'));
          grid.append(repChart('Equipos por estado','Situación actual de los activos.',r.inventario_estados),
            repChart('Equipos por tipo','Clasificación del inventario.',r.inventario_tipos));
        }else if(chosen==='REDES'){
          stats.append(repKpi('Enlaces documentados',r.enlaces,'Catálogo vigente, no monitoreo'));
          grid.append(repChart('Enlaces por tipo','Principales y de respaldo registrados.',r.enlace_tipos),
            repChart('Estados documentales','No son mediciones de disponibilidad.',r.enlace_estados));
        }
        if(stats.childElementCount)dashboard.append(stats);
        if(grid.childElementCount)dashboard.append(grid);
        dashboard.append(repPreviewTable(data));currentValid=true;markLoading(false);
      }catch(err){
        if(id!==request||state.page!=='reportes')return;
        feedback.textContent=err.message;feedback.classList.add('is-error');
        dashboard.append(element('div','rep-card', 'No se pudieron consultar los reportes. Revisa que los módulos estén instalados.'));
        markLoading(false);
      }
    }
    async function exportFile(format,btn){
      if(!valid()||!currentValid)return;
      const opts=reportOptions(),original=btn.textContent;
      pdf.disabled=xlsx.disabled=true;btn.textContent='Generando archivo…';
      feedback.textContent='Generando '+(format==='PDF'?'PDF':'Excel')+'…';feedback.classList.remove('is-error');
      try{
        const file=await repCall(format==='PDF'?'exportarPdf':'exportarExcel',opts);
        if(state.page!=='reportes'||!shell.isConnected)return;
        repDownload(file);
        feedback.textContent='Archivo '+file.nombre+' preparado para descargar ('+Math.round(file.tamano/1024)+' KB).';
      }catch(err){feedback.textContent='No se pudo exportar: '+err.message;feedback.classList.add('is-error');}
      finally{btn.textContent=original;pdf.disabled=xlsx.disabled=!currentValid;}
    }
    pdf.addEventListener('click',()=>exportFile('PDF',pdf));
    xlsx.addEventListener('click',()=>exportFile('XLSX',xlsx));
    function applyPreset(kind){const p=repPreset(kind);from.input.value=p.desde;to.input.value=p.hasta;reload();}
    month.addEventListener('click',()=>applyPreset('mes'));
    previous.addEventListener('click',()=>applyPreset('anterior'));
    week.addEventListener('click',()=>applyPreset('semana'));
    Object.entries(typeButtons).forEach(([key,btn])=>btn.addEventListener('click',()=>{
      if(type.input.value===key)return;type.input.value=key;syncTypeView();reload();
    }));
    type.input.addEventListener('change',()=>{syncTypeView();reload();});
    [from.input,to.input,branches.input].forEach(x=>x.addEventListener('change',reload));
    form.addEventListener('submit',e=>{e.preventDefault();reload();});
    syncTypeView();
    await reload();
  }

  function renderPlaceholder(page){const root=$('adminContent');clearNode(root);const box=panel();const wrap=element('div','module-placeholder');wrap.append(icon(ICONS[page]||'folder'),element('span','badge-hint','Módulo planificado · Etapa '+(STAGES[page]||4)),element('h2','',LABELS[page]||page),element('p','','La estructura del módulo está prevista. Su lógica operativa y registros se incorporarán en la siguiente etapa correspondiente; todavía no presenta datos simulados.'));box.append(wrap);root.append(box);}
  async function goPortal(page){
    // Solo las cuatro secciones oficiales del portal; la vista de perfil fue retirada.
    if(!['home','nuevo','mis-tickets','chat'].includes(page)) page='home';
    closeDetailModal();stopChatPolling();state.page=page;document.querySelectorAll('.portal-nav-item').forEach(n=>n.classList.toggle('selected',n.dataset.portal===page));const root=$('portalContent');clearNode(root);root.append(element('p','muted','Cargando…'));
    try{if(page==='home')await renderPortalHome();else if(page==='nuevo')renderPortalNew();else if(page==='mis-tickets')await renderPortalTickets();else if(page==='chat')await renderPortalChat();}catch(e){clearNode(root);root.append(empty('No se pudo cargar esta sección.'));cleanError(e);}
  }
async function renderPortalHome(){
  const d=await call('apiDashboard',state.token);if(state.page!=='home')return;
  const root=$('portalContent');clearNode(root);
  const hero=element('section','portal-welcome');
  const mark=element('span','eyebrow','PORTAL DE SOPORTE');
  hero.append(mark,element('h1','','Hola, '+state.user.nombre.split(' ')[0]),element('p','','Tu espacio para reportar incidencias y consultar el avance de tus solicitudes.'));
  const stateTag=element('div','portal-welcome-tag');stateTag.append(icon('shield'),element('span','','Atención del Departamento de TI'));hero.append(stateTag);root.append(hero);

  const profile=element('div','portal-profile');const avatar=element('span','portal-user-avatar',state.user.nombre.charAt(0).toUpperCase());
  const identity=element('div','portal-user-copy');identity.append(element('small','','SESIÓN ACTIVA'),element('strong','',state.user.nombre),element('span','',(ROLES[state.user.rol]||state.user.rol)+' · '+((state.branchList.find(x=>x.id===state.user.sucursalId)||{}).nombre||'Sin sucursal')));
  profile.append(avatar,identity);root.append(profile);

  const section=element('div','portal-section-caption');section.append(element('span','','RESUMEN DE SOLICITUDES'));root.append(section);
  const statBox=element('div','portal-stats'),row=element('div','portal-stat-row');
  [['Abiertos',d.abiertos,'sky'],['En proceso',d.proceso,'amber'],['Resueltos',d.resueltos,'green']].forEach(([label,value,css])=>{const s=element('div','portal-stat '+css);s.append(element('strong','',value),element('small','',label));row.append(s);});
  statBox.append(row);root.append(statBox);
  const create=element('button','portal-big-action');create.append(icon('plus'),element('span','','Crear nueva solicitud'),element('span','portal-action-arrow','›'));create.addEventListener('click',()=>goPortal('nuevo'));root.append(create);

  const shortcuts=element('div','portal-section-heading');shortcuts.append(element('h3','','Accesos rápidos'));root.append(shortcuts);
  const links=element('div','portal-links');
  [['Mis tickets','mis-tickets','ticket'],['Nueva solicitud','nuevo','plus'],['Chat TI','chat','message']].forEach(([label,page,ico])=>{
    const b=element('button','portal-link');b.append(icon(ico),element('span','',label));b.addEventListener('click',()=>goPortal(page));links.append(b);
  });
  // Mantener recuperación de acceso sin crear una pantalla de perfil personal.
  const clave=element('button','portal-link');clave.type='button';
  clave.append(icon('lock'),element('span','','Cambiar contraseña'));
  clave.addEventListener('click',()=>openPassword(false));links.append(clave);
  root.append(links);
  if(d.recientes&&d.recientes.length){
    const activity=element('div','portal-section-heading');activity.append(element('h3','','Actividad reciente'));root.append(activity);
    d.recientes.slice(0,2).forEach(t=>{const card=element('div','portal-item');card.append(element('strong','',t.asunto),element('small','',t.id),pill(t.estado));root.append(card);});
  }
}

    // MAREM TI - Evidencias privadas: interfaz adicional; el servidor verifica permisos.
  const evidStyle=element('style');
  evidStyle.textContent=`
    .mt-evid-box{border:1px solid #245475;border-radius:13px;padding:14px;margin:14px 0;background:rgba(28,69,105,.25)}
    .mt-evid-box h3{font-size:14px;margin:0 0 8px;color:#f6fbff}
    .mt-evid-desc{font-size:12px;color:#a8cce6;margin:5px 0 12px;line-height:1.5}
    .mt-evid-controls{display:flex;flex-wrap:wrap;gap:8px;margin:9px 0}
    .mt-evid-controls button{border:1px solid #1e84bc;border-radius:9px;background:#103a57;color:#e0f7ff;padding:10px;font-size:12px;font-weight:700;cursor:pointer}
    .mt-evid-controls button:disabled{opacity:.5;cursor:wait}
    .mt-evid-list{display:flex;flex-direction:column;gap:8px}
    .mt-evid-item{background:#09243d;border:1px solid #285876;border-radius:10px;padding:10px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    .mt-evid-item strong{font-size:12px;overflow-wrap:anywhere;display:block;max-width:100%}
    .mt-evid-item small{font-size:11px;color:#a8cce6}
    .mt-evid-note{font-size:12px;color:#b4d7ee;min-height:18px;white-space:pre-wrap}
    .mt-evid-pre{font-size:12px;color:#cbe5f4;white-space:pre-wrap;overflow-wrap:anywhere}
    .mt-evid-preview{position:fixed;inset:0;z-index:9999;background:rgba(0,9,22,.93);display:flex;align-items:center;justify-content:center;flex-direction:column;gap:12px;padding:18px}
    .mt-evid-preview img{max-width:95vw;max-height:78vh;object-fit:contain}
    .mt-evid-preview button{border:1px solid #90cae5;color:#fff;background:#123b59;border-radius:10px;padding:12px 24px}
  `;
  document.head.append(evidStyle);
  function evidCall(accion,...args){
    return new Promise((resolve,reject)=>{
      mtHttpBridge("mtEvidenciaPuente",accion,args).then(resolve,reject);
    });
  }
  function makeEvidPicker(maximo=8, destino='ticket'){
    const wrap=element('div','mt-evid-box'),camera=element('input'),gallery=element('input'),list=element('p','mt-evid-pre');
    camera.type='file';camera.accept='image/*';camera.setAttribute('capture','environment');camera.hidden=true;
    gallery.type='file';gallery.accept='image/*,application/pdf,.pdf';gallery.multiple=true;gallery.hidden=true;
    const files=[];
    const btns=element('div','mt-evid-controls');
    btns.append(action('Tomar fotografía',()=>camera.click()),action('Adjuntar galería / PDF',()=>gallery.click()));
    function update(){list.textContent=files.length?files.map((x,i)=>(i+1)+'. '+x.name+' ('+Math.round(x.size/1024)+' KB)').join('\n'):'Sin archivos seleccionados (máximo '+maximo+').';}
    function add(input){for(const f of Array.from(input.files||[])){
      if(files.length>=maximo){toast('Solo se permiten hasta '+maximo+' evidencias por '+destino+'.',true);break;}
      if(f.size>16*1024*1024){toast('Una imagen original supera 16 MB. Selecciona otra.',true);continue;}
      if(!(f.type.startsWith('image/')||f.type==='application/pdf')){toast('Solo imágenes o PDF.',true);continue;}
      files.push(f);
    }input.value='';update();}
    camera.addEventListener('change',()=>add(camera));gallery.addEventListener('change',()=>add(gallery));
    wrap.append(btns,camera,gallery,list);update();
    return {wrap,files,clear(){files.length=0;update();}};
  }
  function evidFileDataUrl(file){return new Promise((resolve,reject)=>{
    const rd=new FileReader();rd.onload=()=>resolve(String(rd.result||''));rd.onerror=()=>reject(new Error('No se pudo leer el archivo.'));rd.readAsDataURL(file);
  });}
  async function evidPayload(file){
    if(file.type==='application/pdf'){
      if(file.size>3*1024*1024)throw new Error('El PDF '+file.name+' supera 3 MB.');
      const encoded=await evidFileDataUrl(file);
      return {nombre:file.name,mime:'application/pdf',base64:encoded.split(',')[1]||''};
    }
    if(!file.type.startsWith('image/'))throw new Error('Formato no permitido: '+file.name);
    const encoded=await evidFileDataUrl(file);
    const img=new Image();
    await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(new Error('No se puede leer esta imagen. Selecciona JPG o PNG.'));img.src=encoded;});
    const ratio=Math.min(1,1600/Math.max(img.naturalWidth||1,img.naturalHeight||1));
    const cv=document.createElement('canvas');cv.width=Math.max(1,Math.round(img.naturalWidth*ratio));cv.height=Math.max(1,Math.round(img.naturalHeight*ratio));
    const ctx=cv.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,cv.width,cv.height);ctx.drawImage(img,0,0,cv.width,cv.height);
    const blob=await new Promise((resolve,reject)=>cv.toBlob(b=>b?resolve(b):reject(new Error('No se pudo comprimir la fotografía.')),'image/jpeg',.8));
    if(blob.size>3*1024*1024)throw new Error('La imagen comprimida '+file.name+' supera 3 MB.');
    const base=await evidFileDataUrl(blob);
    return {nombre:file.name.replace(/\.[^.]+$/, '')+'.jpg',mime:'image/jpeg',base64:base.split(',')[1]||''};
  }
  async function evidSubirLista(ticketId,files,progress){
    let ok=0;const errores=[];
    for(const [i,f] of files.entries()){
      progress.textContent='Subiendo evidencia '+(i+1)+' de '+files.length+': '+f.name;
      try{const payload=await evidPayload(f);await evidCall('subir',state.token,ticketId,payload);ok++;}
      catch(e){errores.push(f.name+': '+e.message);}
    }
    progress.textContent=ok+' evidencia(s) guardada(s).'+(errores.length?' Fallos: '+errores.join(' | '):'');
    return {ok,errores};
  }
  function evidBlob(data){const binary=atob(data.base64);const bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);return new Blob([bytes],{type:data.mime});}
  function evidMostrarImagen(url){const shade=element('div','mt-evid-preview'),img=element('img'),close=action('Cerrar imagen',()=>{shade.remove();URL.revokeObjectURL(url);});img.src=url;img.alt='Vista de evidencia';shade.append(img,close);document.body.append(shade);}
  async function renderEvidencias(root,ticketId,permitirCarga){
    const wrap=element('section','mt-evid-box'),head=element('h3','', 'Evidencias del ticket'),results=element('div','mt-evid-list');
    wrap.append(head,element('p','mt-evid-desc','Archivos privados. Solo usuarios autorizados pueden consultarlos.'),results);root.append(wrap);
    async function refresh(){
      results.textContent='Consultando evidencias…';
      try{const rows=await evidCall('listar',state.token,ticketId);clearNode(results);
        if(!rows.length)results.append(element('p','mt-evid-note','Todavía no hay evidencias.'));
        rows.forEach(r=>{
          const entry=element('div','mt-evid-item'),info=element('div'),btn=action(r.mime.startsWith('image/')?'Ver foto':'Descargar PDF',async()=>{
            setBusy(btn,true,'Abriendo…');try{
              const data=await evidCall('descargar',state.token,r.id);const url=URL.createObjectURL(evidBlob(data));
              if(data.mime.startsWith('image/'))evidMostrarImagen(url);
              else {const a=document.createElement('a');a.href=url;a.download=data.nombre||'evidencia.pdf';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
            }catch(e){cleanError(e);}finally{setBusy(btn,false,r.mime.startsWith('image/')?'Ver foto':'Descargar PDF');}
          },'btn-small');
          info.append(element('strong','',r.nombre),element('small','',Math.ceil(r.tamano/1024)+' KB · '+new Date(r.fecha).toLocaleString('es-SV')));entry.append(info,btn);results.append(entry);
        });
      }catch(e){results.textContent='No se pudieron consultar las evidencias.';cleanError(e);}
    }
    await refresh();
    if(permitirCarga){
      const picker=makeEvidPicker(),progress=element('p','mt-evid-note');
      const upload=action('Agregar evidencias al ticket',async()=>{
        if(!picker.files.length)return toast('Selecciona una fotografía o documento.',true);
        setBusy(upload,true,'Subiendo…');try{
          const result=await evidSubirLista(ticketId,picker.files.slice(),progress);
          picker.clear();await refresh();if(result.errores.length)toast('Algunos archivos no se pudieron subir.',true);else toast('Evidencias guardadas.');
        }catch(e){cleanError(e);}finally{setBusy(upload,false,'Agregar evidencias al ticket');}
      },'btn-primary');
      wrap.append(picker.wrap,upload,progress);
    }
    return wrap;
  }
  function renderPortalNew(){const root=$('portalContent');clearNode(root);const wrap=element('div','portal-form portal-form-enhanced');
    const back=element('button','portal-back','← Volver al inicio');back.addEventListener('click',()=>goPortal('home'));wrap.append(back,element('span','eyebrow','MESA DE AYUDA'),element('h2','','Nueva solicitud'),element('p','muted','Describe el inconveniente para que el equipo de TI pueda atenderlo. La prioridad se calculará automáticamente.'));
    const form=element('form');form.id='newTicketForm';
    const title=field('Asunto','text','Ej. La impresora no imprime',true,'asunto');title.querySelector('input').minLength=8;title.querySelector('input').maxLength=120;form.append(title);
    const cat=selectField('Categoría','categoria',[['EQUIPO','Computadora o equipo'],['RED','Red / internet'],['IMPRESORA','Impresora'],['POS','Punto de venta'],['SOFTWARE','Software'],['ACCESO','Accesos o cuentas'],['OTRO','Otro']]);form.append(cat);
    const desc=element('div');desc.append(element('label','','Descripción del problema'));const textarea=element('textarea');textarea.name='descripcion';textarea.minLength=15;textarea.maxLength=1200;textarea.required=true;textarea.placeholder='Indica qué ocurrió, desde cuándo y cómo afecta al trabajo.';desc.append(textarea);form.append(desc);
    form.append(selectField('Impacto en la operación','impacto',[['MENOR','Menor: puedo trabajar'],['PARCIAL','Parcial: limita el trabajo'],['DETENIDA','Detenida: no podemos operar']]));
    form.append(selectField('¿Existe una alternativa temporal?','alternativa',[['NO','No'],['SI','Sí']]));
    const evidenceTitle=element('div','portal-form-section');evidenceTitle.append(element('span','eyebrow','EVIDENCIA OPCIONAL'),element('h3','','Fotos y documentos'),element('p','muted-small','Puedes tomar una foto desde el celular o adjuntar un archivo.'));form.append(evidenceTitle);const picker=makeEvidPicker();form.append(picker.wrap);
    const submit=element('button','btn btn-primary btn-full','Enviar solicitud');submit.type='submit';form.append(submit);
    form.addEventListener('submit',async e=>{e.preventDefault();const data=Object.fromEntries(new FormData(form).entries());setBusy(submit,true,'Creando ticket…');
      try{
        const result=await call('apiCrearTicket',state.token,data);
        if(picker.files.length){const progress=element('p','mt-evid-note');form.append(progress);setBusy(submit,true,'Subiendo evidencias…');const done=await evidSubirLista(result.id,picker.files.slice(),progress);if(done.errores.length)toast('Ticket creado; algunas evidencias fallaron. Puedes agregarlas desde Mis tickets.',true);else toast('Ticket '+result.id+' y evidencias guardados.');}
        else toast('Ticket '+result.id+' creado con prioridad '+result.prioridad+'.');
        goPortal('mis-tickets');
      }catch(e){cleanError(e);}finally{setBusy(submit,false,'Enviar solicitud');}
    });
    wrap.append(form);root.append(wrap);
  }
  async function renderPortalTickets(){const tickets=await call('apiListarTickets',state.token);if(state.page!=='mis-tickets')return;const root=$('portalContent');clearNode(root);root.append(element('span','eyebrow','SEGUIMIENTO DE SOPORTE'),element('h2','portal-page-title', 'Mis solicitudes'),element('p','muted-small','Consulta el estado y la atención de los tickets visibles para tu cuenta.'));
    if(!tickets.length){root.append(empty('Todavía no tienes solicitudes.'));root.append(action('Crear mi primer ticket',()=>goPortal('nuevo'),'btn-primary'));return;}
    const scroll=element('div','mt-ticket-scroll');scroll.tabIndex=0;scroll.setAttribute('aria-label','Lista de solicitudes');root.append(scroll);
    tickets.forEach(t=>{const item=element('div','portal-item portal-ticket-card');item.append(element('strong','',t.asunto),element('small','',t.id+' · '+t.sucursal+' · '+new Date(t.creadoEn).toLocaleDateString('es-SV')));const badges=element('div');badges.style.display='flex';badges.style.gap='6px';badges.style.flexWrap='wrap';badges.append(pill(t.estado),pill(t.prioridad));item.append(badges,element('small','',t.descripcion));
      const btn=action('Ver seguimiento',async()=>{
        btn.disabled=true;
        const modal=showDetailModal('Seguimiento · '+t.id,t.asunto);
        const detail=element('div','mt-portal-ticket-detail');
        detail.append(element('p','muted-small',t.descripcion),pill(t.estado));
        const commentsHost=element('section','mt-portal-followup');
        commentsHost.append(element('h3','','Comentarios de seguimiento'));
        detail.append(commentsHost);modal.content.append(detail);
        try {
          const comments=await call('apiComentariosTicket',state.token,t.id);
          if(!detail.isConnected)return;
          if(!comments.length)commentsHost.append(element('p','muted-small','Aún no hay comentarios.'));
          comments.forEach(c=>commentsHost.append(element('p','muted-small',c.autor+' · '+new Date(c.fecha).toLocaleString('es-SV')+' — '+c.mensaje)));
          await renderEvidencias(detail,t.id,t.estado!=='CERRADO');
        }catch(e){cleanError(e);}finally{btn.disabled=false;}
      },'btn-small');btn.style.marginTop='10px';item.append(btn);scroll.append(item);});
  }

  // MAREM TI · Chat 2.8. Sin servidores externos ni conexiones permanentes.
  // Solo consulta si la pestaña está visible y la sesión continúa vigente.
  // Sincronizacion frecuente mientras Chat TI esta abierto.
  // Sin WebSocket: las consultas terminan antes de iniciar la siguiente.
  const MT_CHAT_REFRESH_MS = 10000;
  const MT_CHAT_RETRY_MS = 30000;
  const MT_CHAT_BADGE_MS = 30000;
  let mtChatTimer=null, mtChatPollGeneration=0, mtChatVisibilityHandler=null;
  let mtChatBadgeTimer=null, mtChatBadgeGeneration=0;

  function stopChatPolling(){
    mtChatPollGeneration++;
    if(mtChatTimer!==null){window.clearTimeout(mtChatTimer);mtChatTimer=null;}
    if(mtChatVisibilityHandler){document.removeEventListener('visibilitychange',mtChatVisibilityHandler);mtChatVisibilityHandler=null;}
  }
  function startChatPolling(callback,statusNode){
    stopChatPolling();
    const generation=mtChatPollGeneration;
    let working=false;
    const isCurrent=()=>generation===mtChatPollGeneration&&state.page==='chat'&&!!state.token;
    function schedule(ms){if(isCurrent())mtChatTimer=window.setTimeout(tick,ms);}
    async function tick(){
      mtChatTimer=null;
      if(!isCurrent())return;
      if(document.hidden){schedule(MT_CHAT_REFRESH_MS);return;}
      if(working){schedule(MT_CHAT_REFRESH_MS);return;}
      working=true;
      let nextDelay=MT_CHAT_REFRESH_MS;
      if(statusNode&&statusNode.isConnected)statusNode.textContent='Sincronizando…';
      try{
        const ok=await callback();
        if(ok===false)nextDelay=MT_CHAT_RETRY_MS;
        if(isCurrent()&&statusNode&&statusNode.isConnected){
          statusNode.textContent=ok===false?'Sin conexión · reintento en 30 s':'Auto 10 s · '+new Date().toLocaleTimeString('es-SV',{hour:'2-digit',minute:'2-digit'});
        }
      }catch(err){
        nextDelay=MT_CHAT_RETRY_MS;
        if(isCurrent()&&statusNode&&statusNode.isConnected)statusNode.textContent='Sin conexión · reintento en 30 s';
      }finally{
        working=false;
        if(isCurrent())schedule(nextDelay);
      }
    }
    mtChatVisibilityHandler=()=>{
      if(!document.hidden&&isCurrent()&&!working){
        if(mtChatTimer!==null)window.clearTimeout(mtChatTimer);
        schedule(300); // al volver a la pestaña sincroniza sin esperar
      }
    };
    document.addEventListener('visibilitychange',mtChatVisibilityHandler);
    schedule(MT_CHAT_REFRESH_MS);
  }
  function setChatUnreadBadge(value){
    const count=Math.max(0,Number(value)||0);
    document.querySelectorAll('[data-page="chat"],[data-portal="chat"]').forEach(nav=>{
      let badge=nav.querySelector('.mt-chat-nav-badge');
      if(!badge){badge=element('span','mt-chat-nav-badge');nav.appendChild(badge);}
      badge.hidden=count===0;
      badge.textContent=count>99?'99+':String(count);
      nav.setAttribute('aria-label',count?('Chat TI · '+count+' mensaje(s) sin leer'):'Chat TI');
    });
  }
  function stopChatBadgePolling(){
    mtChatBadgeGeneration++;
    if(mtChatBadgeTimer!==null){window.clearTimeout(mtChatBadgeTimer);mtChatBadgeTimer=null;}
  }
  function startChatBadgePolling(){
    stopChatBadgePolling();
    if(!state.user||!state.token||state.user.rol==='AUDITOR')return;
    const generation=mtChatBadgeGeneration;
    async function tick(){
      mtChatBadgeTimer=null;
      if(generation!==mtChatBadgeGeneration||!state.token||!state.user)return;
      // Cuando Chat TI está abierto, sus pantallas actualizan los contadores.
      if(!document.hidden&&state.page!=='chat'){
        try{
          const r=await chatCall('resumen',state.token);
          if(generation===mtChatBadgeGeneration&&state.page!=='chat')setChatUnreadBadge(r.noLeidos);
        }catch(_ignored){/* No afecta otros módulos ni muestra errores repetidos. */}
      }
      if(generation===mtChatBadgeGeneration)mtChatBadgeTimer=window.setTimeout(tick,MT_CHAT_BADGE_MS);
    }
    mtChatBadgeTimer=window.setTimeout(tick,800);
  }
  function chatCall(accion,...args){
    return new Promise((resolve,reject)=>{
      mtHttpBridge("mtChatPuente",accion,args).then(resolve,reject);
    });
  }
  function chatMessageList(holder,messages){
    const oldScroll=holder.scrollTop;
    const atBottom=holder.scrollHeight-holder.scrollTop-holder.clientHeight<85;
    clearNode(holder);
    if(!messages.length){
      const note=element('div','mt-chat-empty');note.append(icon('message'),element('strong','','Aquí comienza la conversación'),element('p','','Escribe tu consulta para contactar con el Departamento de TI.'));holder.append(note);
    }
    messages.forEach(m=>{
      const own=String(m.autorId)===String(state.user.id);
      const wrap=element('div','mt-chat-line '+(own?'mine':'theirs'));
      const bubble=element('div','mt-chat-bubble');
      const content=element('p','mt-chat-text',m.texto);
      const date=new Date(m.fecha);
      const str=Number.isFinite(date.getTime())?date.toLocaleString('es-SV',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'';
      bubble.append(content,element('small','',str));wrap.append(bubble);holder.append(wrap);
    });
    holder.scrollTop=atBottom?holder.scrollHeight:oldScroll;
  }
  function chatComposer(onSend){
    const form=element('form','mt-chat-form');
    const input=element('textarea','mt-chat-input');input.rows=2;input.maxLength=700;input.placeholder='Escribe un mensaje…';input.required=true;
    input.setAttribute('aria-label','Mensaje para Chat TI');
    const send=element('button','btn btn-primary mt-chat-send');send.type='submit';send.append(icon('message'),element('span','','Enviar'));
    const note=element('p','mt-chat-help','Máximo 700 caracteres · No compartas contraseñas ni información sensible.');
    form.append(input,send,note);
    form.addEventListener('submit',async e=>{
      e.preventDefault();const msg=input.value.trim();if(!msg)return;
      send.disabled=true;input.disabled=true;
      try{await onSend(msg);input.value='';}catch(e){cleanError(e);}
      finally{send.disabled=false;input.disabled=false;input.focus();}
    });
    return form;
  }

  async function renderPortalChat(){
    const root=$('portalContent');clearNode(root);
    const heading=element('div','mt-chat-heading');
    const title=element('div');title.append(element('span','eyebrow','CONTACTO DIRECTO'),element('h2','','Chat con Soporte TI'),element('p','muted-small','Conversación privada con el Departamento de TI. Respuesta según disponibilidad.'));
    heading.append(title);
    const area=element('div','mt-chat-panel');const msgs=element('div','mt-chat-messages');msgs.setAttribute('aria-live','polite');
    const bar=element('div','mt-chat-toolbar');bar.append(element('span','mt-chat-dot'),element('strong','','Departamento de TI'));
    const status=element('span','mt-chat-sync','Actualización automática cada 10 s');
    bar.append(status);
    const notice=element('div','mt-chat-notice','Para reportar un problema técnico, crea un ticket. El chat sirve para consultas y coordinación.');
    let previousSignature=null, loading=null;
    async function load(showError){
      if(loading)return loading;
      loading=(async()=>{
        try{
          const data=await chatCall('leer',state.token,'');
          if(state.page!=='chat'||state.view!==PORTAL||!area.isConnected)return true;
          const sig=data.mensajes.map(m=>m.id).join('|');
          if(sig!==previousSignature){chatMessageList(msgs,data.mensajes);previousSignature=sig;}
          setChatUnreadBadge(0);
          return true;
        }catch(e){
          if(showError)cleanError(e);
          if(!previousSignature&&area.isConnected){clearNode(msgs);msgs.append(element('p','mt-chat-error','No fue posible cargar los mensajes.'));}
          return false;
        }
      })();
      try{return await loading;}finally{loading=null;}
    }
    const form=chatComposer(async text=>{
      await chatCall('enviar',state.token,'',text);await load(true);
    });
    area.append(bar,msgs,notice,form);root.append(heading,area);
    await load(false);
    if(state.page==='chat'&&state.view===PORTAL&&area.isConnected)startChatPolling(()=>load(false),status);
  }

  async function renderAdminChat(){
    if(state.user.rol!=='ADMIN_TI')throw new Error('Chat TI está reservado al administrador.');
    const root=$('adminContent');clearNode(root);
    const section=element('div','mt-chat-admin-head');
    const title=element('div');title.append(element('span','eyebrow','ATENCIÓN DIRECTA'),element('h2','','Mensajes de colaboradores'),element('p','muted-small','Cada empleado tiene una conversación privada con el Departamento de TI.'));
    const actions=element('div','mt-chat-admin-actions');
    const status=element('span','mt-chat-sync','Actualización automática cada 10 s');
    const refresh=action('Actualizar conversaciones',()=>refreshThreads(true),'btn-small');actions.append(status,refresh);section.append(title,actions);root.append(section);
    const layout=element('div','mt-chat-admin-grid');const sidebar=element('div','panel mt-chat-threads');
    sidebar.append(element('h3','','Conversaciones'));
    const threadsList=element('div','mt-chat-threads-list');sidebar.append(threadsList);
    const detail=element('div','panel mt-chat-admin-detail');
    const detailHeading=element('h3','','Selecciona una conversación');
    const detailInfo=element('p','muted-small','Aquí podrás responder directamente a los colaboradores.');
    const messages=element('div','mt-chat-messages mt-chat-admin-messages');
    const form=chatComposer(async text=>{
      if(!activeUserId)throw new Error('Selecciona una conversación.');
      await chatCall('enviar',state.token,activeUserId,text);
      await loadSelected(true);await refreshThreads(false);
    });form.hidden=true;
    detail.append(detailHeading,detailInfo,messages,form);layout.append(sidebar,detail);root.append(layout);
    let activeUserId='', previousSignature=null, selectedRequest=0, threadRequest=null;
    let lastThreadsSignature=null;
    async function loadSelected(raise){
      const requestedUserId=activeUserId;
      if(!requestedUserId)return true;
      const requestId=++selectedRequest;
      try{
        const data=await chatCall('leer',state.token,requestedUserId);
        if(state.page!=='chat'||state.view===PORTAL||!detail.isConnected||
            activeUserId!==requestedUserId||requestId!==selectedRequest)return true;
        detailHeading.textContent=data.usuario.nombre;
        detailInfo.textContent='Usuario: '+data.usuario.usuario+(data.usuario.activo?'':' · Cuenta inactiva');
        form.hidden=!data.usuario.activo;
        const sig=data.mensajes.map(x=>x.id).join('|');
        if(sig!==previousSignature){chatMessageList(messages,data.mensajes);previousSignature=sig;}
        return true;
      }catch(e){
        if(raise)cleanError(e);
        else if(detail.isConnected)detailInfo.textContent='No se pudo actualizar esta conversación.';
        return false;
      }
    }
    function renderThreads(items){
      // Evita parpadeos y que el usuario pierda la posición de la bandeja.
      const signature=JSON.stringify({
        selected:activeUserId,
        threads:items.map(t=>[t.id,t.nombre,t.ultimo,t.fecha,t.noLeidos,t.activo])
      });
      if(signature===lastThreadsSignature)return;
      lastThreadsSignature=signature;
      const previousScroll=threadsList.scrollTop;
      clearNode(threadsList);
      if(!items.length){threadsList.append(element('p','muted-small','Todavía no hay mensajes. Cuando un empleado escriba, aparecerá aquí.'));return;}
      items.forEach(t=>{
        const button=element('button','mt-chat-thread'+(t.id===activeUserId?' active':''));button.type='button';
        const top=element('div','mt-chat-thread-top');top.append(element('strong','',t.nombre));
        if(t.noLeidos&&t.id!==activeUserId){top.append(element('span','mt-chat-unread',t.noLeidos));}
        button.append(top,element('small','',t.ultimo||'Sin mensajes'));
        button.addEventListener('click',async()=>{
          if(activeUserId===t.id)return;
          activeUserId=t.id;previousSignature=null;
          renderThreads(items);clearNode(messages);
          messages.append(element('p','muted-small','Cargando conversación…'));
          await loadSelected(true);
        });
        threadsList.append(button);
      });
      threadsList.scrollTop=previousScroll;
    }
    async function refreshThreads(raise){
      if(threadRequest)return threadRequest;
      threadRequest=(async()=>{
        try{
          const items=await chatCall('bandeja',state.token);
          if(state.page!=='chat'||state.view===PORTAL||!layout.isConnected)return true;
          if(!activeUserId&&items.length){activeUserId=items[0].id;previousSignature=null;}
          // El hilo activo se marca leído en loadSelected; excluimos su conteo.
          setChatUnreadBadge(items.reduce((sum,t)=>sum+(t.id===activeUserId?0:Number(t.noLeidos)||0),0));
          renderThreads(items);
          return activeUserId?await loadSelected(raise):true;
        }catch(e){
          if(raise)cleanError(e);
          else if(threadsList.isConnected)threadsList.textContent='No fue posible actualizar la bandeja.';
          return false;
        }
      })();
      try{return await threadRequest;}finally{threadRequest=null;}
    }
    await refreshThreads(false);
    if(state.page==='chat'&&state.view!==PORTAL&&layout.isConnected)startChatPolling(()=>refreshThreads(false),status);
  }

  // MAREM TI 2.9 · Inventario tecnológico. Se integra en Scripts.html sin alterar Chat TI.
  const INV_TYPES = {
    COMPUTADORA:'Computadora',LAPTOP:'Laptop',MONITOR:'Monitor',IMPRESORA:'Impresora',POS:'Terminal POS',
    RED:'Redes y enlaces',CAMARA:'Cámara',LECTOR_ACCESO:'Lector / escáner de acceso',UPS:'UPS / respaldo',TELEFONIA:'Telefonía',
    PERIFERICO:'Periférico',OTRO:'Otro equipo'
  };
  const INV_STATES = {
    OPERATIVO:'Operativo',EN_REPARACION:'En reparación',RESERVA:'En reserva',
    FUERA_DE_SERVICIO:'Fuera de servicio',BAJA:'Dado de baja'
  };
  function inventarioCall(accion,...args){
    return new Promise((resolve,reject)=>{
      mtHttpBridge("mtInvPuente",accion,args).then(resolve,reject);
    });
  }
  function invDate(v){
    if(!v)return '—';
    const text=String(v).slice(0,10);
    const d=new Date(text+'T12:00:00');
    return isNaN(d.getTime())?text:d.toLocaleDateString('es-SV');
  }
  function invKind(kind){return INV_TYPES[kind]||kind||'Equipo';}
  function invStateName(kind){return INV_STATES[kind]||kind||'Sin estado';}
  function invStatus(stateName){
    const badge=element('span','inv-status',invStateName(stateName));
    badge.dataset.status=String(stateName||'');
    return badge;
  }
  function invFormInput(label,name,value,opts){
    const w=element('div','inv-input');const l=element('label','',label);
    l.htmlFor='inv_'+name+'_'+Math.random().toString(36).slice(2,5);
    let input;
    if(opts&&opts.multiline){input=element('textarea');input.rows=3;}
    else{input=element('input');input.type=opts&&opts.type||'text';}
    input.id=l.htmlFor;input.name=name;input.value=String(value||'');
    input.placeholder=opts&&opts.placeholder||'';
    if(opts&&opts.required)input.required=true;
    if(opts&&opts.max)input.maxLength=opts.max;
    if(opts&&opts.min)input.minLength=opts.min;
    w.append(l,input);return w;
  }
  function invFormSelect(label,name,opts,value){
    const w=element('div','inv-input'),l=element('label','',label),s=element('select');
    s.name=name;s.required=true;
    opts.forEach(([k,v])=>{const o=element('option','',v);o.value=k;s.append(o);});
    s.value=String(value||'');w.append(l,s);return w;
  }
  function invFormData(form){return Object.fromEntries(new FormData(form).entries());}
  function invCard(title,num,sub,theme){
    const card=element('div','inv-metric inv-metric-'+theme);
    card.append(element('div','inv-metric-head',title),element('strong','inv-metric-number',num),element('small','inv-metric-note',sub));
    return card;
  }
  function invExportCSV(items){
    const headers=[['codigo','Código'],['nombre','Equipo'],['tipo','Tipo'],['marca','Marca'],
      ['modelo','Modelo'],['serie','Serie'],['etiqueta','Código patrimonial'],['sucursal','Sucursal'],
      ['ubicacion','Ubicación'],['responsable','Responsable'],['estado','Estado'],['ip','IP'],
      ['fecha_compra','Compra'],['garantia_hasta','Fin garantía']];
    const safeCsv=v=>{
      let s=String(v??'');
      if(/^[=+\-@\t\r]/.test(s))s="'"+s;
      return '"'+s.replace(/"/g,'""')+'"';
    };
    const csv='\ufeff'+[headers.map(x=>safeCsv(x[1])).join(','),
      ...items.map(r=>headers.map(([k])=>safeCsv(r[k])).join(','))].join('\r\n');
    const blob=new Blob([csv],{type:'text/csv;charset=utf-8;'});
    const url=URL.createObjectURL(blob);const link=document.createElement('a');
    link.href=url;link.download='MAREM_TI_inventario_'+new Date().toISOString().slice(0,10)+'.csv';
    document.body.append(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1500);
  }
  // MAREM TI 3.6.5 · Adjuntos privados de DTE, JSON y Word para compra/garantía.
  // La lógica vive en InventarioDocumentos.gs, sin cambiar las otras funciones.
  const INV_DOC_MIME = {
    pdf:'application/pdf',json:'application/json',doc:'application/msword',
    docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  };
  const INV_DOC_MAX_BYTES=3*1024*1024;
  function invDocCall(accion,...args){
    return new Promise((resolve,reject)=>{
      mtHttpBridge("mtInventarioDocumentosPuente",accion,args).then(resolve,reject);
    });
  }
  function invDocExt(file){
    return (String(file&&file.name||'').match(/\.([^.]+)$/)||[])[1]?.toLowerCase()||'';
  }
  function invDocElegir(){
    const wrap=element('div','mt-evid-box inv-full');
    const picker=element('input');picker.type='file';picker.multiple=true;
    picker.accept='.pdf,.json,.doc,.docx,application/pdf,application/json,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    picker.hidden=true;
    const files=[],note=element('p','mt-evid-note','Ningún archivo seleccionado. Máximo 8 documentos, 3 MB cada uno.');
    const choose=action('Seleccionar PDF, JSON o Word',()=>picker.click(),'btn-small');
    picker.addEventListener('change',()=>{
      files.length=0;
      let error='';
      for(const f of Array.from(picker.files||[])){
        if(files.length>=8){error='Se permiten hasta 8 documentos por equipo.';break;}
        if(!INV_DOC_MIME[invDocExt(f)]){error='Formato no permitido: '+f.name;continue;}
        if(f.size<1||f.size>INV_DOC_MAX_BYTES){error='El documento '+f.name+' debe pesar como máximo 3 MB.';continue;}
        files.push(f);
      }
      note.textContent=(files.length?files.map(x=>x.name+' ('+Math.ceil(x.size/1024)+' KB)').join(' · '):'Ningún archivo seleccionado.')+(error?' · '+error:'');
      if(error)toast(error,true);
      picker.value='';
    });
    wrap.append(element('h3','','Documentos de compra y garantía (opcional)'),
      element('p','mt-evid-desc','Adjunta DTE en PDF o JSON, factura, garantía o documentos Word. Archivos privados, 3 MB por archivo.'),
      choose,picker,note);
    return {wrap,files,note,choose};
  }
  async function invDocPayload(file){
    const ext=invDocExt(file);
    if(!INV_DOC_MIME[ext]||!file.size||file.size>INV_DOC_MAX_BYTES)
      throw new Error('Documento no permitido: '+file.name+'. Solo PDF, JSON, DOC o DOCX de hasta 3 MB.');
    const raw=await evidFileDataUrl(file);
    return {nombre:file.name,mime:INV_DOC_MIME[ext],base64:String(raw).split(',')[1]||''};
  }
  async function invDocEnviar(activoId,files,status){
    const errores=[];let ok=0;
    for(const [idx,f] of files.entries()){
      if(status&&status.isConnected)status.textContent='Adjuntando documento '+(idx+1)+' de '+files.length+': '+f.name;
      try{await invDocCall('subir',state.token,activoId,await invDocPayload(f));ok++;}
      catch(err){errores.push(f.name+': '+err.message);}
    }
    return {ok,errores};
  }
  function invDocPanel(activoId,permiteSubir){
    const wrap=element('section','mt-evid-box');
    wrap.append(element('h3','','Documentos de compra y garantía'),
      element('p','mt-evid-desc','DTE, JSON, PDF y Word vinculados a este activo. Acceso restringido al personal TI autorizado.'));
    const listado=element('div','mt-evid-list');wrap.append(listado);
    const selector=permiteSubir?invDocElegir():null;
    let contador=0;
    async function cargar(){
      listado.textContent='Consultando documentos…';
      try{
        const archivos=await invDocCall('listar',state.token,activoId);
        if(!listado.isConnected)return;
        contador=archivos.length;clearNode(listado);
        if(!archivos.length)listado.append(element('p','mt-evid-note','Todavía no hay documentos para este equipo.'));
        archivos.forEach(file=>{
          const row=element('div','mt-evid-item'),info=element('div');
          info.append(element('strong','',file.nombre),
            element('small','',Math.ceil(Number(file.tamano)/1024)+' KB · '+new Date(file.fecha).toLocaleDateString('es-SV')));
          const download=action('Descargar',async()=>{
            setBusy(download,true,'Descargando…');
            try{const doc=await invDocCall('descargar',state.token,file.id);repDownload(doc);}
            catch(err){cleanError(err);}finally{setBusy(download,false,'Descargar');}
          },'btn-small');
          row.append(info,download);listado.append(row);
        });
        if(selector){selector.choose.disabled=contador>=8;subir.disabled=contador>=8;
          if(contador>=8)selector.note.textContent='Máximo de 8 documentos alcanzado para este activo.';}
      }catch(err){
        if(listado.isConnected)listado.textContent='No se pudieron consultar los documentos: '+err.message;
      }
    }
    let subir;
    if(selector){
      subir=action('Adjuntar documentos',async()=>{
        if(!selector.files.length)return toast('Primero selecciona uno o más archivos.',true);
        if(contador+selector.files.length>8)return toast('Se permiten como máximo 8 documentos por equipo.',true);
        setBusy(subir,true,'Guardando archivos…');selector.choose.disabled=true;
        const archivos=selector.files.slice();const result=await invDocEnviar(activoId,archivos,selector.note);
        selector.files.length=0;selector.note.textContent=result.ok+' documento(s) adjuntado(s).';
        await cargar();
        if(result.errores.length)toast('No se pudieron guardar: '+result.errores.join(' | '),true);
        else toast('Documentos de compra/garantía guardados correctamente.');
        subir.disabled=contador>=8;selector.choose.disabled=contador>=8;
      },'btn-primary');
      wrap.append(selector.wrap,subir);
    }
    cargar();
    return wrap;
  }

  async function renderInventario(){
    const [result,branches]=await Promise.all([
      inventarioCall('listar',state.token),call('apiSucursales',state.token)
    ]);
    if(state.page!=='inventario'||!state.user)return;
    const editable=state.user.rol==='ADMIN_TI';
    const data=Array.isArray(result.activos)?result.activos:[];
    const root=$('adminContent');clearNode(root);
    const page=element('div','inv-page');root.append(page);

    const banner=element('section','inv-banner');const header=element('div','inv-banner-text');
    header.append(element('span','inv-eyebrow','CONTROL DE ACTIVOS · MAREM TI'),
      element('h2','','Inventario tecnológico centralizado'),
      element('p','','Gestiona equipos, consulta sus ubicaciones y registra traslados con historial de auditoría.'));
    const heroActions=element('div','inv-banner-actions');
    if(editable){const add=action('+ Registrar equipo',()=>{formHost.hidden=!formHost.hidden;
      if(!formHost.hidden){clearNode(formHost);formHost.append(invAssetForm());formHost.scrollIntoView({behavior:'smooth',block:'start'});}},'btn-primary');heroActions.append(add);}
    heroActions.append(action('Actualizar',()=>goAdmin('inventario'),'btn-small'));
    banner.append(header,heroActions);page.append(banner);

    const formHost=element('div','inv-form-host');formHost.hidden=true;page.append(formHost);
    const metrics=element('div','inv-metrics');
    metrics.append(invCard('Equipos registrados',result.total||0,'Inventario acumulado','blue'),
      invCard('Operativos',data.filter(r=>r.estado==='OPERATIVO').length,'En funcionamiento','green'),
      invCard('En reparación',data.filter(r=>r.estado==='EN_REPARACION').length,'Requieren seguimiento','amber'),
      invCard('Dados de baja',data.filter(r=>r.estado==='BAJA').length,'Conservados en historial','red'));
    page.append(metrics);
    if(result.limitado)page.append(element('p','inv-warning','Mostrando los últimos '+data.length+' de '+result.total+' activos. Los registros anteriores permanecen en la base.'));

    const listing=element('section','panel inv-list-panel');
    const listHeader=element('div','inv-list-head');const title=element('div');
    title.append(element('span','inv-eyebrow','CATÁLOGO DE ACTIVOS'),element('h2','','Equipos registrados'));
    const csvBtn=action('Exportar CSV',()=>invExportCSV(filtered),'btn-small');
    listHeader.append(title,csvBtn);listing.append(listHeader);
    const filter=element('div','inv-filters');
    const search=invFormInput('Buscar equipo','busqueda','',{placeholder:'Nombre, serie, etiqueta, IP o responsable'});
    const type=invFormSelect('Tipo','tipo',[['','Todos los tipos'],...Object.entries(INV_TYPES).map(([k,v])=>[k,v])],'');
    const branch=invFormSelect('Sucursal','sucursal_id',[['','Todas las sucursales'],...branches.map(b=>[b.id,b.nombre])],'');
    const status=invFormSelect('Estado','estado',[['','Todos los estados'],...Object.entries(INV_STATES).map(([k,v])=>[k,v])],'');
    filter.append(search,type,branch,status);listing.append(filter);
    const counter=element('p','inv-result-count');listing.append(counter);
    const rowsHost=element('div','inv-table-scroll');listing.append(rowsHost);page.append(listing);
    const detailHost=element('div','inv-detail-host');
    let filtered=data;
    function refreshRows(){
      const term=search.querySelector('input').value.trim().toLowerCase();
      filtered=data.filter(r=>{
        const fields=[r.codigo,r.nombre,r.tipo,r.marca,r.modelo,r.serie,r.etiqueta,r.sucursal,r.ubicacion,r.responsable,r.ip].join(' ').toLowerCase();
        return (!term||fields.includes(term))&&(!type.querySelector('select').value||r.tipo===type.querySelector('select').value)
          &&(!branch.querySelector('select').value||r.sucursal_id===branch.querySelector('select').value)
          &&(!status.querySelector('select').value||r.estado===status.querySelector('select').value);
      });
      counter.textContent=filtered.length+' equipos visibles'+(result.limitado?' · Listado parcial':'');
      clearNode(rowsHost);
      if(!filtered.length){rowsHost.append(element('div','inv-empty','No hay equipos que coincidan con los filtros.'));return;}
      const table=element('table','inv-table');
      const tr=element('tr');['Patrimonial / código MT','Equipo / modelo','Sucursal / ubicación','Responsable','Estado','Acción'].forEach(x=>tr.append(element('th','',x)));
      const thead=element('thead');thead.append(tr);table.append(thead);
      const tbody=element('tbody');
      filtered.forEach(r=>{
        const row=element('tr');
        // MAREM TI 3.6.4: el patrimonial es el identificador visible principal.
        // Conserva el código MT generado por el sistema como referencia secundaria.
        const c1=element('td');
        c1.append(element('strong','inv-code',String(r.etiqueta||'').trim()||'Sin patrimonial'),
          element('small','inv-muted','MT: '+r.codigo));
        const c2=element('td');
        c2.append(element('strong','',r.nombre),
          element('small','inv-muted',invKind(r.tipo)+' · '+([r.marca,r.modelo].filter(Boolean).join(' · ')||'Sin modelo')));
        const c3=element('td');c3.append(element('strong','',r.sucursal),element('small','inv-muted',r.ubicacion||'Sin ubicación'));
        const c4=element('td','',r.responsable||'Sin asignar');
        const c5=element('td');c5.append(invStatus(r.estado));
        const c6=element('td');c6.append(action('Ver ficha',()=>openDetail(r.id),'btn-small'));
        row.append(c1,c2,c3,c4,c5,c6);tbody.append(row);
      });table.append(tbody);rowsHost.append(table);
    }
    filter.querySelectorAll('input,select').forEach(i=>i.addEventListener(i.tagName==='INPUT'?'input':'change',refreshRows));
    refreshRows();

    function invAssetForm(existing){
      const edit=!!existing,section=element('section','panel inv-edit-panel');
      const heading=element('div','inv-edit-head');heading.append(element('span','inv-eyebrow',edit?'MODIFICACIÓN CONTROLADA':'NUEVO REGISTRO'),
        element('h2','',edit?'Editar datos · '+existing.codigo:'Registrar equipo tecnológico'));
      section.append(heading);
      const form=element('form','inv-grid-form');
      const fields=[
        invFormInput('Nombre del equipo *','nombre',edit?existing.nombre:'',{required:true,max:100,placeholder:'Ej. PC caja 01'}),
        invFormSelect('Tipo *','tipo',Object.entries(INV_TYPES),edit?existing.tipo:'COMPUTADORA'),
        invFormInput('Marca','marca',edit?existing.marca:'',{max:60,placeholder:'Ej. Dell, Epson, Zebra'}),
        invFormInput('Modelo','modelo',edit?existing.modelo:'',{max:80,placeholder:'Ej. OptiPlex 7010'}),
        invFormInput('Número de serie','serie',edit?existing.serie:'',{max:90}),
        invFormInput('Código patrimonial (automático)','etiqueta',edit?existing.etiqueta:'',
          {max:70,placeholder:edit?'':'Se asignará al registrar el equipo'}),
        invFormInput('Responsable o área','responsable',edit?existing.responsable:'',{max:100,placeholder:'Ej. Caja / Contabilidad'}),
        invFormInput('IP / identificador de red','ip',edit?existing.ip:'',{max:65,placeholder:'Ej. 192.168.22.5'}),
        invFormInput('Fecha de compra','fecha_compra',edit?String(existing.fecha_compra).slice(0,10):'',{type:'date'}),
        invFormInput('Fin de garantía','garantia_hasta',edit?String(existing.garantia_hasta).slice(0,10):'',{type:'date'})
      ];
      // El código patrimonial solo se consulta: lo asigna el servidor.
      const patrimonialInput=fields.find(f=>f.querySelector('input[name="etiqueta"]'));
      if(patrimonialInput){
        const input=patrimonialInput.querySelector('input');
        input.readOnly=true;
        input.title='Código consecutivo según el tipo de equipo. Se asigna al guardar.';
      }
      if(!edit)fields.push(
        invFormSelect('Sucursal *','sucursal_id',branches.map(b=>[b.id,b.nombre]),branches[0]?.id||''),
        invFormInput('Ubicación física','ubicacion','',{max:100,placeholder:'Ej. Caja 2, oficina TI'}),
        invFormSelect('Estado inicial','estado',Object.entries(INV_STATES),'OPERATIVO')
      );
      fields.forEach(n=>form.append(n));
      if(!edit)form.append(element('p','inv-muted inv-full',
        'El código patrimonial se asignará automáticamente al registrar el activo (ej. MON-001 o TLF-001).'));
      const notes=invFormInput('Observaciones','observaciones',edit?existing.observaciones:'',{multiline:true,max:600});notes.classList.add('inv-full');
      form.append(notes);
      // La carga es opcional. Primero se guarda el activo, luego los documentos privados.
      const invDocsNuevo=!edit?invDocElegir():null;
      if(invDocsNuevo)form.append(invDocsNuevo.wrap);
      const controls=element('div','inv-form-actions inv-full');const save=element('button','btn btn-primary',edit?'Guardar cambios':'Registrar activo');save.type='submit';
      controls.append(save,action('Cancelar',()=>{if(edit)openDetail(existing.id);else{formHost.hidden=true;clearNode(formHost);}},'btn-small'));
      form.append(controls);
      form.addEventListener('submit',async e=>{
        e.preventDefault();setBusy(save,true,'Guardando…');
        const datos=invFormData(form);if(edit)datos.version=existing.actualizado_en;
        try{
          const done=edit?await inventarioCall('editar',state.token,existing.id,datos):await inventarioCall('crear',state.token,datos);
          // El activo se conserva aun si uno de sus documentos no logra adjuntarse.
          const adjuntos=invDocsNuevo&&invDocsNuevo.files.length
            ?await invDocEnviar(done.id,invDocsNuevo.files,invDocsNuevo.note):{ok:0,errores:[]};
          await goAdmin('inventario');
          if(adjuntos.errores.length)toast('Activo registrado; algunos documentos fallaron: '+adjuntos.errores.join(' | '),true);
          else toast(edit?'Datos actualizados.':'Equipo registrado: '+done.codigo+' · Patrimonial: '+done.patrimonial+
            (adjuntos.ok?' · '+adjuntos.ok+' documento(s) adjuntos':''));
        }catch(err){cleanError(err);setBusy(save,false,edit?'Guardar cambios':'Registrar activo');}
      });
      section.append(form);return section;
    }
    async function openDetail(id){
      const modal=showDetailModal('Ficha de inventario','Detalles, movimientos y datos del activo');
      modal.content.append(detailHost);
      clearNode(detailHost);detailHost.append(element('p','inv-result-count','Consultando ficha del equipo…'));
      let res;
      try{res=await inventarioCall('detalle',state.token,id);}catch(err){if(modal.dialog.isConnected){clearNode(detailHost);cleanError(err);}return;}
      if(state.page!=='inventario'||!modal.dialog.isConnected||!detailHost.isConnected)return;
      const a=res.activo;clearNode(detailHost);
      const card=element('section','panel inv-detail-card');const hd=element('div','inv-detail-head');
      const name=element('div');name.append(element('span','inv-eyebrow','FICHA TÉCNICA · '+a.codigo),element('h2','',a.nombre));
      const actions=element('div','inv-detail-actions');actions.append(invStatus(a.estado));
      if(editable){actions.append(action('Editar datos',()=>{clearNode(detailHost);detailHost.append(invAssetForm(a));},'btn-small'));
        actions.append(action('Registrar movimiento',()=>{moveHost.hidden=!moveHost.hidden;if(!moveHost.hidden)moveHost.scrollIntoView({behavior:'smooth',block:'nearest'});},'btn-primary'));}
      actions.append(action('Ver mantenimientos',()=>{state.maintenanceAssetFilter=a.id;goAdmin('mantenimientos');},'btn-small'));
      actions.append(action('Cerrar ficha',closeDetailModal,'btn-small'));hd.append(name,actions);card.append(hd);
      const facts=element('div','inv-facts');
      const fieldPairs=[['Tipo',invKind(a.tipo)],['Marca',a.marca],['Modelo',a.modelo],
        ['Número de serie',a.serie],['Código patrimonial',a.etiqueta],['Sucursal',a.sucursal],
        ['Ubicación',a.ubicacion],['Responsable',a.responsable],['IP / identificador',a.ip],
        ['Compra',invDate(a.fecha_compra)],['Garantía hasta',invDate(a.garantia_hasta)],
        ['Fecha de registro',invDate(a.creado_en)]];
      fieldPairs.forEach(([k,v])=>{const cell=element('div','inv-fact');cell.append(element('small','',k),element('strong','',v||'—'));facts.append(cell);});
      card.append(facts);
      if(a.observaciones){const notes=element('div','inv-observations');notes.append(element('strong','','Observaciones'),element('p','',a.observaciones));card.append(notes);}
      const moveHost=element('div','inv-movement-form');moveHost.hidden=true;
      if(editable){
        const f=element('form','inv-grid-form');f.append(element('h3','inv-full','Registrar traslado, ubicación o cambio de estado'));
        f.append(invFormSelect('Sucursal','sucursal_id',branches.map(b=>[b.id,b.nombre]),a.sucursal_id),
          invFormInput('Ubicación nueva','ubicacion',a.ubicacion,{max:100}),
          invFormSelect('Nuevo estado','estado',Object.entries(INV_STATES),a.estado));
        const why=invFormInput('Motivo obligatorio (mínimo 8 caracteres)','motivo','',{required:true,min:8,max:240,multiline:true,placeholder:'Ej. Equipo trasladado por apertura de nueva caja'});
        why.classList.add('inv-full');f.append(why);
        const submit=element('button','btn btn-primary','Guardar movimiento');submit.type='submit';const footer=element('div','inv-form-actions inv-full');
        footer.append(submit,action('Cancelar',()=>{moveHost.hidden=true;},'btn-small'));f.append(footer);
        f.addEventListener('submit',async ev=>{
          ev.preventDefault();const patch=invFormData(f);patch.version=a.actualizado_en;
          if(!window.confirm('¿Registrar este movimiento en el historial del activo?'))return;
          setBusy(submit,true,'Registrando…');
          try{
            await inventarioCall('movimiento',state.token,a.id,patch);
            toast('Movimiento registrado en el historial.');await goAdmin('inventario');
          }catch(err){cleanError(err);setBusy(submit,false,'Guardar movimiento');}
        });
        moveHost.append(f);card.append(moveHost);
      }
      const history=element('div','inv-history');history.append(element('h3','','Historial de movimientos'));
      if(!res.movimientos.length){history.append(element('p','inv-muted','Sin movimientos todavía.'));}
      res.movimientos.forEach(m=>{
        const item=element('div','inv-event');const top=element('div','inv-event-top');
        top.append(element('strong','',m.tipo.replaceAll('_',' ')),element('small','',invDate(m.fecha)+' · '+m.responsable));
        item.append(top,element('p','',m.motivo),element('small','inv-muted',m.anterior+' → '+m.nuevo));history.append(item);
      });card.append(history,invDocPanel(a.id,editable));detailHost.append(card);
    }
  }

  // MAREM TI 3.0: módulo visual independiente. No altera Tickets ni Chat TI.
  const MAN_STATES={PENDIENTE:'Pendiente',PROGRAMADO:'Programado',EN_PROCESO:'En proceso',COMPLETADO:'Completado',CANCELADO:'Cancelado'};
  const MAN_TYPES={PREVENTIVO:'Preventivo',CORRECTIVO:'Correctivo'};
  function manCall(accion,...args){
    return new Promise((resolve,reject)=>{
      mtHttpBridge("mtManPuente",accion,args).then(resolve,reject);
    });
  }
  function manStatus(estado){
    const tag=element('span','man-status',MAN_STATES[estado]||estado||'Sin estado');tag.dataset.estado=estado;return tag;
  }
  function manDate(s){if(!s)return '—';const d=new Date(String(s).slice(0,10)+'T12:00:00');return isNaN(d.getTime())?String(s):d.toLocaleDateString('es-SV');}
  function manAssetName(asset){return asset?asset.codigo+' · '+asset.nombre+' ('+asset.sucursal+')':'Activo no disponible';}
  function manInfo(label,value){const x=element('div','man-field');x.append(element('small','',label),element('strong','',value||'—'));return x;}
  function manField(label,name,value,options){
    const w=element('div','inv-input'),l=element('label','',label);
    let input=options&&options.textarea?element('textarea'):element('input');
    if(input.tagName==='INPUT')input.type=options&&options.type||'text';
    input.name=name;input.value=value===undefined||value===null?'':String(value);
    input.placeholder=options&&options.placeholder||'';
    input.maxLength=options&&options.max||900;
    if(options&&options.min)input.minLength=options.min;
    if(options&&options.required)input.required=true;
    l.append(input);w.append(l);return w;
  }
  function manSelect(label,name,choices,value){
    const w=element('div','inv-input'),l=element('label','',label),s=element('select');s.name=name;s.required=true;
    choices.forEach(([key,display])=>{const op=element('option','',display);op.value=key;s.append(op);});
    s.value=String(value??'');l.append(s);w.append(l);return w;
  }
  async function renderMantenimientos(){
    const data=await manCall('listar',state.token);
    if(state.page!=='mantenimientos'||!state.user)return;
    const editable=state.user.rol==='ADMIN_TI',items=Array.isArray(data.ordenes)?data.ordenes:[];
    const activos=Array.isArray(data.activos)?data.activos:[],root=$('adminContent');clearNode(root);
    const main=element('div','man-page');root.append(main);
    const hero=element('section','man-hero'),lead=element('div');
    lead.append(element('span','inv-eyebrow','GESTIÓN DE SERVICIOS · MAREM TI'),element('h2','','Mantenimientos tecnológicos'),
      element('p','','Planifica servicios, documenta trabajos preventivos y correctivos y consulta el historial de cada equipo.'));
    const heroButtons=element('div','man-hero-buttons');
    let createHost=element('div','man-create');createHost.hidden=true;
    if(editable)heroButtons.append(action('+ Nuevo mantenimiento',()=>{
      createHost.hidden=!createHost.hidden;
      if(!createHost.hidden){clearNode(createHost);createHost.append(buildForm());createHost.scrollIntoView({behavior:'smooth',block:'start'});}
    },'btn-primary'));
    heroButtons.append(action('Actualizar',()=>goAdmin('mantenimientos'),'btn-small'));
    hero.append(lead,heroButtons);main.append(hero,createHost);
    const nowLocal=new Date(),todayLocal=[nowLocal.getFullYear(),String(nowLocal.getMonth()+1).padStart(2,'0'),String(nowLocal.getDate()).padStart(2,'0')].join('-');
    const due=items.filter(o=>['PENDIENTE','PROGRAMADO'].includes(o.estado)&&o.fecha_programada&&o.fecha_programada<todayLocal).length;
    const stats=element('div','man-stats');
    stats.append(invCard('Órdenes registradas',data.total,'Historial completo','blue'),
      invCard('Pendientes / programadas',items.filter(x=>['PENDIENTE','PROGRAMADO'].includes(x.estado)).length,'Por atender','amber'),
      invCard('En proceso',items.filter(x=>x.estado==='EN_PROCESO').length,'Trabajos activos','blue'),
      invCard('Completados',items.filter(x=>x.estado==='COMPLETADO').length,'Servicios realizados','green'));
    main.append(stats);
    if(due){main.append(element('div','man-alert',due+' mantenimiento(s) programados con fecha anterior a hoy. Revisa su situación.'));}
    if(data.limitado)main.append(element('div','man-alert','Listado parcial: se muestran los últimos '+items.length+' registros.'));
    const list=element('section','panel man-list');main.append(list);
    const header=element('div','man-head');header.append(element('h2','','Órdenes de mantenimiento'),element('small','inv-muted','Control por equipo y sucursal'));list.append(header);
    const filters=element('div','man-filters');
    const search=manField('Buscar','buscar','',{placeholder:'Equipo, código, trabajo o sucursal'}).querySelector('input');
    const searchBox=search.parentNode.parentNode;
    const statusBox=manSelect('Estado','estado',[['','Todos los estados'],...Object.entries(MAN_STATES)],'');
    const status=statusBox.querySelector('select');
    const kindBox=manSelect('Tipo','tipo',[['','Ambos tipos'],...Object.entries(MAN_TYPES)],'');
    const kind=kindBox.querySelector('select');
    const assetBox=manSelect('Equipo','activo_id',[['','Todos los equipos'],...activos.map(a=>[a.id,a.codigo+' · '+a.nombre])],state.maintenanceAssetFilter||'');
    const asset=assetBox.querySelector('select');state.maintenanceAssetFilter='';
    filters.append(searchBox,statusBox,kindBox,assetBox);list.append(filters);
    const count=element('p','inv-result-count'),tableHost=element('div','man-list-host');list.append(count,tableHost);
    const details=element('div','man-detail-host');
    function renderRows(){
      const q=search.value.toLowerCase().trim();
      const rows=items.filter(o=>{
        const hay=[o.codigo,o.titulo,o.descripcion,o.activo?.nombre,o.activo?.codigo,o.activo?.sucursal].join(' ').toLowerCase();
        return (!q||hay.includes(q))&&(!status.value||o.estado===status.value)&&(!kind.value||o.tipo===kind.value)&&(!asset.value||o.activo_id===asset.value);
      });
      count.textContent=rows.length+' órdenes visibles';clearNode(tableHost);
      if(!rows.length){tableHost.append(element('div','inv-empty','No hay mantenimientos con estos filtros.'));return;}
      const table=element('table','inv-table man-table'),thead=element('thead'),tr=element('tr');
      ['Orden','Equipo','Servicio','Fecha','Estado','Acción'].forEach(x=>tr.append(element('th','',x)));
      thead.append(tr);table.append(thead);const tbody=element('tbody');
      rows.forEach(o=>{
        const line=element('tr');
        const c1=element('td');c1.append(element('strong','inv-code',o.codigo),element('small','inv-muted',MAN_TYPES[o.tipo]||o.tipo));
        const c2=element('td');c2.append(element('strong','',o.activo?.nombre||'Activo no disponible'),element('small','inv-muted',o.activo?.codigo||''));
        const c3=element('td');c3.append(element('strong','',o.titulo),element('small','inv-muted',o.activo?.sucursal||''));
        const c4=element('td','',manDate(o.fecha_programada));
        const c5=element('td');c5.append(manStatus(o.estado));
        const c6=element('td');c6.append(action('Ver orden',()=>openMaintenance(o.id),'btn-small'));
        line.append(c1,c2,c3,c4,c5,c6);tbody.append(line);
      });table.append(tbody);const scroll=element('div','inv-table-scroll');scroll.append(table);tableHost.append(scroll);
    }
    [search,status,kind,asset].forEach(el=>el.addEventListener(el===search?'input':'change',renderRows));
    renderRows();
    if(state.maintenanceOpenId){const id=state.maintenanceOpenId;state.maintenanceOpenId='';openMaintenance(id);}
    function buildForm(){
      const card=element('section','panel man-card');card.append(element('span','inv-eyebrow','NUEVA ORDEN'),element('h2','','Programar un mantenimiento'));
      const form=element('form','man-form');
      if(!activos.length){card.append(element('p','man-alert','Primero registra un activo operativo en Inventario.'));return card;}
      form.append(manSelect('Equipo registrado *','activo_id',activos.map(a=>[a.id,manAssetName(a)]),asset.value||activos[0].id),
        manSelect('Tipo de mantenimiento *','tipo',Object.entries(MAN_TYPES),'PREVENTIVO'),
        manField('Título del trabajo *','titulo','',{required:true,min:5,max:120,placeholder:'Ej. Limpieza preventiva de PC caja'}),
        manField('Fecha programada','fecha_programada','',{type:'date'}),
        manSelect('Repetir preventivo cada','frecuencia_dias',[[0,'No repetir'],[30,'30 días'],[60,'60 días'],[90,'90 días'],[180,'180 días'],[365,'365 días']],'90'));
      const description=manField('Descripción / tareas previstas *','descripcion','',{required:true,min:6,max:900,textarea:true});description.classList.add('man-wide');
      const notes=manField('Observaciones iniciales','observaciones','',{max:800,textarea:true});notes.classList.add('man-wide');
      form.append(description,notes);
      const controls=element('div','man-actions man-wide'),save=element('button','btn btn-primary','Registrar mantenimiento');save.type='submit';
      controls.append(save,action('Cancelar',()=>{createHost.hidden=true;clearNode(createHost);},'btn-small'));form.append(controls);
      const type=form.querySelector('[name=tipo]'),freq=form.querySelector('[name=frecuencia_dias]');
      type.addEventListener('change',()=>{freq.disabled=type.value==='CORRECTIVO';if(freq.disabled)freq.value='0';});
      form.addEventListener('submit',async e=>{
        e.preventDefault();setBusy(save,true,'Guardando…');
        try{const done=await manCall('crear',state.token,Object.fromEntries(new FormData(form).entries()));
          toast('Mantenimiento registrado: '+done.codigo);state.maintenanceOpenId=done.id;await goAdmin('mantenimientos');
        }catch(err){cleanError(err);setBusy(save,false,'Registrar mantenimiento');}
      });card.append(form);return card;
    }
    async function openMaintenance(id){
      const modal=showDetailModal('Orden de mantenimiento','Ficha técnica, actividades y evidencias');
      modal.content.append(details);
      clearNode(details);details.append(element('p','inv-result-count','Consultando la orden…'));
      let result;try{result=await manCall('detalle',state.token,id);}catch(err){if(modal.dialog.isConnected){clearNode(details);cleanError(err);}return;}
      if(state.page!=='mantenimientos'||!modal.dialog.isConnected||!details.isConnected)return;
      const o=result.orden,card=element('section','panel man-card');clearNode(details);details.append(card);
      const top=element('div','man-head'),left=element('div');left.append(element('span','inv-eyebrow','ORDEN '+o.codigo),element('h2','',o.titulo));
      const buttons=element('div','man-actions');buttons.append(manStatus(o.estado),action('Cerrar ficha',closeDetailModal,'btn-small'));
      top.append(left,buttons);card.append(top);
      card.append(element('p','man-subtitle',manAssetName(o.activo)));
      const facts=element('div','man-facts');
      [['Tipo',MAN_TYPES[o.tipo]],['Estado',MAN_STATES[o.estado]],['Programado para',manDate(o.fecha_programada)],
        ['Iniciado',o.iniciado_en?new Date(o.iniciado_en).toLocaleString('es-SV'):'—'],
        ['Completado',o.completado_en?new Date(o.completado_en).toLocaleString('es-SV'):'—'],
        ['Frecuencia',Number(o.frecuencia_dias)?o.frecuencia_dias+' días':'No recurrente'],
        ['Próximo preventivo sugerido',manDate(o.proxima_fecha)],['Activo',o.activo?.codigo||'—']].forEach(([l,v])=>facts.append(manInfo(l,v)));
      card.append(facts);
      const text=element('div','man-desc');text.append(element('strong','','Descripción programada'),element('p','',o.descripcion));
      if(o.observaciones)text.append(element('strong','','Observaciones iniciales'),element('p','',o.observaciones));
      if(o.trabajo_realizado)text.append(element('strong','','Trabajo realizado'),element('p','',o.trabajo_realizado));
      card.append(text);
      if(editable){
        const actions=element('div','man-operations');
        const allowed=[];
        if(['PENDIENTE','PROGRAMADO'].includes(o.estado))allowed.push(['PROGRAMAR','Programar / cambiar fecha']);
        if(['PENDIENTE','PROGRAMADO'].includes(o.estado))allowed.push(['INICIAR','Iniciar trabajo']);
        if(o.estado==='EN_PROCESO')allowed.push(['COMPLETAR','Marcar completado']);
        if(['PENDIENTE','PROGRAMADO','EN_PROCESO'].includes(o.estado))allowed.push(['CANCELAR','Cancelar orden']);
        if(o.estado!=='CANCELADO')allowed.push(['NOTA','Agregar observación']);
        const edit=element('div','man-action-form');edit.hidden=true;
        allowed.forEach(([command,title])=>actions.append(action(title,()=>showOperation(command,edit),'btn-small')));
        card.append(actions,edit);
      }
      async function showOperation(command,host){
        clearNode(host);host.hidden=false;
        const form=element('form','man-form');form.append(element('h3','man-wide',{
          PROGRAMAR:'Programar / reprogramar',INICIAR:'Iniciar mantenimiento',COMPLETAR:'Registrar trabajo realizado',
          CANCELAR:'Cancelar orden',NOTA:'Agregar una nota al historial'}[command]));
        if(command==='PROGRAMAR')form.append(manField('Nueva fecha programada *','fecha_programada',o.fecha_programada||'',{type:'date',required:true}));
        if(command==='COMPLETAR'){const work=manField('Trabajo realizado * (mínimo 12 caracteres)','trabajo_realizado','',
          {required:true,min:12,max:1200,textarea:true});work.classList.add('man-wide');form.append(work);}
        const isReq=['CANCELAR','NOTA'].includes(command);
        const comments=manField(isReq?'Motivo / nota *':'Comentario opcional','comentario','',
          {required:isReq,min:command==='CANCELAR'?8:command==='NOTA'?4:0,max:900,textarea:true});comments.classList.add('man-wide');
        form.append(comments);
        const controls=element('div','man-wide man-actions'),save=element('button','btn btn-primary','Confirmar');save.type='submit';
        controls.append(save,action('Cancelar',()=>{host.hidden=true;clearNode(host);},'btn-small'));form.append(controls);
        form.addEventListener('submit',async e=>{
          e.preventDefault();if(['CANCELAR','COMPLETAR'].includes(command)&&!window.confirm('¿Confirmas esta operación sobre la orden?'))return;
          setBusy(save,true,'Guardando…');const patch=Object.fromEntries(new FormData(form).entries());
          patch.accion=command;patch.version=o.actualizado_en;
          try{await manCall('operar',state.token,o.id,patch);toast('Mantenimiento actualizado.');state.maintenanceOpenId=o.id;await goAdmin('mantenimientos');}
          catch(err){cleanError(err);setBusy(save,false,'Confirmar');}
        });host.append(form);host.scrollIntoView({behavior:'smooth',block:'nearest'});
      }
      const evidence=element('section','man-evidence');evidence.append(element('h3','','Evidencias del mantenimiento'),
        element('p','inv-muted','Fotografías o PDF privados, hasta 3 MB por archivo y 6 archivos por orden.'));
      const documents=element('div','mt-evid-list');evidence.append(documents);
      function renderFiles(){
        clearNode(documents);if(!result.evidencias.length)documents.append(element('p','inv-muted','Todavía no hay archivos.'));
        result.evidencias.forEach(f=>{
          const line=element('div','mt-evid-item'),info=element('div');
          info.append(element('strong','',f.nombre),element('small','',Math.ceil(f.tamano/1024)+' KB · '+manDate(f.fecha)));
          const button=action(f.mime.startsWith('image/')?'Ver fotografía':'Descargar PDF',async()=>{
            setBusy(button,true,'Abriendo…');try{
              const data=await manCall('descargar',state.token,f.id),url=URL.createObjectURL(evidBlob(data));
              if(data.mime.startsWith('image/'))evidMostrarImagen(url);
              else{const a=document.createElement('a');a.href=url;a.download=data.nombre||'mantenimiento.pdf';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
            }catch(err){cleanError(err);}finally{setBusy(button,false,f.mime.startsWith('image/')?'Ver fotografía':'Descargar PDF');}
          },'btn-small');line.append(info,button);documents.append(line);
        });
      }renderFiles();
      if(editable&&o.estado!=='CANCELADO'){
        const pick=makeEvidPicker(6,'mantenimiento'),upload=action('Adjuntar al mantenimiento',async()=>{
          if(!pick.files.length)return toast('Selecciona una fotografía o documento.',true);
          if(result.evidencias.length+pick.files.length>6)return toast('Máximo 6 evidencias por mantenimiento.',true);
          setBusy(upload,true,'Subiendo…');let ok=0;const errors=[];
          for(const file of pick.files){
            try{const payload=await evidPayload(file);await manCall('subir',state.token,o.id,payload);ok++;}
            catch(err){errors.push(file.name+': '+err.message);}
          }
          if(errors.length)toast(errors.join(' | '),true);
          if(ok){toast(ok+' evidencia(s) adjuntada(s).');state.maintenanceOpenId=o.id;await goAdmin('mantenimientos');}
          else setBusy(upload,false,'Adjuntar al mantenimiento');
        },'btn-primary');
        evidence.append(pick.wrap,upload);
      }
      card.append(evidence);
      const history=element('section','man-history');history.append(element('h3','','Historial técnico'));
      if(!result.historial.length)history.append(element('p','inv-muted','Todavía no hay eventos.'));
      result.historial.forEach(ev=>{
        const item=element('div','inv-event'),title=element('div','inv-event-top');
        title.append(element('strong','',ev.evento.replaceAll('_',' ')),
          element('small','',new Date(ev.creado_en).toLocaleString('es-SV')+' · '+ev.actor));
        item.append(title,element('p','',ev.detalle));history.append(item);
      });card.append(history);
    }
  }

  // MAREM TI 3.1 · Redes y enlaces. Independiente de Inventario, Chat y Mantenimientos.
  const RED_TIPOS={PRINCIPAL:'Principal',BACKUP:'Respaldo'};
  const RED_TEC={SIN_DEFINIR:'Por definir',FIBRA:'Fibra óptica',MPLS:'MPLS',COBRE:'Cobre',RADIO:'Radio',MOVIL:'4G / 5G',OTRA:'Otra'};
  const RED_ESTADOS={SIN_VERIFICAR:'Sin verificar',OPERATIVO_REPORTADO:'Operativo (reportado)',CON_INCIDENCIA:'Con incidencia',SUSPENDIDO:'Suspendido',BAJA:'Dado de baja'};
  function redCall(accion,...args){
    return new Promise((resolve,reject)=>{
      mtHttpBridge("mtRedPuente",accion,args).then(resolve,reject);
    });
  }
  function redInput(label,name,value,opt={}){
    const wrap=element('div','red-input'),lab=element('label','',label);
    let inp=opt.textarea?element('textarea'):element('input');
    if(inp.tagName==='INPUT')inp.type=opt.type||'text';
    inp.name=name;inp.value=String(value??'');
    inp.placeholder=opt.placeholder||'';inp.required=!!opt.required;
    if(opt.max)inp.maxLength=opt.max;
    if(opt.min)inp.minLength=opt.min;
    if(opt.step)inp.step=opt.step;
    if(opt.type==='number')inp.min='0';
    wrap.append(lab,inp);return wrap;
  }
  function redSelect(label,name,choices,value){
    const wrap=element('div','red-input'),lab=element('label','',label),select=element('select');
    select.name=name;select.required=true;
    choices.forEach(([v,display])=>{const o=element('option','',display);o.value=String(v);select.append(o);});
    select.value=String(value??'');wrap.append(lab,select);return wrap;
  }
  function redStatus(value){
    const tag=element('span','red-status',RED_ESTADOS[value]||value||'—');tag.dataset.estado=String(value||'');return tag;
  }
  function redFecha(value){
    if(!value)return '—';
    const v=String(value);const d=new Date(v.length===10?v+'T12:00:00':v);
    return Number.isNaN(d.getTime())?v:d.toLocaleDateString('es-SV');
  }
  function redField(label,value){
    const item=element('div','red-fact');item.append(element('small','',label),element('strong','',value||'—'));return item;
  }
  function redCsv(rows,branches,providers){
    const fields=[['Sucursal','sucursal_id'],['Tipo','tipo'],['Circuito','circuito'],['Proveedor','proveedor_id'],['Tecnología','tecnologia'],['Bajada Mbps','bajada_mbps'],['Subida Mbps','subida_mbps'],['Estado manual','estado']];
    const branchById=Object.fromEntries(branches.map(b=>[b.id,b.nombre])),provById=Object.fromEntries(providers.map(p=>[p.id,p.nombre]));
    const safe=value=>{let s=String(value??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
    const line=row=>fields.map(([_,k])=>safe(k==='sucursal_id'?branchById[row[k]]||'':k==='proveedor_id'?provById[row[k]]||'':row[k])).join(',');
    const csv='\ufeff'+fields.map(x=>safe(x[0])).join(',')+'\r\n'+rows.map(line).join('\r\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));
    const a=document.createElement('a');a.href=url;a.download='MAREM_TI_redes_'+new Date().toISOString().slice(0,10)+'.csv';
    document.body.append(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  // MAREM TI 3.2.1 — Documentación LAN/VLAN dentro del módulo Redes.
  function lanCall(accion,...args){
    return new Promise((resolve,reject)=>{
      mtHttpBridge("mtLanPuente",accion,args).then(resolve,reject);
    });
  }
  function lanTabBar(active){
    const bar=element('nav','lan-tabs');bar.setAttribute('aria-label','Secciones de Redes');
    [['enlaces','Enlaces de internet'],['lan','LAN / VLAN'],['wifi','Redes WiFi'],['topologias','Topologías de red']].forEach(([key,label])=>{
      const btn=action(label,()=>{if(state.redTab===key)return;state.redTab=key;goAdmin('redes');},'lan-tab'+(key===active?' is-active':''));
      btn.setAttribute('aria-current',key===active?'page':'false');bar.append(btn);
    });
    return bar;
  }
  const LAN_ASIGNACIONES={SIN_DEFINIR:'Por documentar',DHCP:'DHCP',ESTATICA:'Estática',MIXTA:'Mixta'};
  const LAN_ESTADOS={EN_REVISION:'En revisión',DOCUMENTADA:'Documentada (manual)',BAJA:'Baja documental'};
  function lanCsv(items,branches){
    const mapa=Object.fromEntries(branches.map(b=>[b.id,b.nombre]));
    const cols=[['Sucursal','sucursal_id'],['Tipo','tipo'],['Nombre','nombre'],['VLAN ID','vlan_id'],
      ['Subred CIDR','subred_cidr'],['Gateway','gateway'],['Asignación','asignacion'],
      ['DHCP inicial','dhcp_inicio'],['DHCP final','dhcp_fin'],['Propósito','proposito'],['Estado','estado']];
    const safe=value=>{let s=String(value??'');if(/^[=+@-]/.test(s.trimStart()))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
    const rows=[cols.map(x=>safe(x[0])).join(',')];
    items.forEach(r=>rows.push(cols.map(([label,k])=>safe(k==='sucursal_id'?mapa[r[k]]||'':r[k])).join(',')));
    const blob=new Blob(['\ufeff'+rows.join('\r\n')],{type:'text/csv;charset=utf-8;'});
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;
    a.download='MAREM_TI_LAN_VLAN_'+new Date().toISOString().slice(0,10)+'.csv';
    document.body.append(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  async function renderInfraLan(){
    const result=await lanCall('listar',state.token);
    if(state.page!=='redes'||state.redTab!=='lan'||!state.user)return;
    const editable=state.user.rol==='ADMIN_TI';
    const rows=Array.isArray(result.segmentos)?result.segmentos:[];
    const branches=Array.isArray(result.sucursales)?result.sucursales:[];
    const bmap=Object.fromEntries(branches.map(b=>[b.id,b.nombre]));
    const root=$('adminContent');clearNode(root);
    const page=element('div','red-page lan-page');root.append(page);
    page.append(lanTabBar('lan'));
    const hero=element('section','red-hero'),lead=element('div');
    lead.append(element('span','inv-eyebrow','MAREM TI · INFRAESTRUCTURA 3.2.1'),
      element('h2','','Redes LAN y VLAN'),
      element('p','','Documentación técnica por sucursal. Estos registros no configuran equipos ni verifican conectividad.'));
    const buttons=element('div','red-hero-actions');
    if(editable)buttons.append(action('+ Registrar segmento',()=>openForm(null),'btn-primary'));
    buttons.append(action('Actualizar',()=>goAdmin('redes'),'btn-small'));
    hero.append(lead,buttons);page.append(hero);
    const metrics=element('div','red-metrics');
    metrics.append(invCard('Segmentos registrados',result.total||0,'Total acumulado','blue'),
      invCard('VLAN',rows.filter(x=>x.tipo==='VLAN'&&x.estado!=='BAJA').length,'Registradas','blue'),
      invCard('LAN sin etiqueta',rows.filter(x=>x.tipo==='LAN'&&x.estado!=='BAJA').length,'Redes locales','green'),
      invCard('En revisión',rows.filter(x=>x.estado==='EN_REVISION').length,'Pendientes de verificar','amber'));
    page.append(metrics);
    if(result.limitado)page.append(element('p','red-alert','Mostrando un listado parcial de segmentos.'));
    const list=element('section','panel red-list');page.append(list);
    const hd=element('div','red-heading'),hdName=element('div');
    hdName.append(element('span','inv-eyebrow','DOCUMENTACIÓN DE SEGMENTOS'),element('h2','','Subredes por sucursal'));
    const exportButton=action('Exportar CSV',()=>lanCsv(filtered,branches),'btn-small');
    hd.append(hdName,exportButton);list.append(hd);
    const filter=element('div','red-filters lan-filters');
    const query=redInput('Buscar','q','',{placeholder:'Nombre, CIDR, VLAN, gateway o propósito'});
    const branch=redSelect('Sucursal','sucursal',[['','Todas las sucursales'],...branches.map(b=>[b.id,b.nombre])],'');
    const type=redSelect('Tipo','tipo',[['','LAN y VLAN'],['LAN','LAN'],['VLAN','VLAN']],'');
    const status=redSelect('Estado documental','estado',[['','Todos los estados'],...Object.entries(LAN_ESTADOS)] ,'');
    filter.append(query,branch,type,status);list.append(filter);
    const count=element('p','red-count'),tableHost=element('div','red-table-holder');list.append(count,tableHost);
    let filtered=rows;
    function showRows(){
      const q=query.querySelector('input').value.trim().toLowerCase(),
        b=branch.querySelector('select').value,t=type.querySelector('select').value,e=status.querySelector('select').value;
      filtered=rows.filter(x=>{
        const text=[x.nombre,x.subred_cidr,x.gateway,x.vlan_id,x.proposito,bmap[x.sucursal_id]].join(' ').toLowerCase();
        return (!q||text.includes(q))&&(!b||x.sucursal_id===b)&&(!t||x.tipo===t)&&(!e||x.estado===e);
      });
      count.textContent=filtered.length+' segmento(s) visibles';clearNode(tableHost);
      if(!filtered.length){tableHost.append(element('div','inv-empty','No hay segmentos registrados para estos filtros.'));return;}
      const scroll=element('div','red-table-scroll');
      const table=element('table','red-table lan-table'),thead=element('thead'),tr=element('tr');
      ['Sucursal','Segmento','Subred IPv4','Gateway','Asignación','Estado','Acción'].forEach(x=>tr.append(element('th','',x)));
      thead.append(tr);table.append(thead);
      const tbody=element('tbody');
      filtered.forEach(x=>{
        const line=element('tr');
        const c1=element('td','',bmap[x.sucursal_id]||'Sucursal no disponible');
        const c2=element('td');c2.append(element('strong','',x.nombre),element('small','',x.tipo==='VLAN'?'VLAN '+x.vlan_id:'LAN sin etiqueta'));
        const c3=element('td','red-circuit',x.subred_cidr),c4=element('td','',x.gateway||'—');
        const c5=element('td','',LAN_ASIGNACIONES[x.asignacion]||x.asignacion);
        const c6=element('td');c6.append(element('span','lan-state',LAN_ESTADOS[x.estado]||x.estado));
        const c7=element('td');c7.append(action('Ver ficha',()=>openDetail(x.id),'btn-small'));
        line.append(c1,c2,c3,c4,c5,c6,c7);tbody.append(line);
      });table.append(tbody);scroll.append(table);tableHost.append(scroll);
    }
    filter.querySelectorAll('input,select').forEach(x=>x.addEventListener(x.tagName==='INPUT'?'input':'change',showRows));showRows();
    function openForm(existing){
      if(!editable)return;
      const modal=showDetailModal(existing?'Editar LAN/VLAN':'Nuevo segmento LAN/VLAN','Documentación administrativa, sin modificar dispositivos');
      const card=element('section','panel lan-form-card');modal.content.append(card);
      card.append(element('span','inv-eyebrow',existing?'MODIFICACIÓN CONTROLADA':'REGISTRO DE RED'),
        element('h2','',existing?'Editar '+existing.nombre:'Registrar una LAN o VLAN'));
      const form=element('form','lan-form');
      form.append(
        redSelect('Sucursal *','sucursal_id',branches.map(b=>[b.id,b.nombre]),existing?.sucursal_id||branches[0]?.id||''),
        redSelect('Tipo de segmento *','tipo',[['LAN','LAN sin etiqueta VLAN'],['VLAN','VLAN etiquetada']],existing?.tipo||'LAN'),
        redInput('Nombre del segmento *','nombre',existing?.nombre||'',{required:true,min:3,max:100,placeholder:'Ej. Operaciones o Administrativo'}),
        redInput('ID VLAN (1–4094)','vlan_id',existing?.vlan_id||'',{type:'number',placeholder:'Ej. 20'}),
        redInput('Subred IPv4 / CIDR *','subred_cidr',existing?.subred_cidr||'',{required:true,max:24,placeholder:'Ej. 192.168.20.0/24'}),
        redInput('Gateway','gateway',existing?.gateway||'',{max:15,placeholder:'Ej. 192.168.20.1'}),
        redSelect('Asignación IP','asignacion',Object.entries(LAN_ASIGNACIONES),existing?.asignacion||'SIN_DEFINIR'),
        redSelect('Estado documental','estado',Object.entries(LAN_ESTADOS),existing?.estado||'EN_REVISION'),
        redInput('DHCP desde (opcional)','dhcp_inicio',existing?.dhcp_inicio||'',{max:15,placeholder:'Ej. 192.168.20.10'}),
        redInput('DHCP hasta (opcional)','dhcp_fin',existing?.dhcp_fin||'',{max:15,placeholder:'Ej. 192.168.20.50'}),
        redInput('Propósito / área','proposito',existing?.proposito||'',{max:220,placeholder:'Ej. Cajas y administración'}),
        redInput('Observaciones (sin claves ni contraseñas)','observaciones',existing?.observaciones||'',{textarea:true,max:700})
      );
      const kind=form.querySelector('[name=tipo]'),vlan=form.querySelector('[name=vlan_id]'),mode=form.querySelector('[name=asignacion]');
      const start=form.querySelector('[name=dhcp_inicio]'),end=form.querySelector('[name=dhcp_fin]');
      vlan.min='1';vlan.max='4094';
      function updateVlan(){const enabled=kind.value==='VLAN';vlan.disabled=!enabled;vlan.required=enabled;if(!enabled)vlan.value='';}
      function updateDhcp(){const enabled=['DHCP','MIXTA'].includes(mode.value);start.disabled=end.disabled=!enabled;if(!enabled){start.value='';end.value='';}}
      kind.addEventListener('change',updateVlan);mode.addEventListener('change',updateDhcp);updateVlan();updateDhcp();
      // 3.2.1.1 · Mostrar errores DENTRO del modal (el toast anterior quedaba detrás).
      const feedback=element('p','lan-form-error lan-span');
      feedback.hidden=true;feedback.setAttribute('role','alert');feedback.setAttribute('aria-live','assertive');
      const footer=element('div','red-form-actions lan-span'),save=element('button','btn btn-primary',existing?'Guardar cambios':'Registrar segmento');save.type='submit';
      footer.append(save,action('Cancelar',closeDetailModal,'btn-small'));form.append(feedback,footer);
      function clearFeedback(){feedback.textContent='';feedback.hidden=true;}
      function fail(message,field){
        feedback.textContent=String(message||'No se pudo guardar el segmento.');
        feedback.hidden=false;
        const target=field?Array.from(form.elements).find(el=>el.name===field):null;
        if(target){target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'});}
        else feedback.scrollIntoView({block:'nearest'});
      }
      form.addEventListener('input',clearFeedback);
      form.addEventListener('change',clearFeedback);
      function ipNumber(s){
        const parts=String(s||'').trim().split('.');
        if(parts.length!==4||parts.some(p=>!/^(0|[1-9][0-9]{0,2})$/.test(p)||Number(p)>255))return null;
        const v=parts.map(Number);
        return (v[0]*16777216+v[1]*65536+v[2]*256+v[3])>>>0;
      }
      // Comprobaciones rápidas en cliente. InfraestructuraRed.gs mantiene la validación definitiva.
      function validateBeforeSend(payload){
        const cidr=String(payload.subred_cidr||'').trim();
        const match=cidr.match(/^([^/]+)\/(\d{1,2})$/);
        if(!match||Number(match[2])<1||Number(match[2])>30||ipNumber(match[1])===null){
          return ['Subred inválida: escribe una dirección de red y su prefijo (ej. 192.168.22.0/24), no solo la máscara 255.255.255.0.','subred_cidr'];
        }
        const networkIp=ipNumber(match[1]),prefix=Number(match[2]);
        const mask=(0xffffffff<<(32-prefix))>>>0;
        if(((networkIp&mask)>>>0)!==networkIp){
          const n=(networkIp&mask)>>>0;
          const expected=[n>>>24,(n>>>16)&255,(n>>>8)&255,n&255].join('.')+'/'+prefix;
          return ['Debes escribir la dirección de RED, no una IP de equipo. Para ese prefijo usa '+expected+'.','subred_cidr'];
        }
        const gateway=payload.gateway?ipNumber(payload.gateway):null;
        const start=payload.dhcp_inicio?ipNumber(payload.dhcp_inicio):null;
        const end=payload.dhcp_fin?ipNumber(payload.dhcp_fin):null;
        if(payload.gateway&&gateway===null)return ['La dirección del gateway no es una IPv4 válida.','gateway'];
        if(payload.dhcp_inicio&&start===null)return ['El inicio del rango DHCP no es una IPv4 válida.','dhcp_inicio'];
        if(payload.dhcp_fin&&end===null)return ['El final del rango DHCP no es una IPv4 válida.','dhcp_fin'];
        if((start===null)!==(end===null))return ['Completa ambos extremos del rango DHCP o deja ambos campos vacíos.','dhcp_inicio'];
        if(start!==null&&end!==null&&start>end)return ['El inicio DHCP no puede ser mayor al final.','dhcp_inicio'];
        if(gateway!==null&&start!==null&&gateway>=start&&gateway<=end){
          return ['El gateway '+payload.gateway+' está dentro del rango DHCP. Reserva su dirección fuera del pool.','dhcp_inicio'];
        }
        return null;
      }
      form.addEventListener('submit',async ev=>{
        ev.preventDefault();clearFeedback();
        const payload=Object.fromEntries(new FormData(form).entries());
        if(!('vlan_id' in payload))payload.vlan_id='';
        if(!('dhcp_inicio' in payload))payload.dhcp_inicio='';
        if(!('dhcp_fin' in payload))payload.dhcp_fin='';
        if(existing)payload.version=existing.actualizado_en;
        const invalid=validateBeforeSend(payload);
        if(invalid){fail(invalid[0],invalid[1]);return;}
        setBusy(save,true,'Guardando…');
        try{
          await (existing?lanCall('editar',state.token,existing.id,payload):lanCall('crear',state.token,payload));
          toast(existing?'Segmento actualizado correctamente.':'Segmento registrado correctamente.');
          await goAdmin('redes');
        }catch(err){
          fail(err&&err.message?err.message:'Error al guardar el segmento.');
          // Notificación general adicional, ahora visible por encima de la ventana.
          cleanError(err);
        }finally{
          if(save.isConnected)setBusy(save,false,existing?'Guardar cambios':'Registrar segmento');
        }
      });card.append(form);
    }
    async function openDetail(id){
      const modal=showDetailModal('Ficha LAN / VLAN','Subred y documentación técnica del segmento');
      const host=element('div','lan-detail');modal.content.append(host);
      host.append(element('p','red-hint','Consultando ficha del segmento…'));
      let res;
      try{res=await lanCall('detalle',state.token,id);}catch(err){if(modal.dialog.isConnected){clearNode(host);cleanError(err);}return;}
      if(state.page!=='redes'||state.redTab!=='lan'||!modal.dialog.isConnected||!host.isConnected)return;
      const x=res.segmento;clearNode(host);
      const hd=element('div','red-heading'),name=element('div');
      name.append(element('span','inv-eyebrow','FICHA TÉCNICA · LAN/VLAN'),element('h2','',x.nombre),
        element('p','red-hint',(bmap[x.sucursal_id]||'Sucursal desconocida')+' · '+(x.tipo==='VLAN'?'VLAN '+x.vlan_id:'LAN sin etiqueta')));
      const actions=element('div','red-form-actions');actions.append(element('span','lan-state',LAN_ESTADOS[x.estado]||x.estado));
      if(editable)actions.append(action('Editar segmento',()=>openForm(x),'btn-primary'));
      actions.append(action('Cerrar ficha',closeDetailModal,'btn-small'));
      hd.append(name,actions);host.append(hd);
      const facts=element('div','red-facts');
      [['Sucursal',bmap[x.sucursal_id]],['Tipo',x.tipo],['ID VLAN',x.vlan_id],['Subred',x.subred_cidr],
        ['Gateway',x.gateway],['Asignación',LAN_ASIGNACIONES[x.asignacion]],
        ['Rango DHCP inicial',x.dhcp_inicio],['Rango DHCP final',x.dhcp_fin],
        ['Propósito',x.proposito],['Estado documental',LAN_ESTADOS[x.estado]],
        ['Registrado',redFecha(x.creado_en)],['Actualizado',redFecha(x.actualizado_en)]]
        .forEach(([label,value])=>facts.append(redField(label,value)));
      host.append(facts);
      if(x.observaciones){const notes=element('div','red-note');notes.append(element('strong','','Observaciones'),element('p','',x.observaciones));host.append(notes);}
      const history=element('section','red-subsection');history.append(element('h3','','Historial administrativo'));
      if(!res.historial.length)history.append(element('p','red-hint','Todavía no hay eventos.'));
      res.historial.forEach(row=>{
        const ev=element('div','inv-event'),head=element('div','inv-event-top');
        head.append(element('strong','',row.accion),element('small','',redFecha(row.fecha)+' · '+row.actor));
        ev.append(head,element('p','',row.detalle));history.append(ev);
      });host.append(history);
    }
  }

  // MAREM TI 3.2.2 · Registro WiFi sin contraseñas ni credenciales.
  const WIFI_PERFILES={GERENCIA:'Gerencia',MULTIMEDIA:'Multimedia',CLIENTES:'Clientes / invitados',PRIVADA:'Privada',OPERATIVA:'Operativa',OTRO:'Otro'};
  const WIFI_SEGURIDAD={SIN_DEFINIR:'Por documentar',ABIERTA:'Abierta (sin clave)',WPA2_PERSONAL:'WPA2-Personal',WPA3_PERSONAL:'WPA3-Personal',WPA2_WPA3_PERSONAL:'WPA2/WPA3-Personal',WPA2_ENTERPRISE:'WPA2-Enterprise',WPA3_ENTERPRISE:'WPA3-Enterprise'};
  const WIFI_BANDAS={SIN_DEFINIR:'Por documentar',B24:'2.4 GHz',B5:'5 GHz',B6:'6 GHz',B24_B5:'2.4 + 5 GHz',B24_B5_B6:'2.4 + 5 + 6 GHz'};
  function wifiCall(accion,...args){
    return new Promise((resolve,reject)=>{
      mtHttpBridge("mtWifiPuente",accion,args).then(resolve,reject);
    });
  }
  function wifiCsv(items,branches){
    const names=Object.fromEntries(branches.map(b=>[b.id,b.nombre]));
    const cols=[['Sucursal','sucursal_id'],['SSID','ssid'],['Perfil','perfil'],['Seguridad','seguridad'],
      ['Banda','banda'],['Segmento ID','segmento_id'],['SSID oculto','oculta'],['Estado','estado']];
    const safe=v=>{let text=String(v??'');if(/^[=+\-@\t\r]/.test(text.trimStart()))text="'"+text;return '"'+text.replace(/"/g,'""')+'"';};
    const csv='\ufeff'+[cols.map(x=>safe(x[0])).join(','),...items.map(r=>cols.map(([_,key])=>safe(key==='sucursal_id'?names[r[key]]||'':r[key])).join(','))].join('\r\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));
    const a=document.createElement('a');a.href=url;a.download='MAREM_TI_Redes_WiFi_'+new Date().toISOString().slice(0,10)+'.csv';
    document.body.append(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  async function renderWifi(){
    const result=await wifiCall('listar',state.token);
    if(state.page!=='redes'||state.redTab!=='wifi'||!state.user)return;
    const editable=state.user.rol==='ADMIN_TI';
    const items=Array.isArray(result.redes)?result.redes:[];
    const branches=Array.isArray(result.sucursales)?result.sucursales:[];
    const segments=Array.isArray(result.segmentos)?result.segmentos:[];
    const assets=Array.isArray(result.activos)?result.activos:[];
    const bmap=Object.fromEntries(branches.map(b=>[b.id,b.nombre]));
    const segMap=Object.fromEntries(segments.map(s=>[s.id,s]));
    const aMap=Object.fromEntries(assets.map(a=>[a.id,a]));
    const root=$('adminContent');clearNode(root);
    const page=element('div','red-page wifi-page');root.append(page);
    page.append(lanTabBar('wifi'));
    const hero=element('section','red-hero'),lead=element('div');
    lead.append(element('span','inv-eyebrow','MAREM TI · INFRAESTRUCTURA 3.2.2'),
      element('h2','','Redes inalámbricas WiFi'),
      element('p','','Documenta SSID, bandas, seguridad y equipos por sucursal. No almacena contraseñas ni verifica la conexión.'));
    const buttons=element('div','red-hero-actions');
    if(editable)buttons.append(action('+ Registrar red WiFi',()=>openForm(null),'btn-primary'));
    buttons.append(action('Actualizar',()=>goAdmin('redes'),'btn-small'));
    hero.append(lead,buttons);page.append(hero);
    const metrics=element('div','red-metrics');
    metrics.append(invCard('SSID registrados',result.total||0,'Registros documentales','blue'),
      invCard('Sucursales con WiFi',new Set(items.filter(x=>x.estado!=='BAJA').map(x=>x.sucursal_id)).size,'Con al menos un SSID','green'),
      invCard('Redes de clientes',items.filter(x=>x.perfil==='CLIENTES'&&x.estado!=='BAJA').length,'Perfiles de invitados','blue'),
      invCard('En revisión',items.filter(x=>x.estado==='EN_REVISION').length,'Por validar','amber'));
    page.append(metrics);
    if(result.limitado)page.append(element('p','red-alert','Listado parcial. Los registros anteriores permanecen en Sheets.'));
    const note=element('div','wifi-security-note');note.append(icon('shield'),element('span','',
      'Este catálogo NO guarda ni muestra claves WiFi. Evita pegarlas en observaciones o en el nombre de la red.'));page.append(note);
    const list=element('section','panel red-list');page.append(list);
    const head=element('div','red-heading'),txt=element('div');
    txt.append(element('span','inv-eyebrow','CATÁLOGO DE SSID'),element('h2','','Redes WiFi por sucursal'));
    const exportBtn=action('Exportar CSV (sin claves)',()=>wifiCsv(filtered,branches),'btn-small');
    head.append(txt,exportBtn);list.append(head);
    const filters=element('div','red-filters wifi-filters');
    const query=redInput('Buscar','q','',{placeholder:'SSID, sucursal, banda o perfil'});
    const branch=redSelect('Sucursal','sucursal',[['','Todas las sucursales'],...branches.map(b=>[b.id,b.nombre])],'');
    const profile=redSelect('Perfil','perfil',[['','Todos los perfiles'],...Object.entries(WIFI_PERFILES)],'');
    const statePick=redSelect('Estado documental','estado',[['','Todos los estados'],...Object.entries(LAN_ESTADOS)],'');
    filters.append(query,branch,profile,statePick);list.append(filters);
    const count=element('p','red-count'),tableHost=element('div');list.append(count,tableHost);
    let filtered=items;
    function renderList(){
      const q=query.querySelector('input').value.trim().toLowerCase(),
        b=branch.querySelector('select').value,p=profile.querySelector('select').value,
        status=statePick.querySelector('select').value;
      filtered=items.filter(x=>{
        const hay=[x.ssid,bmap[x.sucursal_id],WIFI_PERFILES[x.perfil],WIFI_BANDAS[x.banda],WIFI_SEGURIDAD[x.seguridad]].join(' ').toLowerCase();
        return (!q||hay.includes(q))&&(!b||x.sucursal_id===b)&&(!p||x.perfil===p)&&(!status||x.estado===status);
      });
      count.textContent=filtered.length+' red(es) WiFi visibles';clearNode(tableHost);
      if(!filtered.length){tableHost.append(element('div','inv-empty','Aún no hay redes WiFi para estos filtros.'));return;}
      const wrap=element('div','red-table-scroll'),table=element('table','red-table wifi-table');
      const thead=element('thead'),tr=element('tr');
      ['Sucursal','SSID / perfil','Seguridad','Banda','LAN / VLAN','Estado','Acción'].forEach(label=>tr.append(element('th','',label)));
      thead.append(tr);table.append(thead);const tbody=element('tbody');
      filtered.forEach(x=>{
        const row=element('tr');
        const s1=element('td','',bmap[x.sucursal_id]||'Sucursal no disponible');
        const s2=element('td');s2.append(element('strong','red-circuit',x.ssid),element('small','',WIFI_PERFILES[x.perfil]||x.perfil));
        const s3=element('td','',WIFI_SEGURIDAD[x.seguridad]||x.seguridad),s4=element('td','',WIFI_BANDAS[x.banda]||x.banda);
        const seg=segMap[x.segmento_id];
        const s5=element('td','',seg?(seg.nombre+(seg.tipo==='VLAN'?' · VLAN '+seg.vlan_id:'')):'Sin asociar');
        const s6=element('td');s6.append(element('span','wifi-state',LAN_ESTADOS[x.estado]||x.estado));
        const s7=element('td');s7.append(action('Ver ficha',()=>openDetail(x.id),'btn-small'));
        row.append(s1,s2,s3,s4,s5,s6,s7);tbody.append(row);
      });table.append(tbody);wrap.append(table);tableHost.append(wrap);
    }
    filters.querySelectorAll('input,select').forEach(el=>el.addEventListener(el.tagName==='INPUT'?'input':'change',renderList));renderList();
    function openForm(existing){
      if(!editable)return;
      const modal=showDetailModal(existing?'Editar red WiFi':'Registrar red WiFi','Documento técnico: no se guardan contraseñas');
      const card=element('section','panel wifi-form-card');modal.content.append(card);
      card.append(element('span','inv-eyebrow',existing?'MODIFICACIÓN CONTROLADA':'NUEVA RED INALÁMBRICA'),
        element('h2','',existing?'Editar SSID':'Registrar red inalámbrica'));
      const form=element('form','wifi-form');
      const branchBox=redSelect('Sucursal *','sucursal_id',branches.map(b=>[b.id,b.nombre]),existing?.sucursal_id||branches[0]?.id||'');
      const profileBox=redSelect('Tipo / perfil *','perfil',Object.entries(WIFI_PERFILES),existing?.perfil||'GERENCIA');
      const ssidBox=redInput('Nombre de red (SSID) *','ssid',existing?.ssid||'',{required:true,max:64,placeholder:'Nombre exacto de la red (máximo 32 bytes)'});
      const secBox=redSelect('Seguridad (sin contraseña)','seguridad',Object.entries(WIFI_SEGURIDAD),existing?.seguridad||'SIN_DEFINIR');
      const bandBox=redSelect('Banda de frecuencia','banda',Object.entries(WIFI_BANDAS),existing?.banda||'SIN_DEFINIR');
      const segmentBox=redSelect('LAN / VLAN asociada','segmento_id',[['','Sin asociar todavía']],'');
      const hiddenBox=redSelect('SSID oculto','oculta',[['NO','No'],['SI','Sí']],existing?.oculta||'NO');
      const statusBox=redSelect('Estado documental','estado',Object.entries(LAN_ESTADOS),existing?.estado||'EN_REVISION');
      const description=redInput('Observaciones técnicas (SIN contraseñas)','descripcion',existing?.descripcion||'',
        {textarea:true,max:650,placeholder:'Ej. Uso, segmentación o áreas cubiertas; nunca claves ni PSK'});
      const apBox=element('fieldset','wifi-devices wifi-span');
      apBox.append(element('legend','','Equipos inalámbricos vinculados (opcional)'));
      const apList=element('div','wifi-device-options');apBox.append(apList);
      const apNote=element('p','red-hint','Solo aparecen equipos de tipo RED del Inventario de esta sucursal.');apBox.append(apNote);
      form.append(branchBox,profileBox,ssidBox,secBox,bandBox,segmentBox,hiddenBox,statusBox,description,apBox);
      const selectBranch=branchBox.querySelector('select'),selectSegment=segmentBox.querySelector('select');
      const existingDeviceIds=String(existing?.activos_ids||'').split('|').filter(Boolean);
      let initialSegmentId=existing?.segmento_id||'';
      function updateRelations(){
        const branchId=selectBranch.value;
        const previousSegment=selectSegment.value||initialSegmentId;
        clearNode(selectSegment);
        [['','Sin asociar'],...segments.filter(s=>s.sucursal_id===branchId)
          .map(s=>[s.id,s.nombre+' · '+(s.tipo==='VLAN'?'VLAN '+s.vlan_id:'LAN')+' · '+s.subred_cidr])]
          .forEach(([id,label])=>{const opt=element('option','',label);opt.value=id;selectSegment.append(opt);});
        selectSegment.value=Array.from(selectSegment.options).some(o=>o.value===previousSegment)?previousSegment:'';
        clearNode(apList);
        const branchAssets=assets.filter(a=>a.sucursal_id===branchId);
        if(!branchAssets.length){apList.append(element('p','red-hint','Todavía no hay equipos RED asociados a esta sucursal.'));return;}
        branchAssets.forEach(a=>{
          const label=element('label','wifi-device-option'),input=element('input');
          input.type='checkbox';input.value=a.id;input.dataset.wifiAp='1';
          input.checked=existingDeviceIds.includes(a.id);
          label.append(input,element('span','',a.codigo+' · '+a.nombre+(a.ubicacion?' · '+a.ubicacion:'')));
          apList.append(label);
        });
      }
      selectBranch.addEventListener('change',()=>{existingDeviceIds.length=0;initialSegmentId='';selectSegment.value='';updateRelations();});
      updateRelations();
      const feedback=element('p','lan-form-error wifi-span');feedback.hidden=true;
      feedback.setAttribute('role','alert');feedback.setAttribute('aria-live','assertive');
      const foot=element('div','red-form-actions wifi-span'),save=element('button','btn btn-primary',existing?'Guardar cambios':'Registrar WiFi');
      save.type='submit';foot.append(save,action('Cancelar',closeDetailModal,'btn-small'));
      form.append(feedback,foot);
      function clearError(){feedback.hidden=true;feedback.textContent='';}
      form.addEventListener('input',clearError);form.addEventListener('change',clearError);
      form.addEventListener('submit',async ev=>{
        ev.preventDefault();clearError();
        const payload=Object.fromEntries(new FormData(form).entries());
        payload.activos_ids=Array.from(form.querySelectorAll('[data-wifi-ap]:checked')).map(el=>el.value);
        if(existing)payload.version=existing.actualizado_en;
        if(new Blob([String(payload.ssid||'')]).size>32){feedback.textContent='El SSID no puede superar 32 bytes UTF-8.';feedback.hidden=false;return;}
        setBusy(save,true,'Guardando…');
        try{
          await (existing?wifiCall('editar',state.token,existing.id,payload):wifiCall('crear',state.token,payload));
          toast(existing?'Red WiFi actualizada.':'Red WiFi registrada correctamente.');
          await goAdmin('redes');
        }catch(err){
          feedback.textContent=err?.message||'No fue posible guardar la red WiFi.';
          feedback.hidden=false;feedback.scrollIntoView({block:'nearest'});cleanError(err);
        }finally{if(save.isConnected)setBusy(save,false,existing?'Guardar cambios':'Registrar WiFi');}
      });card.append(form);
    }
    async function openDetail(id){
      const modal=showDetailModal('Ficha de red WiFi','SSID, seguridad y vínculos técnicos');
      const host=element('div','wifi-detail');modal.content.append(host);
      host.append(element('p','red-hint','Consultando red inalámbrica…'));
      let data;try{data=await wifiCall('detalle',state.token,id);}catch(err){if(host.isConnected){clearNode(host);cleanError(err);}return;}
      if(state.page!=='redes'||state.redTab!=='wifi'||!modal.dialog.isConnected||!host.isConnected)return;
      const x=data.red;clearNode(host);
      const head=element('div','red-heading'),title=element('div');
      title.append(element('span','inv-eyebrow','FICHA TÉCNICA · WIFI'),element('h2','',x.ssid),
        element('p','red-hint',(bmap[x.sucursal_id]||'Sucursal no disponible')+' · '+(WIFI_PERFILES[x.perfil]||x.perfil)));
      const tools=element('div','red-form-actions');tools.append(element('span','wifi-state',LAN_ESTADOS[x.estado]||x.estado));
      if(editable)tools.append(action('Editar red',()=>openForm(x),'btn-primary'));
      tools.append(action('Cerrar ficha',closeDetailModal,'btn-small'));head.append(title,tools);host.append(head);
      const segment=segMap[x.segmento_id],linked=String(x.activos_ids||'').split('|').filter(Boolean);
      const facts=element('div','red-facts');
      [['Sucursal',bmap[x.sucursal_id]],['SSID',x.ssid],['Perfil',WIFI_PERFILES[x.perfil]],
        ['Seguridad',WIFI_SEGURIDAD[x.seguridad]],['Banda',WIFI_BANDAS[x.banda]],
        ['LAN / VLAN',segment?segment.nombre+(segment.tipo==='VLAN'?' · VLAN '+segment.vlan_id:''):'Sin asociar'],
        ['SSID oculto',x.oculta==='SI'?'Sí':'No'],['Equipos vinculados',String(linked.length)],
        ['Estado documental',LAN_ESTADOS[x.estado]],['Registro',redFecha(x.creado_en)],['Última modificación',redFecha(x.actualizado_en)]]
        .forEach(([label,value])=>facts.append(redField(label,value)));
      host.append(facts);
      if(linked.length){
        const equip=element('section','red-subsection');equip.append(element('h3','','Equipos de Inventario vinculados'));
        linked.forEach(assetId=>{
          const a=aMap[assetId];equip.append(element('p','wifi-linked',a?a.codigo+' · '+a.nombre:'Equipo no disponible o trasladado'));
        });host.append(equip);
      }
      if(x.descripcion){const note=element('div','red-note');note.append(element('strong','','Observaciones'),element('p','',x.descripcion));host.append(note);}
      const hist=element('section','red-subsection');hist.append(element('h3','','Historial administrativo'));
      if(!data.historial.length)hist.append(element('p','red-hint','No hay movimientos todavía.'));
      data.historial.forEach(ev=>{
        const item=element('div','inv-event'),top=element('div','inv-event-top');
        top.append(element('strong','',ev.accion),element('small','',redFecha(ev.fecha)+' · '+ev.actor));
        item.append(top,element('p','',ev.detalle));hist.append(item);
      });host.append(hist);
    }
  }

  // MAREM TI 3.3 · Editor visual: nueve diagramas independientes, uno por sucursal.
  // No administra IP, DHCP ni credenciales. No comunica ni modifica dispositivos.
  const TOPO_TYPES=[
    ['INTERNET','Internet / nube','☁'],['FIREWALL','Firewall','⬡'],
    ['ROUTER','Router','◉'],['SWITCH','Switch','⇄'],
    ['AP','Punto de acceso','⌁'],['PC','Computadora','▣'],
    ['IMPRESORA','Impresora','▤'],['CAMARA','Cámara','◈'],
    ['NVR','DVR / NVR','▥'],['SERVIDOR','Servidor','▦'],
    ['POS','Terminal POS','▣'],['OTRO','Otro','◇']
  ];
  // Lienzo ampliado: coordenadas antiguas se conservan sin migración.
  const TOPO_WIDTH=2400, TOPO_HEIGHT=1400;
  const TOPO_EDGES=[['UTP','Cable UTP'],['FIBRA','Fibra óptica'],['WIFI','Inalámbrico'],['OTRO','Otro']];
  const TOPO_COLORS={INTERNET:'#60c9fc',FIREWALL:'#ffce8c',ROUTER:'#7bd2f4',SWITCH:'#60dbbc',AP:'#b39fff',PC:'#82b8fd',IMPRESORA:'#94c9db',CAMARA:'#efb4ca',NVR:'#9cb7fa',SERVIDOR:'#86d8bd',POS:'#ffc78e',OTRO:'#bac8d8'};
  function topoCall(accion,...args){
    return new Promise((resolve,reject)=>{
      mtHttpBridge("mtTopoPuente",accion,args).then(resolve,reject);
    });
  }
  function topoInfoType(type){return TOPO_TYPES.find(t=>t[0]===type)||TOPO_TYPES[TOPO_TYPES.length-1];}
  function topoSvg(tag,attrs){
    const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
    Object.entries(attrs||{}).forEach(([k,v])=>node.setAttribute(k,String(v)));
    return node;
  }
  async function renderTopologias(){
    const result=await topoCall('listar',state.token);
    if(state.page!=='redes'||state.redTab!=='topologias'||!state.user)return;
    const root=$('adminContent');clearNode(root);
    const page=element('div','topo-page');root.append(page);
    page.append(lanTabBar('topologias'));
    const header=element('section','topo-hero');
    const headerCopy=element('div');headerCopy.append(
      element('span','inv-eyebrow','MAREM TI 3.3 · DOCUMENTACIÓN VISUAL'),
      element('h2','','Topologías de red por sucursal'),
      element('p','','Nueve diagramas independientes. Arrastra dispositivos y dibuja conexiones manualmente. Sin direcciones IP ni integración con DHCP.'));
    header.append(headerCopy,action('Actualizar',()=>goAdmin('redes'),'btn-small'));
    page.append(header);
    const sitios=Array.isArray(result.sitios)?result.sitios:[];
    const kpis=element('div','topo-metrics');
    kpis.append(invCard('Sucursales',sitios.length,'Una topología por sitio','blue'),
      invCard('Diagramas guardados',sitios.filter(s=>s.guardado).length,'Documentación disponible','green'),
      invCard('Pendientes',sitios.filter(s=>!s.guardado).length,'Sin diagrama guardado','amber'));
    page.append(kpis);
    const intro=element('p','topo-hint','El diagrama es únicamente visual. Para equipos móviles o DHCP no hace falta registrar direcciones IP.');page.append(intro);
    const cards=element('div','topo-sites');page.append(cards);
    sitios.forEach(s=>{
      const card=element('article','topo-site-card');
      const mark=element('div','topo-site-icon');mark.append(icon('network'));
      const info=element('div','topo-site-copy');info.append(element('h3','',s.sucursal),element('p','',s.guardado?s.nombre:'Aún no has guardado un diagrama'));
      const meta=element('div','topo-site-meta');meta.append(
        element('span','topo-site-badge '+(s.guardado?'is-saved':'is-empty'),s.guardado?'Guardado':'Sin guardar'),
        element('span','',s.nodos+' equipos · '+s.enlaces+' conexiones'));
      info.append(meta);
      const btn=action(s.guardado?'Abrir diagrama':'Crear diagrama',()=>topoOpenEditor(s.sucursal_id),'btn-primary');
      card.append(mark,info,btn);cards.append(card);
    });
  }
  async function topoOpenEditor(sucursalId){
    if(!state.user)return;
    let data;
    try{data=await topoCall('detalle',state.token,sucursalId);}catch(e){cleanError(e);return;}
    if(state.page!=='redes'||state.redTab!=='topologias')return;
    const canEdit=state.user.rol==='ADMIN_TI';
    const doc={nombre:data.nombre,nodos:(data.nodos||[]).map(n=>({...n})),enlaces:(data.enlaces||[]).map(x=>({...x})),version:data.version};
    let dirty=false,selected=null,mode='select',first=null,zoom=0.8,saving=false;
    const overlay=element('div','topo-editor-overlay');
    const dialog=element('section','topo-editor-dialog');dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');
    dialog.setAttribute('aria-label','Editor de topologías de red');
    const top=element('header','topo-editor-head');
    const topTitle=element('div');topTitle.append(element('small','',data.sucursal+' · TOPOLOGÍA DOCUMENTAL'),element('strong','','Diseñador de topologías'));
    const commands=element('div','topo-editor-actions');
    const save=action('Guardar diagrama',()=>saveDoc(),'btn-primary');
    const png=action('Exportar PNG',()=>exportPng(),'btn-small');
    const close=action('Cerrar',()=>closeEditor(),'btn-small');
    if(canEdit)commands.append(save);
    commands.append(png,close);top.append(topTitle,commands);dialog.append(top);
    const msg=element('div','topo-editor-msg');msg.setAttribute('role','status');dialog.append(msg);
    const layout=element('div','topo-editor-layout');dialog.append(layout);
    const left=element('aside','topo-palette');
    left.append(element('h3','','Dispositivos'),element('p','',canEdit?'Agrega equipos al lienzo con un clic.':'Vista de solo lectura.'));
    const typeGrid=element('div','topo-type-grid');
    TOPO_TYPES.forEach(([kind,label,glyph])=>{
      const b=element('button','topo-type-button');b.type='button';b.disabled=!canEdit;
      b.append(element('span','topo-type-glyph',glyph),element('span','',label));
      b.addEventListener('click',()=>addNode(kind));typeGrid.append(b);
    });left.append(typeGrid);
    const linkTools=element('div','topo-link-tools');linkTools.append(element('h3','','Conexiones'));
    const linkType=element('select','topo-mini-select');
    TOPO_EDGES.forEach(([id,label])=>{const o=element('option','',label);o.value=id;linkType.append(o);});
    linkType.disabled=!canEdit;
    const connect=action('Conectar dos equipos',()=>{
      if(!canEdit)return;
      if(mode==='connect'){mode='select';first=null;}else{mode='connect';first=null;}
      drawAll();
    },'btn-small');connect.disabled=!canEdit;
    linkTools.append(linkType,connect,element('p','', 'Selecciona equipo A y luego equipo B.'));
    left.append(linkTools);
    const center=element('div','topo-work');
    const workTop=element('div','topo-work-top');
    const nameField=element('input','topo-diagram-name');nameField.value=doc.nombre;nameField.maxLength=75;
    nameField.setAttribute('aria-label','Nombre del diagrama');nameField.disabled=!canEdit;
    nameField.addEventListener('input',()=>{doc.nombre=nameField.value;markDirty();});
    const controls=element('div','topo-zoom');
    const zoomOut=action('−',()=>setZoom(zoom-0.15),'btn-small');
    const zoomIn=action('+',()=>setZoom(zoom+0.15),'btn-small');
    const resetZoom=action('100%',()=>setZoom(1),'btn-small');
    const fit=action('Ajustar',()=>fitToView(),'btn-small');
    const wide=action('Ampliar área',()=>toggleWide(),'btn-small topo-wide-toggle');
    controls.append(zoomOut,resetZoom,zoomIn,fit,wide);workTop.append(nameField,controls);center.append(workTop);
    const viewport=element('div','topo-viewport');viewport.tabIndex=0;
    viewport.setAttribute('aria-label','Lienzo interactivo, desplazable.');
    const scaler=element('div','topo-scaler');
    const board=element('div','topo-board');
    const svg=topoSvg('svg',{class:'topo-link-svg',viewBox:'0 0 '+TOPO_WIDTH+' '+TOPO_HEIGHT,preserveAspectRatio:'none'});
    board.append(svg);scaler.append(board);viewport.append(scaler);center.append(viewport);
    const help=element('p','topo-work-help','Lienzo ampliado de 2400 × 1400. Arrastra equipos y usa las barras de desplazamiento. «Ampliar área» oculta los paneles laterales.');
    center.append(help);
    const right=element('aside','topo-inspector');right.append(element('h3','','Propiedades'));
    const inspector=element('div','topo-inspector-body');right.append(inspector);
    layout.append(left,center,right);overlay.append(dialog);document.body.append(overlay);
    document.body.classList.add('topo-body-lock');
    const previous=document.activeElement;
    const onKey=(ev)=>{
      if(!overlay.isConnected)return;
      if(ev.key==='Escape'){
        if(mode==='connect'){mode='select';first=null;drawAll();}
        else closeEditor();
      }else if((ev.key==='Delete'||ev.key==='Backspace') && selected && canEdit &&
        !['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)){
        ev.preventDefault();removeSelected();
      }
    };
    document.addEventListener('keydown',onKey,true);
    nameField.focus({preventScroll:true});
    setZoom(zoom);drawAll();
    function alertInline(text,bad){msg.textContent=text;msg.classList.toggle('is-error',!!bad);}
    function markDirty(){dirty=true;alertInline('Cambios pendientes de guardar.',false);}
    function closeEditor(){
      if(saving)return;
      if(dirty&&!window.confirm('Hay cambios sin guardar. ¿Cerrar y descartarlos?'))return;
      document.removeEventListener('keydown',onKey,true);
      overlay.remove();document.body.classList.remove('topo-body-lock');
      if(previous && previous.isConnected)previous.focus({preventScroll:true});
      if(state.page==='redes'&&state.redTab==='topologias')goAdmin('redes');
    }
    function setZoom(v){
      zoom=Math.max(.25,Math.min(1.5,Math.round(v*100)/100));
      scaler.style.width=Math.round(TOPO_WIDTH*zoom)+'px';
      scaler.style.height=Math.round(TOPO_HEIGHT*zoom)+'px';
      board.style.transform='scale('+zoom+')';
      resetZoom.textContent=Math.round(zoom*100)+'%';
    }
    function fitToView(){
      const w=viewport.clientWidth-24, h=viewport.clientHeight-24;
      if(w<=0||h<=0)return;
      setZoom(Math.min(1,w/TOPO_WIDTH,h/TOPO_HEIGHT));
      viewport.scrollLeft=0;viewport.scrollTop=0;
    }
    function toggleWide(){
      const isWide=layout.classList.toggle('is-wide');
      wide.textContent=isWide?'Mostrar paneles':'Ampliar área';
      // Preserva el zoom y las posiciones al cambiar el área visible.
      setZoom(zoom);
    }
    function addNode(tipo){
      if(doc.nodos.length>=90)return alertInline('Límite de 90 dispositivos por diagrama.',true);
      let id;do{id='N'+Math.random().toString(36).slice(2,12).toUpperCase().padEnd(8,'0').slice(0,10);}while(doc.nodos.some(n=>n.id===id));
      const count=doc.nodos.filter(n=>n.tipo===tipo).length+1;
      const base=topoInfoType(tipo)[1];
      const n={id,tipo,nombre:base+' '+count,
        x:Math.min(TOPO_WIDTH-90,185+(doc.nodos.length%10)*210),
        y:Math.min(TOPO_HEIGHT-65,140+Math.floor(doc.nodos.length/10)*135)};
      doc.nodos.push(n);selected={kind:'node',id};mode='select';first=null;markDirty();drawAll();
      viewport.scrollLeft=Math.max(0,n.x*zoom-viewport.clientWidth/2);
      viewport.scrollTop=Math.max(0,n.y*zoom-viewport.clientHeight/2);
    }
    function drawAll(){
      clearNode(svg);
      const lookup=new Map(doc.nodos.map(n=>[n.id,n]));
      doc.enlaces.forEach((edge,i)=>{
        const a=lookup.get(edge.a),b=lookup.get(edge.b);if(!a||!b)return;
        const line=topoSvg('line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,
          class:'topo-line '+(edge.tipo==='WIFI'?'is-wireless':'')+(selected?.kind==='link'&&selected.index===i?' is-selected':''),
          stroke:edge.tipo==='FIBRA'?'#ffcb77':edge.tipo==='WIFI'?'#c09aff':'#5db2dd'});
        line.addEventListener('click',e=>{e.stopPropagation();selected={kind:'link',index:i};drawAll();});
        svg.append(line);
        if(edge.etiqueta){
          const text=topoSvg('text',{x:(a.x+b.x)/2,y:(a.y+b.y)/2-8,class:'topo-edge-label','text-anchor':'middle'});
          text.textContent=edge.etiqueta;svg.append(text);
        }
      });
      board.querySelectorAll('.topo-device').forEach(n=>n.remove());
      doc.nodos.forEach(n=>{
        const type=topoInfoType(n.tipo),item=element('button','topo-device');item.type='button';
        item.style.left=n.x+'px';item.style.top=n.y+'px';item.style.setProperty('--node-color',TOPO_COLORS[n.tipo]||'#9fcbdb');
        if(selected?.kind==='node'&&selected.id===n.id)item.classList.add('is-selected');
        if(mode==='connect'&&first===n.id)item.classList.add('is-connecting');
        const symbol=element('span','topo-device-icon',type[2]);
        item.append(symbol,element('strong','',n.nombre),element('small','',type[1]));
        item.title=n.nombre+' · '+type[1];
        item.addEventListener('pointerdown',e=>handleDown(e,n,item));
        board.append(item);
      });
      connect.textContent=mode==='connect'?'Cancelar conexión':'Conectar dos equipos';
      connect.classList.toggle('topo-active',mode==='connect');
      drawInspector();
    }
    function handleDown(ev,n,el){
      if(ev.button!==0&&ev.pointerType==='mouse')return;
      ev.stopPropagation();
      if(mode==='connect'&&canEdit){
        if(!first){first=n.id;selected={kind:'node',id:n.id};alertInline('Selecciona el segundo equipo para conectarlo.',false);drawAll();return;}
        if(first===n.id){first=null;drawAll();return;}
        if(doc.enlaces.some(e=>(e.a===first&&e.b===n.id)||(e.b===first&&e.a===n.id)))
          alertInline('Estos equipos ya están conectados.',true);
        else if(doc.enlaces.length>=180)alertInline('Límite de 180 conexiones.',true);
        else {doc.enlaces.push({a:first,b:n.id,tipo:linkType.value,etiqueta:''});markDirty();}
        first=null;mode='select';selected={kind:'node',id:n.id};drawAll();return;
      }
      selected={kind:'node',id:n.id};drawInspector();
      if(!canEdit){drawAll();return;}
      const pointerId=ev.pointerId,startX=ev.clientX,startY=ev.clientY,initX=n.x,initY=n.y;
      el.setPointerCapture(pointerId);let moved=false;
      const move=e=>{
        if(e.pointerId!==pointerId)return;
        const nx=Math.max(76,Math.min(TOPO_WIDTH-76,initX+(e.clientX-startX)/zoom));
        const ny=Math.max(46,Math.min(TOPO_HEIGHT-46,initY+(e.clientY-startY)/zoom));
        if(Math.abs(nx-initX)+Math.abs(ny-initY)>1)moved=true;
        n.x=Math.round(nx);n.y=Math.round(ny);
        el.style.left=n.x+'px';el.style.top=n.y+'px';
        // Reconstruye únicamente las líneas mientras se arrastra.
        const lookup=new Map(doc.nodos.map(x=>[x.id,x]));
        Array.from(svg.querySelectorAll('.topo-line')).forEach((line,i)=>{
          const edge=doc.enlaces[i],a=lookup.get(edge.a),b=lookup.get(edge.b);
          if(a&&b){line.setAttribute('x1',a.x);line.setAttribute('y1',a.y);line.setAttribute('x2',b.x);line.setAttribute('y2',b.y);}
        });
      };
      const end=e=>{
        if(e.pointerId!==pointerId)return;
        el.removeEventListener('pointermove',move);el.removeEventListener('pointerup',end);el.removeEventListener('pointercancel',end);
        try{el.releasePointerCapture(pointerId);}catch(_e){}
        if(moved)markDirty();drawAll();
      };
      el.addEventListener('pointermove',move);el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end);
    }
    board.addEventListener('click',e=>{
      if(e.target===board||e.target===svg){selected=null;drawInspector();}
    });
    function drawInspector(){
      clearNode(inspector);
      if(!selected){inspector.append(element('p','topo-inspector-hint',mode==='connect'?'Elige el primer equipo en el lienzo.':'Selecciona un equipo o una conexión.'));return;}
      if(selected.kind==='node'){
        const n=doc.nodos.find(x=>x.id===selected.id);if(!n)return;
        inspector.append(element('p','topo-inspector-type',topoInfoType(n.tipo)[1]));
        const lab=element('label','', 'Nombre del equipo'),input=element('input');
        input.value=n.nombre;input.maxLength=60;input.disabled=!canEdit;
        lab.append(input);inspector.append(lab);
        if(canEdit){
          const change=action('Aplicar nombre',()=>{
            const val=input.value.trim();if(!val)return alertInline('El nombre del equipo no puede estar vacío.',true);
            n.nombre=val;markDirty();drawAll();
          },'btn-small');
          inspector.append(change,action('Eliminar equipo',removeSelected,'btn-small topo-danger'));
        }
        inspector.append(element('p','topo-inspector-hint','Posición: '+n.x+' × '+n.y));
      }else{
        const e=doc.enlaces[selected.index];if(!e)return;
        inspector.append(element('p','topo-inspector-type','Conexión'));
        const label=element('label','', 'Tipo de conexión'),select=element('select');
        TOPO_EDGES.forEach(([k,t])=>{const o=element('option','',t);o.value=k;select.append(o);});
        select.value=e.tipo;select.disabled=!canEdit;label.append(select);inspector.append(label);
        const lab=element('label','', 'Etiqueta opcional'),input=element('input');
        input.value=e.etiqueta||'';input.maxLength=45;input.disabled=!canEdit;lab.append(input);inspector.append(lab);
        if(canEdit){
          inspector.append(action('Aplicar cambios',()=>{
            e.tipo=select.value;e.etiqueta=input.value.trim();markDirty();drawAll();
          },'btn-small'),action('Eliminar conexión',removeSelected,'btn-small topo-danger'));
        }
      }
    }
    function removeSelected(){
      if(!selected||!canEdit)return;
      if(selected.kind==='node'){
        doc.nodos=doc.nodos.filter(n=>n.id!==selected.id);
        doc.enlaces=doc.enlaces.filter(e=>e.a!==selected.id&&e.b!==selected.id);
      }else if(selected.kind==='link')doc.enlaces.splice(selected.index,1);
      selected=null;markDirty();drawAll();
    }
    async function saveDoc(){
      if(saving)return;
      const nombre=doc.nombre.trim();
      if(nombre.length<3)return alertInline('Escribe un nombre de al menos tres caracteres.',true);
      if(doc.nodos.length===0)return alertInline('Agrega al menos un equipo antes de guardar.',true);
      saving=true;save.disabled=true;save.textContent='Guardando…';
      try{
        const res=await topoCall('guardar',state.token,data.sucursal_id,{
          nombre,nodos:doc.nodos,enlaces:doc.enlaces,version:doc.version
        });
        doc.version=res.version;dirty=false;
        alertInline('Guardado correctamente: '+res.equipos+' equipos y '+res.conexiones+' conexiones.',false);
      }catch(e){alertInline(e.message,true);}
      finally{saving=false;save.disabled=false;save.textContent='Guardar diagrama';}
    }
    function exportPng(){
      // PNG ajustado a los equipos: ampliar el área de trabajo no añade márgenes vacíos.
      const pad=82, header=88;
      const minX=doc.nodos.length?Math.min(...doc.nodos.map(n=>n.x-74)):0;
      const maxX=doc.nodos.length?Math.max(...doc.nodos.map(n=>n.x+74)):760;
      const minY=doc.nodos.length?Math.min(...doc.nodos.map(n=>n.y-43)):0;
      const maxY=doc.nodos.length?Math.max(...doc.nodos.map(n=>n.y+43)):430;
      const cv=document.createElement('canvas');
      cv.width=Math.ceil(Math.max(660,maxX-minX+pad*2));
      cv.height=Math.ceil(Math.max(390,maxY-minY+pad*2+header));
      const ctx=cv.getContext('2d');
      if(!ctx)return alertInline('No se pudo crear la imagen PNG.',true);
      ctx.fillStyle='#071b30';ctx.fillRect(0,0,cv.width,cv.height);
      ctx.fillStyle='#e8f8ff';ctx.font='bold 25px Arial';ctx.textAlign='left';
      ctx.fillText(doc.nombre.slice(0,65),32,36);
      ctx.font='15px Arial';ctx.fillStyle='#94c4dc';
      ctx.fillText(data.sucursal+' · MAREM TI · Diagrama visual',32,61);
      ctx.save();ctx.translate(pad-minX,header+pad-minY);
      const map=new Map(doc.nodos.map(n=>[n.id,n]));
      doc.enlaces.forEach(e=>{const a=map.get(e.a),b=map.get(e.b);if(!a||!b)return;
        ctx.beginPath();ctx.strokeStyle=e.tipo==='FIBRA'?'#ffcb77':e.tipo==='WIFI'?'#c09aff':'#60b9e5';
        ctx.lineWidth=3;ctx.setLineDash(e.tipo==='WIFI'?[10,7]:[]);
        ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.setLineDash([]);
        if(e.etiqueta){ctx.font='13px Arial';ctx.fillStyle='#e2f6ff';ctx.textAlign='center';
          ctx.fillText(e.etiqueta,(a.x+b.x)/2,(a.y+b.y)/2-10);}
      });
      doc.nodos.forEach(n=>{ctx.fillStyle='#0e3555';ctx.strokeStyle=TOPO_COLORS[n.tipo]||'#74ccfa';ctx.lineWidth=2;
        ctx.beginPath();ctx.roundRect(n.x-67,n.y-36,134,72,12);ctx.fill();ctx.stroke();
        ctx.fillStyle='#ffffff';ctx.font='bold 14px Arial';ctx.textAlign='center';
        const text=n.nombre.length>19?n.nombre.slice(0,17)+'…':n.nombre;
        ctx.fillText(text,n.x,n.y+3);ctx.fillStyle='#aad1e7';ctx.font='11px Arial';
        ctx.fillText(topoInfoType(n.tipo)[1],n.x,n.y+21);
      });
      ctx.restore();
      const a=document.createElement('a');
      a.download='MAREM_TI_Topologia_'+data.sucursal.replace(/\s+/g,'_')+'.png';
      a.href=cv.toDataURL('image/png');document.body.append(a);a.click();a.remove();
    }
  }

  async function renderRedes(){
    if(state.redTab==='topologias')return renderTopologias();
    if(state.redTab==='lan')return renderInfraLan();
    if(state.redTab==='wifi')return renderWifi();
    const data=await redCall('listar',state.token);
    if(state.page!=='redes'||['lan','wifi','topologias'].includes(state.redTab)||!state.user)return;
    const editable=state.user.rol==='ADMIN_TI';
    const enlaces=Array.isArray(data.enlaces)?data.enlaces:[];
    const branches=Array.isArray(data.sucursales)?data.sucursales:[];
    const providers=Array.isArray(data.proveedores)?data.proveedores:[];
    const assets=Array.isArray(data.activos)?data.activos:[];
    const bmap=Object.fromEntries(branches.map(b=>[b.id,b.nombre]));
    const pmap=Object.fromEntries(providers.map(p=>[p.id,p.nombre]));
    const amap=Object.fromEntries(assets.map(a=>[a.id,a]));
    const root=$('adminContent');clearNode(root);
    const page=element('div','red-page');root.append(page);
    page.append(lanTabBar('enlaces'));
    const hero=element('section','red-hero'),copy=element('div');
    copy.append(element('span','inv-eyebrow','DOCUMENTACIÓN DE INFRAESTRUCTURA · MAREM TI'),
      element('h2','','Redes y enlaces'),
      element('p','','Administra circuitos principales y de respaldo, proveedores e incidencias por sucursal. Estado manual; no es monitoreo en tiempo real.'));
    const heroActions=element('div','red-hero-actions');
    if(editable){
      heroActions.append(action('+ Registrar enlace',()=>showLinkForm(null),'btn-primary'));
      heroActions.append(action('+ Proveedor',()=>showProviderForm(null),'btn-small'));
    }
    heroActions.append(action('Actualizar',()=>goAdmin('redes'),'btn-small'));
    hero.append(copy,heroActions);page.append(hero);
    // Las fichas y formularios se presentan en ventanas flotantes.
    const sitios=new Set(enlaces.map(x=>x.sucursal_id));
    const metric=element('div','red-metrics');
    metric.append(invCard('Enlaces registrados',data.total,'Todos los circuitos','blue'),
      invCard('Sucursales con enlaces',sitios.size,'Sitios documentados','green'),
      invCard('Principales',enlaces.filter(x=>x.tipo==='PRINCIPAL').length,'Conexiones primarias','blue'),
      invCard('Respaldos',enlaces.filter(x=>x.tipo==='BACKUP').length,'Conexiones secundarias','amber'));
    page.append(metric);
    if(data.limitado)page.append(element('p','red-hint','Listado parcial: los registros anteriores se conservan en Google Sheets.'));
    const listado=element('section','panel red-list');page.append(listado);
    const heading=element('div','red-heading');heading.append(element('div','',undefined),action('Exportar CSV',()=>redCsv(filtered,branches,providers),'btn-small'));
    heading.firstChild.append(element('span','inv-eyebrow','CATÁLOGO DE CIRCUITOS'),element('h2','','Enlaces por sucursal'));
    listado.append(heading);
    const filter=element('div','red-filters');
    const query=redInput('Buscar enlace','q','',{placeholder:'Circuito, sucursal o proveedor'});
    const branchFilter=redSelect('Sucursal','sucursal',[['','Todas las sucursales'],...branches.map(x=>[x.id,x.nombre])],'');
    const typeFilter=redSelect('Tipo','tipo',[['','Principal y respaldo'],...Object.entries(RED_TIPOS)],'');
    const statusFilter=redSelect('Estado administrativo','estado',[['','Todos los estados'],...Object.entries(RED_ESTADOS)],'');
    filter.append(query,branchFilter,typeFilter,statusFilter);listado.append(filter);
    const count=element('p','red-count'),rowsHost=element('div','red-table-holder');listado.append(count,rowsHost);
    const details=element('div','red-detail-host');
    let filtered=enlaces;
    function tableRows(){
      const q=query.querySelector('input').value.trim().toLowerCase();
      const s=branchFilter.querySelector('select').value,t=typeFilter.querySelector('select').value,e=statusFilter.querySelector('select').value;
      filtered=enlaces.filter(r=>{
        const hay=[r.circuito,bmap[r.sucursal_id],pmap[r.proveedor_id],r.tipo,r.tecnologia,r.ip_publica].join(' ').toLowerCase();
        return (!q||hay.includes(q))&&(!s||r.sucursal_id===s)&&(!t||r.tipo===t)&&(!e||r.estado===e);
      });
      count.textContent=filtered.length+' enlace(s) visibles'+(data.limitado?' · listado parcial':'');
      clearNode(rowsHost);
      if(!filtered.length){rowsHost.append(element('div','inv-empty','No hay enlaces que coincidan con los filtros.'));return;}
      const table=element('table','red-table');
      const head=element('thead'),line=element('tr');
      ['Sucursal / tipo','Circuito','Proveedor','Tecnología / velocidad','Estado manual','Incidencias','Acción'].forEach(h=>line.append(element('th','',h)));
      head.append(line);table.append(head);
      const body=element('tbody');
      filtered.forEach(r=>{
        const tr=element('tr');
        const c1=element('td');c1.append(element('strong','',bmap[r.sucursal_id]||'Sucursal no disponible'),element('small','',RED_TIPOS[r.tipo]||r.tipo));
        const c2=element('td','',r.circuito);c2.classList.add('red-circuit');
        const c3=element('td','',pmap[r.proveedor_id]||'Sin proveedor');
        const c4=element('td');c4.append(element('strong','',RED_TEC[r.tecnologia]||r.tecnologia),
          element('small','',r.bajada_mbps&&r.subida_mbps?r.bajada_mbps+' / '+r.subida_mbps+' Mbps':'Velocidad pendiente'));
        const c5=element('td');c5.append(redStatus(r.estado));
        const c6=element('td','',r.incidenciasAbiertas?String(r.incidenciasAbiertas)+' abierta(s)':'—');
        const c7=element('td');c7.append(action('Ver ficha',()=>openLink(r.id),'btn-small'));
        tr.append(c1,c2,c3,c4,c5,c6,c7);body.append(tr);
      });table.append(body);const scroll=element('div','red-table-scroll');scroll.append(table);rowsHost.append(scroll);
    }
    filter.querySelectorAll('input,select').forEach(x=>x.addEventListener(x.tagName==='INPUT'?'input':'change',tableRows));
    tableRows();
    const provPanel=element('section','panel red-providers');
    const provTitle=element('div','red-heading');provTitle.append(element('h2','','Directorio de proveedores'));
    if(editable&&providers.length)provTitle.append(action('Gestionar proveedores',()=>showProviderSelector(),'btn-small'));
    provPanel.append(provTitle);
    if(!providers.length){provPanel.append(element('p','red-hint','Aún no hay proveedores. Puedes registrar Movistar u otro proveedor desde esta sección.'));}
    else {
      const grid=element('div','red-provider-grid');
      providers.forEach(p=>{
        const card=element('div','red-provider-card');
        card.append(element('strong','',p.nombre),element('small','',p.activo==='SI'?'Activo':'Inactivo'));
        if(p.contacto)card.append(element('p','',p.contacto));
        if(p.correo)card.append(element('p','',p.correo));
        if(p.telefono)card.append(element('p','',p.telefono));
        grid.append(card);
      });provPanel.append(grid);
    }
    page.append(provPanel);
    if(state.redOpenId){const id=state.redOpenId;state.redOpenId='';openLink(id);}

    function mountForm(card){const modal=showDetailModal('Gestión de redes','Información de enlaces y proveedores');modal.content.append(card);}
    function showProviderSelector(){
      const card=element('section','panel red-form-card');card.append(element('h2','','Editar proveedor'));
      const opts=providers.map(p=>[p.id,p.nombre]);const select=redSelect('Proveedor','id',opts,opts[0]?.[0]||'');
      card.append(select,action('Abrir formulario',()=>{
        const p=providers.find(x=>x.id===select.querySelector('select').value);showProviderForm(p);
      },'btn-primary'),action('Cancelar',closeDetailModal,'btn-small'));
      mountForm(card);
    }
    function showProviderForm(p){
      if(!editable)return;
      const card=element('section','panel red-form-card');card.append(element('span','inv-eyebrow',p?'ACTUALIZACIÓN DE CONTACTO':'DIRECTORIO DE SOPORTE'),
        element('h2','',p?'Editar proveedor':'Registrar proveedor'));
      const form=element('form','red-form');
      const fields=[
        redInput('Nombre del proveedor *','nombre',p?.nombre||'',{required:true,min:3,max:100}),
        redInput('Nombre de contacto','contacto',p?.contacto||'',{max:100}),
        redInput('Teléfono de soporte','telefono',p?.telefono||'',{max:50}),
        redInput('Correo de soporte','correo',p?.correo||'',{type:'email',max:120}),
        redSelect('Estado','activo',[['SI','Activo'],['NO','Inactivo']],p?.activo||'SI'),
        redInput('Observaciones (sin credenciales)','observaciones',p?.observaciones||'',{textarea:true,max:600})
      ];
      fields.forEach(x=>form.append(x));
      const row=element('div','red-form-actions'),save=element('button','btn btn-primary',p?'Guardar proveedor':'Registrar proveedor');save.type='submit';
      row.append(save,action('Cancelar',closeDetailModal,'btn-small'));form.append(row);
      form.addEventListener('submit',async e=>{
        e.preventDefault();setBusy(save,true,'Guardando…');
        const formData=Object.fromEntries(new FormData(form).entries());
        if(p)formData.version=p.actualizado_en;
        try{await (p?redCall('editarProveedor',state.token,p.id,formData):redCall('crearProveedor',state.token,formData));
          toast('Proveedor guardado correctamente.');await goAdmin('redes');}
        catch(err){cleanError(err);setBusy(save,false,p?'Guardar proveedor':'Registrar proveedor');}
      });card.append(form);mountForm(card);
    }
    function showLinkForm(existing){
      if(!editable)return;
      const card=element('section','panel red-form-card');card.append(element('span','inv-eyebrow',existing?'ACTUALIZACIÓN CONTROLADA':'NUEVO CIRCUITO'),
        element('h2','',existing?'Editar enlace '+existing.circuito:'Registrar enlace de internet'));
      const form=element('form','red-form');
      const equipList=assets.filter(a=>a.sucursal_id===(existing?.sucursal_id||branches[0]?.id));
      const activeProviders=providers.filter(p=>p.activo==='SI'||p.id===existing?.proveedor_id);
      const fields=[
        redSelect('Sucursal *','sucursal_id',branches.map(b=>[b.id,b.nombre]),existing?.sucursal_id||branches[0]?.id||''),
        redSelect('Tipo de enlace *','tipo',Object.entries(RED_TIPOS),existing?.tipo||'PRINCIPAL'),
        redInput('Identificador del circuito *','circuito',existing?.circuito||'',{required:true,min:3,max:60,placeholder:'Ej. II00007934'}),
        redSelect('Proveedor','proveedor_id',[['','Sin asignar'],...activeProviders.map(p=>[p.id,p.nombre])],existing?.proveedor_id||''),
        redSelect('Tecnología','tecnologia',Object.entries(RED_TEC),existing?.tecnologia||'SIN_DEFINIR'),
        redInput('Bajada contratada (Mbps)','bajada_mbps',existing?.bajada_mbps||'',{type:'number',step:'0.001'}),
        redInput('Subida contratada (Mbps)','subida_mbps',existing?.subida_mbps||'',{type:'number',step:'0.001'}),
        redSelect('Estado administrativo (manual)','estado',Object.entries(RED_ESTADOS),existing?.estado||'SIN_VERIFICAR'),
        redInput('IP pública','ip_publica',existing?.ip_publica||'',{max:120}),
        redInput('Gateway','gateway',existing?.gateway||'',{max:120}),
        redInput('URL de gestión (sin usuario/contraseña)','url_administracion',existing?.url_administracion||'',{max:300,placeholder:'https://...'}),
        redSelect('Equipo de Inventario (tipo RED)','activo_id',[['','Sin vincular'],...equipList.map(a=>[a.id,a.codigo+' · '+a.nombre])],existing?.activo_id||''),
        redInput('Fecha de inicio','fecha_inicio',String(existing?.fecha_inicio||'').slice(0,10),{type:'date'}),
        redInput('Observaciones (sin credenciales)','observaciones',existing?.observaciones||'',{max:900,textarea:true})
      ];
      fields.forEach(x=>form.append(x));
      const branchSelect=form.querySelector('[name=sucursal_id]'),assetSelect=form.querySelector('[name=activo_id]');
      branchSelect.addEventListener('change',()=>{
        const options=assets.filter(a=>a.sucursal_id===branchSelect.value),prev=assetSelect.value;clearNode(assetSelect);
        [['','Sin vincular'],...options.map(a=>[a.id,a.codigo+' · '+a.nombre])].forEach(([value,text])=>{const o=element('option','',text);o.value=value;assetSelect.append(o);});
        assetSelect.value=options.some(a=>a.id===prev)?prev:'';
      });
      const buttons=element('div','red-form-actions'),save=element('button','btn btn-primary',existing?'Guardar enlace':'Crear enlace');save.type='submit';
      buttons.append(save,action('Cancelar',closeDetailModal,'btn-small'));form.append(buttons);
      form.addEventListener('submit',async e=>{
        e.preventDefault();setBusy(save,true,'Guardando…');const input=Object.fromEntries(new FormData(form).entries());
        if(existing)input.version=existing.actualizado_en;
        try{const result=await (existing?redCall('editar',state.token,existing.id,input):redCall('crear',state.token,input));
          toast('Enlace guardado correctamente.');state.redOpenId=result.id;await goAdmin('redes');}
        catch(err){cleanError(err);setBusy(save,false,existing?'Guardar enlace':'Crear enlace');}
      });card.append(form);mountForm(card);
    }
    async function openLink(id){
      const modal=showDetailModal('Ficha de enlace','Detalle del circuito e incidencias');
      modal.content.append(details);
      clearNode(details);details.append(element('p','red-hint','Consultando información del circuito…'));
      let result;
      try{result=await redCall('detalle',state.token,id);}catch(err){if(modal.dialog.isConnected){clearNode(details);cleanError(err);}return;}
      if(state.page!=='redes'||!modal.dialog.isConnected||!details.isConnected)return;
      const r=result.enlace,card=element('section','panel red-detail');clearNode(details);details.append(card);
      const header=element('div','red-heading'),label=element('div');
      label.append(element('span','inv-eyebrow','FICHA DEL CIRCUITO'),element('h2','',r.circuito),
        element('p','red-hint',(bmap[r.sucursal_id]||'Sucursal desconocida')+' · '+(RED_TIPOS[r.tipo]||r.tipo)));
      const buttons=element('div','red-form-actions');buttons.append(redStatus(r.estado));
      if(editable)buttons.append(action('Editar enlace',()=>showLinkForm(r),'btn-small'));
      buttons.append(action('Cerrar ficha',closeDetailModal,'btn-small'));
      header.append(label,buttons);card.append(header);
      const asset=amap[r.activo_id];
      const values=element('div','red-facts');
      [['Sucursal',bmap[r.sucursal_id]],['Tipo',RED_TIPOS[r.tipo]],['Proveedor',pmap[r.proveedor_id]||'No asignado'],
        ['Tecnología',RED_TEC[r.tecnologia]],['Bajada contratada',r.bajada_mbps?r.bajada_mbps+' Mbps':''],
        ['Subida contratada',r.subida_mbps?r.subida_mbps+' Mbps':''],['IP pública',r.ip_publica],['Gateway',r.gateway],
        ['URL de gestión',r.url_administracion],['Equipo vinculado',asset?asset.codigo+' · '+asset.nombre:r.activo_id?'Equipo no disponible':'No vinculado'],
        ['Inicio del servicio',redFecha(r.fecha_inicio)],['Última modificación',redFecha(r.actualizado_en)]].forEach(([l,v])=>values.append(redField(l,v)));
      card.append(values);
      if(asset&&asset.sucursal_id!==r.sucursal_id)card.append(element('p','red-alert','Atención: el equipo vinculado fue trasladado a otra sucursal. Verifica la asociación.'));
      if(r.observaciones){const note=element('div','red-note');note.append(element('strong','','Observaciones'),element('p','',r.observaciones));card.append(note);}
      const issues=element('section','red-subsection');
      const issuesHeader=element('div','red-heading');issuesHeader.append(element('h3','','Incidencias del enlace'));
      if(editable&&r.estado!=='BAJA')issuesHeader.append(action('+ Registrar incidencia',()=>openIncidentForm(),'btn-small'));
      issues.append(issuesHeader);
      const issueForm=element('div','red-incident-form');issues.append(issueForm);
      if(!result.incidencias.length)issues.append(element('p','red-hint','No hay incidencias registradas para este enlace.'));
      result.incidencias.forEach(item=>{
        const wrap=element('div','red-issue');const title=element('div','red-heading');
        title.append(element('strong','',item.asunto),element('span','red-issue-state',item.estado==='ABIERTA'?'Abierta':'Resuelta'));
        wrap.append(title,element('p','',item.descripcion),element('small','',redFecha(item.fecha_inicio)+' · '+item.actor));
        if(item.resolucion)wrap.append(element('p','red-hint','Resolución: '+item.resolucion));
        if(editable&&item.estado==='ABIERTA')wrap.append(action('Resolver incidencia',()=>openCloseIncident(item),'btn-small'));
        issues.append(wrap);
      });card.append(issues);
      function openIncidentForm(){
        clearNode(issueForm);const form=element('form','red-form');
        form.append(redInput('Asunto de la incidencia *','asunto','',{required:true,min:8,max:120}),
          redInput('Descripción técnica *','descripcion','',{required:true,min:12,max:1000,textarea:true}));
        const save=element('button','btn btn-primary','Guardar incidencia');save.type='submit';
        const actions=element('div','red-form-actions');actions.append(save,action('Cancelar',()=>clearNode(issueForm),'btn-small'));
        form.append(actions);form.addEventListener('submit',async e=>{
          e.preventDefault();setBusy(save,true,'Guardando…');
          try{await redCall('crearIncidencia',state.token,r.id,Object.fromEntries(new FormData(form).entries()));
            toast('Incidencia registrada.');state.redOpenId=r.id;await goAdmin('redes');}
          catch(err){cleanError(err);setBusy(save,false,'Guardar incidencia');}
        });issueForm.append(form);issueForm.scrollIntoView({behavior:'smooth',block:'nearest'});
      }
      function openCloseIncident(issue){
        clearNode(issueForm);const form=element('form','red-form');
        form.append(element('h3','','Resolver: '+issue.asunto),redInput('Resolución aplicada *','resolucion','',{required:true,min:8,max:900,textarea:true}));
        const save=element('button','btn btn-primary','Confirmar resolución');save.type='submit';
        const actions=element('div','red-form-actions');actions.append(save,action('Cancelar',()=>clearNode(issueForm),'btn-small'));
        form.append(actions);form.addEventListener('submit',async e=>{
          e.preventDefault();setBusy(save,true,'Guardando…');
          const patch=Object.fromEntries(new FormData(form).entries());patch.version=issue.actualizado_en;
          try{await redCall('cerrarIncidencia',state.token,issue.id,patch);toast('Incidencia resuelta.');state.redOpenId=r.id;await goAdmin('redes');}
          catch(err){cleanError(err);setBusy(save,false,'Confirmar resolución');}
        });issueForm.append(form);issueForm.scrollIntoView({behavior:'smooth',block:'nearest'});
      }
      const log=element('section','red-subsection');log.append(element('h3','','Historial administrativo'));
      if(!result.historial.length)log.append(element('p','red-hint','Sin eventos de auditoría.'));
      result.historial.forEach(ev=>{
        const line=element('div','inv-event');line.append(element('div','inv-event-top'),element('p','',ev.detalle));
        line.firstChild.append(element('strong','',ev.accion.replaceAll('_',' ')),element('small','',redFecha(ev.fecha)+' · '+ev.actor));log.append(line);
      });card.append(log);
    }
  }

  function bind(){
    $('loginForm').addEventListener('submit',doLogin);$('logoutAdmin').addEventListener('click',logout);$('logoutPortal').addEventListener('click',logout);
    $('changePasswordForm').addEventListener('submit',changePassword);$('cancelPassword').addEventListener('click',()=>{if($('passModal').dataset.forced==='1')logout();else $('passModal').hidden=true;});
    document.querySelectorAll('#adminNav [data-page]').forEach(n=>n.addEventListener('click',()=>goAdmin(n.dataset.page)));
    document.querySelectorAll('#portalNav [data-portal]').forEach(n=>n.addEventListener('click',()=>goPortal(n.dataset.portal)));
    $('hamburger').addEventListener('click',()=>{$('sidebar').classList.toggle('is-open');$('sidebarOverlay').hidden=!$('sidebar').classList.contains('is-open');});
    $('sidebarOverlay').addEventListener('click',()=>{$('sidebar').classList.remove('is-open');$('sidebarOverlay').hidden=true;});
  }
  bind();state.token=loadSession();applySession();
})();
