import { Button } from '../../components/ui/button';
import { Toaster } from '../../components/ui/toaster';
import { toast } from '../../hooks/use-toast';

export function ToasterDemo() {
  return <div className="space-y-3 rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">Provider-backed toast viewport with dismissible feedback.</p><Button onClick={() => toast({ title: 'Sample notification', description: 'This is local preview feedback.' })} data-testid="button-show-toaster">Show notification</Button><Toaster /></div>;
}