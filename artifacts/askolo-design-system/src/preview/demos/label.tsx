import { useState } from 'react';
import { Label } from '../../components/ui/label';
import { Input } from '../../components/ui/input';
import { Row } from '../parts';

export function LabelDemo() {
  const [value, setValue] = useState('');
  return <div className="rounded-xl border bg-card p-4"><Row label="Label"><div className="space-y-2"><Label htmlFor="label-demo-input">Display name</Label><Input id="label-demo-input" value={value} onChange={(event) => setValue(event.target.value)} placeholder="Your name" data-testid="input-label-demo" /><p className="text-xs text-muted-foreground">Associated with the input by its id.</p></div></Row></div>;
}