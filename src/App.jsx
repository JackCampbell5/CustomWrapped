import { lazy, Suspense } from 'react';
import { hasGeneratedData, useJson } from './data/load.js';
import { navigate, useRoute } from './lib/route.js';
import { ArtProvider } from './components/Art.jsx';
import Landing from './components/Landing.jsx';
import Setup from './components/Setup.jsx';

const StoryPlayer = lazy(() => import('./story/StoryPlayer.jsx'));
const Explore = lazy(() => import('./explore/Explore.jsx'));
// Dev-only viz playground; the DEV guard is statically false in production so the chunk is dropped.
const Lab = import.meta.env.DEV ? lazy(() => import('./explore/viz/Lab.jsx')) : null;

const Loading = () => (
  <div className="grid h-full place-items-center text-white/60" aria-busy="true">
    Loading…
  </div>
);

export default function App() {
  const route = useRoute();
  const { data: index, loading } = useJson(hasGeneratedData() ? 'index' : null);
  if (!hasGeneratedData()) return <Setup />;
  if (loading || !index) return <Loading />;

  const scopeIds = index.scopes.map((s) => s.id);
  const scope = scopeIds.includes(route.scope) ? route.scope : null;

  return (
    <ArtProvider>
      <Suspense fallback={<Loading />}>
        {Lab && route.view === 'lab' ? (
          <Lab index={index} vizId={route.scope} scopeId={route.tab} />
        ) : route.view === 'story' && scope ? (
          <StoryPlayer index={index} scopeId={scope} onExit={() => navigate('home')} onExplore={() => navigate('explore', scope)} />
        ) : route.view === 'explore' && scope ? (
          <Explore index={index} scopeId={scope} tab={route.tab} />
        ) : (
          <Landing index={index} />
        )}
      </Suspense>
    </ArtProvider>
  );
}
