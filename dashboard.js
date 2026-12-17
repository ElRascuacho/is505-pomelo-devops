import { loadWorkspace, saveWorkspace } from './store.js'
import { summarizeWorkspace } from './summary.js'

const el = id => document.getElementById(id)
const escapeHTML = text => String(text).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char])
const color = value => /^#[a-f0-9]{6}$/i.test(value) ? value : '#257262'
const dateKey = date => [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-')
const shifted = (date, count) => new Date(date.getFullYear(), date.getMonth(), date.getDate()+count, 12)
const pretty = date => date.toLocaleDateString('es-EC', {day:'numeric', month:'short'})
const duration = minutes => [Math.floor(minutes / 60) ? Math.floor(minutes / 60) + ' h' : '', minutes % 60 ? minutes % 60 + ' min' : ''].filter(Boolean).join(' ') || '0 min'
const total = rows => rows.reduce((n, item) => n + item.minutes, 0)
const project = id => data.projects.find(item => item.id === id)
const forProject = id => data.sessions.filter(item => item.projectId === id)
const dialog = el('editor')
const today = new Date()
const monday = shifted(today, -((today.getDay()+6)%7))
let data
let week = 0
let visible = []
let pending = false
let toastTimer
let mutate

function sample() {
  const projects = [
    {id:crypto.randomUUID(), name:'Portal académico', budget:12, color:'#188775'},
    {id:crypto.randomUUID(), name:'Diseño de interfaces', budget:8, color:'#8e74ce'},
    {id:crypto.randomUUID(), name:'Automatización CI/CD', budget:6, color:'#df8540'}
  ]
  const entries = [
    [0,0,85,'Validar la inscripción por asignatura'], [1,0,45,'Revisión de contraste en móvil'],
    [2,1,110,'Pruebas del flujo de publicación'], [0,2,90,'Catálogo de asignaturas'],
    [1,3,65,'Prototipo de calendario'], [2,3,35,'Control del paquete publicado'],
    [0,4,130,'Gestionar cupos disponibles'], [1,5,55,'Pruebas de navegación'],
    [2,6,25,'Revisar bitácora de errores'], [0,7,60,'Planificación de la entrega'],
    [1,8,75,'Sistema de componentes'], [0,9,65,'Modelo de datos']
  ]
  return {projects, sessions:entries.map(([p, days, minutes, note]) => ({
    id:crypto.randomUUID(), projectId:projects[p].id, date:dateKey(shifted(today,-days)), minutes, note
  }))}
}

function weekDates() {
  return Array.from({length:7}, (_, i) => shifted(monday, week*7 + i))
}

function renderWeek() {
  const days = weekDates()
  const rows = days.map(day => data.sessions.filter(item => item.date === dateKey(day)))
  const sums = rows.map(total)
  const maximum = Math.max(60, ...sums)
  const sessions = rows.flat()
  el('forward').disabled = week >= 0
  el('period').textContent = pretty(days[0])+' – '+pretty(days[6])+' '+days[6].getFullYear()
  el('stats').innerHTML = [
    ['Tiempo total',duration(total(sessions))],['Sesiones',sessions.length],
    ['Promedio por sesión',duration(Math.round(total(sessions)/(sessions.length || 1)))]
  ].map(([label,value]) => '<div><small>'+label+'</small><strong>'+value+'</strong></div>').join('')
  el('chart').innerHTML = days.map((day,i) => {
    const blocks = data.projects.map(p => {
      const time = total(rows[i].filter(row => row.projectId === p.id))
      return time ? '<div title="'+escapeHTML(p.name)+' · '+duration(time)+'" style="background:'+color(p.color)+';height:'+time/maximum*100+'%"></div>' : ''
    }).join('')
    return '<div class="day '+(dateKey(day)===dateKey(today)?'current':'')+'"><span>'+duration(sums[i])+'</span><div class="bar">'+blocks+'</div><b>'+['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'][i]+'</b></div>'
  }).join('')
  renderHistory()
}

function actions(type, item) {
  const title = escapeHTML(item.name || item.note || 'sesión')
  return '<div class="actions"><button data-'+type+'="'+escapeHTML(item.id)+'" aria-label="Editar '+title+'">Editar</button><button class="danger" data-remove="'+type+'" data-id="'+escapeHTML(item.id)+'" aria-label="Eliminar '+title+'">Eliminar</button></div>'
}
function options(selected) {
  return data.projects.map(p => '<option value="'+escapeHTML(p.id)+'" '+(p.id===selected?'selected':'')+'>'+escapeHTML(p.name)+'</option>').join('')
}
function renderSummary() {
  const summary = summarizeWorkspace(data)
  el('summary').innerHTML =
    '<div class="summary-item"><small>Proyectos activos</small><strong>'+summary.projectCount+'</strong></div>'+
    '<div class="summary-item"><small>Horas registradas vs. presupuesto</small><strong>'+duration(summary.totalMinutes)+' de '+summary.totalBudgetHours+' h</strong></div>'+
    '<div class="summary-item summary-progress"><div class="line"><small>Uso global</small><strong>'+summary.percent+' %</strong></div>'+
      '<div class="track"><div class="tone-'+summary.tone+'" style="width:'+Math.min(100,summary.percent)+'%"></div></div></div>'+
    '<div class="summary-status"><span class="status-pill tone-'+summary.tone+'">'+escapeHTML(summary.status)+'</span></div>'
}
function render() {
  el('today').textContent = today.toLocaleDateString('es-EC',{dateStyle:'full'})
  el('addSession').disabled = !data.projects.length
  el('filter').innerHTML = '<option value="">Todos los proyectos</option>'+options(el('filter').value)
  renderSummary()
  el('projects').innerHTML = data.projects.map(p => {
    const used = total(forProject(p.id))
    const percent = Math.round(100*used/(60*p.budget))
    return '<article style="--accent:'+color(p.color)+'"><div class="line"><b class="label">'+escapeHTML(p.name)+'</b>'+actions('project',p)+'</div>'+
      '<div class="track"><div style="width:'+Math.min(100,percent)+'%"></div></div>'+
      '<div class="line caption"><span>'+duration(used)+' de '+Number(p.budget)+' h</span><b class="'+(percent>100?'danger':'')+'">'+percent+' %</b></div></article>'
  }).join('') || '<p>Crea tu primer proyecto para poder registrar sesiones.</p>'
  renderWeek()
}
function renderHistory() {
  const range = el('range').value
  const days = weekDates().map(dateKey)
  visible = data.sessions.filter(s => (!el('filter').value || s.projectId===el('filter').value)
    && s.note.toLowerCase().includes(el('term').value.trim().toLowerCase())
    && (range==='all' || (range==='day' ? s.date===dateKey(today) : days.includes(s.date))))
    .sort((a,b) => b.date.localeCompare(a.date))
  el('totals').textContent = visible.length+' '+(visible.length===1?'sesión':'sesiones')+' · '+duration(total(visible))
  el('csv').disabled = !visible.length
  el('history').innerHTML = visible.map(item => {
    const p = project(item.projectId)
    return '<div class="row"><time>'+escapeHTML(item.date.split('-').reverse().join('/'))+'</time><b class="label" style="--accent:'+color(p.color)+'">'+escapeHTML(p.name)+'</b><span>'+escapeHTML(item.note || 'Sin nota')+'</span><strong>'+duration(item.minutes)+'</strong>'+actions('session',item)+'</div>'
  }).join('') || '<p>No hay sesiones que coincidan con la selección.</p>'
}

function openForm(title, fields, apply, remove=false) {
  el('dialogTitle').textContent = title
  el('fields').innerHTML = fields
  el('problem').hidden = true
  el('accept').textContent = remove ? 'Confirmar eliminación' : 'Guardar'
  el('accept').classList.toggle('delete',remove)
  mutate = apply
  dialog.showModal()
}
function editProject(item) {
  openForm(item?'Editar proyecto':'Nuevo proyecto',
    '<label>Nombre<input name="name" required maxlength="64" autofocus value="'+escapeHTML(item?.name || '')+'"></label>'+
    '<label>Presupuesto en horas<input name="budget" type="number" min="0.5" max="10000" step="0.5" required value="'+Number(item?.budget || 10)+'"></label>'+
    '<label>Color<input name="color" type="color" value="'+color(item?.color)+'"></label>',
    (next, values) => {
      const name = values.get('name').trim()
      if (!name || next.projects.some(p => p.id!==item?.id && p.name.toLowerCase()===name.toLowerCase())) throw Error('Escribe un nombre único para el proyecto.')
      const record = {name,budget:Number(values.get('budget')),color:values.get('color')}
      if (item) Object.assign(next.projects.find(p => p.id === item.id), record)
      else next.projects.push({id:crypto.randomUUID(),...record})
    })
}
function editSession(item) {
  openForm(item?'Editar sesión':'Registrar sesión',
    '<label>Proyecto<select name="projectId" required>'+options(item?.projectId || el('filter').value)+'</select></label>'+
    '<label>Fecha<input type="date" name="date" max="'+dateKey(today)+'" required value="'+escapeHTML(item?.date || dateKey(today))+'"></label>'+
    '<label>Duración en minutos<input name="minutes" type="number" min="1" max="1440" required value="'+Number(item?.minutes || 25)+'"></label>'+
    '<label>Nota<textarea name="note" maxlength="240" rows="3" placeholder="¿Qué hiciste en esta sesión?">'+escapeHTML(item?.note || '')+'</textarea></label>',
    (next, values) => {
      const record = {projectId:values.get('projectId'),date:values.get('date'),minutes:Number(values.get('minutes')),note:values.get('note').trim()}
      if (item) Object.assign(next.sessions.find(s => s.id===item.id),record)
      else next.sessions.unshift({id:crypto.randomUUID(),...record})
    })
}

function removeItem(type, id) {
  const isProject = type==='project'
  const item = isProject ? project(id) : data.sessions.find(s => s.id===id)
  const sessions = isProject ? forProject(id) : []
  const extra = sessions.length ? ' También se eliminarán sus sesiones asociadas ('+sessions.length+').' : ''
  openForm(isProject?'Eliminar proyecto':'Eliminar sesión',
    '<p>Vas a eliminar «'+escapeHTML(isProject ? item.name : (item.note || duration(item.minutes)))+'».'+extra+' Esta acción es permanente.</p>',
    next => {
      if (isProject) next.projects = next.projects.filter(p => p.id!==id)
      next.sessions = next.sessions.filter(s => isProject ? s.projectId!==id : s.id!==id)
    }, true)
}

function exportCSV() {
  const encode = value => {
    const field = String(value).replace(/[\r\n\t]/g,' ')
    const safe = /^[\s\u0000-\u001f]*[=+@\-＝＋＠－]/u.test(field) ? "'"+field : field
    return '"'+safe.replaceAll('"','""')+'"'
  }
  const rows = [['Fecha','Proyecto','Minutos','Nota'],...visible.map(s => [s.date,project(s.projectId).name,s.minutes,s.note])]
  const csv = rows.map(row => row.map(encode).join(';')).join('\r\n')
  const url = URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = 'pomelo-sesiones-'+dateKey(today)+'.csv'
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url),1000)
}

