const platformLabel = (() => {
  switch (window.hop?.platform) {
    case 'linux':
      return 'Linux desktop';
    case 'android':
      return 'Android';
    case 'win32':
      return 'Windows desktop';
    case 'darwin':
      return 'macOS desktop';
    default:
      return 'Web preview';
  }
})();

export default function App() {
  return (
    <div className="stage">
      <div className="stage__vignette" aria-hidden="true" />

      <header className="topbar">
        <div className="wordmark" aria-label="Hop">
          hop<span aria-hidden="true">.</span>
        </div>
        <div className="status">
          <span className="status__dot" aria-hidden="true" />
          Foundation online
        </div>
      </header>

      <main className="hero">
        <div className="orb" aria-hidden="true">
          <div className="orb__aura" />
          <div className="orb__body">
            <div className="orb__sheen" />
            <div className="orb__eyes">
              <span />
              <span />
            </div>
          </div>
          <div className="orb__shadow" />
        </div>

        <p className="hero__eyebrow">Stage zero</p>
        <h1 className="hero__title">Something is waking up.</h1>
        <p className="hero__copy">
          Voice, character and personality arrive in the next build.
        </p>
      </main>

      <footer className="footbar">
        <span>v{__APP_VERSION__}</span>
        <span className="footbar__platform">{platformLabel}</span>
        <span className="footbar__note">Shell build · no voice yet</span>
      </footer>
    </div>
  );
}
