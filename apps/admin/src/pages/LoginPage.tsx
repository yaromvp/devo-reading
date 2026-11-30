import { useState, type FormEvent } from 'react';
import { useAdminAuth } from '../context/AuthContext';

export function LoginPage() {
  const { signIn } = useAdminAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError('Ingresa tu correo electrónico y contraseña.');
      return;
    }

    setError(null);
    setSubmitting(true);
    const result = await signIn(email, password);
    setSubmitting(false);

    if (result.error) {
      setError(result.error);
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="auth-brand">📖 Reading Devo</div>
        <h1 className="auth-title">Panel Pastoral y Discipulado</h1>
        <p className="muted">
          Inicia sesión con tu cuenta autorizada de <strong>Líder</strong> o{' '}
          <strong>Administrador</strong> para acompañar el hábito de lectura de tus grupos.
        </p>

        <form className="auth-form" onSubmit={(e) => void handleSubmit(e)}>
          <div className="field">
            <label htmlFor="admin-email">Correo electrónico</label>
            <input
              id="admin-email"
              type="email"
              autoComplete="email"
              placeholder="pastor@iglesia.org"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
              disabled={submitting}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="admin-password">Contraseña</label>
            <input
              id="admin-password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError(null);
              }}
              disabled={submitting}
              required
            />
          </div>

          {error ? <div className="alert-error">{error}</div> : null}

          <button type="submit" className="btn btn-primary btn-full" disabled={submitting}>
            {submitting ? 'Verificando acceso...' : 'Entrar al Panel Pastoral'}
          </button>
        </form>

        <div className="privacy-box">
          <strong>Privacidad espiritual garantizada:</strong> Este panel muestra únicamente
          indicadores cuantitativos de lectura. Los diarios SOAP y peticiones de oración nunca son
          visibles para líderes ni administradores.
        </div>
      </div>
    </div>
  );
}

export function UnauthorizedAccessView() {
  const { profile, user, signOut, refreshProfile } = useAdminAuth();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    await signOut();
    setSigningOut(false);
  }

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="auth-brand">📖 Reading Devo</div>
        <h1 className="auth-title">Acceso restringido</h1>
        <p className="muted">
          Has iniciado sesión como <strong>{profile?.email || user?.email}</strong>, pero tu cuenta
          actual tiene el rol <code>{profile?.role ?? 'user'}</code>.
        </p>
        <p className="muted" style={{ marginTop: 10 }}>
          El Panel Pastoral Web está reservado exclusivamente para cuentas con rol{' '}
          <strong>Líder</strong> o <strong>Administrador</strong>. Si necesitas acceso, solicita a
          un administrador que actualice tu rol en la congregación.
        </p>

        <div className="row-actions" style={{ marginTop: 20 }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void refreshProfile()}
          >
            Verificar rol de nuevo
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => void handleSignOut()}
            disabled={signingOut}
          >
            {signingOut ? 'Cerrando...' : 'Cerrar sesión'}
          </button>
        </div>
      </div>
    </div>
  );
}
