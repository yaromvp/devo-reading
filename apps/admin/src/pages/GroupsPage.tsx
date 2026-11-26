import type { MemberPastoralSummary } from '@reading-devo/shared';

const DEMO_MEMBERS: MemberPastoralSummary[] = [
  {
    userId: '1',
    fullName: 'María González',
    chaptersLast7Days: 9,
    chaptersLast30Days: 34,
    activeDaysLast7Days: 6,
    lastReadingDate: '2026-11-25',
    daysSinceLastReading: 1,
    activePlanTitle: 'Proverbios en 31 Días',
    usesFreeReading: true,
    needsFollowUp: false,
  },
  {
    userId: '2',
    fullName: 'Carlos Ramírez',
    chaptersLast7Days: 0,
    chaptersLast30Days: 8,
    activeDaysLast7Days: 0,
    lastReadingDate: '2026-11-18',
    daysSinceLastReading: 8,
    activePlanTitle: null,
    usesFreeReading: true,
    needsFollowUp: true,
  },
];

export function GroupsPage() {
  return (
    <div>
      <h1>Grupos y Discipulado</h1>
      <p className="muted">
        Visualiza el avance de lectura de los miembros de tu célula o congregación, tanto en planes como en lectura libre.
      </p>

      <div className="card">
        <h3>Grupo: Jóvenes Zona Norte — Código: JOV202</h3>
        <table>
          <thead>
            <tr>
              <th>Miembro</th>
              <th>Modalidad / Plan</th>
              <th>Capítulos (7d)</th>
              <th>Días Activos (7d)</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {DEMO_MEMBERS.map((m) => (
              <tr key={m.userId}>
                <td>{m.fullName}</td>
                <td>{m.activePlanTitle ?? 'Lectura Libre (ritmo propio)'}</td>
                <td>{m.chaptersLast7Days}</td>
                <td>{m.activeDaysLast7Days} / 7</td>
                <td>
                  <span className="badge">
                    {m.needsFollowUp ? 'Enviar ánimo' : 'Constante'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