function alertProblem(target, message) {
  target.textContent = message
  target.hidden = false
}

el('form').addEventListener('submit',async event => {
  event.preventDefault()
  if (pending) return
  const draft = structuredClone(data)
  try {
    mutate(draft, new FormData(event.currentTarget))
  } catch (error) {
    alertProblem(el('problem'), error.message)
    return
  }
  pending = true
  el('accept').disabled = true
  el('cancel').disabled = true
  el('problem').hidden = true
  try {
    await saveWorkspace(draft)
    data = draft
    dialog.close()
    render()
    clearTimeout(toastTimer)
    el('toast').textContent = 'Cambios guardados'
    el('toast').hidden = false
    toastTimer = setTimeout(() => { el('toast').hidden = true },2300)
  } catch (error) {
    alertProblem(el('problem'), 'No se pudo guardar. '+error.message+' Si el espacio cambió en otra pestaña, recarga la página antes de volver a editar.')
  } finally {
    pending = false
    el('accept').disabled = false
    el('cancel').disabled = false
  }
})
dialog.addEventListener('cancel',event => { if (pending) event.preventDefault() })
el('cancel').onclick = () => dialog.close()
el('app').addEventListener('click',event => {
  const button = event.target.closest('button')
  if (!button || pending) return
  const {dataset:action} = button
  if (action.remove) removeItem(action.remove,action.id)
  if (action.project) editProject(project(action.project))
  if (action.session) editSession(data.sessions.find(s => s.id===action.session))
})
el('back').onclick = () => { week--; renderWeek() }
el('forward').onclick = () => { if (week<0) week++; renderWeek() }
el('period').onclick = () => { week=0; renderWeek() }
el('addProject').onclick = () => editProject()
el('addSession').onclick = () => editSession()
el('csv').onclick = exportCSV
el('term').oninput = renderHistory
el('filter').onchange = renderHistory
el('range').onchange = renderHistory

async function start() {
  try {
    data = await loadWorkspace()
    if (data === null) {
      data = sample()
      await saveWorkspace(data)
    }
    render()
    el('app').hidden = false
  } catch (error) {
    alertProblem(el('warning'), 'No se pudo abrir el espacio. '+error.message+' Recarga la página para intentarlo otra vez.')
  } finally {
    el('loading').hidden = true
  }
}
start()
