import { useEffect } from 'react';
import { Shell } from './components/Shell';
import { Button, ErrorNote, Spinner } from './components/ui';
import { navigate, useApp, useRoute } from './lib/store';
import { Architecture } from './pages/Architecture';
import { Home, Profile, Progress } from './pages/Dashboard';
import { Knowledge } from './pages/Knowledge';
import { DemoStart, ExitDemo, Landing } from './pages/Landing';
import { Learn } from './pages/Learn';
import { Material } from './pages/Material';
import { Onboarding } from './pages/Onboarding';
import { Teacher } from './pages/Teacher';

const NEEDS_PROFILE = ['/home', '/material', '/learn', '/knowledge', '/profile', '/progress'];

function Redirect({ to }: { to: string }) { useEffect(() => navigate(to), [to]); return null; }

export function App() {
  const route = useRoute();
  const { state, loadError, refresh } = useApp();
  const [path, search = ''] = route.split('?');
  const [, section, id] = path.split('/');
  const query = new URLSearchParams(search);

  let page;
  if (!state) {
    page = loadError ? <ErrorNote message={loadError} onRetry={() => void refresh()} /> : <div className="flex items-center gap-3 text-muted" role="status"><Spinner />Starting LearnOS…</div>;
  } else if (!state.user && NEEDS_PROFILE.includes('/' + section)) {
    page = <Redirect to="/" />;
  } else {
    const latest = state.sessions[0]?.id;
    switch (section) {
      case '': case undefined: page = <Landing />; break;
      case 'demo': page = <DemoStart />; break;
      case 'exit-demo': page = <ExitDemo />; break;
      case 'onboarding': page = <Onboarding />; break;
      case 'home': page = <Home />; break;
      case 'material': page = <Material query={query} />; break;
      case 'learn': page = id ?? latest ? <Learn key={id ?? latest} sessionId={(id ?? latest)!} /> : <Redirect to="/material" />; break;
      case 'knowledge': page = id ?? latest ? <Knowledge key={id ?? latest} sessionId={(id ?? latest)!} /> : <Redirect to="/material" />; break;
      case 'profile': page = <Profile />; break;
      case 'progress': page = <Progress />; break;
      case 'teacher': page = <Teacher />; break;
      case 'architecture': page = <Architecture />; break;
      default: page = <div><h1 className="text-3xl font-semibold">That page does not exist.</h1><Button className="mt-6" variant="primary" onClick={() => navigate('/')}>Back to the start</Button></div>;
    }
  }
  return <Shell route={path}>{page}</Shell>;
}
