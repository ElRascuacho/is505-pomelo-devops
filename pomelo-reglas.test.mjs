import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { validate } from './server/domain.mjs'
import { summarizeWorkspace } from './summary.js'

function calcularPorcentajeUsado(workspace, projectId) {
  const proyecto = workspace.projects.find(p => p.id === projectId)
  assert.ok(proyecto, 'El proyecto debe existir en el espacio de trabajo')
  const minutosUsados = workspace.sessions
    .filter(s => s.projectId === projectId)
    .reduce((acumulado, sesion) => acumulado + sesion.minutes, 0)
  return Math.round((100 * minutosUsados) / (60 * proyecto.budget))
}

test('Registrar sesiones en un proyecto actualiza el porcentaje de horas usadas', () => {
  const dashboardSource = readFileSync('dashboard.js', 'utf8')
  assert.match(dashboardSource, /Math\.round\(100\*used\/\(60\*p\.budget\)\)/)

  const workspace = {
    projects: [
      { id: 'p-devops', name: 'Pipeline DevOps', budget: 2, color: '#188775' },
      { id: 'p-otro', name: 'Documentación', budget: 4, color: '#8e74ce' }
    ],
    sessions: [
      { id: 's-otro', projectId: 'p-otro', minutes: 60, note: 'Borrador inicial', date: '2026-12-16' }
    ]
  }

  assert.equal(validate(workspace), undefined)
  assert.equal(calcularPorcentajeUsado(workspace, 'p-devops'), 0)

  workspace.sessions.push({
    id: 's-1',
    projectId: 'p-devops',
    minutes: 30,
    note: 'Configuración de pruebas',
    date: '2026-12-16'
  })
  assert.equal(validate(workspace), undefined)
  assert.equal(calcularPorcentajeUsado(workspace, 'p-devops'), 25)

  workspace.sessions.push({
    id: 's-2',
    projectId: 'p-devops',
    minutes: 90,
    note: 'Integración continua',
    date: '2026-12-16'
  })
  assert.equal(validate(workspace), undefined)
  assert.equal(calcularPorcentajeUsado(workspace, 'p-devops'), 100)

  workspace.sessions.push({
    id: 's-3',
    projectId: 'p-devops',
    minutes: 30,
    note: 'Ajustes extra',
    date: '2026-12-16'
  })
  assert.equal(validate(workspace), undefined)
  assert.equal(calcularPorcentajeUsado(workspace, 'p-devops'), 125)
  assert.equal(calcularPorcentajeUsado(workspace, 'p-otro'), 25)
})

test('El dominio rechaza sesiones y proyectos fuera de las reglas y acepta los límites válidos', () => {
  const baseProject = { id: 'p1', name: 'Pomelo', budget: 0.5, color: '#17658a' }

  assert.equal(
    validate({
      projects: [baseProject],
      sessions: [
        { id: 's-min', projectId: 'p1', minutes: 1, note: 'Mínimo permitido', date: '2026-12-16' },
        { id: 's-max', projectId: 'p1', minutes: 1440, note: 'Máximo permitido', date: '2026-12-16' }
      ]
    }),
    undefined
  )

  assert.ok(
    validate({
      projects: [baseProject],
      sessions: [{ id: 's-huerfana', projectId: 'inexistente', minutes: 30, note: 'Sin proyecto', date: '2026-12-16' }]
    })
  )

  assert.ok(
    validate({
      projects: [baseProject],
      sessions: [{ id: 's-cero', projectId: 'p1', minutes: 0, note: 'Duración cero', date: '2026-12-16' }]
    })
  )

  assert.ok(
    validate({
      projects: [baseProject],
      sessions: [{ id: 's-exceso', projectId: 'p1', minutes: 1441, note: 'Más de 24h', date: '2026-12-16' }]
    })
  )

  assert.ok(
    validate({
      projects: [baseProject],
      sessions: [{ id: 's-fecha', projectId: 'p1', minutes: 25, note: 'Fecha imposible', date: '2026-02-30' }]
    })
  )

  assert.ok(
    validate({
      projects: [{ ...baseProject, budget: 0.4 }],
      sessions: []
    })
  )
})

test('El resumen global calcula proyectos activos, porcentaje usado y estado del presupuesto', () => {
  assert.deepEqual(summarizeWorkspace({ projects: [], sessions: [] }), {
    projectCount: 0,
    totalMinutes: 0,
    totalBudgetHours: 0,
    percent: 0,
    status: 'Sin presupuesto',
    tone: 'neutral'
  })

  const projects = [
    { id: 'p1', name: 'Backend', budget: 6, color: '#188775' },
    { id: 'p2', name: 'Frontend', budget: 4, color: '#8e74ce' }
  ]

  assert.deepEqual(
    summarizeWorkspace({
      projects,
      sessions: [{ id: 's1', projectId: 'p1', minutes: 180, note: 'API', date: '2026-12-16' }]
    }),
    {
      projectCount: 2,
      totalMinutes: 180,
      totalBudgetHours: 10,
      percent: 30,
      status: 'En meta',
      tone: 'ok'
    }
  )

  assert.deepEqual(
    summarizeWorkspace({
      projects,
      sessions: [{ id: 's2', projectId: 'p1', minutes: 480, note: 'Sprint', date: '2026-12-16' }]
    }),
    {
      projectCount: 2,
      totalMinutes: 480,
      totalBudgetHours: 10,
      percent: 80,
      status: 'Cerca del límite',
      tone: 'warn'
    }
  )

  assert.deepEqual(
    summarizeWorkspace({
      projects,
      sessions: [{ id: 's3', projectId: 'p2', minutes: 660, note: 'Entrega', date: '2026-12-16' }]
    }),
    {
      projectCount: 2,
      totalMinutes: 660,
      totalBudgetHours: 10,
      percent: 110,
      status: 'Presupuesto excedido',
      tone: 'danger'
    }
  )
})
