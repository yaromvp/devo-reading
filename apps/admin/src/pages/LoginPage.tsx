import { useId, useState, type FormEvent } from 'react';
import { useAdminAuth } from '../context/AuthContext';

export function LoginPage() {
  const { signIn } = useAdminAuth();

  const emailId = useId();
  const passwordId = useId();
  const passwordToggleWarnId = useId();
  const errorId = useId();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
    try {
      const result = await signIn(email, password);
      if (result.error) {
        setError(result.error);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-shell">
      <div className="auth-card">
        <div className="auth-brand">
          <span aria-hidden="true">📖</span> Reading Devo
        </div>
        <h1 className="auth-title">Panel Pastoral y Discipulado</h1>
        <p className="muted">
          Inicia sesión con tu cuenta autorizada de <strong>Líder</strong> o{' '}
          <strong>Administrador</strong> para acompañar el hábito de lectura de tus grupos.
        </p>

        <form className="auth-form" onSubmit={(e) => void handleSubmit(e)}>
          <div className="field">
            <label htmlFor={emailId}>Correo electrónico</label>
            <input
              id={emailId}
              name="email"
              type="email"
              inputMode="email"
              autoComplete="username"
              spellCheck={false}
              autoCapitalize="none"
              enterKeyHint="next"
              placeholder="pastor@iglesia.org"
              value={email}
              aria-invalid={error ? 'true' : 'false'}
              aria-describedby={error ? errorId : undefined}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
              disabled={submitting}
              required
            />
          </div>

          <div className="field">
            <div className="field-label-row">
              <label htmlFor={passwordId}>Contraseña</label>
              <button
                type="button"
                className="password-toggle-btn"
                aria-pressed={showPassword}
                aria-describedby={passwordToggleWarnId}
                onClick={() => setShowPassword((prev) => !prev)}
                disabled={submitting}
              >
                {showPassword ? 'Ocultar' : 'Mostrar'}
              </button>
              <span id={passwordToggleWarnId} className="visually-hidden">
                Mostrar u ocultar la contraseña en pantalla.
              </span>
            </div>
            <input
              id={passwordId}
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              enterKeyHint="done"
              placeholder="••••••••"
              value={password}
              aria-invalid={error ? 'true' : 'false'}
              aria-describedby={error ? errorId : undefined}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError(null);
              }}
              disabled={submitting}
              required
            />
          </div>

          {error ? (
            <div id={errorId} className="alert-error" role="alert">
              {error}
            </div>
          ) : null}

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
    </main>
  );
}

export function UnauthorizedAccessView() {
  const { profile, user, signOut, refreshProfile } = useAdminAuth();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <main className="auth-shell">
      <div className="auth-card">
        <div className="auth-brand">
          <span aria-hidden="true">📖</span> Reading Devo
        </div>
        <h1 className="auth-title">Acceso restringido</h1>
        <p className="muted">
          Has iniciado sesión como <strong>{profile?.email || user?.email}</strong>, pero tu cuenta
          actual tiene el rol <code>{profile?.role ?? 'user'}</code>.
        </p>
        <p className="muted mt-xs">
          El Panel Pastoral Web está reservado exclusivamente para cuentas con rol{' '}
          <strong>Líder</strong> o <strong>Administrador</strong>. Si necesitas acceso, solicita a
          un administrador que actualice tu rol en la congregación.
        </p>

        <div className="row-actions mt-lg">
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
    </main>
  );
}
