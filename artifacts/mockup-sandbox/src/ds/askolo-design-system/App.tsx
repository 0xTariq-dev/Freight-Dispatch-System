import { useEffect, useState } from 'react';
import { Current } from './mockups/Current';
import { PinnedWorkspace } from './mockups/PinnedWorkspace';

const previews = { Current, PinnedWorkspace };

function App() {
  const [previewName, setPreviewName] = useState(window.location.hash.slice(2));

  useEffect(() => {
    const updateHash = () => setPreviewName(window.location.hash.slice(2));
    window.addEventListener('hashchange', updateHash);
    return () => window.removeEventListener('hashchange', updateHash);
  }, []);

  const Preview = previews[previewName as keyof typeof previews];
  return Preview ? <Preview /> : <pre>No preview found for “{previewName}”.</pre>;
}

export default App;
