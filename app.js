'use strict';
(function () {
  const $ = (id) => document.getElementById(id);
  const state = { token: '', user: null, view: document.body.dataset.view, page: '', tickets: [], branchList: [] };
  const PORTAL = 'portal';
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
  function call(name,...args){return MAREM_API.request(name,...args);}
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
  function dropSession() { closeDetailModal();stopChatPolling();stopChatBadgePolling();setChatUnreadBadge(0);state.token='';state.user=null;try{sessionStorage.removeItem('marem_ti_token');}catch(e){} }
  function storeSession(token) { state.token=token;try{sessionStorage.setItem('marem_ti_token',token);}catch(e){} }
  function loadSession() { try{return sessionStorage.getItem('marem_ti_token')||'';}catch(e){return '';} }
  function showLogin() {
    $('loginScreen').hidden=false;$('portalShell').hidden=true;$('passModal').hidden=true;
    $('loginDescriptor').textContent=state.view===PORTAL?'Accede al portal del colaborador con tu cuenta MAREM TI.':'Accede al panel central de administración tecnológica.';
    $('loginPassword').value='';$('loginError').textContent='';
  }
  async function applySession() {
    if(!state.token)return showLogin();
    try {
      const data=await call('apiSesion',state.token);
      state.user=data.usuario;state.branchList=data.sucursales;
      if (!['COLABORADOR','SUPERVISOR'].includes(state.user.rol)) {
        dropSession();showLogin();$('loginError').textContent='Cuenta no autorizada para el portal.';return;
      }
      if(state.user.cambiarClave){$('loginScreen').hidden=true;$('portalShell').hidden=true;openPassword(true);}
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
  function field(label,type,placeholder,required,name){const w=element('div');const l=element('label','',label),i=element('input');i.name=name;i.type=type;i.required=!!required;i.placeholder=placeholder;w.append(l,i);return w;}
  function selectField(label,name,options){const w=element('div'),l=element('label','',label),s=element('select');s.name=name;s.required=true;options.forEach(([v,t])=>{const o=element('option','',t);o.value=v;s.append(o);});w.append(l,s);return w;}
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
  function evidCall(accion,...args){return call(({listar:'evidenciaListar',subir:'evidenciaSubir',descargar:'evidenciaDescargar'})[accion],...args);}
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
    const list=element('div','mt-ticket-scroll');
    list.setAttribute('role','region'); list.setAttribute('aria-label','Lista de solicitudes'); list.tabIndex=0;
    root.append(list);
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
      },'btn-small');btn.style.marginTop='10px';item.append(btn);list.append(item);});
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
  function chatCall(accion,...args){const name=({leer:'chatLeer',enviar:'chatEnviar',resumen:'chatResumen'})[accion];return call(name,...(accion==='leer'?[args[0]]:accion==='enviar'?[args[0],args[2]]:args));}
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
  function showApp(){ $('loginScreen').hidden=true; $('portalShell').hidden=false; goPortal('home'); startChatBadgePolling(); }
  $('loginForm').addEventListener('submit',doLogin);
  $('logoutPortal').addEventListener('click',logout);
  $('changePasswordForm').addEventListener('submit',changePassword);
  $('cancelPassword').addEventListener('click',()=>{if($('passModal').dataset.forced==='1')logout();else $('passModal').hidden=true;});
  document.querySelectorAll('#portalNav [data-portal]').forEach(n=>n.addEventListener('click',()=>goPortal(n.dataset.portal)));
  if(typeof MAREM_API==='undefined'||!MAREM_API.ENABLED){ $('loginDescriptor').textContent='Vista previa del portal. El acceso todavía no está habilitado.'; $('loginBtn').textContent='Acceso en preparación'; return; }
  ['loginUser','loginPassword','loginBtn'].forEach(id=>$(id).disabled=false);
  state.token=loadSession(); applySession();
})();