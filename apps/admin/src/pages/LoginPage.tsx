import { useId, useState, type FormEvent } from 'react';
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
          <span aria-hidden="true">📖</span>
          <span>Reading Devo</span>
          <span className="auth-hero-pill">Panel Pastoral</span>
        </div>

        <div>
          <div className="auth-hero-illustration" aria-hidden="true">
            <svg width="210" height="150" viewBox="0 0 210 150" fill="none">
              <circle cx="105" cy="75" r="56" stroke="#F7C45F" strokeWidth="2.5" strokeDasharray="70 16" />
              <circle cx="105" cy="75" r="38" fill="rgba(255,255,255,0.08)" />
              <circle cx="105" cy="19" r="5" fill="#F7C45F" />
              <circle cx="152" cy="48" r="4.5" fill="#FFFFFF" />
              <circle cx="58" cy="48" r="4.5" fill="#FFFFFF" />
              <circle cx="152" cy="102" r="4.5" fill="#FFFFFF" />
              <circle cx="58" cy="102" r="4.5" fill="#F7C45F" />
              <path d="M72 60 Q88 55 105 64 V98 Q88 90 72 95 Z" fill="#FFFDF8" stroke="#F7C45F" strokeWidth="2" />
              <path d="M138 60 Q122 55 105 64 V98 Q122 90 138 95 Z" fill="#FFFDF8" stroke="#F7C45F" strokeWidth="2" />
              <path d="M90 52 A15 15 0 0 1 120 52" stroke="#F7C45F" strokeWidth="2" strokeLinecap="round" />
            </svg>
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
          Reading Devo · Acompañamiento espiritual devocional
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
                Los diarios SOAP y oraciones privadas de los miembros nunca son visibles en este
                panel.
              </span>
            </div>
          </div>
        </div>

        <p className="muted text-center" style={{ fontSize: '0.8rem' }}>
          ¿Necesitas acceso de líder? Solicítalo desde tu perfil en la app móvil de Reading Devo.
        </p>
      </section>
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
