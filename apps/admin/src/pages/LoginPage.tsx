import { useId, useState, type FormEvent } from 'react';
import { LumbreraIcon } from '../components/ui/LumbreraIcon';
import { ThemeToggle } from '../components/ui/ThemeToggle';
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
    <main className="auth-split">
      <section className="auth-hero-pane" aria-label="Presentación del Panel Pastoral">
        <div className="auth-hero-brand">
          <LumbreraIcon size={30} />
          <span>Lumbrera</span>
          <span className="auth-hero-pill">Panel Pastoral</span>
        </div>

        <div>
          <div className="auth-hero-illustration" aria-hidden="true">
            <div className="auth-hero-emblem">
              <svg className="auth-hero-orbit" viewBox="0 0 190 190" fill="none">
                <circle
                  cx="95"
                  cy="95"
                  r="82"
                  stroke="#F7C45F"
                  strokeWidth="2.4"
                  strokeDasharray="96 22"
                  opacity="0.88"
                />
                <circle cx="95" cy="13" r="5.5" fill="#F7C45F" />
                <circle cx="166" cy="54" r="4.5" fill="#FFFFFF" />
                <circle cx="24" cy="54" r="4.5" fill="#FFFFFF" />
                <circle cx="166" cy="136" r="4.5" fill="#FFFFFF" />
                <circle cx="24" cy="136" r="5" fill="#F7C45F" />
              </svg>
              <div className="auth-hero-emblem-icon">
                <LumbreraIcon size={126} variant="bare" tone="dark" />
              </div>
            </div>
          </div>

          <h1 className="auth-hero-headline mt-lg">
            Acompaña el hábito bíblico de tu comunidad con cercanía y respeto.
          </h1>

          <div className="auth-feature-pills">
            <span className="auth-feature-pill">📊 Métricas en vivo por grupo</span>
            <span className="auth-feature-pill">🤝 Seguimiento pastoral oportuno</span>
            <span className="auth-feature-pill">🔒 Privacidad total de notas íntimas</span>
          </div>
        </div>

        <p style={{ fontSize: '0.8rem', opacity: 0.78 }}>
          Lumbrera · Caminamos juntos en la Palabra, cada día.
        </p>
      </section>

      <section className="auth-form-pane">
        <div className="auth-form-top">
          <ThemeToggle />
        </div>

        <div className="auth-form-center">
          <div className="auth-card">
            <h2 className="auth-title">Iniciar sesión</h2>
            <p className="muted">Acceso exclusivo para líderes y administradores.</p>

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
                {submitting ? 'Verificando acceso...' : 'Entrar al Panel Pastoral →'}
              </button>
            </form>

            <div className="auth-privacy-note">
              <span aria-hidden="true">🛡️</span>
              <span>
                Los Diarios Devocionales y oraciones privadas de los miembros nunca son visibles en este
                panel.
              </span>
            </div>
          </div>
        </div>

        <p className="muted text-center" style={{ fontSize: '0.8rem' }}>
          ¿Necesitas acceso de líder? Solicítalo desde tu perfil en la app móvil de Lumbrera.
        </p>
      </section>
    </main>
  );
}

export function UnauthorizedAccessView() {
  const { profile, user, profileLoading, signOut, refreshProfile } = useAdminAuth();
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
        <div className="auth-brand" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <LumbreraIcon size={26} />
          <span>Lumbrera</span>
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
            disabled={profileLoading || signingOut}
          >
            {profileLoading ? 'Verificando...' : 'Verificar rol de nuevo'}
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
