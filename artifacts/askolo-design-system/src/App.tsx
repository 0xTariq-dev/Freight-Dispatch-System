import { DesignSystemBrowser } from './preview/DesignSystemBrowser';
import { TooltipProvider } from './components/reui/ui/tooltip';
import { ThemeProvider } from './theme';

function App() {
  return (
    <ThemeProvider>
      <TooltipProvider>
        <DesignSystemBrowser />
      </TooltipProvider>
    </ThemeProvider>
  );
}

export default App;
