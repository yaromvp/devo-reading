import { TOTAL_BIBLE_CHAPTERS } from '@reading-devo/shared';

export function PlansCmsPage() {
  return (
    <div>
      <h1>Catálogo de Planes (CMS)</h1>
      <p className="muted">
        Publica nuevos planes anuales, temáticos o de serie pastoral. Aparecerán automáticamente en la app móvil.
      </p>

      <div className="card">
        <h3>Planes Publicados</h3>
        <p className="muted" style={{ marginTop: 8 }}>
          Base canónica sincronizada: 66 libros ({TOTAL_BIBLE_CHAPTERS} capítulos disponibles para asignar porciones).
        </p>
        <table>
          <thead>
            <tr>
              <th>Plan</th>
              <th>Categoría</th>
              <th>Duración</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Proverbios en 31 Días</td>
              <td>Estudio de Libro</td>
              <td>31 días</td>
              <td><span className="badge">Publicado</span></td>
            </tr>
            <tr>
              <td>Evangelio de Juan en 21 Días</td>
              <td>Temático</td>
              <td>21 días</td>
              <td><span className="badge">Publicado</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
