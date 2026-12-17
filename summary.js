export function summarizeWorkspace({ projects = [], sessions = [] } = {}) {
  const projectCount = projects.length
  const totalBudgetHours = Math.round(projects.reduce((sum, p) => sum + Number(p.budget || 0), 0) * 100) / 100
  const totalMinutes = sessions.reduce((sum, s) => sum + Number(s.minutes || 0), 0)
  const percent = totalBudgetHours > 0 ? Math.round((100 * totalMinutes) / (60 * totalBudgetHours)) : 0

  let status = 'En meta'
  let tone = 'ok'
  if (totalBudgetHours === 0) {
    status = 'Sin presupuesto'
    tone = 'neutral'
  } else if (percent >= 100) {
    status = 'Presupuesto excedido'
    tone = 'danger'
  } else if (percent >= 80) {
    status = 'Cerca del límite'
    tone = 'warn'
  }

  return { projectCount, totalMinutes, totalBudgetHours, percent, status, tone }
}
